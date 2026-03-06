import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_SETTINGS,
  normalizeSiteKey,
  toEffectiveSiteSettings
} from "../../src/core/types.ts";
import { sanitizeSettings } from "../../src/core/storage.ts";

test("sanitizeSettings falls back to defaults for invalid data", () => {
  const settings = sanitizeSettings({
    global: {
      autoApplyDefault: "yes",
      fontSizePx: "19px",
      lineHeight: null,
      maxWidthPx: Infinity,
      paragraphSpacingEm: "wide",
      themeMode: "sepia",
      debugMode: "debug",
      useSyncStorage: "sync"
    },
    sites: {
      " WWW.ASAHI.COM ": {
        enabled: "true",
        autoApply: false,
        customHideSelectors: [" .rank ", "", 123],
        excludePatterns: [" *://www.asahi.com/video/* ", null]
      }
    }
  });

  assert.deepEqual(settings.global, DEFAULT_SETTINGS.global);
  assert.deepEqual(settings.sites["www.asahi.com"], {
    enabled: undefined,
    autoApply: false,
    customHideSelectors: [".rank"],
    excludePatterns: ["*://www.asahi.com/video/*"]
  });
});

test("normalizeSiteKey and toEffectiveSiteSettings apply site overrides", () => {
  assert.equal(normalizeSiteKey(" WWW.YOMIURI.CO.JP "), "www.yomiuri.co.jp");

  const effective = toEffectiveSiteSettings(
    {
      ...DEFAULT_SETTINGS,
      global: {
        ...DEFAULT_SETTINGS.global,
        autoApplyDefault: false
      },
      sites: {
        "www.yomiuri.co.jp": {
          enabled: false,
          customHideSelectors: [".sidebar"],
          excludePatterns: ["*://www.yomiuri.co.jp/stream/*"]
        }
      }
    },
    "www.yomiuri.co.jp"
  );

  assert.deepEqual(effective, {
    enabled: false,
    autoApply: false,
    customHideSelectors: [".sidebar"],
    excludePatterns: ["*://www.yomiuri.co.jp/stream/*"]
  });
});
