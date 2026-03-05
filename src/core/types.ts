export type ThemeMode = "system" | "light" | "dark";

export interface GlobalSettings {
  autoApplyDefault: boolean;
  fontSizePx: number;
  lineHeight: number;
  maxWidthPx: number;
  paragraphSpacingEm: number;
  themeMode: ThemeMode;
  debugMode: boolean;
  useSyncStorage: boolean;
}

export interface SiteSettings {
  enabled?: boolean;
  autoApply?: boolean;
  customHideSelectors?: string[];
  excludePatterns?: string[];
}

export interface ExtensionSettings {
  version: 1;
  global: GlobalSettings;
  sites: Record<string, SiteSettings>;
}

export interface EffectiveSiteSettings {
  enabled: boolean;
  autoApply: boolean;
  customHideSelectors: string[];
  excludePatterns: string[];
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  version: 1,
  global: {
    autoApplyDefault: true,
    fontSizePx: 19,
    lineHeight: 1.9,
    maxWidthPx: 860,
    paragraphSpacingEm: 0.95,
    themeMode: "system",
    debugMode: false,
    useSyncStorage: true
  },
  sites: {}
};

export function normalizeSiteKey(hostname: string): string {
  return hostname.trim().toLowerCase();
}

export function toEffectiveSiteSettings(
  settings: ExtensionSettings,
  hostname: string
): EffectiveSiteSettings {
  const key = normalizeSiteKey(hostname);
  const site = settings.sites[key] ?? {};

  return {
    enabled: site.enabled ?? true,
    autoApply: site.autoApply ?? settings.global.autoApplyDefault,
    customHideSelectors: site.customHideSelectors ?? [],
    excludePatterns: site.excludePatterns ?? []
  };
}
