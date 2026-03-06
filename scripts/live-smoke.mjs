import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import process from "node:process";

import { chromium } from "playwright";

import { LIVE_SMOKE_TARGETS } from "./live-smoke-targets.mjs";

const DEFAULT_ARTIFACTS_DIR = resolve(process.cwd(), "test-results/live-smoke");
const DEFAULT_TIMEOUT_MS = 20_000;
const APPLY_POLL_MS = 500;

function parseArgs(argv) {
  const options = {
    site: null,
    list: false,
    artifactsDir: DEFAULT_ARTIFACTS_DIR,
    timeoutMs: DEFAULT_TIMEOUT_MS
  };

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    }

    if (arg === "--list") {
      options.list = true;
      continue;
    }

    if (arg.startsWith("--site=")) {
      options.site = arg.slice("--site=".length);
      continue;
    }

    if (arg.startsWith("--artifacts-dir=")) {
      options.artifactsDir = resolve(process.cwd(), arg.slice("--artifacts-dir=".length));
      continue;
    }

    if (arg.startsWith("--timeout-ms=")) {
      options.timeoutMs = Number(arg.slice("--timeout-ms=".length));
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error(`Invalid --timeout-ms value: ${options.timeoutMs}`);
  }

  return options;
}

function formatList(targets) {
  return targets.map((target) => `${target.site}\t${target.url}`).join("\n");
}

function selectTargets(site) {
  if (!site) {
    return LIVE_SMOKE_TARGETS;
  }
  return LIVE_SMOKE_TARGETS.filter((target) => target.site === site);
}

async function ensureDir(path) {
  await mkdir(path, { recursive: true });
}

async function ensureExtensionLoaded(context) {
  const existingWorker = context.serviceWorkers()[0];
  if (existingWorker) {
    return existingWorker;
  }
  return context.waitForEvent("serviceworker", { timeout: 15_000 });
}

async function collectState(page, target, responseStatus) {
  return page.evaluate(
    ({ articleSelectors, hiddenSelectors, responseStatus: currentResponseStatus }) => {
      const articleRoot = document.querySelector("[data-qnr-clean-article='1']");
      const matchedArticleSelector = articleRoot
        ? articleSelectors.find((selector) => articleRoot.matches(selector)) ?? null
        : null;

      const hiddenMatches = hiddenSelectors.map((selector) => {
        const nodes = [...document.querySelectorAll(selector)];
        const hiddenCount = nodes.filter((node) => {
          const el = node;
          return el.hidden || getComputedStyle(el).display === "none";
        }).length;

        return {
          selector,
          count: nodes.length,
          hiddenCount
        };
      });

      const anyMatchedHiddenSelector = hiddenMatches.some((entry) => entry.count > 0);
      const allMatchedHiddenSelectorsHidden = hiddenMatches.every(
        (entry) => entry.count === 0 || entry.hiddenCount === entry.count
      );

      return {
        finalUrl: location.href,
        responseStatus: currentResponseStatus,
        applied: document.documentElement.classList.contains("qnr-clean-mode"),
        articleMarked: Boolean(articleRoot),
        matchedArticleSelector,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        hiddenMatches,
        anyMatchedHiddenSelector,
        allMatchedHiddenSelectorsHidden
      };
    },
    {
      articleSelectors: target.articleSelectors,
      hiddenSelectors: target.hiddenSelectors,
      responseStatus
    }
  );
}

function isPassingState(state) {
  return (
    typeof state.responseStatus === "number" &&
    state.responseStatus < 400 &&
    state.applied &&
    state.articleMarked &&
    Boolean(state.matchedArticleSelector) &&
    state.anyMatchedHiddenSelector &&
    state.allMatchedHiddenSelectorsHidden &&
    !state.horizontalOverflow
  );
}

async function waitForExpectedState(page, target, responseStatus, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastState = await collectState(page, target, responseStatus);

  while (!isPassingState(lastState) && Date.now() < deadline) {
    await page.waitForTimeout(APPLY_POLL_MS);
    lastState = await collectState(page, target, responseStatus);
  }

  return lastState;
}

function toMarkdown(results) {
  const lines = [
    "# Live Smoke Summary",
    "",
    "| Site | Result | HTTP | Applied | Article | Hidden clutter | Overflow | URL |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |"
  ];

  for (const result of results) {
    lines.push(
      `| ${result.site} | ${result.ok ? "PASS" : "FAIL"} | ${result.responseStatus ?? "n/a"} | ${result.state.applied ? "yes" : "no"} | ${result.state.matchedArticleSelector ?? "no"} | ${result.state.anyMatchedHiddenSelector && result.state.allMatchedHiddenSelectorsHidden ? "yes" : "no"} | ${result.state.horizontalOverflow ? "yes" : "no"} | ${result.finalUrl} |`
    );
  }

  return `${lines.join("\n")}\n`;
}

async function writeArtifacts(artifactsDir, site, page, result) {
  const siteDir = resolve(artifactsDir, site);
  await ensureDir(siteDir);

  await Promise.all([
    page.screenshot({
      path: resolve(siteDir, "page.png"),
      fullPage: true
    }),
    writeFile(resolve(siteDir, "page.html"), await page.content(), "utf8"),
    writeFile(resolve(siteDir, "result.json"), JSON.stringify(result, null, 2), "utf8")
  ]);

  return siteDir;
}

async function runTarget(context, target, artifactsDir, timeoutMs) {
  const page = await context.newPage();
  const tracePath = resolve(artifactsDir, target.site, "trace.zip");
  await ensureDir(dirname(tracePath));
  await context.tracing.start({
    screenshots: true,
    snapshots: true
  });

  try {
    const response = await page.goto(target.url, {
      waitUntil: "domcontentloaded",
      timeout: 30_000
    });

    const responseStatus = response?.status() ?? null;
    const state = await waitForExpectedState(page, target, responseStatus, timeoutMs);
    const ok = isPassingState(state);

    const result = {
      site: target.site,
      targetUrl: target.url,
      finalUrl: state.finalUrl,
      responseStatus,
      ok,
      state
    };

    await writeArtifacts(artifactsDir, target.site, page, result);
    await context.tracing.stop({ path: tracePath });
    await page.close();

    return result;
  } catch (error) {
    const result = {
      site: target.site,
      targetUrl: target.url,
      finalUrl: page.url(),
      responseStatus: null,
      ok: false,
      state: {
        applied: false,
        articleMarked: false,
        matchedArticleSelector: null,
        horizontalOverflow: false,
        hiddenMatches: [],
        anyMatchedHiddenSelector: false,
        allMatchedHiddenSelectorsHidden: false
      },
      error: error instanceof Error ? error.message : String(error)
    };

    await writeArtifacts(artifactsDir, target.site, page, result);
    await context.tracing.stop({ path: tracePath });
    await page.close();

    return result;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const targets = selectTargets(options.site);
  if (targets.length === 0) {
    throw new Error(`No live smoke target matched site "${options.site}"`);
  }

  if (options.list) {
    console.log(formatList(targets));
    return;
  }

  const distDir = resolve(process.cwd(), "dist");
  const artifactsDir = options.artifactsDir;
  await ensureDir(artifactsDir);

  const userDataDir = await mkdtemp(resolve(tmpdir(), "qnr-live-smoke-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`
    ]
  });

  try {
    const serviceWorker = await ensureExtensionLoaded(context);
    console.log(`Loaded extension service worker: ${serviceWorker.url()}`);

    const results = [];
    for (const target of targets) {
      console.log(`Running live smoke for ${target.site}: ${target.url}`);
      const result = await runTarget(context, target, artifactsDir, options.timeoutMs);
      results.push(result);
      console.log(
        `${result.ok ? "PASS" : "FAIL"} ${target.site} status=${result.responseStatus ?? "n/a"} final=${result.finalUrl}`
      );
    }

    await writeFile(resolve(artifactsDir, "results.json"), JSON.stringify(results, null, 2), "utf8");
    await writeFile(resolve(artifactsDir, "summary.md"), toMarkdown(results), "utf8");

    if (results.some((result) => !result.ok)) {
      process.exitCode = 1;
    }
  } finally {
    await context.close();
  }
}

await main();
