import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const tokyoRulePack = createRulePack({
  metadata: {
    id: "tokyo-default",
    name: "Tokyo Shimbun conservative cleanup",
    primaryHostname: "tokyo-np.co.jp",
    hostnames: ["tokyo-np.co.jp", "www.tokyo-np.co.jp"],
    urlIncludePatterns: [
      "*://www.tokyo-np.co.jp/article/*",
      "*://tokyo-np.co.jp/article/*"
    ],
    urlExcludePatterns: [
      "*://www.tokyo-np.co.jp/feature/*",
      "*://www.tokyo-np.co.jp/tokushu/*",
      "*://www.tokyo-np.co.jp/video/*"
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

html.qnr-clean-mode main.main-container .heading-area .cmp-misc007 {
  background: transparent !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, [".content-area", ".l-wrapper", "main.main-container", "main"])
  },
  debugSelectors: [".sub-container", ".content-area"]
});
