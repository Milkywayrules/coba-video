import fs from "node:fs";
import { Config } from "@remotion/cli/config";

// Browser: Remotion normally downloads its own Chrome Headless Shell (remotion.media). Where that download is blocked
// (sandboxes, CI without internet) use a preinstalled Chromium instead. Override with REMOTION_BROWSER_EXECUTABLE.
const PREINSTALLED_BROWSER = process.env.REMOTION_BROWSER_EXECUTABLE ?? "/opt/pw-browsers/chromium_headless_shell";
if (fs.existsSync(PREINSTALLED_BROWSER)) {
  Config.setBrowserExecutable(PREINSTALLED_BROWSER);
}

// WebGL on a CPU-only machine (software rasteriser). Override with REMOTION_GL=swangle|swiftshader|angle-egl|egl|vulkan.
Config.setChromiumOpenGlRenderer((process.env.REMOTION_GL as "angle" | undefined) ?? "angle");

if (process.env.REMOTION_CONCURRENCY) Config.setConcurrency(Number(process.env.REMOTION_CONCURRENCY));

Config.setCodec("h264");
Config.setPixelFormat("yuv420p");
Config.setCrf(18);
Config.setVideoImageFormat("png"); // lossless frames in: flat toon colors and hard outlines band badly through JPEG
Config.setOverwriteOutput(true);
