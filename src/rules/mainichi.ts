import type { RulePack } from "./types";

function firstVisibleBySelectors(doc: Document, selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const candidate = doc.querySelector<HTMLElement>(selector);
    if (!candidate) {
      continue;
    }

    const rect = candidate.getBoundingClientRect();
    const hasSize = rect.width > 0 && rect.height > 0;
    if (hasSize || candidate.offsetParent !== null) {
      return candidate;
    }
  }

  return null;
}

const articleSelectors = [
  "#articledetail-body",
  ".articledetail-body",
  "[class*='articledetail-body']",
  "[data-article-body]",
  ".article-body",
  ".p-article__body",
  "article[itemtype*='NewsArticle']",
  "article[itemprop='articleBody']",
  "main article",
  "article"
];

export const mainichiRulePack: RulePack = {
  metadata: {
    id: "mainichi-default",
    name: "Mainichi conservative cleanup",
    primaryHostname: "mainichi.jp",
    hostnames: ["mainichi.jp", "www.mainichi.jp"],
    urlIncludePatterns: ["*://mainichi.jp/*", "*://*.mainichi.jp/*"],
    urlExcludePatterns: [
      "*://*.mainichi.jp/video/*",
      "*://*.mainichi.jp/premier/*",
      "*://*.mainichi.jp/auth/*"
    ]
  },
  dom: {
    hideSelectors: [
      "main > aside",
      "aside [class*='ranking']",
      "[class*='ranking-module']",
      "[class*='related-module']",
      "[class*='recommend-module']",
      "[class*='recommend']",
      "[class*='related']",
      "[class*='sns']",
      "[class*='social']",
      "[class*='shareButtons']",
      "[class^='ad-']",
      "[class*=' ad-']",
      "[id^='ad-']",
      "[data-ad]",
      "[class*='outbrain']",
      "[id*='outbrain']",
      "iframe[src*='doubleclick.net']",
      "iframe[src*='adnxs.com']",
      ".l-side",
      ".articledetail-subcontents",
      ".articletool",
      ".featureheadline",
      "#articledetail-nextread",
      "#oblist4",
      ".featureserieslist",
      ".authorslist",
      "#pi-pc-sponichi-ranking"
    ]
  },
  css: `
html.qnr-clean-mode .l-wrapper {
  min-width: 0 !important;
  width: 100% !important;
}

html.qnr-clean-mode main,
html.qnr-clean-mode [role='main'] {
  max-width: calc(var(--qnr-max-width) + 120px) !important;
  margin-inline: auto !important;
}

html.qnr-clean-mode article,
html.qnr-clean-mode [data-article-body],
html.qnr-clean-mode .article-body {
  margin-inline: auto !important;
}

html.qnr-clean-mode [class*='ranking'],
html.qnr-clean-mode [class*='related'],
html.qnr-clean-mode [class*='recommend'] {
  border: 0 !important;
  box-shadow: none !important;
}

html.qnr-clean-mode .l-flex-wrapper.is-article {
  display: block !important;
  width: min(100%, calc(var(--qnr-max-width) + 36px)) !important;
  max-width: calc(var(--qnr-max-width) + 36px) !important;
  margin-inline: auto !important;
}

html.qnr-clean-mode .l-articlemain,
html.qnr-clean-mode #articledetail-body,
html.qnr-clean-mode .articledetail-body {
  width: 100% !important;
  max-width: var(--qnr-max-width) !important;
  box-sizing: border-box !important;
  margin-inline: auto !important;
  float: none !important;
}

html.qnr-clean-mode .articledetail {
  padding-left: 0 !important;
  padding-right: 0 !important;
}

html.qnr-clean-mode header[role='banner'] {
  box-shadow: none !important;
}
`,
  detection: {
    findArticleRoot: (doc: Document) => {
      const primary = firstVisibleBySelectors(doc, articleSelectors);
      if (!primary) {
        return doc.querySelector<HTMLElement>("#articledetail-body, .articledetail-body, article");
      }

      if (primary.tagName === "ARTICLE") {
        const nested = primary.querySelector<HTMLElement>(
          "#articledetail-body, .articledetail-body, [data-article-body], .article-body, .p-article__body"
        );
        if (nested) {
          return nested;
        }
      }

      return primary;
    }
  },
  debugSelectors: [
    "main > aside",
    "[class*='ranking']",
    "[class*='related']",
    "[class*='recommend']",
    "[class*='social']",
    "[data-ad]"
  ]
};
