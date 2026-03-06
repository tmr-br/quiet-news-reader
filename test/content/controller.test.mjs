import assert from "node:assert/strict";
import test from "node:test";

import { JSDOM } from "jsdom";

import { MESSAGE_TYPES } from "../../src/core/messaging.ts";
import { DEFAULT_SETTINGS } from "../../src/core/types.ts";
import { createContentController } from "../../src/content/controller.ts";

function createChromeStub() {
  const runtimeListeners = [];
  const storageListeners = [];

  return {
    runtime: {
      onMessage: {
        addListener(listener) {
          runtimeListeners.push(listener);
        }
      }
    },
    storage: {
      onChanged: {
        addListener(listener) {
          storageListeners.push(listener);
        }
      }
    },
    listeners: {
      runtimeListeners,
      storageListeners
    }
  };
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test("content controller applies clean mode on supported pages and reports status", async () => {
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body><main><article id="article">Body</article><aside class="sidebar">Side</aside></main></body></html>`,
    { url: "https://example.com/article/1" }
  );
  const chromeStub = createChromeStub();
  let observerOnChange = null;

  const pack = {
    metadata: {
      id: "example-pack",
      name: "Example pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/article/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".sidebar"]
    },
    css: "html.qnr-clean-mode .custom-fix { color: inherit !important; }",
    detection: {
      findArticleRoot: (doc) => doc.getElementById("article")
    },
    debugSelectors: []
  };

  const controller = createContentController({
    chromeApi: chromeStub,
    doc: dom.window.document,
    loc: dom.window.location,
    urlCtor: dom.window.URL,
    getSettingsFn: async () => DEFAULT_SETTINGS,
    matchRulePackFn: () => pack,
    resolveSiteKeyFn: () => "example.com",
    startPageObserverFn: ({ onChange }) => {
      observerOnChange = onChange;
      return { disconnect() {} };
    }
  });

  controller.init();
  await flush();

  assert.equal(dom.window.document.documentElement.classList.contains("qnr-clean-mode"), true);
  assert.equal(dom.window.document.querySelector(".sidebar").hidden, true);

  let status = null;
  controller.handleMessage(
    { type: MESSAGE_TYPES.CONTENT_GET_STATUS },
    (response) => {
      status = response;
    }
  );

  assert.deepEqual(status, {
    supported: true,
    applied: true,
    rulePackId: "example-pack",
    lastUrl: "https://example.com/article/1",
    hiddenCount: 1
  });

  assert.ok(observerOnChange);
});

test("content controller resets manual override after url changes", async () => {
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body><main><article id="article">Body</article><aside class="sidebar">Side</aside></main></body></html>`,
    { url: "https://example.com/article/1" }
  );
  const chromeStub = createChromeStub();
  let observerOnChange = null;

  const pack = {
    metadata: {
      id: "example-pack",
      name: "Example pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/article/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".sidebar"]
    },
    css: "",
    detection: {
      findArticleRoot: (doc) => doc.getElementById("article")
    },
    debugSelectors: []
  };

  const controller = createContentController({
    chromeApi: chromeStub,
    doc: dom.window.document,
    loc: dom.window.location,
    urlCtor: dom.window.URL,
    getSettingsFn: async () => DEFAULT_SETTINGS,
    matchRulePackFn: () => pack,
    resolveSiteKeyFn: () => "example.com",
    startPageObserverFn: ({ onChange }) => {
      observerOnChange = onChange;
      return { disconnect() {} };
    }
  });

  controller.init();
  await flush();

  let toggleStatus = null;
  controller.handleMessage(
    { type: MESSAGE_TYPES.CONTENT_TOGGLE },
    (response) => {
      toggleStatus = response;
    }
  );
  await flush();

  assert.equal(toggleStatus.applied, false);
  assert.equal(controller.getManualOverride(), false);
  assert.equal(dom.window.document.querySelector(".sidebar").hidden, false);

  dom.window.history.pushState({}, "", "https://example.com/article/2");
  observerOnChange("url-change");
  await flush();

  assert.equal(controller.getManualOverride(), null);
  assert.equal(dom.window.document.querySelector(".sidebar").hidden, true);
});

test("content controller preloads during initial parse and clears preload after full apply", async () => {
  const chromeStub = createChromeStub();
  let readyState = "loading";
  const listeners = new Map();
  const preloadCalls = [];
  let applied = false;
  const doc = {
    get readyState() {
      return readyState;
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    }
  };
  const loc = { href: "https://example.com/article/1" };

  const pack = {
    metadata: {
      id: "example-pack",
      name: "Example pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/article/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".sidebar"]
    },
    css: "",
    detection: {
      findArticleRoot: () => null
    },
    debugSelectors: []
  };

  const pipeline = {
    apply() {
      applied = true;
      return {
        hiddenCount: 1,
        selectorHits: { ".sidebar": 1 },
        articleFound: true,
        rulePackId: "example-pack"
      };
    },
    unapply() {
      applied = false;
    },
    getStatus() {
      return {
        applied,
        rulePackId: applied ? "example-pack" : null,
        hiddenCount: applied ? 1 : 0
      };
    }
  };

  const preloadPipeline = {
    apply() {
      preloadCalls.push("apply");
    },
    clear() {
      preloadCalls.push("clear");
    },
    isApplied() {
      return preloadCalls.includes("apply") && !preloadCalls.includes("clear");
    }
  };

  const controller = createContentController({
    chromeApi: chromeStub,
    doc,
    loc,
    urlCtor: URL,
    pipeline,
    preloadPipeline,
    getSettingsFn: async () => DEFAULT_SETTINGS,
    matchRulePackFn: () => pack,
    resolveSiteKeyFn: () => "example.com",
    startPageObserverFn: () => ({ disconnect() {} })
  });

  controller.init();
  await flush();

  assert.deepEqual(preloadCalls, ["apply"]);
  assert.equal(applied, false);

  readyState = "interactive";
  listeners.get("DOMContentLoaded")();
  await flush();

  assert.deepEqual(preloadCalls, ["apply", "clear"]);
  assert.equal(applied, true);
});
