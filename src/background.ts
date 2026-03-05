import { sendMessageToTab, MESSAGE_TYPES, type BackgroundMessage, type ContentStatus, type TabContextResponse } from "./core/messaging";
import { getSettings } from "./core/storage";
import { matchRulePack, resolveSiteKey } from "./rules/registry";
import { toEffectiveSiteSettings } from "./core/types";

async function ensureContentScript(tabId: number): Promise<boolean> {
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

async function sendMessageToTabWithRecovery<T>(
  tabId: number,
  message:
    | { type: typeof MESSAGE_TYPES.CONTENT_TOGGLE }
    | { type: typeof MESSAGE_TYPES.CONTENT_GET_STATUS }
): Promise<T | null> {
  const firstTry = await sendMessageToTab<T>(tabId, message);
  if (firstTry) {
    return firstTry;
  }

  const injected = await ensureContentScript(tabId);
  if (!injected) {
    return null;
  }

  return sendMessageToTab<T>(tabId, message);
}

async function toggleTab(tabId: number): Promise<ContentStatus | null> {
  return sendMessageToTabWithRecovery<ContentStatus>(tabId, {
    type: MESSAGE_TYPES.CONTENT_TOGGLE
  });
}

async function getTabContext(tabId: number, url: string): Promise<TabContextResponse> {
  const settings = await getSettings();
  const pack = matchRulePack(url);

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
  const siteKey = resolveSiteKey(hostname);
  const siteSettings = toEffectiveSiteSettings(settings, siteKey);
  const status = await sendMessageToTabWithRecovery<ContentStatus>(tabId, {
    type: MESSAGE_TYPES.CONTENT_GET_STATUS
  });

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
