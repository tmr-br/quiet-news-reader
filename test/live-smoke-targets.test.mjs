import assert from "node:assert/strict";
import test from "node:test";

import { LIVE_SMOKE_TARGETS } from "../scripts/live-smoke-targets.mjs";
import { matchRulePack } from "../src/rules/registry.ts";

test("live smoke targets are unique and map to supported rule packs", () => {
  const seenSites = new Set();

  for (const target of LIVE_SMOKE_TARGETS) {
    assert.equal(typeof target.site, "string");
    assert.equal(seenSites.has(target.site), false, `duplicate site key: ${target.site}`);
    seenSites.add(target.site);

    assert.ok(matchRulePack(target.url), `expected a supported URL for ${target.site}`);
    assert.ok(Array.isArray(target.articleSelectors) && target.articleSelectors.length > 0);
    assert.ok(Array.isArray(target.hiddenSelectors) && target.hiddenSelectors.length > 0);
  }
});
