import { MESSAGE_TYPES, type ContentStatus, type TabContextResponse } from "../core/messaging";
import { updateSiteSettings } from "../core/storage";
import { applyI18n, t } from "./i18n";

interface ActiveTabContext {
  tabId: number;
  url: string;
  hostname: string;
  siteKey: string;
}

export interface PopupDeps {
  chromeApi?: typeof chrome;
  doc?: Document;
  applyI18nFn?: typeof applyI18n;
  tFn?: typeof t;
  updateSiteSettingsFn?: typeof updateSiteSettings;
  urlCtor?: typeof URL;
}

export interface PopupController {
  refreshUi: () => Promise<void>;
  getTabContext: () => ActiveTabContext | null;
  isSupported: () => boolean;
}

export async function initPopup(deps: PopupDeps = {}): Promise<PopupController> {
  const chromeApi = deps.chromeApi ?? chrome;
  const doc = deps.doc ?? document;
  const applyI18nFn = deps.applyI18nFn ?? applyI18n;
  const tFn = deps.tFn ?? t;
  const updateSiteSettingsFn = deps.updateSiteSettingsFn ?? updateSiteSettings;
  const URLCtor = deps.urlCtor ?? URL;

  const siteLabel = doc.getElementById("siteLabel") as HTMLParagraphElement;
  const statusLabel = doc.getElementById("status") as HTMLParagraphElement;
  const toggleClean = doc.getElementById("toggleClean") as HTMLInputElement;
  const enableSite = doc.getElementById("enableSite") as HTMLInputElement;
  const autoApply = doc.getElementById("autoApply") as HTMLInputElement;
  const openOptions = doc.getElementById("openOptions") as HTMLButtonElement;
  const reportBroken = doc.getElementById("reportBroken") as HTMLButtonElement;

  let tabContext: ActiveTabContext | null = null;
  let supported = false;

  applyI18nFn(doc);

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
    const tabs = await chromeApi.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || typeof tab.id !== "number" || !tab.url) {
      return null;
    }

    try {
      const parsed = new URLCtor(tab.url);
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
    const response = (await chromeApi.runtime.sendMessage({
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
      siteLabel.textContent = tFn("popup_site_label_unsupported_tab");
      setControlsEnabled(false);
      setStatus(tFn("popup_status_no_valid_page"), "warn");
      return;
    }

    tabContext = context;
    siteLabel.textContent = context.hostname;

    const response = await fetchTabContext(context);
    supported = response.supported;

    if (!supported) {
      setControlsEnabled(false);
      setStatus(tFn("popup_status_unsupported_site"), "warn");
      return;
    }

    setControlsEnabled(true);
    tabContext.siteKey = response.siteKey ?? context.hostname;
    toggleClean.checked = response.applied;
    enableSite.checked = response.siteEnabled;
    autoApply.checked = response.autoApply;

    setStatus(
      tFn("popup_status_rule_pack", [
        response.rulePackName ?? tFn("popup_rule_pack_none"),
        response.applied ? tFn("common_on") : tFn("common_off")
      ]),
      "ok"
    );
  }

  async function notifyContentReevaluate(): Promise<void> {
    if (!tabContext) {
      return;
    }
    try {
      await chromeApi.tabs.sendMessage(tabContext.tabId, {
        type: MESSAGE_TYPES.CONTENT_REEVALUATE
      });
    } catch {
      setStatus(tFn("popup_status_reload_required"), "warn");
    }
  }

  toggleClean.addEventListener("change", async () => {
    if (!tabContext || !supported) {
      return;
    }

    const response = (await chromeApi.runtime.sendMessage({
      type: MESSAGE_TYPES.BACKGROUND_TOGGLE_TAB,
      tabId: tabContext.tabId
    })) as ContentStatus | null;

    if (!response) {
      setStatus(tFn("popup_status_toggle_failed"), "warn");
      return;
    }

    toggleClean.checked = response.applied;
    setStatus(
      tFn("popup_status_clean_mode", [response.applied ? tFn("common_on") : tFn("common_off")])
    );
  });

  enableSite.addEventListener("change", async () => {
    if (!tabContext || !supported) {
      return;
    }

    await updateSiteSettingsFn(tabContext.siteKey, {
      enabled: enableSite.checked
    });

    await notifyContentReevaluate();
    setStatus(
      tFn("popup_status_site_enabled", [
        enableSite.checked ? tFn("common_enabled") : tFn("common_disabled")
      ])
    );
  });

  autoApply.addEventListener("change", async () => {
    if (!tabContext || !supported) {
      return;
    }

    await updateSiteSettingsFn(tabContext.siteKey, {
      autoApply: autoApply.checked
    });

    await notifyContentReevaluate();
    setStatus(tFn("popup_status_auto_apply", [autoApply.checked ? tFn("common_on") : tFn("common_off")]));
  });

  openOptions.addEventListener("click", async () => {
    await chromeApi.runtime.openOptionsPage();
  });

  reportBroken.addEventListener("click", async () => {
    if (!tabContext) {
      return;
    }
    await chromeApi.runtime.sendMessage({
      type: MESSAGE_TYPES.REPORT_BROKEN_LAYOUT,
      tabId: tabContext.tabId,
      url: tabContext.url,
      hostname: tabContext.hostname
    });
    setStatus(tFn("popup_status_report_logged"), "ok");
  });

  await refreshUi();

  return {
    refreshUi,
    getTabContext: () => tabContext,
    isSupported: () => supported
  };
}
