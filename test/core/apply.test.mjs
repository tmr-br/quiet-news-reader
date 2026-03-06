import assert from "node:assert/strict";
import test from "node:test";

import { ApplyPipeline } from "../../src/core/apply.ts";
import { DEFAULT_SETTINGS } from "../../src/core/types.ts";

class FakeClassList {
  constructor(initial = []) {
    this.values = new Set(initial);
  }

  add(...tokens) {
    for (const token of tokens) {
      if (token) {
        this.values.add(token);
      }
    }
  }

  remove(...tokens) {
    for (const token of tokens) {
      this.values.delete(token);
    }
  }

  contains(token) {
    return this.values.has(token);
  }

  toString() {
    return [...this.values].join(" ");
  }
}

class FakeElement {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.id = options.id ?? "";
    this.hidden = options.hidden ?? false;
    this.textContent = options.textContent ?? "";
    this.offsetParent = options.offsetParent ?? {};
    this.attributes = new Map();
    this.classList = new FakeClassList(options.classNames ?? []);
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this._rect = options.rect ?? {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      top: 0,
      right: 100,
      bottom: 100,
      left: 0
    };
  }

  get className() {
    return this.classList.toString();
  }

  appendChild(child) {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) {
      this.children.splice(index, 1);
    }
    child.parentNode = null;
    child.parentElement = null;
    return child;
  }

  contains(node) {
    let current = node;
    while (current) {
      if (current === this) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  getBoundingClientRect() {
    return this._rect;
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = new FakeElement("html");
    this.head = new FakeElement("head");
    this.body = new FakeElement("body");
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }

  createElement(tagName) {
    return new FakeElement(tagName, {
      rect: {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0
      },
      offsetParent: null
    });
  }

  getElementById(id) {
    return this._walk().find((node) => node.id === id) ?? null;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector) {
    const selectors = selector
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);

    const matches = [];
    for (const node of this._walk()) {
      if (selectors.some((entry) => this._matches(node, entry))) {
        matches.push(node);
      }
    }

    return matches;
  }

  _walk() {
    const nodes = [];
    const visit = (node) => {
      nodes.push(node);
      for (const child of node.children) {
        visit(child);
      }
    };
    visit(this.documentElement);
    return nodes;
  }

  _matches(node, selector) {
    if (selector.startsWith(".")) {
      return node.classList.contains(selector.slice(1));
    }

    if (selector.startsWith("#")) {
      return node.id === selector.slice(1);
    }

    const attrMatch = selector.match(/^\[([^=\]]+)=["']?([^"'[\]]+)["']?\]$/);
    if (attrMatch) {
      const [, name, value] = attrMatch;
      return node.getAttribute(name) === value;
    }

    return node.tagName === selector.toUpperCase();
  }
}

function createRulePack(articleRoot) {
  return {
    metadata: {
      id: "test-pack",
      name: "Test pack",
      primaryHostname: "example.com",
      hostnames: ["example.com"],
      urlIncludePatterns: ["*://example.com/articles/*"],
      urlExcludePatterns: []
    },
    dom: {
      hideSelectors: [".hide-me"]
    },
    css: "html.qnr-clean-mode .custom-fix { color: inherit !important; }",
    detection: {
      findArticleRoot: () => articleRoot
    },
    debugSelectors: []
  };
}

function createFixture() {
  const doc = new FakeDocument();

  doc.body.classList.add("hide-me");

  const main = doc.body.appendChild(new FakeElement("main", { classNames: ["hide-me"] }));
  const articleWrapper = main.appendChild(
    new FakeElement("div", { classNames: ["hide-me", "article-wrapper"] })
  );
  const article = articleWrapper.appendChild(
    new FakeElement("article", { classNames: ["hide-me", "article-body"] })
  );
  const sidebar = main.appendChild(new FakeElement("aside", { classNames: ["hide-me"] }));
  const previouslyHidden = main.appendChild(
    new FakeElement("div", { classNames: ["hide-me"], hidden: true })
  );

  return {
    doc,
    main,
    articleWrapper,
    article,
    sidebar,
    previouslyHidden
  };
}

test("ApplyPipeline hides matched clutter but preserves article root, ancestors, and critical tags", () => {
  const { doc, main, articleWrapper, article, sidebar, previouslyHidden } = createFixture();
  const pipeline = new ApplyPipeline(doc);

  const metrics = pipeline.apply(createRulePack(article), {
    enabled: true,
    autoApply: true,
    customHideSelectors: [],
    excludePatterns: []
  }, DEFAULT_SETTINGS.global);

  assert.equal(metrics.hiddenCount, 2);
  assert.equal(metrics.selectorHits[".hide-me"], 6);
  assert.equal(metrics.articleFound, true);

  assert.equal(sidebar.hidden, true);
  assert.equal(previouslyHidden.hidden, true);
  assert.equal(sidebar.getAttribute("data-qnr-clean-hidden"), "1");
  assert.equal(previouslyHidden.getAttribute("data-qnr-prev-hidden"), "1");

  assert.equal(main.hidden, false);
  assert.equal(articleWrapper.hidden, false);
  assert.equal(article.hidden, false);
  assert.equal(article.getAttribute("data-qnr-clean-article"), "1");
  assert.equal(doc.documentElement.classList.contains("qnr-clean-mode"), true);

  const style = doc.getElementById("qnr-clean-mode-style");
  assert.ok(style);
  assert.match(style.textContent, /--qnr-font-size: 19px/);
  assert.match(style.textContent, /custom-fix/);
});

test("ApplyPipeline unapply restores hidden state and removes extension markers", () => {
  const { doc, article, sidebar, previouslyHidden } = createFixture();
  const pipeline = new ApplyPipeline(doc);

  pipeline.apply(createRulePack(article), {
    enabled: true,
    autoApply: true,
    customHideSelectors: [],
    excludePatterns: []
  }, DEFAULT_SETTINGS.global);
  pipeline.unapply();

  assert.equal(sidebar.hidden, false);
  assert.equal(previouslyHidden.hidden, true);
  assert.equal(sidebar.getAttribute("data-qnr-clean-hidden"), null);
  assert.equal(previouslyHidden.getAttribute("data-qnr-prev-hidden"), null);
  assert.equal(article.getAttribute("data-qnr-clean-article"), null);
  assert.equal(doc.documentElement.classList.contains("qnr-clean-mode"), false);
  assert.equal(doc.getElementById("qnr-clean-mode-style"), null);
  assert.deepEqual(pipeline.getStatus(), {
    applied: false,
    rulePackId: null,
    hiddenCount: 0
  });
});

test("ApplyPipeline reapplies cleanly without stacking duplicate state", () => {
  const { doc, article, sidebar } = createFixture();
  const pipeline = new ApplyPipeline(doc);
  const rulePack = createRulePack(article);
  const siteSettings = {
    enabled: true,
    autoApply: true,
    customHideSelectors: [],
    excludePatterns: []
  };

  const first = pipeline.apply(rulePack, siteSettings, DEFAULT_SETTINGS.global);
  const second = pipeline.apply(rulePack, siteSettings, DEFAULT_SETTINGS.global);

  assert.equal(first.hiddenCount, 2);
  assert.equal(second.hiddenCount, 2);
  assert.equal(sidebar.hidden, true);
  assert.equal(doc.querySelectorAll('[data-qnr-clean-hidden="1"]').length, 2);
  assert.equal(doc.querySelectorAll('[data-qnr-clean-article="1"]').length, 1);
  assert.equal(doc.querySelectorAll("#qnr-clean-mode-style").length, 1);
});
