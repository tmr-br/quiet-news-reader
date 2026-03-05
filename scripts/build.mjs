import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const ROOT = process.cwd();
const DIST_DIR = resolve(ROOT, "dist");
const WATCH = process.argv.includes("--watch");

const BUNDLE_TARGETS = [
  { in: "src/background.ts", out: "dist/background.js" },
  { in: "src/content/index.ts", out: "dist/content.js" },
  { in: "src/ui/popup.ts", out: "dist/ui/popup.js" },
  { in: "src/ui/options.ts", out: "dist/ui/options.js" }
];

const STATIC_FILES = [
  { from: "manifest.json", to: "dist/manifest.json" },
  { from: "src/ui/popup.html", to: "dist/ui/popup.html" },
  { from: "src/ui/options.html", to: "dist/ui/options.html" },
  { from: "icons", to: "dist/icons" },
  { from: "_locales", to: "dist/_locales" }
];

async function ensureDir(path) {
  await mkdir(dirname(path), { recursive: true });
}

async function copyStatic() {
  for (const item of STATIC_FILES) {
    const from = resolve(ROOT, item.from);
    const to = resolve(ROOT, item.to);
    await ensureDir(to);
    await cp(from, to, { recursive: true, force: true });
  }
}

function esbuildConfig(entry, outfile) {
  return {
    entryPoints: [resolve(ROOT, entry)],
    outfile: resolve(ROOT, outfile),
    bundle: true,
    format: "iife",
    target: ["chrome116"],
    platform: "browser",
    legalComments: "none",
    sourcemap: false,
    charset: "utf8"
  };
}

async function buildOnce() {
  await rm(DIST_DIR, { force: true, recursive: true });
  await mkdir(DIST_DIR, { recursive: true });
  await copyStatic();
  for (const target of BUNDLE_TARGETS) {
    await ensureDir(resolve(ROOT, target.out));
    await build(esbuildConfig(target.in, target.out));
  }
  console.log("Built extension to dist/");
}

async function buildWatch() {
  await rm(DIST_DIR, { force: true, recursive: true });
  await mkdir(DIST_DIR, { recursive: true });
  await copyStatic();

  const contexts = [];
  for (const target of BUNDLE_TARGETS) {
    await ensureDir(resolve(ROOT, target.out));
    const ctx = await context(esbuildConfig(target.in, target.out));
    await ctx.watch();
    contexts.push(ctx);
  }

  console.log("Watching files. Static files are copied only at startup.");

  process.on("SIGINT", async () => {
    for (const ctx of contexts) {
      await ctx.dispose();
    }
    process.exit(0);
  });
}

if (WATCH) {
  await buildWatch();
} else {
  await buildOnce();
}
