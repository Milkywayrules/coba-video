"""Re-voice an episode's chosen narration beats with voice conversion (speech-to-speech), after voice.py.

Why: VoxCPM2 takes carry a faint "beep" on every word (Ep02, 2026-12-19) that no filter removes (part of it sits inside
the voice band). Voice conversion keeps each take's exact timing, intonation and emotion and re-voices it with another
engine (Chatterbox VC, MIT code + weights) towards the series casting sample, which drops the artifact.

Usage (run with the VC venv, see .claude/skills/narrate/SKILL.md):
  python pipeline/vc.py series/road-bike/episodes/ep02-the-click --lang en [--only id1 id2] [--all]

Reads and updates out/<series>/<episode>/<lang>/:
  beats_tts/<beat>.wav    the TTS take voice.py chose (moved here on first conversion)
  beats/<beat>.wav        the converted beat (48 kHz mono, loudness matched to the TTS take)
  manifest.json           per beat: words re-timed from ASR on the converted audio, wer, vc {target, dur_ratio, f0}
A beat voice.py regenerates loses its `vc` entry, so the next run converts the new take. --all re-converts every beat
(e.g. after a new target clip). Pacing (pace.py) runs after this.
"""
import argparse, json, shutil, sys
from pathlib import Path

import numpy as np
import soundfile as sf
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from voice import ROOT, apply_lexicon, norm_words, script_words, wer  # noqa: E402

SR = 48000


def speech_rms(w: np.ndarray) -> float:
    frames = w[: len(w) // 480 * 480].reshape(-1, 480)
    r = np.sqrt((frames ** 2).mean(1))
    loud = r[r > np.percentile(r, 50)]
    return float(np.sqrt((loud ** 2).mean())) if len(loud) else 1e-9


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode_dir")
    ap.add_argument("--lang", default="en")
    ap.add_argument("--only", nargs="*", help="beat ids to convert")
    ap.add_argument("--all", action="store_true", help="re-convert beats that are already converted")
    a = ap.parse_args()

    ep_dir = Path(a.episode_dir).resolve()
    series_dir = ep_dir.parents[1]
    bible = yaml.safe_load((series_dir / "bible" / "series.yaml").read_text())
    v = bible["voice"]
    conv = v.get("convert") or sys.exit("bible voice.convert is not set: nothing to do")
    target = series_dir / conv["target"]
    ep = yaml.safe_load((ep_dir / "episode.yaml").read_text())
    out = ROOT / "out" / series_dir.name / ep_dir.name / a.lang
    man_path = out / "manifest.json"
    manifest = json.loads(man_path.read_text())
    (out / "beats_tts").mkdir(exist_ok=True)

    import librosa, torch
    from chatterbox.vc import ChatterboxVC
    from faster_whisper import WhisperModel
    torch.set_num_threads(4)
    model = ChatterboxVC.from_pretrained("cpu")
    model.set_target_voice(str(target))
    asr = WhisperModel("small.en" if a.lang == "en" else "small", device="cpu", compute_type="int8")
    lexicon = v.get("lexicon") or {}

    for beat in ep["beats"]:
        bid = beat["id"]
        entry = manifest["beats"].get(bid)
        if entry is None or (a.only and bid not in a.only) or (entry.get("vc") and not a.all):
            continue
        src = out / "beats_tts" / f"{bid}.wav"
        if not entry.get("vc"):                      # fresh TTS take from voice.py: keep it as the source
            shutil.copyfile(out / "beats" / f"{bid}.wav", src)
        w_src, sr_src = sf.read(src, dtype="float32")
        wav = model.generate(str(src)).squeeze(0).numpy()
        wav = librosa.resample(wav, orig_sr=model.sr, target_sr=SR)
        wav = wav * (speech_rms(w_src) / speech_rms(wav))
        wav = wav / max(1.0, float(np.abs(wav).max()) / 0.97)
        sf.write(out / "beats" / f"{bid}.wav", wav, SR)

        text = beat["say"][a.lang]
        audio16 = librosa.resample(wav, orig_sr=SR, target_sr=16000)
        segs, _ = asr.transcribe(audio16, language=a.lang, word_timestamps=True, beam_size=5)
        words = [{"word": x.word.strip(), "start": round(x.start, 3), "end": round(x.end, 3), "p": round(x.probability, 3)}
                 for s in segs for x in s.words]
        score = wer(norm_words(apply_lexicon(text, lexicon)), norm_words(" ".join(x["word"] for x in words)))
        f0, vf, _ = librosa.pyin(audio16, fmin=70, fmax=500, sr=16000, frame_length=1024)
        dur, dur_src = len(wav) / SR, len(w_src) / sr_src
        ratio = dur / dur_src
        entry.update({
            "duration_s": round(dur, 3), "wer": round(score, 3), "words": script_words(text, words), "asr_words": words,
            "vc": {"engine": conv.get("engine", "chatterbox-vc"), "target": conv["target"], "dur_ratio": round(ratio, 3),
                   "f0": round(float(np.nanmedian(f0[vf])), 1) if vf.any() else None},
        })
        entry["flag"] = score > 0.15 or abs(ratio - 1) > 0.03
        print(f"{bid}: wer={score:.3f} dur={dur:.2f}s (x{ratio:.3f}) f0={entry['vc']['f0']} flag={entry['flag']}", flush=True)
        man_path.write_text(json.dumps(manifest, indent=2))

    order = manifest["order"]
    manifest["total_s"] = round(sum(manifest["beats"][b]["duration_s"] for b in order), 2)
    man_path.write_text(json.dumps(manifest, indent=2))
    flagged = [b for b in order if manifest["beats"][b].get("flag")]
    print(f"done: {len(order)} beats, {manifest['total_s']} s total, flagged: {flagged or 'none'}")


if __name__ == "__main__":
    main()
