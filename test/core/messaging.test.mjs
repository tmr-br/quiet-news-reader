import assert from "node:assert/strict";
import test from "node:test";

import { isObject, sendMessageToTab, MESSAGE_TYPES } from "../../src/core/messaging.ts";

test("isObject only returns true for non-null objects", () => {
  assert.equal(isObject({}), true);
  assert.equal(isObject([]), true);
  assert.equal(isObject(null), false);
  assert.equal(isObject("x"), false);
  assert.equal(isObject(1), false);
});

test("sendMessageToTab returns the tab response on success", async () => {
  globalThis.chrome = {
    tabs: {
      async sendMessage(tabId, message) {
        assert.equal(tabId, 42);
        assert.deepEqual(message, { type: MESSAGE_TYPES.CONTENT_GET_STATUS });
        return { ok: true };
      }
    }
  };

  const response = await sendMessageToTab(42, {
    type: MESSAGE_TYPES.CONTENT_GET_STATUS
  });

  assert.deepEqual(response, { ok: true });
});

test("sendMessageToTab returns null when chrome.tabs.sendMessage throws", async () => {
  globalThis.chrome = {
    tabs: {
      async sendMessage() {
        throw new Error("unreachable");
      }
    }
  };

  const response = await sendMessageToTab(42, {
    type: MESSAGE_TYPES.CONTENT_TOGGLE
  });

  assert.equal(response, null);
});
