// Bundle + headless Chromium + renderStill, shared by the still-rendering scripts (storyboard.ts, regress-stills.ts): one bundle and one browser
// for many frames. Pass another `root` (e.g. a git worktree) to render that checkout's code.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";

export type StillBrowser = Awaited<ReturnType<typeof openBrowser>>;

const SHELL = "/opt/pw-browsers/chromium_headless_shell";

/** Webpack bundle of `<root>/src/index.ts` with `<root>/public`. */
export const bundleProject = (root: string): Promise<string> => bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });

/** Headless Chromium on the CPU ANGLE path (the same flags as remotion.config.ts). */
export const openStillBrowser = (): Promise<StillBrowser> =>
  openBrowser("chrome", { chromiumOptions: { gl: "angle" }, browserExecutable: fs.existsSync(SHELL) ? SHELL : null });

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
  fs.mkdirSync(outDir, { recursive: true });
  const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser });
  const written: string[] = [];
  for (const f of frames) {
    const output = path.join(outDir, `${prefix}${String(f).padStart(5, "0")}.png`);
    await renderStill({ composition, serveUrl, output, frame: f, scale, inputProps, puppeteerInstance: browser, imageFormat: "png", chromiumOptions: { gl: "angle" } });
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
