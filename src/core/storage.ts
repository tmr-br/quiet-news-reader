import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type GlobalSettings,
  type SiteSettings,
  normalizeSiteKey
} from "./types";

const STORAGE_KEY = "qnr_settings";

function isStorageArea(value: unknown): value is chrome.storage.StorageArea {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as { get?: unknown; set?: unknown };
  return typeof candidate.get === "function" && typeof candidate.set === "function";
}

function resolveStorageArea(kind: "local" | "sync"): chrome.storage.StorageArea | null {
  if (typeof chrome === "undefined") {
    return null;
  }
  try {
    const storage = chrome.storage;
    if (!storage) {
      return null;
    }
    const area = kind === "local" ? storage.local : storage.sync;
    return isStorageArea(area) ? area : null;
  } catch {
    return null;
  }
}

function ensureNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function ensureBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function ensureStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeSiteSettings(value: unknown): SiteSettings {
  if (!value || typeof value !== "object") {
    return {};
  }
  const raw = value as Record<string, unknown>;

  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : undefined,
    autoApply: typeof raw.autoApply === "boolean" ? raw.autoApply : undefined,
    customHideSelectors: ensureStringArray(raw.customHideSelectors),
    excludePatterns: ensureStringArray(raw.excludePatterns)
  };
}

function sanitizeGlobalSettings(value: unknown): GlobalSettings {
  const defaults = DEFAULT_SETTINGS.global;
  if (!value || typeof value !== "object") {
    return { ...defaults };
  }

  const raw = value as Record<string, unknown>;
  const themeMode = raw.themeMode;
  const validThemeMode =
    themeMode === "system" || themeMode === "light" || themeMode === "dark"
      ? themeMode
      : defaults.themeMode;

  return {
    autoApplyDefault: ensureBoolean(raw.autoApplyDefault, defaults.autoApplyDefault),
    fontSizePx: ensureNumber(raw.fontSizePx, defaults.fontSizePx),
    lineHeight: ensureNumber(raw.lineHeight, defaults.lineHeight),
    maxWidthPx: ensureNumber(raw.maxWidthPx, defaults.maxWidthPx),
    paragraphSpacingEm: ensureNumber(raw.paragraphSpacingEm, defaults.paragraphSpacingEm),
    themeMode: validThemeMode,
    debugMode: ensureBoolean(raw.debugMode, defaults.debugMode),
    useSyncStorage: ensureBoolean(raw.useSyncStorage, defaults.useSyncStorage)
  };
}

export function sanitizeSettings(value: unknown): ExtensionSettings {
  if (!value || typeof value !== "object") {
    return structuredClone(DEFAULT_SETTINGS);
  }

  const raw = value as Record<string, unknown>;
  const rawSites = raw.sites;
  const sites: Record<string, SiteSettings> = {};

  if (rawSites && typeof rawSites === "object") {
    for (const [hostname, siteValue] of Object.entries(rawSites as Record<string, unknown>)) {
      sites[normalizeSiteKey(hostname)] = sanitizeSiteSettings(siteValue);
    }
  }

  return {
    version: 1,
    global: sanitizeGlobalSettings(raw.global),
    sites
  };
}

async function safeGet(
  area: chrome.storage.StorageArea
): Promise<ExtensionSettings | null> {
  try {
    const result = await area.get(STORAGE_KEY);
    if (!result || !result[STORAGE_KEY]) {
      return null;
    }
    return sanitizeSettings(result[STORAGE_KEY]);
  } catch {
    return null;
  }
}

async function safeSet(
  area: chrome.storage.StorageArea,
  settings: ExtensionSettings
): Promise<boolean> {
  try {
    await area.set({ [STORAGE_KEY]: settings });
    return true;
  } catch {
    return false;
  }
}

export async function getSettings(): Promise<ExtensionSettings> {
  const localArea = resolveStorageArea("local");
  const syncArea = resolveStorageArea("sync");

  const [localSettings, syncSettings] = await Promise.all([
    localArea ? safeGet(localArea) : Promise.resolve(null),
    syncArea ? safeGet(syncArea) : Promise.resolve(null)
  ]);

  if (localSettings && localSettings.global.useSyncStorage === false) {
    return localSettings;
  }

  if (syncSettings) {
    return syncSettings;
  }

  if (localSettings) {
    return localSettings;
  }

  return structuredClone(DEFAULT_SETTINGS);
}

export async function saveSettings(settings: ExtensionSettings): Promise<ExtensionSettings> {
  const normalized = sanitizeSettings(settings);

  const localArea = resolveStorageArea("local");
  const syncArea = resolveStorageArea("sync");

  if (localArea) {
    await safeSet(localArea, normalized);
  }
  if (normalized.global.useSyncStorage && syncArea) {
    await safeSet(syncArea, normalized);
  }

  return normalized;
}

export async function updateGlobalSettings(
  patch: Partial<GlobalSettings>
): Promise<ExtensionSettings> {
  const settings = await getSettings();
  const merged: ExtensionSettings = {
    ...settings,
    global: {
      ...settings.global,
      ...patch
    }
  };

  return saveSettings(merged);
}

export async function updateSiteSettings(
  hostname: string,
  patch: SiteSettings
): Promise<ExtensionSettings> {
  const settings = await getSettings();
  const key = normalizeSiteKey(hostname);
  const current = settings.sites[key] ?? {};

  const merged: ExtensionSettings = {
    ...settings,
    sites: {
      ...settings.sites,
      [key]: {
        ...current,
        ...patch,
        customHideSelectors:
          patch.customHideSelectors !== undefined
            ? patch.customHideSelectors
            : current.customHideSelectors,
        excludePatterns:
          patch.excludePatterns !== undefined
            ? patch.excludePatterns
            : current.excludePatterns
      }
    }
  };

  return saveSettings(merged);
}
