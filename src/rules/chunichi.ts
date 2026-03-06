import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const chunichiRulePack = createRulePack({
  metadata: {
    id: "chunichi-default",
    name: "Chunichi conservative cleanup",
    primaryHostname: "chunichi.co.jp",
    hostnames: ["chunichi.co.jp", "www.chunichi.co.jp"],
    urlIncludePatterns: [
      "*://www.chunichi.co.jp/article/*",
      "*://chunichi.co.jp/article/*"
    ],
    urlExcludePatterns: [
      "*://www.chunichi.co.jp/feature/*",
      "*://www.chunichi.co.jp/tokushu/*",
      "*://www.chunichi.co.jp/video/*"
    ]
  },
  dom: {
    hideSelectors: [".sub-container"]
  },
  css: buildConservativeNewsCss({
    wrapperSelectors: ["#document-wrapper"],
    pageSelectors: ["main.main-container"],
    articleSelectors: [".content-area", ".l-wrapper"],
    extraCss: `
html.qnr-clean-mode main.main-container {
  float: none !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, [".content-area", ".l-wrapper", "main.main-container", "main"])
  },
  debugSelectors: [".sub-container", ".content-area"]
});
