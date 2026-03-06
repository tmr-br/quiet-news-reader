import assert from "node:assert/strict";
import test from "node:test";

import { JSDOM } from "jsdom";

import {
  buildPreloadCss,
  PRELOAD_CLASS,
  PRELOAD_STYLE_ID,
  PreloadPipeline
} from "../../src/core/preload.ts";
import { DEFAULT_SETTINGS } from "../../src/core/types.ts";

function createRulePack() {
  return {
    metadata: {
      id: "example-pack",
      name: "Example pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/article/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".sidebar"]
    },
    css: `
html.qnr-clean-mode .page {
  max-width: var(--qnr-max-width) !important;
}
`.trim(),
    detection: {
      findArticleRoot: () => null
    },
    debugSelectors: []
  };
}

test("buildPreloadCss scopes early layout and hide rules to the preload class", () => {
  const css = buildPreloadCss(
    createRulePack(),
    {
      enabled: true,
      autoApply: true,
      customHideSelectors: [".custom-side"],
      excludePatterns: []
    },
    DEFAULT_SETTINGS.global
  );

  assert.match(css, /html\.qnr-clean-preload \.sidebar/);
  assert.match(css, /html\.qnr-clean-preload \.custom-side/);
  assert.match(css, /html\.qnr-clean-preload \.page/);
  assert.doesNotMatch(css, /html\.qnr-clean-mode \.page/);
  assert.match(css, /--qnr-max-width: 860px;/);
});

test("PreloadPipeline injects and clears the early style tag", () => {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body><main class='page'></main></body></html>"
  );
  const pipeline = new PreloadPipeline(dom.window.document);

  pipeline.apply(
    createRulePack(),
    {
      enabled: true,
      autoApply: true,
      customHideSelectors: [".custom-side"],
      excludePatterns: []
    },
    DEFAULT_SETTINGS.global
  );

  const style = dom.window.document.getElementById(PRELOAD_STYLE_ID);
  assert.ok(style);
  assert.equal(dom.window.document.documentElement.classList.contains(PRELOAD_CLASS), true);
  assert.match(style.textContent, /html\.qnr-clean-preload \.sidebar/);

  pipeline.clear();

  assert.equal(dom.window.document.getElementById(PRELOAD_STYLE_ID), null);
  assert.equal(dom.window.document.documentElement.classList.contains(PRELOAD_CLASS), false);
});
