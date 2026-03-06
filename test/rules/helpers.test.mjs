import assert from "node:assert/strict";
import test from "node:test";

import {
  COMMON_NEWS_DEBUG_SELECTORS,
  COMMON_NEWS_HIDE_SELECTORS,
  buildConservativeNewsCss,
  createRulePack,
  uniqueSelectors
} from "../../src/rules/helpers.ts";

test("uniqueSelectors keeps first occurrence order and drops falsy values", () => {
  assert.deepEqual(uniqueSelectors([".a", "", ".b"], [".b", ".c"]), [".a", ".b", ".c"]);
});

test("buildConservativeNewsCss emits wrapper, page, article, and extra blocks", () => {
  const css = buildConservativeNewsCss({
    wrapperSelectors: [".wrapper"],
    pageSelectors: [".page"],
    articleSelectors: [".article"],
    extraCss: "html.qnr-clean-mode .page { padding: 0 !important; }"
  });

  assert.match(css, /html\.qnr-clean-mode \.wrapper/);
  assert.match(css, /html\.qnr-clean-mode \.page/);
  assert.match(css, /max-width: var\(--qnr-max-width\) !important;/);
  assert.match(css, /padding: 0 !important;/);
  assert.match(css, /header\[role='banner'\]/);
});

test("createRulePack merges common selectors with site-specific selectors", () => {
  const pack = createRulePack({
    metadata: {
      id: "test-pack",
      name: "Test pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/articles/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".site-only"]
    },
    detection: {
      findArticleRoot: () => null
    },
    debugSelectors: [".debug-only"],
    css: "html.qnr-clean-mode .article { color: inherit !important; }"
  });

  assert.ok(pack.dom.hideSelectors.includes(".site-only"));
  assert.ok(pack.dom.hideSelectors.includes(COMMON_NEWS_HIDE_SELECTORS[0]));
  assert.ok(pack.debugSelectors.includes(".debug-only"));
  assert.ok(pack.debugSelectors.includes(COMMON_NEWS_DEBUG_SELECTORS[0]));
  assert.match(pack.css, /color: inherit/);
});
