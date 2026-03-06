import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_SETTINGS } from "../src/core/types.ts";
import { MESSAGE_TYPES } from "../src/core/messaging.ts";

function installChromeForBackground() {
  const runtimeListeners = [];
  const installedListeners = [];
  const actionListeners = [];
  const commandListeners = [];

  globalThis.chrome = {
    runtime: {
      onInstalled: {
        addListener(listener) {
          installedListeners.push(listener);
        }
      },
      onMessage: {
        addListener(listener) {
          runtimeListeners.push(listener);
        }
      }
    },
    action: {
      onClicked: {
        addListener(listener) {
          actionListeners.push(listener);
        }
      }
    },
    commands: {
      onCommand: {
        addListener(listener) {
          commandListeners.push(listener);
        }
      }
    },
    scripting: {
      async executeScript() {
        return undefined;
      }
    },
    tabs: {
      async query() {
        return [];
      },
      async sendMessage() {
        return null;
      }
    }
  };

  return { runtimeListeners, installedListeners, actionListeners, commandListeners };
}

installChromeForBackground();
let backgroundModulePromise = null;

function loadBackground() {
  backgroundModulePromise ??= import("../src/background.ts");
  return backgroundModulePromise;
}

test("ensureContentScript returns true on successful injection and false on failure", async () => {
  const background = await loadBackground();
  const originalScripting = chrome.scripting;

  chrome.scripting = {
    async executeScript(details) {
      assert.deepEqual(details, {
        target: { tabId: 7 },
        files: ["content.js"],
        world: "ISOLATED"
      });
      return undefined;
    }
  };
  assert.equal(await background.ensureContentScript(7), true);

  chrome.scripting = {
    async executeScript() {
      throw new Error("failed");
    }
  };
  assert.equal(await background.ensureContentScript(7), false);

  chrome.scripting = originalScripting;
});

test("sendMessageToTabWithRecovery avoids injection when first send succeeds", async () => {
  const background = await loadBackground();
  const calls = [];
  const response = await background.sendMessageToTabWithRecovery(1, {
    type: MESSAGE_TYPES.CONTENT_GET_STATUS
  }, {
    async sendMessageToTabFn(tabId, message) {
      calls.push(["send", tabId, message.type]);
      return { applied: true };
    },
    async ensureContentScriptFn() {
      calls.push(["inject"]);
      return true;
    }
  });

  assert.deepEqual(response, { applied: true });
  assert.deepEqual(calls, [["send", 1, MESSAGE_TYPES.CONTENT_GET_STATUS]]);
});

test("sendMessageToTabWithRecovery reinjects content script and retries once", async () => {
  const background = await loadBackground();
  let attempts = 0;
  const response = await background.sendMessageToTabWithRecovery(2, {
    type: MESSAGE_TYPES.CONTENT_TOGGLE
  }, {
    async sendMessageToTabFn() {
      attempts += 1;
      return attempts === 1 ? null : { applied: true };
    },
    async ensureContentScriptFn(tabId) {
      assert.equal(tabId, 2);
      return true;
    }
  });

  assert.deepEqual(response, { applied: true });
  assert.equal(attempts, 2);
});

test("toggleTab sends the correct background toggle message", async () => {
  const background = await loadBackground();
  const response = await background.toggleTab(9, {
    async sendMessageToTabFn(tabId, message) {
      assert.equal(tabId, 9);
      assert.equal(message.type, MESSAGE_TYPES.CONTENT_TOGGLE);
      return { applied: false, supported: true };
    }
  });

  assert.deepEqual(response, { applied: false, supported: true });
});

test("getTabContext returns unsupported for unmatched URLs", async () => {
  const background = await loadBackground();
  const response = await background.getTabContext(3, "https://example.com/", {
    async getSettingsFn() {
      return DEFAULT_SETTINGS;
    },
    matchRulePackFn() {
      return null;
    }
  });

  assert.deepEqual(response, {
    supported: false,
    hostname: null,
    siteKey: null,
    applied: false,
    siteEnabled: false,
    autoApply: false,
    rulePackName: null
  });
});

test("getTabContext returns site settings and status for supported URLs", async () => {
  const background = await loadBackground();
  const response = await background.getTabContext(
    5,
    "https://www.yomiuri.co.jp/world/20260306-GYT1T00112/",
    {
      async getSettingsFn() {
        return {
          ...DEFAULT_SETTINGS,
          sites: {
            "yomiuri.co.jp": {
              enabled: false,
              autoApply: false
            }
          }
        };
      },
      matchRulePackFn() {
        return {
          metadata: {
            name: "Yomiuri conservative cleanup"
          }
        };
      },
      resolveSiteKeyFn(hostname) {
        assert.equal(hostname, "www.yomiuri.co.jp");
        return "yomiuri.co.jp";
      },
      toEffectiveSiteSettingsFn(settings, siteKey) {
        assert.equal(siteKey, "yomiuri.co.jp");
        return {
          enabled: settings.sites[siteKey].enabled,
          autoApply: settings.sites[siteKey].autoApply,
          customHideSelectors: [],
          excludePatterns: []
        };
      },
      async sendMessageToTabFn(tabId, message) {
        assert.equal(tabId, 5);
        assert.equal(message.type, MESSAGE_TYPES.CONTENT_GET_STATUS);
        return {
          supported: true,
          applied: true,
          rulePackId: "yomiuri-default",
          lastUrl: "",
          hiddenCount: 12
        };
      }
    }
  );

  assert.deepEqual(response, {
    supported: true,
    hostname: "www.yomiuri.co.jp",
    siteKey: "yomiuri.co.jp",
    applied: true,
    siteEnabled: false,
    autoApply: false,
    rulePackName: "Yomiuri conservative cleanup"
  });
});
