import {
  buildConservativeNewsCss,
  createRulePack,
  findFirstMatching
} from "./helpers";

export const hokkaidoRulePack = createRulePack({
  metadata: {
    id: "hokkaido-default",
    name: "Hokkaido Shimbun conservative cleanup",
    primaryHostname: "hokkaido-np.co.jp",
    hostnames: ["hokkaido-np.co.jp", "www.hokkaido-np.co.jp"],
    urlIncludePatterns: [
      "*://www.hokkaido-np.co.jp/article/*",
      "*://hokkaido-np.co.jp/article/*"
    ],
    urlExcludePatterns: [
      "*://www.hokkaido-np.co.jp/video/*",
      "*://www.hokkaido-np.co.jp/sports/*",
      "*://www.hokkaido-np.co.jp/race/*"
    ]
  },
  dom: {
    hideSelectors: [".sidebar"]
  },
  css: buildConservativeNewsCss({
    wrapperSelectors: [".wrapper"],
    pageSelectors: [".wrapper"],
    articleSelectors: [".main"],
    extraCss: `
html.qnr-clean-mode .wrapper {
  width: min(100%, calc(var(--qnr-max-width) + 120px)) !important;
  max-width: calc(var(--qnr-max-width) + 120px) !important;
  margin-inline: auto !important;
}
`
  }),
  detection: {
    findArticleRoot: (doc: Document) =>
      findFirstMatching(doc, [".wrapper .main", ".main"])
  },
  debugSelectors: [".sidebar", ".main"]
});
