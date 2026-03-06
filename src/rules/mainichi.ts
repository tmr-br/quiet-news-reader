import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const mainichiRulePack = createRulePack({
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
  css: buildConservativeNewsCss({
    wrapperSelectors: [".l-wrapper"],
    pageSelectors: ["main", "[role='main']", ".l-flex-wrapper.is-article"],
    articleSelectors: [
      ".l-articlemain",
      "#articledetail-body",
      ".articledetail-body",
      "[data-article-body]",
      ".article-body",
      ".p-article__body"
    ],
    extraCss: `
html.qnr-clean-mode .l-flex-wrapper.is-article {
  display: block !important;
}

html.qnr-clean-mode .articledetail {
  padding-left: 0 !important;
  padding-right: 0 !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, [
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
      ])
  },
  debugSelectors: [".l-side", ".articletool", "#articledetail-nextread"]
});
