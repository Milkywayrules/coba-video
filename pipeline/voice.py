"""Narrate an episode: TTS every beat (N takes), QA each take with ASR, keep the best.

Usage:
  python pipeline/voice.py series/road-bike/episodes/ep01-build-a-road-bike --lang en

Writes out/<series>/<episode>/<lang>/
  beats/<beat>.wav        chosen take (48 kHz mono, silence-trimmed)
  takes/<beat>_t<n>.wav   every take
  manifest.json           per beat: duration, chosen take, WER per take, word timestamps (for captions)

Needs: voxcpm, faster-whisper, soundfile, numpy, pyyaml, ffmpeg on PATH. See pipeline/README.md.
"""
import argparse, json, os, re, subprocess, sys, time, zlib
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
    s = re.sub(r"\b(1[1-9]|20)(\d)0s\b", lambda m: re.sub(r"y$", "ies", _spell(re.match(r"\d+", m.group())) ), s)  # "1980s" -> "nineteen eighties"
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


def apply_lexicon(text: str, lexicon: dict) -> str:
    """Respell hard words for the TTS only (bible voice.lexicon, e.g. derailleur -> derailer). Whole words, any case."""
    for word, spoken in (lexicon or {}).items():
        text = re.sub(rf"\b{re.escape(word)}\b", spoken, text, flags=re.I)
    return text


def asr_wer(tts_text: str, asr: list[dict], lexicon: dict) -> float:
    """WER of the ASR words against the text the TTS read. The ASR writes the real word ("derailleur"), not the
    respelling the TTS read ("derailer"), so the lexicon is applied to both sides before scoring."""
    return wer(norm_words(tts_text), norm_words(apply_lexicon(" ".join(x["word"] for x in asr), lexicon)))


def script_words(text: str, asr: list[dict]) -> list[dict]:
    """Caption words = the SCRIPT's words with the ASR's timing. ASR words that match the script (after number
    spelling, so "24" = "twenty-four") are kept as heard (captions keep digits); misheard ones ("paddle" for "pedal",
    "Adira Yura" for "derailleur") are replaced by the script words, spread over the misheard words' time span.
    Ep02: captions are built from these words, and "PADDLE AND THE PAWS" nearly reached the screen."""
    import difflib
    toks = text.split()
    key = lambda w: "".join(norm_words(w))
    S, A = [key(t) for t in toks], [key(w["word"]) for w in asr]
    out: list[dict] = []
    sm = difflib.SequenceMatcher(None, S, A, autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            out += [dict(asr[j], word=asr[j]["word"]) for j in range(j1, j2)]
        elif op == "insert":            # ASR heard extra words: drop them (their time goes to the neighbours)
            continue
        elif op == "replace" and "".join(S[i1:i2]) == "".join(A[j1:j2]) and any(c.isdigit() for j in range(j1, j2) for c in asr[j]["word"]):
            # same words, different split, and the ASR wrote digits ("1885" for "eighteen eighty-five"): keep its digits
            out += [dict(asr[j]) for j in range(j1, j2)]
        else:                           # replace / delete: script words over the ASR span (or a 0.15 s slot)
            if j2 > j1:
                t0, t1 = asr[j1]["start"], asr[j2 - 1]["end"]
            else:
                t0 = out[-1]["end"] if out else (asr[0]["start"] if asr else 0.0)
                t1 = asr[j1]["start"] if j1 < len(asr) else t0 + 0.15 * (i2 - i1)
                t1 = max(t1, t0 + 0.05)
            seg = toks[i1:i2]
            wts = [max(1, len(key(t))) for t in seg]
            acc, tot = 0.0, sum(wts)
            for t, w in zip(seg, wts):
                a0 = t0 + (t1 - t0) * acc / tot
                acc += w
                out.append({"word": t, "start": round(a0, 3), "end": round(t0 + (t1 - t0) * acc / tot, 3), "p": 0.0, "fixed": True})
    return out


LOW_P = 0.5   # ASR word probability below this = possibly garbled word (listen)


def voice_profile(audio16: np.ndarray, ref_f0: float | None = None) -> dict:
    """Median pitch (Hz) and brightness (spectral centroid of voiced frames, Hz) of a 16 kHz take.
    With ref_f0, frames more than ~7 semitones off it are folded by an octave first: on short clips the pitch tracker
    jumps an octave (Ep02: 185 Hz read for a ~370 Hz line), while a real shrill drift is only 2-4 semitones."""
    import librosa
    f0, vf, _ = librosa.pyin(audio16, fmin=70, fmax=500, sr=16000, frame_length=1024)
    f0 = f0[vf & ~np.isnan(f0)]
    if ref_f0 and len(f0):
        f0 = f0.copy()
        for _ in range(2):
            f0 = np.where(f0 > ref_f0 * 1.5, f0 / 2, f0)
            f0 = np.where(f0 < ref_f0 / 1.5, f0 * 2, f0)
    # clarity: presence (1.5-6 kHz) over body (80-800 Hz), dB. A clone of a clone loses presence and gains boom
    # ("talking in a bottle"): Ep02 anchor lines were 3.5-8.5 dB under the casting sample, Ep01 and direct clones within ±2.
    S = np.abs(librosa.stft(audio16, n_fft=1024)) ** 2
    e = S.sum(0)
    S = S[:, e > e.max() * 0.05]
    fr = librosa.fft_frequencies(sr=16000, n_fft=1024)
    spec = S.mean(1)
    clarity = 10 * np.log10(spec[(fr >= 1500) & (fr < 6000)].sum() / max(1e-12, spec[(fr >= 80) & (fr < 800)].sum()))
    cent = librosa.feature.spectral_centroid(y=audio16, sr=16000)[0]
    rms = librosa.feature.rms(y=audio16)[0]
    cent = cent[rms > rms.max() * 0.1]
    return {"f0_hz": round(float(np.median(f0)), 1) if len(f0) else None, "bright_hz": round(float(np.median(cent))),
            "clarity_db": round(float(clarity), 2)}


def profile_distance(vp: dict, target: dict) -> float:
    """0 = on target; 1 = at the edge of the tolerance (pitch in semitones, brightness and speaking rate in %)."""
    if not vp or vp["f0_hz"] is None:
        return 9.0
    d_pitch = abs(12 * np.log2(vp["f0_hz"] / target["f0_hz"])) / target.get("tol_semitones", 2.0)
    d_bright = abs(vp["bright_hz"] / target["bright_hz"] - 1) / target.get("tol_bright", 0.12)
    # pace only on lines long enough to have one (a 6-word exclamation or "tick... tick..." has no meaningful rate)
    d_rate = (abs(vp["words_per_s"] / target["words_per_s"] - 1) / target.get("tol_rate", 0.15)
              if target.get("words_per_s") and vp.get("words_per_s") and vp.get("n_words", 99) >= 8 else 0.0)
    # only a clarity deficit counts (too bright/shrill is caught by pitch and brightness)
    d_clar = (max(0.0, target["clarity_db"] - vp["clarity_db"]) / target.get("tol_clarity_db", 2.5)
              if "clarity_db" in target and vp.get("clarity_db") is not None else 0.0)
    return float(max(d_pitch, d_bright, d_rate, d_clar))


def speech_rate(words: list[dict]) -> float | None:
    """Words per second of speaking time: word durations plus gaps under 0.3 s (pauses and ellipses don't count)."""
    if not words:
        return None
    t = sum(w["end"] - w["start"] for w in words)
    t += sum(max(0.0, min(0.3, b["start"] - a["end"])) for a, b in zip(words, words[1:]))
    return round(len(words) / max(0.1, t), 2)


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
    ap.add_argument("--out", help="output folder (default out/<series>/<episode>/<lang>), e.g. for a side-by-side test")
    ap.add_argument("--takes", type=int, help="takes per beat (default: bible takes_per_beat)")
    ap.add_argument("--reuse", action="store_true", help="keep take files that already exist, generate only the missing ones")
    ap.add_argument("--rescore", action="store_true", help="re-score and re-pick the takes already in out/.../takes (no TTS)")
    a = ap.parse_args()

    ep_dir = (ROOT / a.episode_dir).resolve()
    series_dir = ep_dir.parents[1]
    bible = yaml.safe_load((series_dir / "bible/series.yaml").read_text())
    ep = yaml.safe_load((ep_dir / "episode.yaml").read_text())
    v = bible["voice"]
    ref = str(series_dir / v["reference"])
    style = v["style_prompt"][a.lang]
    speed = float(v.get("speed", 1.0))
    takes = a.takes or int(v.get("takes_per_beat", 2))
    # Consistency across episodes: continue from an approved line of an earlier episode (prompt_wav + prompt_text), and
    # pick, among takes that pass the word check, the one closest to the approved voice profile (median pitch, brightness).
    prompt_wav = str(series_dir / v["prompt_wav"]) if v.get("prompt_wav") else None
    prompt_text = v.get("prompt_text")
    profile = v.get("profile")
    anchors = v.get("anchors") or {}
    tol = v.get("profile_tolerance") or {}

    _clar: dict = {}

    def ref_clarity(wav: Path) -> float:
        """Clarity of the clip a line is cloned from: the target every take must stay near."""
        if wav not in _clar:
            import librosa
            y, _ = librosa.load(str(wav), sr=16000)
            _clar[wav] = voice_profile(y)["clarity_db"]
        return _clar[wav]

    def voice_for(beat):
        """(reference wav, style prompt, target profile) for a beat: its mood's anchor from the casting pack, else the
        old single reference (series without a casting pack, or re-generating an older episode)."""
        mood = beat.get("mood", v.get("default_mood"))
        if anchors:
            if mood not in anchors:
                sys.exit(f"beat {beat['id']}: mood {mood!r} is not in the bible voice.anchors {list(anchors)}")
            an = anchors[mood]
            # an anchor without its own wav is a mood preset: style prompt + target profile, cloned from `reference`
            wav = an.get("wav") or v["reference"]
            return str(series_dir / wav), an["style"], {**an["profile"], **tol, "clarity_db": ref_clarity(series_dir / wav)}, mood
        return ref, style, profile, None

    out = (ROOT / a.out) if a.out else ROOT / "out" / series_dir.name / ep_dir.name / a.lang
    (out / "beats").mkdir(parents=True, exist_ok=True)
    (out / "takes").mkdir(parents=True, exist_ok=True)
    man_path = out / "manifest.json"
    manifest = json.loads(man_path.read_text()) if man_path.exists() else {"beats": {}}

    import torch
    torch.set_num_threads(os.cpu_count() or 4)
    from huggingface_hub import snapshot_download
    from voxcpm import VoxCPM
    from faster_whisper import WhisperModel

    if a.rescore:
        tts, sr = None, int(manifest.get("sample_rate") or 48000)
    else:
        tts = VoxCPM.from_pretrained(snapshot_download("openbmb/VoxCPM2"), load_denoiser=False, optimize=False, device="cpu")
        sr = tts.tts_model.sample_rate
    asr = WhisperModel("small.en" if a.lang == "en" else "small", device="cpu", compute_type="int8")

    for beat in ep["beats"]:
        bid = beat["id"]
        if a.only and bid not in a.only:
            continue
        text = beat["say"][a.lang]
        tts_text = apply_lexicon(text, v.get("lexicon"))
        b_ref, b_style, b_profile, mood = voice_for(beat)
        ref_words = norm_words(tts_text)   # the ASR hears the respelling, so score against it
        results = []
        for t in range(1, takes + 1):
            t0 = time.time()
            # Fixed seed per (beat, take): re-running the same script gives the same take on the same
            # software versions, so a lost out/ folder can be regenerated without re-casting the performance.
            seed = zlib.crc32(f"{bid}:{t}".encode())
            torch.manual_seed(seed)
            np.random.seed(seed)
            # with a prompt clip the style comes from that audio; a "(style)" text prefix would be read aloud in continuation mode
            path = out / "takes" / f"{bid}_t{t}.wav"
            generated = False
            if a.rescore or (a.reuse and path.exists()):
                if not path.exists():
                    sys.exit(f"--rescore: {path} is missing; generate it first")
            else:
                w = tts.generate(text=tts_text if prompt_wav else f"({b_style}){tts_text}", reference_wav_path=b_ref,
                                 prompt_wav_path=prompt_wav, prompt_text=prompt_text,
                                 cfg_value=v.get("cfg_value", 2.0),
                                 inference_timesteps=v.get("inference_timesteps", 10)).astype(np.float32)
                w = trim(w, sr)
                sf.write(path, w, sr)
                generated = True
            if speed != 1.0 and generated:
                tmp = path.with_suffix(".tmp.wav")
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", f"atempo={speed}", tmp], check=True)
                tmp.replace(path)
            pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                                 check=True, capture_output=True).stdout
            audio16 = np.frombuffer(pcm, dtype=np.float32)
            segs, _ = asr.transcribe(audio16, language=a.lang, word_timestamps=True, beam_size=5)
            words = [{"word": x.word.strip(), "start": round(x.start, 3), "end": round(x.end, 3), "p": round(x.probability, 3)}
                     for s in segs for x in (s.words or [])]
            score = asr_wer(tts_text, words, v.get("lexicon"))
            dur = sf.info(str(path)).duration
            vp = voice_profile(audio16, b_profile.get("f0_hz")) if b_profile else None
            if vp:
                vp["words_per_s"] = float(speech_rate(words) or 0)
                vp["n_words"] = len(ref_words)
            dist = profile_distance(vp, b_profile) if b_profile else 0.0
            low = [x["word"] for x in words if x["p"] < LOW_P and len(norm_words(x["word"])[0] if norm_words(x["word"]) else "") > 3]
            results.append({"take": t, "seed": seed, "wer": round(score, 3), "duration_s": round(dur, 3), "words": words,
                            "profile": vp, "profile_dist": round(dist, 2), "low_conf": low})
            print(f"{bid} take {t}: wer={score:.3f} dur={dur:.2f}s profile={vp} dist={dist:.2f} low={low} gen={time.time()-t0:.0f}s", flush=True)
        ok = [r for r in results if r["wer"] <= 0.15 and not r["low_conf"]] or [r for r in results if r["wer"] <= 0.15] or results
        best = min(ok, key=lambda r: (r["profile_dist"], r["wer"]))
        forced = (beat.get("take") or {}).get(a.lang)   # episode.yaml `take: {en: N}`: the human picked a take by ear
        if forced:
            best = next(r for r in results if r["take"] == forced)
        src = out / "takes" / f"{bid}_t{best['take']}.wav"
        dst = out / "beats" / f"{bid}.wav"
        dst.write_bytes(src.read_bytes())
        manifest["beats"][bid] = {
            "file": f"beats/{bid}.wav", "mood": mood, "chosen_take": best["take"], "seed": best["seed"], "duration_s": best["duration_s"],
            "wer": best["wer"], "takes_wer": [r["wer"] for r in results], "words": script_words(text, best["words"]), "asr_words": best["words"],
            "profile": best["profile"], "profile_dist": best["profile_dist"], "low_conf": best["low_conf"],
            "flag": best["wer"] > 0.15 or bool(best["low_conf"]) or (b_profile is not None and best["profile_dist"] > 1.0),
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
