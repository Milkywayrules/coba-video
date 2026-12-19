"""Pacing step: insert breathing room into the narration WITHOUT re-running TTS.

Usage:
  python3 pipeline/pace.py series/road-bike/episodes/ep01-build-a-road-bike --lang en

Reads   out/<series>/<episode>/<lang>/manifest.json + beats/<beat>.wav       (written by pipeline/voice.py)
Writes  out/<series>/<episode>/<lang>/paced/<beat>.wav                       (speech + inserted silence)
        out/<series>/<episode>/<lang>/paced_manifest.json                    (same shape as manifest.json, shifted word times)

Remotion prefers paced_manifest.json and falls back to manifest.json (shared/narration.tsx loadManifest). In the paced manifest every
beat already contains its trailing pause, so the composition adds no extra gap between beats.

Rules (bible `pacing:`, per-beat overrides in episode.yaml):
  sentence_pause_ms         total silence at a sentence end INSIDE a beat (. ? ! :). The silence the voice already has is counted:
                            only the missing part is inserted, in the quietest spot between the two words.
  ellipsis_pause_ms         the same for "..." / the ellipsis character (a dramatic stop, "your legs just... stop")
  beat_pause_ms             silence after every beat
  before_problem_pause_ms   silence in front of beats whose id starts with "problem-" and in front of "payoff" (the "But..." beats)
  after_reveal_pause_ms     silence after beats flagged `reveal: true` in episode.yaml
  pause_before_ms           (episode.yaml, per beat only) silence BEFORE the first word of the beat: a cold open (Ep02 hook: the real hub click
                            alone, `pause_before_ms: 1000`). The lead is part of the beat: its word times, `speech_s` and `duration_s` include it,
                            `lead_s` tells the composition (shared/narration.tsx `pacedOffsetS` adds it), `inserts[].t` stay in RAW narration time.
  episode.yaml `pause_after_ms` on a beat overrides all of the above for the silence after that beat;
  `ellipsis_pause_ms` / `sentence_pause_ms` on a beat override those two inside it.
Sentence ends are found from the beat's `say` text (episode.yaml), matched to the ASR word list by a token alignment (numbers are
spelled out for the match), because the ASR punctuation is not reliable.

Needs: numpy, pyyaml, ffmpeg not required (stdlib `wave` for 16-bit PCM).
"""
import argparse, difflib, json, re, wave
from pathlib import Path

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]

DEFAULTS = {
    "sentence_pause_ms": 350,
    "ellipsis_pause_ms": 500,
    "beat_pause_ms": 500,
    "before_problem_pause_ms": 800,
    "after_reveal_pause_ms": 700,
}

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def spell(n: int, year: bool = False) -> list[str]:
    """Spoken tokens of an integer (enough for 0..2099, as the scripts spell them)."""
    if year and 1100 <= n <= 2099 and n % 100:
        return spell(n // 100) + spell(n % 100)
    if n < 20:
        return [ONES[n]]
    if n < 100:
        return [TENS[n // 10]] + ([ONES[n % 10]] if n % 10 else [])
    if n < 1000:
        return [ONES[n // 100], "hundred"] + (spell(n % 100) if n % 100 else [])
    return spell(n // 1000) + ["thousand"] + (spell(n % 1000) if n % 1000 else [])


def tokens(word: str) -> list[str]:
    """Lower-case spoken tokens of one written/ASR word ("1885" -> eighteen eighty five, "spring-loaded" -> spring loaded)."""
    out: list[str] = []
    for part in re.split(r"[-\s]+", word.lower()):
        for m in re.finditer(r"\d[\d,]*|[a-z']+", part):
            t = m.group()
            if t[0].isdigit():
                out += spell(int(t.replace(",", "")), year=True)
            else:
                out.append(t.replace("'", ""))
    return out


def sentence_ends(say: str) -> tuple[list[tuple[int, str]], list[str]]:
    """([(index of the last spoken token of the sentence, kind)] for every sentence end (. ? ! : ... inside the text), the token list)"""
    toks: list[str] = []
    ends: list[tuple[int, str]] = []
    words = say.split()
    for i, w in enumerate(words):
        toks += tokens(w)
        m = re.search(r"(\.\.\.|…|[.?!:])[\"')\]]*$", w)
        if m and i < len(words) - 1 and toks:
            ends.append((len(toks) - 1, "ellipsis" if m.group(1) in ("...", "…") else "sentence"))
    return ends, toks


def align(say: str, asr_words: list[dict]) -> list[tuple[int, str]]:
    """[(index of the ASR word that ends a sentence of `say`, kind)]. Token alignment text <-> ASR, then map each sentence-end token."""
    ends, ttoks = sentence_ends(say)
    atoks: list[str] = []
    owner: list[int] = []  # ASR word index of every ASR token
    for i, w in enumerate(asr_words):
        for t in tokens(w["word"]):
            atoks.append(t)
            owner.append(i)
    sm = difflib.SequenceMatcher(a=ttoks, b=atoks, autojunk=False)
    amap: dict[int, int] = {}
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            amap[blk.a + k] = blk.b + k
    res = []
    for ti, kind in ends:
        j = ti
        while j >= 0 and j not in amap:  # unmatched token: walk back to the nearest matched one
            j -= 1
        if j < 0:
            continue
        w = owner[amap[j]]
        if w < len(asr_words) - 1 and (not res or res[-1][0] != w):
            res.append((w, kind))
    return res


def read_wav(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1, f"{path}: expected 16-bit mono"
        sr = w.getframerate()
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return pcm, sr


def write_wav(path: Path, pcm: np.ndarray, sr: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.astype(np.int16).tobytes())


def quiet_run(pcm: np.ndarray, sr: int, lo_s: float, hi_s: float, thr: float = 0.006) -> tuple[float, float]:
    """(start_s, end_s) of the longest quiet run (10 ms RMS < thr of full scale) that touches the window; falls back to the quietest 10 ms frame."""
    hop = int(sr * 0.01)
    n = len(pcm) // hop
    rms = np.sqrt(np.mean((pcm[: n * hop].astype(np.float64).reshape(n, hop) / 32768.0) ** 2, axis=1)) if n else np.zeros(1)
    a, b = max(0, int(lo_s / 0.01)), min(n - 1, int(hi_s / 0.01))
    best = None
    i = a
    while i <= b:
        if rms[i] < thr:
            s = i
            while s > 0 and rms[s - 1] < thr:
                s -= 1
            e = i
            while e + 1 < n and rms[e + 1] < thr:
                e += 1
            if best is None or (e - s) > (best[1] - best[0]):
                best = (s, e)
            i = e + 1
        else:
            i += 1
    if best is None:
        k = a + int(np.argmin(rms[a : b + 1]))
        best = (k, k - 1)  # zero-length: cut at the quietest frame
    return best[0] * 0.01, (best[1] + 1) * 0.01


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode_dir")
    ap.add_argument("--lang", default="en")
    ap.add_argument("--verbose", "-v", action="store_true")
    a = ap.parse_args()

    ep_dir = (ROOT / a.episode_dir).resolve()
    series_dir = ep_dir.parents[1]
    bible = yaml.safe_load((series_dir / "bible/series.yaml").read_text())
    ep = yaml.safe_load((ep_dir / "episode.yaml").read_text())
    cfg = {**DEFAULTS, **(bible.get("pacing") or {})}
    out = ROOT / "out" / series_dir.name / ep_dir.name / a.lang
    man = json.loads((out / "manifest.json").read_text())

    order = [b["id"] for b in ep["beats"] if b["id"] in man["beats"]]
    paced: dict = {"paced": True, "pacing": cfg, "sample_rate": man.get("sample_rate"), "order": order, "beats": {}}
    total = 0.0
    for bi, beat in enumerate(ep["beats"]):
        bid = beat["id"]
        if bid not in man["beats"]:
            continue
        m = man["beats"][bid]
        pcm, sr = read_wav(out / "beats" / f"{bid}.wav")
        lead = beat.get("pause_before_ms", 0) / 1000   # cold open: silence in front of the first word
        words = m["words"]
        say = beat["say"][a.lang]
        cuts = []  # (orig_t, add_s, kind, natural_s)
        for w, kind in align(say, words):
            lo = max(words[w]["start"], words[w]["end"] - 0.15)
            hi = min(words[w + 1]["start"] + 0.05, len(pcm) / sr)
            q0, q1 = quiet_run(pcm, sr, lo, max(lo + 0.02, hi))
            natural = max(0.0, q1 - q0)
            key = "ellipsis_pause_ms" if kind == "ellipsis" else "sentence_pause_ms"
            target = beat.get(key, cfg[key]) / 1000   # a beat may override either (e.g. short, playful "tick... tick...")
            add = max(0.0, target - natural)
            if add > 0.001:
                cuts.append((round((q0 + q1) / 2, 3), round(add, 3), kind, round(natural, 3), words[w]["word"]))
        # silence after the beat
        nxt = ep["beats"][bi + 1]["id"] if bi + 1 < len(ep["beats"]) else None
        if "pause_after_ms" in beat:
            after, why = beat["pause_after_ms"], "override"
        elif nxt is None:
            after, why = 0, "last beat"
        elif nxt.startswith("problem-") or nxt == "payoff":
            after, why = cfg["before_problem_pause_ms"], f"before {nxt}"
        elif beat.get("reveal"):
            after, why = cfg["after_reveal_pause_ms"], "after reveal"
        else:
            after, why = cfg["beat_pause_ms"], "beat"
        # build the paced samples
        pieces, prev = [np.zeros(int(round(lead * sr)), dtype=np.int16)], 0
        for t, add, *_ in cuts:
            k = int(round(t * sr))
            pieces += [pcm[prev:k], np.zeros(int(round(add * sr)), dtype=np.int16)]
            prev = k
        pieces += [pcm[prev:], np.zeros(int(round(after / 1000 * sr)), dtype=np.int16)]
        new = np.concatenate(pieces)
        write_wav(out / "paced" / f"{bid}.wav", new, sr)

        def shift(t: float) -> float:
            return sum(add for ct, add, *_ in cuts if ct <= t)

        nw = []
        for w in words:
            s = lead + w["start"] + shift(w["start"])
            nw.append({"word": w["word"], "start": round(s, 3), "end": round(s + max(0.0, w["end"] - w["start"]), 3)})
        speech = lead + len(pcm) / sr + sum(c[1] for c in cuts)
        dur = len(new) / sr
        total += dur
        paced["beats"][bid] = {
            "file": f"paced/{bid}.wav",
            "duration_s": round(dur, 3),
            "speech_s": round(speech, 3),
            "pause_after_ms": after,
            **({"lead_s": round(lead, 3)} if lead else {}),
            "source_duration_s": m["duration_s"],
            "inserts": [{"t": c[0], "add_s": c[1]} for c in cuts],
            "words": nw,
        }
        print(f"{bid:14s} {m['duration_s']:6.2f} s -> {dur:6.2f} s  sentence pauses {[(c[4], c[2][0], c[3], c[1]) for c in cuts] if a.verbose else len(cuts)}  after {after} ms ({why})")
    paced["total_s"] = round(total, 2)
    (out / "paced_manifest.json").write_text(json.dumps(paced, indent=2))
    print(f"paced: {len(order)} beats, {total:.1f} s of audio (was {man.get('total_s')} s) -> {out / 'paced_manifest.json'}")


if __name__ == "__main__":
    main()
