import { sendMessageToTab, MESSAGE_TYPES, type BackgroundMessage, type ContentStatus, type TabContextResponse } from "./core/messaging";
import { getSettings } from "./core/storage";
import { matchRulePack, resolveSiteKey } from "./rules/registry";
import { toEffectiveSiteSettings } from "./core/types";

interface BackgroundDeps {
  ensureContentScriptFn?: typeof ensureContentScript;
  getSettingsFn?: typeof getSettings;
  matchRulePackFn?: typeof matchRulePack;
  resolveSiteKeyFn?: typeof resolveSiteKey;
  sendMessageToTabFn?: typeof sendMessageToTab;
  toEffectiveSiteSettingsFn?: typeof toEffectiveSiteSettings;
}

export async function ensureContentScript(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
      world: "ISOLATED"
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendMessageToTabWithRecovery<T>(
  tabId: number,
  message:
    | { type: typeof MESSAGE_TYPES.CONTENT_TOGGLE }
    | { type: typeof MESSAGE_TYPES.CONTENT_GET_STATUS },
  deps: BackgroundDeps = {}
): Promise<T | null> {
  const sendMessageToTabFn = deps.sendMessageToTabFn ?? sendMessageToTab;
  const ensureContentScriptFn = deps.ensureContentScriptFn ?? ensureContentScript;

  const firstTry = await sendMessageToTabFn<T>(tabId, message);
  if (firstTry) {
    return firstTry;
  }

  const injected = await ensureContentScriptFn(tabId);
  if (!injected) {
    return null;
  }

  return sendMessageToTabFn<T>(tabId, message);
}

export async function toggleTab(
  tabId: number,
  deps: BackgroundDeps = {}
): Promise<ContentStatus | null> {
  return sendMessageToTabWithRecovery<ContentStatus>(tabId, {
    type: MESSAGE_TYPES.CONTENT_TOGGLE
  }, deps);
}

export async function getTabContext(
  tabId: number,
  url: string,
  deps: BackgroundDeps = {}
): Promise<TabContextResponse> {
  const getSettingsFn = deps.getSettingsFn ?? getSettings;
  const matchRulePackFn = deps.matchRulePackFn ?? matchRulePack;
  const resolveSiteKeyFn = deps.resolveSiteKeyFn ?? resolveSiteKey;
  const toEffectiveSiteSettingsFn =
    deps.toEffectiveSiteSettingsFn ?? toEffectiveSiteSettings;

  const settings = await getSettingsFn();
  const pack = matchRulePackFn(url);

  if (!pack) {
    return {
      supported: false,
      hostname: null,
      siteKey: null,
      applied: false,
      siteEnabled: false,
      autoApply: false,
      rulePackName: null
    };
  }

  const hostname = new URL(url).hostname;
  const siteKey = resolveSiteKeyFn(hostname);
  const siteSettings = toEffectiveSiteSettingsFn(settings, siteKey);
  const status = await sendMessageToTabWithRecovery<ContentStatus>(tabId, {
    type: MESSAGE_TYPES.CONTENT_GET_STATUS
  }, deps);

  return {
    supported: true,
    hostname,
    siteKey,
    applied: status?.applied ?? false,
    siteEnabled: siteSettings.enabled,
    autoApply: siteSettings.autoApply,
    rulePackName: pack.metadata.name
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  await getSettings();
});

chrome.action.onClicked.addListener((tab) => {
  if (typeof tab.id !== "number") {
    return;
  }
  void toggleTab(tab.id);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-clean-mode") {
    return;
  }

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = tabs[0];
  if (!activeTab || typeof activeTab.id !== "number") {
    return;
  }

  await toggleTab(activeTab.id);
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const typed = message as BackgroundMessage;

  if (!typed || typeof typed !== "object" || !("type" in typed)) {
    return false;
  }

  if (typed.type === MESSAGE_TYPES.BACKGROUND_TOGGLE_TAB) {
    void (async () => {
      const response = await toggleTab(typed.tabId);
      sendResponse(response);
    })();
    return true;
  }

  if (typed.type === MESSAGE_TYPES.BACKGROUND_GET_TAB_CONTEXT) {
    void (async () => {
      const response = await getTabContext(typed.tabId, typed.url);
      sendResponse(response);
    })();
    return true;
  }

  if (typed.type === MESSAGE_TYPES.REPORT_BROKEN_LAYOUT) {
    console.warn("[QNR] Broken layout report", {
      tabId: typed.tabId,
      hostname: typed.hostname,
      url: typed.url,
      at: new Date().toISOString()
    });
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
