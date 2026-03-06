import assert from "node:assert/strict";
import test from "node:test";

import enMessages from "../../_locales/en/messages.json";
import jaMessages from "../../_locales/ja/messages.json";

test("locale message keys stay aligned between English and Japanese", () => {
  const enKeys = Object.keys(enMessages).sort();
  const jaKeys = Object.keys(jaMessages).sort();

  assert.deepEqual(jaKeys, enKeys);
});
