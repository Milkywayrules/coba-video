// Narration timing: the TTS manifest (out/<series>/<episode>/<lang>/manifest.json, written by pipeline/voice.py) -> beat start
// frames, word timings for the Captions, and the audio of every beat. Everything is a pure function of the manifest, so the
// same visuals work for every language: each beat simply lasts as long as its narration.
//
//   beat start = sum of the durations of the earlier beats + `pause_between_beats_ms` per gap (bible voice.pause_between_beats_ms)
//
// Without a manifest (or for beats it does not have yet) durations are estimated from the script (175 words per minute) and
// the word timings are faked, so an episode can be developed before its voice exists. `source` tells which one you got.
import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import type { CaptionWord } from "./Captions";

export interface ManifestWord {
  word: string;
  /** Seconds from the start of the beat. */
  start: number;
  end: number;
}

export interface ManifestBeat {
  /** Audio file relative to the manifest folder, e.g. "beats/hook.wav". */
  file?: string;
  duration_s: number;
  words?: ManifestWord[];
}

export interface NarrationManifest {
  order?: string[];
  beats: Record<string, ManifestBeat>;
  total_s?: number;
}

/** One beat of the script: the exact text that is spoken. */
export interface BeatScript {
  id: string;
  say: string;
}

export interface BeatTiming {
  id: string;
  index: number;
  startFrame: number;
  /** First frame of the next beat (or of the tail, for the last beat). */
  endFrame: number;
  frames: number;
  startS: number;
  durationS: number;
  /** Spoken words with times in seconds from the start of the COMPOSITION. */
  words: CaptionWord[];
  /** Audio file relative to the narration folder (undefined while the beat has no voice yet). */
  audio?: string;
  estimated: boolean;
}

export interface EpisodeTiming {
  fps: number;
  beats: BeatTiming[];
  byId: Record<string, BeatTiming>;
  totalFrames: number;
  /** "manifest" = every beat has real narration; "partial" = some beats estimated; "estimated" = no manifest. */
  source: "manifest" | "partial" | "estimated";
}

export const ESTIMATE_WPM = 175;

const splitWords = (say: string): string[] => say.trim().split(/\s+/).filter(Boolean);

/** Fake word timings for a beat of `durationS` seconds: time proportional to word length, with pauses after punctuation. */
export const estimateWords = (say: string, durationS: number): ManifestWord[] => {
  const words = splitWords(say);
  if (words.length === 0) return [];
  const weight = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 2 + (/[.!?…]$/.test(w) ? 3 : /[,;:]$/.test(w) ? 1.5 : 0);
  const total = words.reduce((n, w) => n + weight(w), 0);
  let t = 0;
  return words.map((word) => {
    const d = (weight(word) / total) * durationS;
    const out = { word, start: t, end: t + d * 0.88 };
    t += d;
    return out;
  });
};

export const estimateDurationS = (say: string): number => Math.max(1.2, (splitWords(say).length / ESTIMATE_WPM) * 60 + 0.25);

export interface BuildTimingOptions {
  script: BeatScript[];
  manifest: NarrationManifest | null;
  fps: number;
  /** Silence between beats (bible voice.pause_between_beats_ms). */
  pauseMs: number;
  /** Seconds the last frame stays after the last beat. */
  tailS: number;
}

export const buildTiming = ({ script, manifest, fps, pauseMs, tailS }: BuildTimingOptions): EpisodeTiming => {
  let t = 0;
  let real = 0;
  const beats: BeatTiming[] = script.map((b, index) => {
    const m = manifest?.beats?.[b.id];
    const haveReal = !!m && Number.isFinite(m.duration_s) && m.duration_s > 0;
    if (haveReal) real++;
    const durationS = haveReal ? m!.duration_s : estimateDurationS(b.say);
    const rel = haveReal && m!.words && m!.words.length > 0 ? m!.words : estimateWords(b.say, durationS);
    const startS = t;
    t += durationS + (index < script.length - 1 ? pauseMs / 1000 : 0);
    return {
      id: b.id,
      index,
      startFrame: Math.round(startS * fps),
      endFrame: 0,
      frames: 0,
      startS,
      durationS,
      words: rel.map((w) => ({ word: w.word, start: startS + w.start, end: startS + w.end })),
      audio: haveReal ? m!.file : undefined,
      estimated: !haveReal,
    };
  });
  const totalFrames = Math.round((t + tailS) * fps);
  beats.forEach((b, i) => {
    b.endFrame = i + 1 < beats.length ? beats[i + 1].startFrame : totalFrames;
    b.frames = b.endFrame - b.startFrame;
  });
  return {
    fps,
    beats,
    byId: Object.fromEntries(beats.map((b) => [b.id, b])),
    totalFrames,
    source: real === script.length ? "manifest" : real === 0 ? "estimated" : "partial",
  };
};

/** Fetch `<narrationDir>/manifest.json` through staticFile; null if it is not there (yet). */
export const loadManifest = async (narrationDir: string): Promise<NarrationManifest | null> => {
  try {
    const res = await fetch(staticFile(`${narrationDir}/manifest.json`), { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as NarrationManifest;
    return json && typeof json === "object" && json.beats ? json : null;
  } catch {
    return null;
  }
};

/** One <Audio> per beat, placed at the beat start. Beats without a recording stay silent. */
export const NarrationAudio: React.FC<{ timing: EpisodeTiming; narrationDir: string; volume?: number }> = ({ timing, narrationDir, volume = 1 }) => (
  <>
    {timing.beats.map((b) =>
      b.audio ? (
        <Sequence key={b.id} from={b.startFrame} durationInFrames={Math.max(1, b.frames)} layout="none">
          <Audio src={staticFile(`${narrationDir}/${b.audio}`)} volume={volume} />
        </Sequence>
      ) : null,
    )}
  </>
);

/** Frame (composition time) of the first spoken word of `beat` matching `re`; falls back to `fallback` (0..1 of the beat). */
export const cueFrame = (beat: BeatTiming, re: RegExp, fallback: number, fps: number, nth = 0): number => {
  let n = 0;
  for (const w of beat.words) {
    if (re.test(w.word.replace(/[^\p{L}\p{N}'-]/gu, ""))) {
      if (n === nth) return Math.round(w.start * fps);
      n++;
    }
  }
  return beat.startFrame + Math.round(beat.frames * fallback);
};
