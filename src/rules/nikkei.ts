import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const nikkeiRulePack = createRulePack({
  metadata: {
    id: "nikkei-default",
    name: "Nikkei conservative cleanup",
    primaryHostname: "nikkei.com",
    hostnames: ["nikkei.com", "www.nikkei.com"],
    urlIncludePatterns: ["*://www.nikkei.com/article/*", "*://nikkei.com/article/*"],
    urlExcludePatterns: [
      "*://www.nikkei.com/live/*",
      "*://www.nikkei.com/video/*",
      "*://www.nikkei.com/podcast/*",
      "*://www.nikkei.com/prime/*"
    ]
  },
  dom: {
    hideSelectors: ["aside", ".adsArea_a13gf2ts"]
  },
  css: buildConservativeNewsCss({
    pageSelectors: ["main", "[class*='main_']"],
    articleSelectors: ["main article", "article[class*='container_']", "article"],
    extraCss: `
html.qnr-clean-mode [class*='main_'] {
  padding-inline: 0 !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, ["main article", "article[class*='container_']", "article"])
  },
  debugSelectors: [".adsArea_a13gf2ts", "aside"]
});
