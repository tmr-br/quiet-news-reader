export const LIVE_SMOKE_TARGETS = [
  {
    site: "mainichi",
    url: "https://mainichi.jp/articles/20250727/k00/00m/040/110000c",
    articleSelectors: ["#articledetail-body", ".articledetail-body", ".p-article__body"],
    hiddenSelectors: [".l-side", ".articledetail-subcontents", ".articletool"]
  },
  {
    site: "asahi",
    url: "https://www.asahi.com/articles/AST6C1DR4T6COXIE00JM.html",
    articleSelectors: ["main#main", "#main", ".l-main"],
    hiddenSelectors: [".l-aside", ".Section.videoranking", ".gate-ad"]
  },
  {
    site: "yomiuri",
    url: "https://www.yomiuri.co.jp/economy/20250702-OYT1T50013/",
    articleSelectors: ["article.article-content", "main article", "article"],
    hiddenSelectors: [".layout-contents__sidebar", ".ev-article-manual-related__article-inline"]
  },
  {
    site: "sankei",
    url: "https://www.sankei.com/article/20250112-UVM4SHRSIZOTLFUQIOZK7J2RXQ/",
    articleSelectors: ["article.article-wrapper", "main article.article-wrapper", "main article"],
    hiddenSelectors: ["#right-rail-container", ".storycard", "aside.kyujinbox"]
  },
  {
    site: "nikkei",
    url: "https://www.nikkei.com/article/DGXZQOUA182100Y5A910C2000000/",
    articleSelectors: ["main article", "article[class*='container_']", "article"],
    hiddenSelectors: ["aside", ".adsArea_a13gf2ts"]
  },
  {
    site: "tokyo",
    url: "https://www.tokyo-np.co.jp/article/458328",
    articleSelectors: [".content-area", ".l-wrapper", "main.main-container"],
    hiddenSelectors: [".sub-container"]
  },
  {
    site: "chunichi",
    url: "https://www.chunichi.co.jp/article/1189015",
    articleSelectors: [".content-area", ".l-wrapper", "main.main-container"],
    hiddenSelectors: [".sub-container"]
  },
  {
    site: "hokkaido",
    url: "https://www.hokkaido-np.co.jp/article/1241571/",
    articleSelectors: [".wrapper .main", ".main"],
    hiddenSelectors: [".sidebar"]
  }
];
