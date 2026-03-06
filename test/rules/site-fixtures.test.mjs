import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { JSDOM } from "jsdom";

import { ApplyPipeline } from "../../src/core/apply.ts";
import { DEFAULT_SETTINGS } from "../../src/core/types.ts";
import { matchRulePack } from "../../src/rules/registry.ts";

const FIXTURE_DIR = resolve(process.cwd(), "test/fixtures/sites");

const SITE_FIXTURES = [
  {
    name: "mainichi",
    url: "https://mainichi.jp/articles/20260306/k00/00m/040/123000c",
    file: "mainichi.html",
    articleSelectors: ["#articledetail-body", "main.articledetail"],
    hiddenSelectors: [".l-side", ".articledetail-subcontents", ".articletool"],
    visibleSelectors: ["main", "#articledetail-body"]
  },
  {
    name: "asahi",
    url: "https://www.asahi.com/articles/ASV360PFYV36ULFA003M.html",
    file: "asahi.html",
    articleSelectors: ["main#main", ".l-main"],
    hiddenSelectors: [".l-aside", ".Section.videoranking", ".gate-ad"],
    visibleSelectors: [".l-main", "main#main"]
  },
  {
    name: "yomiuri",
    url: "https://www.yomiuri.co.jp/national/2026-03-06-OYT1T50001/",
    file: "yomiuri.html",
    articleSelectors: ["article.article-content"],
    hiddenSelectors: [".layout-contents__sidebar", ".ev-article-manual-related__article-inline"],
    visibleSelectors: [".layout-contents__main", "article.article-content"]
  },
  {
    name: "sankei",
    url: "https://www.sankei.com/article/20260306-EXAMPLE/",
    file: "sankei.html",
    articleSelectors: ["article.article-wrapper", "#main-column"],
    hiddenSelectors: ["#right-rail-container", ".storycard", "aside.kyujinbox"],
    visibleSelectors: ["#main-column", "article.article-wrapper"]
  },
  {
    name: "nikkei",
    url: "https://www.nikkei.com/article/DGXZQOUD0623A0W6A300C2000000/",
    file: "nikkei.html",
    articleSelectors: ["main article", "main"],
    hiddenSelectors: [".adsArea_a13gf2ts", "aside"],
    visibleSelectors: ["main", "main article"]
  },
  {
    name: "tokyo",
    url: "https://www.tokyo-np.co.jp/article/390000",
    file: "tokyo.html",
    articleSelectors: [".content-area", "main.main-container"],
    hiddenSelectors: [".sub-container"],
    visibleSelectors: ["main.main-container", ".content-area"]
  },
  {
    name: "chunichi",
    url: "https://www.chunichi.co.jp/article/1060000",
    file: "chunichi.html",
    articleSelectors: [".content-area", "main.main-container"],
    hiddenSelectors: [".sub-container"],
    visibleSelectors: ["main.main-container", ".content-area"]
  },
  {
    name: "hokkaido",
    url: "https://www.hokkaido-np.co.jp/article/1200000",
    file: "hokkaido.html",
    articleSelectors: [".main", ".wrapper .main"],
    hiddenSelectors: [".sidebar"],
    visibleSelectors: [".wrapper", ".main"]
  }
];

function loadFixtureHtml(file) {
  return readFileSync(resolve(FIXTURE_DIR, file), "utf8");
}

for (const fixture of SITE_FIXTURES) {
  test(`site fixture smoke: ${fixture.name}`, () => {
    const pack = matchRulePack(fixture.url);
    assert.ok(pack, `expected a matching rule pack for ${fixture.url}`);

    const dom = new JSDOM(loadFixtureHtml(fixture.file), {
      url: fixture.url
    });
    const doc = dom.window.document;
    const pipeline = new ApplyPipeline(doc);

    const metrics = pipeline.apply(
      pack,
      {
        enabled: true,
        autoApply: true,
        customHideSelectors: [],
        excludePatterns: []
      },
      DEFAULT_SETTINGS.global
    );

    assert.equal(metrics.articleFound, true);
    assert.equal(metrics.rulePackId, pack.metadata.id);
    assert.equal(doc.documentElement.classList.contains("qnr-clean-mode"), true);

    const articleRoot = doc.querySelector("[data-qnr-clean-article='1']");
    assert.ok(articleRoot, "expected a marked article root");
    assert.ok(
      fixture.articleSelectors.some((selector) => articleRoot.matches(selector)),
      `expected marked article root to match one of ${fixture.articleSelectors.join(", ")}`
    );
    assert.equal(articleRoot.getAttribute("data-qnr-clean-article"), "1");

    for (const selector of fixture.hiddenSelectors) {
      const nodes = [...doc.querySelectorAll(selector)];
      assert.ok(nodes.length > 0, `expected nodes for ${selector}`);
      assert.ok((metrics.selectorHits[selector] ?? 0) >= nodes.length, `expected selector hits for ${selector}`);
      for (const node of nodes) {
        assert.equal(node.hidden, true, `${selector} should be hidden`);
        assert.equal(node.getAttribute("data-qnr-clean-hidden"), "1");
      }
    }

    for (const selector of fixture.visibleSelectors) {
      const node = doc.querySelector(selector);
      assert.ok(node, `expected visible node ${selector}`);
      assert.equal(node.hidden, false, `${selector} should stay visible`);
    }

    pipeline.unapply();

    assert.equal(doc.documentElement.classList.contains("qnr-clean-mode"), false);
    assert.equal(articleRoot.getAttribute("data-qnr-clean-article"), null);

    for (const selector of fixture.hiddenSelectors) {
      for (const node of doc.querySelectorAll(selector)) {
        assert.equal(node.hidden, false, `${selector} should be restored on unapply`);
        assert.equal(node.getAttribute("data-qnr-clean-hidden"), null);
      }
    }
  });
}
