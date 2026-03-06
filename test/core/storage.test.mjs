import assert from "node:assert/strict";
import test from "node:test";

import {
  getSettings,
  saveSettings,
  updateGlobalSettings,
  updateSiteSettings
} from "../../src/core/storage.ts";
import { DEFAULT_SETTINGS } from "../../src/core/types.ts";

const STORAGE_KEY = "qnr_settings";

function createStorageArea(initial = null, behavior = {}) {
  let stored = initial ? { [STORAGE_KEY]: initial } : {};

  return {
    async get(key) {
      if (behavior.failGet) {
        throw new Error("get failed");
      }
      return key ? { [key]: stored[key] } : { ...stored };
    },
    async set(value) {
      if (behavior.failSet) {
        throw new Error("set failed");
      }
      stored = { ...stored, ...value };
    },
    snapshot() {
      return stored[STORAGE_KEY] ?? null;
    }
  };
}

function installChromeStorage(localArea, syncArea) {
  globalThis.chrome = {
    storage: {
      local: localArea,
      sync: syncArea
    }
  };
}

test("getSettings returns defaults when chrome storage is unavailable", async () => {
  const originalChrome = globalThis.chrome;
  globalThis.chrome = undefined;

  try {
    assert.deepEqual(await getSettings(), DEFAULT_SETTINGS);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("getSettings prefers local settings when sync is disabled locally", async () => {
  const localArea = createStorageArea({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      autoApplyDefault: false,
      useSyncStorage: false
    }
  });
  const syncArea = createStorageArea({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      autoApplyDefault: true,
      useSyncStorage: true
    }
  });
  installChromeStorage(localArea, syncArea);

  const settings = await getSettings();

  assert.equal(settings.global.autoApplyDefault, false);
  assert.equal(settings.global.useSyncStorage, false);
});

test("getSettings prefers sync settings when sync storage is enabled", async () => {
  const localArea = createStorageArea({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      autoApplyDefault: false,
      useSyncStorage: true
    }
  });
  const syncArea = createStorageArea({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      fontSizePx: 23,
      useSyncStorage: true
    }
  });
  installChromeStorage(localArea, syncArea);

  const settings = await getSettings();

  assert.equal(settings.global.fontSizePx, 23);
  assert.equal(settings.global.useSyncStorage, true);
});

test("saveSettings writes to local and sync when sync is enabled", async () => {
  const localArea = createStorageArea();
  const syncArea = createStorageArea();
  installChromeStorage(localArea, syncArea);

  const saved = await saveSettings({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      fontSizePx: 21,
      useSyncStorage: true
    }
  });

  assert.equal(saved.global.fontSizePx, 21);
  assert.equal(localArea.snapshot().global.fontSizePx, 21);
  assert.equal(syncArea.snapshot().global.fontSizePx, 21);
});

test("saveSettings writes only to local when sync is disabled", async () => {
  const localArea = createStorageArea();
  const syncArea = createStorageArea();
  installChromeStorage(localArea, syncArea);

  await saveSettings({
    ...DEFAULT_SETTINGS,
    global: {
      ...DEFAULT_SETTINGS.global,
      debugMode: true,
      useSyncStorage: false
    }
  });

  assert.equal(localArea.snapshot().global.debugMode, true);
  assert.equal(syncArea.snapshot(), null);
});

test("updateGlobalSettings merges with stored settings", async () => {
  const localArea = createStorageArea(DEFAULT_SETTINGS);
  const syncArea = createStorageArea(DEFAULT_SETTINGS);
  installChromeStorage(localArea, syncArea);

  const updated = await updateGlobalSettings({
    maxWidthPx: 920,
    paragraphSpacingEm: 1.2
  });

  assert.equal(updated.global.maxWidthPx, 920);
  assert.equal(updated.global.paragraphSpacingEm, 1.2);
  assert.equal(updated.global.fontSizePx, DEFAULT_SETTINGS.global.fontSizePx);
});

test("updateSiteSettings normalizes hostnames and preserves existing arrays when omitted", async () => {
  const localArea = createStorageArea({
    ...DEFAULT_SETTINGS,
    sites: {
      "www.asahi.com": {
        enabled: true,
        autoApply: true,
        customHideSelectors: [".old-selector"],
        excludePatterns: ["*://www.asahi.com/video/*"]
      }
    }
  });
  const syncArea = createStorageArea();
  installChromeStorage(localArea, syncArea);

  const updated = await updateSiteSettings(" WWW.ASAHI.COM ", {
    enabled: false
  });

  assert.deepEqual(updated.sites["www.asahi.com"], {
    enabled: false,
    autoApply: true,
    customHideSelectors: [".old-selector"],
    excludePatterns: ["*://www.asahi.com/video/*"]
  });
});
