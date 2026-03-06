import assert from "node:assert/strict";
import test from "node:test";

import { JSDOM } from "jsdom";

import { DEFAULT_SETTINGS } from "../../src/core/types.ts";
import { initOptions } from "../../src/ui/options-controller.ts";

function createOptionsDom() {
  return new JSDOM(
    `<!doctype html><html><body>
      <input id="fontSize" />
      <input id="lineHeight" />
      <input id="maxWidth" />
      <input id="paragraphSpacing" />
      <input id="autoApplyDefault" type="checkbox" />
      <input id="debugMode" type="checkbox" />
      <input id="useSyncStorage" type="checkbox" />
      <div id="siteOverrides"></div>
      <button id="reset"></button>
      <span id="status"></span>
    </body></html>`
  );
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test("options controller loads settings, renders site cards, and autosaves changes", async () => {
  const dom = createOptionsDom();
  const saved = [];

  const controller = await initOptions({
    doc: dom.window.document,
    win: dom.window,
    applyI18nFn: () => {},
    tFn: (key, substitutions) =>
      key === "options_site_card_title"
        ? `${substitutions[0]} (${substitutions[1]})`
        : key,
    getRulePacksFn: () => [
      {
        metadata: {
          name: "Yomiuri conservative cleanup",
          primaryHostname: "yomiuri.co.jp"
        }
      }
    ],
    getSettingsFn: async () => ({
      ...DEFAULT_SETTINGS,
      global: {
        ...DEFAULT_SETTINGS.global,
        fontSizePx: 22
      },
      sites: {
        "yomiuri.co.jp": {
          enabled: false,
          autoApply: false,
          customHideSelectors: [".sidebar"],
          excludePatterns: ["*://www.yomiuri.co.jp/stream/*"]
        }
      }
    }),
    saveSettingsFn: async (settings) => {
      saved.push(settings);
      return settings;
    },
    sanitizeSettingsFn: (settings) => settings,
    inputDelayMs: 0,
    textAreaDelayMs: 0,
    changeDelayMs: 0
  });

  const { document } = dom.window;
  assert.equal(document.getElementById("fontSize").value, "22");
  assert.equal(document.querySelectorAll(".site-card").length, 1);
  assert.equal(
    document.querySelector(".site-card h3").textContent,
    "Yomiuri conservative cleanup (yomiuri.co.jp)"
  );

  document.getElementById("fontSize").value = "24";
  document.getElementById("fontSize").dispatchEvent(
    new dom.window.Event("input", { bubbles: true })
  );
  await flush();

  assert.equal(saved.at(-1).global.fontSizePx, 24);

  const siteEnabled = document.querySelector("[data-field='enabled']");
  siteEnabled.checked = true;
  siteEnabled.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await flush();

  assert.equal(saved.at(-1).sites["yomiuri.co.jp"].enabled, true);

  const collected = controller.collectSettings();
  assert.equal(collected.global.fontSizePx, 24);
  assert.equal(collected.sites["yomiuri.co.jp"].enabled, true);
});

test("options controller reset restores defaults", async () => {
  const dom = createOptionsDom();
  const saved = [];

  await initOptions({
    doc: dom.window.document,
    win: dom.window,
    applyI18nFn: () => {},
    tFn: (key) => key,
    getRulePacksFn: () => [],
    getSettingsFn: async () => DEFAULT_SETTINGS,
    saveSettingsFn: async (settings) => {
      saved.push(settings);
      return settings;
    },
    sanitizeSettingsFn: (settings) => settings,
    inputDelayMs: 0,
    textAreaDelayMs: 0,
    changeDelayMs: 0
  });

  dom.window.document.getElementById("reset").click();
  await flush();

  assert.deepEqual(saved.at(-1), DEFAULT_SETTINGS);
});
