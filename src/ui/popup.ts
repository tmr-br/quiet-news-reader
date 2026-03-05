import { MESSAGE_TYPES, type ContentStatus, type TabContextResponse } from "../core/messaging";
import { updateSiteSettings } from "../core/storage";
import { applyI18n, t } from "./i18n";

interface ActiveTabContext {
  tabId: number;
  url: string;
  hostname: string;
  siteKey: string;
}

const siteLabel = document.getElementById("siteLabel") as HTMLParagraphElement;
const statusLabel = document.getElementById("status") as HTMLParagraphElement;
const toggleClean = document.getElementById("toggleClean") as HTMLInputElement;
const enableSite = document.getElementById("enableSite") as HTMLInputElement;
const autoApply = document.getElementById("autoApply") as HTMLInputElement;
const openOptions = document.getElementById("openOptions") as HTMLButtonElement;
const reportBroken = document.getElementById("reportBroken") as HTMLButtonElement;

let tabContext: ActiveTabContext | null = null;
let supported = false;

applyI18n();

function setStatus(message: string, tone: "warn" | "ok" = "ok") {
  statusLabel.textContent = message;
  statusLabel.classList.remove("warn", "ok");
  statusLabel.classList.add(tone);
}

function setControlsEnabled(enabled: boolean): void {
  toggleClean.disabled = !enabled;
  enableSite.disabled = !enabled;
  autoApply.disabled = !enabled;
  reportBroken.disabled = !enabled;
}

async function getActiveTabContext(): Promise<ActiveTabContext | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || typeof tab.id !== "number" || !tab.url) {
    return null;
  }

  try {
    const parsed = new URL(tab.url);
    return {
      tabId: tab.id,
      url: tab.url,
      hostname: parsed.hostname,
      siteKey: parsed.hostname
    };
  } catch {
    return null;
  }
}

async function fetchTabContext(context: ActiveTabContext): Promise<TabContextResponse> {
  const response = (await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.BACKGROUND_GET_TAB_CONTEXT,
    tabId: context.tabId,
    url: context.url
  })) as TabContextResponse | null;

  if (!response) {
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

  return response;
}

async function refreshUi(): Promise<void> {
  const context = await getActiveTabContext();
  if (!context) {
    siteLabel.textContent = t("popup_site_label_unsupported_tab");
    setControlsEnabled(false);
    setStatus(t("popup_status_no_valid_page"), "warn");
    return;
  }

  tabContext = context;
  siteLabel.textContent = context.hostname;

  const response = await fetchTabContext(context);
  supported = response.supported;

  if (!supported) {
    setControlsEnabled(false);
    setStatus(t("popup_status_unsupported_site"), "warn");
    return;
  }

  setControlsEnabled(true);
  tabContext.siteKey = response.siteKey ?? context.hostname;
  toggleClean.checked = response.applied;
  enableSite.checked = response.siteEnabled;
  autoApply.checked = response.autoApply;

  setStatus(t("popup_status_rule_pack", [
    response.rulePackName ?? t("popup_rule_pack_none"),
    response.applied ? t("common_on") : t("common_off")
  ]), "ok");
}

async function notifyContentReevaluate(): Promise<void> {
  if (!tabContext) {
    return;
  }
  try {
    await chrome.tabs.sendMessage(tabContext.tabId, {
      type: MESSAGE_TYPES.CONTENT_REEVALUATE
    });
  } catch {
    setStatus(t("popup_status_reload_required"), "warn");
  }
}

toggleClean.addEventListener("change", async () => {
  if (!tabContext || !supported) {
    return;
  }

  const response = (await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.BACKGROUND_TOGGLE_TAB,
    tabId: tabContext.tabId
  })) as ContentStatus | null;

  if (!response) {
    setStatus(t("popup_status_toggle_failed"), "warn");
    return;
  }

  toggleClean.checked = response.applied;
  setStatus(t("popup_status_clean_mode", [
    response.applied ? t("common_on") : t("common_off")
  ]));
});

enableSite.addEventListener("change", async () => {
  if (!tabContext || !supported) {
    return;
  }

  await updateSiteSettings(tabContext.siteKey, {
    enabled: enableSite.checked
  });

  await notifyContentReevaluate();
  setStatus(t("popup_status_site_enabled", [
    enableSite.checked ? t("common_enabled") : t("common_disabled")
  ]));
});

autoApply.addEventListener("change", async () => {
  if (!tabContext || !supported) {
    return;
  }

  await updateSiteSettings(tabContext.siteKey, {
    autoApply: autoApply.checked
  });

  await notifyContentReevaluate();
  setStatus(t("popup_status_auto_apply", [
    autoApply.checked ? t("common_on") : t("common_off")
  ]));
});

openOptions.addEventListener("click", async () => {
  await chrome.runtime.openOptionsPage();
});

reportBroken.addEventListener("click", async () => {
  if (!tabContext) {
    return;
  }
  await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.REPORT_BROKEN_LAYOUT,
    tabId: tabContext.tabId,
    url: tabContext.url,
    hostname: tabContext.hostname
  });
  setStatus(t("popup_status_report_logged"), "ok");
});

void refreshUi();
