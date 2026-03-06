import assert from "node:assert/strict";
import test from "node:test";

import { JSDOM } from "jsdom";

import { MESSAGE_TYPES } from "../../src/core/messaging.ts";
import { initPopup } from "../../src/ui/popup-controller.ts";

function createPopupDom() {
  return new JSDOM(
    `<!doctype html><html><body>
      <p id="siteLabel"></p>
      <p id="status" class=""></p>
      <input id="toggleClean" type="checkbox" />
      <input id="enableSite" type="checkbox" />
      <input id="autoApply" type="checkbox" />
      <button id="openOptions"></button>
      <button id="reportBroken"></button>
    </body></html>`
  );
}

function createTranslations() {
  return {
    popup_site_label_unsupported_tab: "Unsupported tab",
    popup_status_no_valid_page: "No valid page",
    popup_status_unsupported_site: "Unsupported site",
    popup_status_rule_pack: "rule",
    popup_rule_pack_none: "none",
    common_on: "ON",
    common_off: "OFF",
    common_enabled: "Enabled",
    common_disabled: "Disabled",
    popup_status_reload_required: "Reload required",
    popup_status_toggle_failed: "Toggle failed",
    popup_status_clean_mode: "Clean mode changed",
    popup_status_site_enabled: "Site enabled changed",
    popup_status_auto_apply: "Auto apply changed",
    popup_status_report_logged: "Report logged"
  };
}

test("popup controller loads supported tab context and handles control actions", async () => {
  const dom = createPopupDom();
  const messages = [];
  const reevaluateMessages = [];
  let openedOptions = 0;
  const updates = [];
  const translations = createTranslations();

  const chromeStub = {
    tabs: {
      async query() {
        return [
          {
            id: 11,
            url: "https://www.yomiuri.co.jp/world/20260306-GYT1T00112/"
          }
        ];
      },
      async sendMessage(tabId, message) {
        reevaluateMessages.push([tabId, message]);
        return { ok: true };
      }
    },
    runtime: {
      async sendMessage(message) {
        messages.push(message);
        if (message.type === MESSAGE_TYPES.BACKGROUND_GET_TAB_CONTEXT) {
          return {
            supported: true,
            hostname: "www.yomiuri.co.jp",
            siteKey: "yomiuri.co.jp",
            applied: true,
            siteEnabled: true,
            autoApply: false,
            rulePackName: "Yomiuri conservative cleanup"
          };
        }
        if (message.type === MESSAGE_TYPES.BACKGROUND_TOGGLE_TAB) {
          return {
            supported: true,
            applied: false,
            rulePackId: "yomiuri-default",
            lastUrl: "",
            hiddenCount: 10
          };
        }
        return { ok: true };
      },
      async openOptionsPage() {
        openedOptions += 1;
      }
    }
  };

  await initPopup({
    chromeApi: chromeStub,
    doc: dom.window.document,
    urlCtor: dom.window.URL,
    applyI18nFn: () => {},
    updateSiteSettingsFn: async (siteKey, patch) => {
      updates.push([siteKey, patch]);
      return {};
    },
    tFn: (key) => translations[key] ?? key
  });

  const { document } = dom.window;
  assert.equal(document.getElementById("siteLabel").textContent, "www.yomiuri.co.jp");
  assert.equal(document.getElementById("toggleClean").checked, true);
  assert.equal(document.getElementById("enableSite").checked, true);
  assert.equal(document.getElementById("autoApply").checked, false);

  document.getElementById("toggleClean").dispatchEvent(new dom.window.Event("change"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(document.getElementById("toggleClean").checked, false);

  document.getElementById("enableSite").checked = false;
  document.getElementById("enableSite").dispatchEvent(new dom.window.Event("change"));
  await new Promise((resolve) => setTimeout(resolve, 0));

  document.getElementById("autoApply").checked = true;
  document.getElementById("autoApply").dispatchEvent(new dom.window.Event("change"));
  await new Promise((resolve) => setTimeout(resolve, 0));

  document.getElementById("openOptions").click();
  await new Promise((resolve) => setTimeout(resolve, 0));

  document.getElementById("reportBroken").click();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.deepEqual(updates, [
    ["yomiuri.co.jp", { enabled: false }],
    ["yomiuri.co.jp", { autoApply: true }]
  ]);
  assert.deepEqual(reevaluateMessages, [
    [11, { type: MESSAGE_TYPES.CONTENT_REEVALUATE }],
    [11, { type: MESSAGE_TYPES.CONTENT_REEVALUATE }]
  ]);
  assert.equal(openedOptions, 1);
  assert.ok(
    messages.some((message) => message.type === MESSAGE_TYPES.REPORT_BROKEN_LAYOUT)
  );
});

test("popup controller disables controls on unsupported tabs", async () => {
  const dom = createPopupDom();

  await initPopup({
    chromeApi: {
      tabs: {
        async query() {
          return [];
        }
      },
      runtime: {
        async sendMessage() {
          return null;
        },
        async openOptionsPage() {}
      }
    },
    doc: dom.window.document,
    urlCtor: dom.window.URL,
    applyI18nFn: () => {},
    updateSiteSettingsFn: async () => ({}),
    tFn: (key) =>
      ({
        popup_site_label_unsupported_tab: "Unsupported tab",
        popup_status_no_valid_page: "No valid page"
      })[key] ?? key
  });

  const { document } = dom.window;
  assert.equal(document.getElementById("siteLabel").textContent, "Unsupported tab");
  assert.equal(document.getElementById("toggleClean").disabled, true);
  assert.equal(document.getElementById("enableSite").disabled, true);
  assert.equal(document.getElementById("autoApply").disabled, true);
});
