import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const asahiRulePack = createRulePack({
  metadata: {
    id: "asahi-default",
    name: "Asahi conservative cleanup",
    primaryHostname: "asahi.com",
    hostnames: ["asahi.com", "www.asahi.com"],
    urlIncludePatterns: ["*://www.asahi.com/articles/*", "*://asahi.com/articles/*"],
    urlExcludePatterns: [
      "*://www.asahi.com/topics/*",
      "*://www.asahi.com/video/*",
      "*://www.asahi.com/rensai/*",
      "*://www.asahi.com/ajw/*"
    ]
  },
  dom: {
    hideSelectors: [".l-aside", ".Section.videoranking", "#VideosSlide", ".gate-ad"]
  },
  css: buildConservativeNewsCss({
    wrapperSelectors: [".l-wrapper"],
    pageSelectors: [".l-main", "main#main"],
    articleSelectors: ["main#main"],
    extraCss: `
html.qnr-clean-mode .l-main {
  float: none !important;
}

html.qnr-clean-mode main#main {
  padding-inline: 0 !important;
}

html.qnr-clean-mode main#main h1 {
  background: transparent !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, ["main#main", "#main", ".l-main main", ".l-main"])
  },
  debugSelectors: [".l-aside", "#VideosSlide", ".gate-ad"]
});
