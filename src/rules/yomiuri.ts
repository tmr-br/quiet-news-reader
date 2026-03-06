import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const yomiuriRulePack = createRulePack({
  metadata: {
    id: "yomiuri-default",
    name: "Yomiuri conservative cleanup",
    primaryHostname: "yomiuri.co.jp",
    hostnames: ["yomiuri.co.jp", "www.yomiuri.co.jp"],
    urlIncludePatterns: ["*://www.yomiuri.co.jp/*/20*-*", "*://yomiuri.co.jp/*/20*-*"],
    urlExcludePatterns: [
      "*://www.yomiuri.co.jp/feature/*",
      "*://www.yomiuri.co.jp/editorial/*",
      "*://www.yomiuri.co.jp/shimen/*",
      "*://www.yomiuri.co.jp/stream/*"
    ]
  },
  dom: {
    hideSelectors: [
      ".layout-contents__sidebar",
      ".ev-article-manual-related__article-inline",
      "iframe[src*='outbrain']",
      "iframe[src*='googleadservices.com']"
    ]
  },
  css: buildConservativeNewsCss({
    wrapperSelectors: [".layout-contents", ".layout-contents__main"],
    pageSelectors: [".layout-contents__main"],
    articleSelectors: ["article.article-content", "article"],
    extraCss: `
html.qnr-clean-mode .layout-contents {
  display: block !important;
}

html.qnr-clean-mode article.article-content {
  padding-inline: 0 !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, ["article.article-content", "main article", "article"])
  },
  debugSelectors: [".ev-article-manual-related__article-inline"]
});
