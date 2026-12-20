// Bundle + headless Chromium + renderStill, the one place for that boilerplate (storyboard.ts, review-storyboard.ts, model-sheet.ts, regress-stills.ts):
// one bundle and one browser for many frames. Pass another `root` (e.g. a git worktree) to render that checkout's code.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";

export type StillBrowser = Awaited<ReturnType<typeof openBrowser>>;

/** The preinstalled Chromium, same lookup as remotion.config.ts (override with REMOTION_BROWSER_EXECUTABLE). */
const SHELL = process.env.REMOTION_BROWSER_EXECUTABLE ?? "/opt/pw-browsers/chromium_headless_shell";

/** Webpack bundle of `<root>/src/index.ts` with `<root>/public`. */
export const bundleProject = (root: string): Promise<string> => bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });

/** Headless Chromium on the CPU ANGLE path (the same flags as remotion.config.ts). */
export const openStillBrowser = (): Promise<StillBrowser> =>
  openBrowser("chrome", { chromiumOptions: { gl: "angle" }, browserExecutable: fs.existsSync(SHELL) ? SHELL : null });

export interface StillJob {
  /** Composition id, e.g. RoadBike-Ep01. */
  id: string;
  frame: number;
  /** Output PNG path. */
  output: string;
  inputProps?: Record<string, unknown>;
  scale?: number;
}

/** A renderer for single stills on one bundle + browser; compositions are resolved once per (id, inputProps). */
export const stillRenderer = (serveUrl: string, browser: StillBrowser): ((job: StillJob) => Promise<void>) => {
  const compositions = new Map<string, Awaited<ReturnType<typeof selectComposition>>>();
  return async ({ id, frame, output, inputProps = {}, scale = 1 }) => {
    const key = `${id}\n${JSON.stringify(inputProps)}`;
    if (!compositions.has(key)) compositions.set(key, await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser }));
    fs.mkdirSync(path.dirname(output), { recursive: true });
    await renderStill({ composition: compositions.get(key)!, serveUrl, output, frame, scale, inputProps, puppeteerInstance: browser, imageFormat: "png", chromiumOptions: { gl: "angle" } });
  };
};

export interface RenderStillsOptions {
  serveUrl: string;
  browser: StillBrowser;
  /** Composition id, e.g. RoadBike-Ep01. */
  id: string;
  frames: number[];
  outDir: string;
  /** File name prefix: `<prefix><frame, 5 digits>.png`. */
  prefix?: string;
  scale?: number;
  inputProps?: Record<string, unknown>;
  /** Called with the written path after each frame (default: print it). */
  onFrame?: (output: string) => void;
}

/** Render `frames` of one composition to PNG files in `outDir`; returns the written paths. */
export const renderStills = async ({ serveUrl, browser, id, frames, outDir, prefix = "f", scale = 1, inputProps = {}, onFrame = console.log }: RenderStillsOptions): Promise<string[]> => {
  const render = stillRenderer(serveUrl, browser);
  const written: string[] = [];
  for (const f of frames) {
    const output = path.join(outDir, `${prefix}${String(f).padStart(5, "0")}.png`);
    await render({ id, frame: f, output, scale, inputProps });
    written.push(output);
    onFrame(output);
  }
  return written;
};

/** Chromium version string, e.g. "Google Chrome for Testing 158.0.8127.88" (stored next to regression baselines: another Chromium invalidates them). */
export const chromiumVersion = (): string => {
  if (!fs.existsSync(SHELL)) return "remotion-default";
  const r = spawnSync(SHELL, ["--version"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "unknown";
};
