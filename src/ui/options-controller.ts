import { DEFAULT_SETTINGS, type ExtensionSettings } from "../core/types";
import { getSettings, saveSettings, sanitizeSettings } from "../core/storage";
import { getRulePacks } from "../rules/registry";
import { applyI18n, t } from "./i18n";

export interface OptionsDeps {
  doc?: Document;
  win?: Window & typeof globalThis;
  getSettingsFn?: typeof getSettings;
  saveSettingsFn?: typeof saveSettings;
  sanitizeSettingsFn?: typeof sanitizeSettings;
  getRulePacksFn?: typeof getRulePacks;
  applyI18nFn?: typeof applyI18n;
  tFn?: typeof t;
  inputDelayMs?: number;
  textAreaDelayMs?: number;
  changeDelayMs?: number;
}

export interface OptionsController {
  load: () => Promise<void>;
  collectSettings: () => ExtensionSettings;
}

export async function initOptions(deps: OptionsDeps = {}): Promise<OptionsController> {
  const doc = deps.doc ?? document;
  const win = (deps.win ?? window) as Window & typeof globalThis;
  const getSettingsFn = deps.getSettingsFn ?? getSettings;
  const saveSettingsFn = deps.saveSettingsFn ?? saveSettings;
  const sanitizeSettingsFn = deps.sanitizeSettingsFn ?? sanitizeSettings;
  const getRulePacksFn = deps.getRulePacksFn ?? getRulePacks;
  const applyI18nFn = deps.applyI18nFn ?? applyI18n;
  const tFn = deps.tFn ?? t;
  const inputDelayMs = deps.inputDelayMs ?? 320;
  const textAreaDelayMs = deps.textAreaDelayMs ?? 650;
  const changeDelayMs = deps.changeDelayMs ?? 140;

  const fontSizeInput = doc.getElementById("fontSize") as HTMLInputElement;
  const lineHeightInput = doc.getElementById("lineHeight") as HTMLInputElement;
  const maxWidthInput = doc.getElementById("maxWidth") as HTMLInputElement;
  const paragraphSpacingInput = doc.getElementById("paragraphSpacing") as HTMLInputElement;
  const autoApplyDefaultInput = doc.getElementById("autoApplyDefault") as HTMLInputElement;
  const debugModeInput = doc.getElementById("debugMode") as HTMLInputElement;
  const useSyncStorageInput = doc.getElementById("useSyncStorage") as HTMLInputElement;
  const siteOverrides = doc.getElementById("siteOverrides") as HTMLDivElement;
  const resetButton = doc.getElementById("reset") as HTMLButtonElement;
  const statusLabel = doc.getElementById("status") as HTMLSpanElement;
  const globalControlIds = new Set([
    "fontSize",
    "lineHeight",
    "maxWidth",
    "paragraphSpacing",
    "autoApplyDefault",
    "debugMode",
    "useSyncStorage"
  ]);

  let suppressAutosave = true;
  let autosaveTimer: number | undefined;
  let saveInFlight = false;
  let currentThemeMode: ExtensionSettings["global"]["themeMode"] =
    DEFAULT_SETTINGS.global.themeMode;
  let statusClearTimer: number | undefined;

  function setStatus(
    message: string,
    tone: "saving" | "saved" | "reset" = "saved",
    autoHideMs = 1400
  ): void {
    if (statusClearTimer !== undefined) {
      win.clearTimeout(statusClearTimer);
      statusClearTimer = undefined;
    }
    statusLabel.textContent = message;
    statusLabel.dataset.tone = tone;
    statusLabel.classList.toggle("visible", Boolean(message));

    if (!message || autoHideMs <= 0) {
      return;
    }

    statusClearTimer = win.setTimeout(() => {
      statusClearTimer = undefined;
      statusLabel.textContent = "";
      statusLabel.classList.remove("visible");
    }, autoHideMs);
  }

  function toLines(values: string[] | undefined): string {
    return (values ?? []).join("\n");
  }

  function parseLines(input: string): string[] {
    return input
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function renderSiteOverrides(settings: ExtensionSettings): void {
    siteOverrides.innerHTML = "";

    for (const pack of getRulePacksFn()) {
      const host = pack.metadata.primaryHostname;
      const current = settings.sites[host] ?? {};

      const wrapper = doc.createElement("div");
      wrapper.className = "site-card";
      wrapper.dataset.hostname = host;

      wrapper.innerHTML = `
        <h3>${tFn("options_site_card_title", [pack.metadata.name, host])}</h3>
        <label class="check">
          <input type="checkbox" data-field="enabled" ${current.enabled ?? true ? "checked" : ""} />
          ${tFn("options_site_enable")}
        </label>
        <label class="check">
          <input type="checkbox" data-field="autoApply" ${
            current.autoApply ?? settings.global.autoApplyDefault ? "checked" : ""
          } />
          ${tFn("options_site_auto_apply")}
        </label>
        <label>${tFn("options_site_custom_selectors")}</label>
        <textarea data-field="customHideSelectors">${toLines(current.customHideSelectors)}</textarea>
        <label>${tFn("options_site_exclude_patterns")}</label>
        <textarea data-field="excludePatterns">${toLines(current.excludePatterns)}</textarea>
      `;

      siteOverrides.appendChild(wrapper);
    }
  }

  function populateGlobal(settings: ExtensionSettings): void {
    fontSizeInput.value = String(settings.global.fontSizePx);
    lineHeightInput.value = String(settings.global.lineHeight);
    maxWidthInput.value = String(settings.global.maxWidthPx);
    paragraphSpacingInput.value = String(settings.global.paragraphSpacingEm);
    currentThemeMode = settings.global.themeMode;
    autoApplyDefaultInput.checked = settings.global.autoApplyDefault;
    debugModeInput.checked = settings.global.debugMode;
    useSyncStorageInput.checked = settings.global.useSyncStorage;
  }

  async function load(): Promise<void> {
    suppressAutosave = true;
    const settings = await getSettingsFn();
    populateGlobal(settings);
    renderSiteOverrides(settings);
    suppressAutosave = false;
    setStatus("", "saved", 0);
  }

  function collectSettings(): ExtensionSettings {
    const next: ExtensionSettings = {
      version: 1,
      global: {
        autoApplyDefault: autoApplyDefaultInput.checked,
        fontSizePx: Number(fontSizeInput.value),
        lineHeight: Number(lineHeightInput.value),
        maxWidthPx: Number(maxWidthInput.value),
        paragraphSpacingEm: Number(paragraphSpacingInput.value),
        themeMode: currentThemeMode,
        debugMode: debugModeInput.checked,
        useSyncStorage: useSyncStorageInput.checked
      },
      sites: {}
    };

    const cards = siteOverrides.querySelectorAll<HTMLDivElement>(".site-card");
    cards.forEach((card) => {
      const hostname = card.dataset.hostname;
      if (!hostname) {
        return;
      }

      const enabled = card.querySelector<HTMLInputElement>("[data-field='enabled']");
      const autoApply = card.querySelector<HTMLInputElement>("[data-field='autoApply']");
      const selectors = card.querySelector<HTMLTextAreaElement>(
        "[data-field='customHideSelectors']"
      );
      const excludePatterns = card.querySelector<HTMLTextAreaElement>(
        "[data-field='excludePatterns']"
      );

      next.sites[hostname] = {
        enabled: enabled?.checked,
        autoApply: autoApply?.checked,
        customHideSelectors: parseLines(selectors?.value ?? ""),
        excludePatterns: parseLines(excludePatterns?.value ?? "")
      };
    });

    return sanitizeSettingsFn(next);
  }

  function isAutosaveTarget(target: EventTarget | null): target is HTMLElement {
    if (!(target instanceof win.HTMLElement)) {
      return false;
    }
    if (target.id && globalControlIds.has(target.id)) {
      return true;
    }
    return Boolean(target.closest("#siteOverrides"));
  }

  async function commitAutosave(): Promise<void> {
    if (saveInFlight) {
      return;
    }
    saveInFlight = true;
    try {
      const next = collectSettings();
      await saveSettingsFn(next);
      setStatus(tFn("options_status_saved"), "saved", 1100);
    } finally {
      saveInFlight = false;
    }
  }

  function scheduleAutosave(delayMs: number): void {
    if (suppressAutosave) {
      return;
    }
    if (autosaveTimer !== undefined) {
      win.clearTimeout(autosaveTimer);
    }
    setStatus(tFn("options_status_saving"), "saving", 0);
    autosaveTimer = win.setTimeout(() => {
      autosaveTimer = undefined;
      void commitAutosave();
    }, delayMs);
  }

  doc.addEventListener("input", (event) => {
    if (!isAutosaveTarget(event.target)) {
      return;
    }
    const delay = event.target instanceof win.HTMLTextAreaElement ? textAreaDelayMs : inputDelayMs;
    scheduleAutosave(delay);
  });

  doc.addEventListener("change", (event) => {
    if (!isAutosaveTarget(event.target)) {
      return;
    }
    scheduleAutosave(changeDelayMs);
  });

  resetButton.addEventListener("click", async () => {
    await saveSettingsFn(structuredClone(DEFAULT_SETTINGS));
    await load();
    setStatus(tFn("options_status_reset"), "reset", 1800);
  });

  applyI18nFn(doc);
  await load();

  return {
    load,
    collectSettings
  };
}
