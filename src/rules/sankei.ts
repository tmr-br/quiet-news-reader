import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const sankeiRulePack = createRulePack({
  metadata: {
    id: "sankei-default",
    name: "Sankei conservative cleanup",
    primaryHostname: "sankei.com",
    hostnames: ["sankei.com", "www.sankei.com"],
    urlIncludePatterns: ["*://www.sankei.com/article/*", "*://sankei.com/article/*"],
    urlExcludePatterns: [
      "*://www.sankei.com/photo/*",
      "*://www.sankei.com/premium/*",
      "*://www.sankei.com/pressrelease/*"
    ]
  },
  dom: {
    hideSelectors: [
      "#right-rail-container",
      "aside.kyujinbox",
      ".storycard",
      ".lazyload-wrapper"
    ]
  },
  css: buildConservativeNewsCss({
    wrapperSelectors: ["#columns-container", "#main-column"],
    pageSelectors: ["#main-column", "main"],
    articleSelectors: ["article.article-wrapper", "main article.article-wrapper"],
    extraCss: `
html.qnr-clean-mode #main-column {
  padding-right: 0 !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, [
        "article.article-wrapper",
        "main article.article-wrapper",
        "main article",
        "article"
      ])
  },
  debugSelectors: ["#right-rail-container", ".storycard", "aside.kyujinbox"]
});
