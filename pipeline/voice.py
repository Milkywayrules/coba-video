"""Narrate an episode: TTS every beat (N takes), QA each take with ASR, keep the best.

Usage:
  python pipeline/voice.py series/road-bike/episodes/ep01-build-a-road-bike --lang en

Writes out/<series>/<episode>/<lang>/
  beats/<beat>.wav        chosen take (48 kHz mono, silence-trimmed)
  takes/<beat>_t<n>.wav   every take
  manifest.json           per beat: duration, chosen take, WER per take, word timestamps (for captions)

Needs: voxcpm, faster-whisper, soundfile, numpy, pyyaml, ffmpeg on PATH. See pipeline/README.md.
"""
import argparse, json, os, re, subprocess, time, zlib
from pathlib import Path

import numpy as np
import soundfile as sf
import yaml

ROOT = Path(__file__).resolve().parents[1]


def _spell(m: re.Match) -> str:
    from num2words import num2words
    n = int(m.group().replace(",", ""))
    return num2words(n, to="year") if 1100 <= n <= 2099 else num2words(n)


def norm_words(s: str) -> list[str]:
    s = re.sub(r"\([^)]*\)", " ", s.lower())          # drop style prompt if echoed
    s = re.sub(r"\d[\d,]*", _spell, s)                 # ASR writes "1885"/"22"; scripts spell them out
    s = re.sub(r"[^a-z' ]+", " ", s.replace("-", " "))
    return s.split()


def join_compounds(ref: list[str], hyp: list[str]) -> list[str]:
    """ASR often splits compounds the script writes as one word ("free hub" for "freehub"): join adjacent hyp words
    when the joined form is a script word and the pair is not itself in the script."""
    refs, out, i = set(ref), [], 0
    while i < len(hyp):
        if i + 1 < len(hyp) and hyp[i] + hyp[i + 1] in refs and not (hyp[i] in refs and hyp[i + 1] in refs):
            out.append(hyp[i] + hyp[i + 1]); i += 2
        else:
            out.append(hyp[i]); i += 1
    return out


def wer(ref: list[str], hyp: list[str]) -> float:
    hyp = join_compounds(ref, hyp)
    d = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, h in enumerate(hyp, 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r != h))
            prev, d[j] = d[j], cur
    return d[len(hyp)] / max(1, len(ref))


def trim(w: np.ndarray, sr: int, thr=0.01, pad_s=0.05) -> np.ndarray:
    idx = np.where(np.abs(w) > thr)[0]
    if not len(idx):
        return w
    pad = int(pad_s * sr)
    return w[max(0, idx[0] - pad): idx[-1] + pad]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode_dir")
    ap.add_argument("--lang", default="en")
    ap.add_argument("--only", nargs="*", help="beat ids to (re)generate")
    a = ap.parse_args()

    ep_dir = (ROOT / a.episode_dir).resolve()
    series_dir = ep_dir.parents[1]
    bible = yaml.safe_load((series_dir / "bible/series.yaml").read_text())
    ep = yaml.safe_load((ep_dir / "episode.yaml").read_text())
    v = bible["voice"]
    ref = str(series_dir / v["reference"])
    style = v["style_prompt"][a.lang]
    speed = float(v.get("speed", 1.0))
    takes = int(v.get("takes_per_beat", 2))

    out = ROOT / "out" / series_dir.name / ep_dir.name / a.lang
    (out / "beats").mkdir(parents=True, exist_ok=True)
    (out / "takes").mkdir(parents=True, exist_ok=True)
    man_path = out / "manifest.json"
    manifest = json.loads(man_path.read_text()) if man_path.exists() else {"beats": {}}

    import torch
    torch.set_num_threads(os.cpu_count() or 4)
    from huggingface_hub import snapshot_download
    from voxcpm import VoxCPM
    from faster_whisper import WhisperModel

    tts = VoxCPM.from_pretrained(snapshot_download("openbmb/VoxCPM2"), load_denoiser=False, optimize=False, device="cpu")
    sr = tts.tts_model.sample_rate
    asr = WhisperModel("small.en" if a.lang == "en" else "small", device="cpu", compute_type="int8")

    for beat in ep["beats"]:
        bid = beat["id"]
        if a.only and bid not in a.only:
            continue
        text = beat["say"][a.lang]
        ref_words = norm_words(text)
        results = []
        for t in range(1, takes + 1):
            t0 = time.time()
            # Fixed seed per (beat, take): re-running the same script gives the same take on the same
            # software versions, so a lost out/ folder can be regenerated without re-casting the performance.
            seed = zlib.crc32(f"{bid}:{t}".encode())
            torch.manual_seed(seed)
            np.random.seed(seed)
            w = tts.generate(text=f"({style}){text}", reference_wav_path=ref,
                             cfg_value=v.get("cfg_value", 2.0),
                             inference_timesteps=v.get("inference_timesteps", 10)).astype(np.float32)
            w = trim(w, sr)
            path = out / "takes" / f"{bid}_t{t}.wav"
            sf.write(path, w, sr)
            if speed != 1.0:
                tmp = path.with_suffix(".tmp.wav")
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", f"atempo={speed}", tmp], check=True)
                tmp.replace(path)
            pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                                 check=True, capture_output=True).stdout
            audio16 = np.frombuffer(pcm, dtype=np.float32)
            segs, _ = asr.transcribe(audio16, language=a.lang, word_timestamps=True, beam_size=5)
            words = [{"word": x.word.strip(), "start": round(x.start, 3), "end": round(x.end, 3)}
                     for s in segs for x in (s.words or [])]
            score = wer(ref_words, norm_words(" ".join(x["word"] for x in words)))
            dur = sf.info(str(path)).duration
            results.append({"take": t, "seed": seed, "wer": round(score, 3), "duration_s": round(dur, 3), "words": words})
            print(f"{bid} take {t}: wer={score:.3f} dur={dur:.2f}s gen={time.time()-t0:.0f}s", flush=True)
        best = min(results, key=lambda r: r["wer"])
        src = out / "takes" / f"{bid}_t{best['take']}.wav"
        dst = out / "beats" / f"{bid}.wav"
        dst.write_bytes(src.read_bytes())
        manifest["beats"][bid] = {
            "file": f"beats/{bid}.wav", "chosen_take": best["take"], "seed": best["seed"], "duration_s": best["duration_s"],
            "wer": best["wer"], "takes_wer": [r["wer"] for r in results], "words": best["words"],
            "flag": best["wer"] > 0.15,
        }
        man_path.write_text(json.dumps(manifest, indent=2))

    order = [b["id"] for b in ep["beats"] if b["id"] in manifest["beats"]]
    manifest["order"] = order
    manifest["sample_rate"] = sr
    manifest["total_s"] = round(sum(manifest["beats"][b]["duration_s"] for b in order), 2)
    man_path.write_text(json.dumps(manifest, indent=2))
    flagged = [b for b in order if manifest["beats"][b]["flag"]]
    print(f"done: {len(order)} beats, {manifest['total_s']} s total, flagged: {flagged or 'none'}")


if __name__ == "__main__":
    main()
