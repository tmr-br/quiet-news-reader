import assert from "node:assert/strict";
import test from "node:test";

import { applyI18n, t } from "../../src/ui/i18n.ts";

class FakeElement {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.textContent = "";
    this.title = "";
  }
}

class FakeInputElement extends FakeElement {
  constructor(dataset = {}) {
    super(dataset);
    this.placeholder = "";
  }
}

class FakeTextAreaElement extends FakeElement {
  constructor(dataset = {}) {
    super(dataset);
    this.placeholder = "";
  }
}

function installHtmlElementGlobals() {
  globalThis.HTMLInputElement = FakeInputElement;
  globalThis.HTMLTextAreaElement = FakeTextAreaElement;
}

test("t returns translated messages and falls back to key on failure", () => {
  globalThis.chrome = {
    i18n: {
      getMessage(key, substitutions) {
        if (key === "greeting") {
          return `Hello ${substitutions[0]}`;
        }
        return "";
      }
    }
  };

  assert.equal(t("greeting", ["reader"]), "Hello reader");
  assert.equal(t("missing_key"), "missing_key");

  globalThis.chrome = {
    i18n: {
      getMessage() {
        throw new Error("boom");
      }
    }
  };
  assert.equal(t("fallback_key"), "fallback_key");
});

test("applyI18n localizes text, title, and placeholders", () => {
  installHtmlElementGlobals();

  const textNode = new FakeElement({ i18n: "label" });
  const titleNode = new FakeElement({ i18nTitle: "tooltip" });
  const inputNode = new FakeInputElement({ i18nPlaceholder: "search_placeholder" });
  const textareaNode = new FakeTextAreaElement({ i18nPlaceholder: "notes_placeholder" });

  globalThis.chrome = {
    i18n: {
      getMessage(key) {
        return {
          label: "Localized label",
          tooltip: "Localized tooltip",
          search_placeholder: "Search here",
          notes_placeholder: "Write notes"
        }[key] ?? "";
      }
    }
  };

  const root = {
    querySelectorAll(selector) {
      if (selector === "[data-i18n]") {
        return [textNode];
      }
      if (selector === "[data-i18n-title]") {
        return [titleNode];
      }
      if (selector === "[data-i18n-placeholder]") {
        return [inputNode, textareaNode];
      }
      return [];
    }
  };

  applyI18n(root);

  assert.equal(textNode.textContent, "Localized label");
  assert.equal(titleNode.title, "Localized tooltip");
  assert.equal(inputNode.placeholder, "Search here");
  assert.equal(textareaNode.placeholder, "Write notes");
});
