import { build } from "esbuild";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readdir, rm } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = process.cwd();
const TEST_DIR = resolve(ROOT, "test");
const TMP_BUILD_DIR = resolve(ROOT, ".tmp-tests");

async function collectTestEntries(dir) {
  const entries = [];
  const items = await readdir(dir, { withFileTypes: true });

  for (const item of items) {
    const path = resolve(dir, item.name);
    if (item.isDirectory()) {
      entries.push(...(await collectTestEntries(path)));
      continue;
    }

    if (item.isFile() && item.name.endsWith(".test.mjs")) {
      entries.push(path);
    }
  }

  return entries.sort();
}

async function bundleTests(entries, outDir) {
  const bundledEntries = [];

  for (const entry of entries) {
    const relativePath = relative(TEST_DIR, entry);
    const outfile = resolve(
      outDir,
      relativePath.replace(/\.test\.mjs$/, ".test.cjs")
    );
    await mkdir(dirname(outfile), { recursive: true });
    await build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      format: "cjs",
      packages: "external",
      platform: "node",
      target: ["node22"],
      legalComments: "none",
      sourcemap: false
    });
    bundledEntries.push(outfile);
  }

  return bundledEntries;
}

async function runNodeTests(entries) {
  await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, ["--test", ...entries], {
      cwd: ROOT,
      stdio: "inherit"
    });

    child.on("error", rejectPromise);
    child.on("exit", (code) => {
      if (code === 0) {
        resolvePromise();
        return;
      }
      rejectPromise(new Error(`node --test exited with code ${code ?? 1}`));
    });
  });
}

let outDir;

try {
  const entries = await collectTestEntries(TEST_DIR);
  if (entries.length === 0) {
    throw new Error("No test files found under test/");
  }

  await mkdir(TMP_BUILD_DIR, { recursive: true });
  outDir = await mkdtemp(join(TMP_BUILD_DIR, "qnr-tests-"));
  const bundledEntries = await bundleTests(entries, outDir);
  await runNodeTests(bundledEntries);
} finally {
  if (outDir) {
    await rm(outDir, { recursive: true, force: true });
  }
}
