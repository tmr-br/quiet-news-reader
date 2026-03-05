import type { EffectiveSiteSettings, GlobalSettings } from "./types";
import type { RulePack } from "../rules/types";

const STYLE_ID = "qnr-clean-mode-style";
const HIDDEN_ATTR = "data-qnr-clean-hidden";
const PREV_HIDDEN_ATTR = "data-qnr-prev-hidden";
const ARTICLE_ATTR = "data-qnr-clean-article";
const ROOT_CLASS = "qnr-clean-mode";
const DARK_CLASS = "qnr-clean-dark";
const HIDDEN_CLASS = "qnr-clean-hidden";
const ARTICLE_CLASS = "qnr-clean-article";

export interface ApplyMetrics {
  hiddenCount: number;
  selectorHits: Record<string, number>;
  articleFound: boolean;
  rulePackId: string;
}

export interface ApplyStatus {
  applied: boolean;
  rulePackId: string | null;
  hiddenCount: number;
}

export class ApplyPipeline {
  private readonly doc: Document;
  private applied = false;
  private rulePackId: string | null = null;
  private articleRoot: HTMLElement | null = null;
  private lastMetrics: ApplyMetrics | null = null;

  constructor(doc: Document) {
    this.doc = doc;
  }

  public getStatus(): ApplyStatus {
    return {
      applied: this.applied,
      rulePackId: this.rulePackId,
      hiddenCount: this.lastMetrics?.hiddenCount ?? 0
    };
  }

  public getLastMetrics(): ApplyMetrics | null {
    return this.lastMetrics;
  }

  public apply(
    rulePack: RulePack,
    siteSettings: EffectiveSiteSettings,
    globalSettings: GlobalSettings
  ): ApplyMetrics {
    this.unapply();

    this.articleRoot = this.safeFindArticleRoot(rulePack);
    if (this.articleRoot) {
      this.articleRoot.classList.add(ARTICLE_CLASS);
      this.articleRoot.setAttribute(ARTICLE_ATTR, "1");
    }

    const selectors = Array.from(
      new Set([...rulePack.dom.hideSelectors, ...siteSettings.customHideSelectors])
    );

    const selectorHits: Record<string, number> = {};
    let hiddenCount = 0;

    for (const selector of selectors) {
      try {
        const nodes = this.doc.querySelectorAll<HTMLElement>(selector);
        selectorHits[selector] = nodes.length;

        nodes.forEach((node) => {
          if (this.shouldSkipHiding(node)) {
            return;
          }
          if (node.getAttribute(HIDDEN_ATTR) === "1") {
            return;
          }

          // Fallback: hide via native [hidden] so cleanup works even if injected CSS is blocked.
          node.setAttribute(PREV_HIDDEN_ATTR, node.hidden ? "1" : "0");
          node.hidden = true;
          node.classList.add(HIDDEN_CLASS);
          node.setAttribute(HIDDEN_ATTR, "1");
          hiddenCount += 1;
        });
      } catch {
        selectorHits[selector] = -1;
      }
    }

    this.injectStyle(globalSettings, rulePack.css);

    const root = this.doc.documentElement;
    root.classList.add(ROOT_CLASS);
    root.classList.remove(DARK_CLASS);

    this.applied = true;
    this.rulePackId = rulePack.metadata.id;
    this.lastMetrics = {
      hiddenCount,
      selectorHits,
      articleFound: Boolean(this.articleRoot),
      rulePackId: rulePack.metadata.id
    };

    return this.lastMetrics;
  }

  public unapply(): void {
    this.doc.documentElement.classList.remove(ROOT_CLASS);
    this.doc.documentElement.classList.remove(DARK_CLASS);

    this.doc.querySelectorAll<HTMLElement>(`[${HIDDEN_ATTR}="1"]`).forEach((node) => {
      const wasHidden = node.getAttribute(PREV_HIDDEN_ATTR) === "1";
      if (!wasHidden) {
        node.hidden = false;
      }
      node.removeAttribute(PREV_HIDDEN_ATTR);
      node.classList.remove(HIDDEN_CLASS);
      node.removeAttribute(HIDDEN_ATTR);
    });

    this.doc.querySelectorAll<HTMLElement>(`[${ARTICLE_ATTR}="1"]`).forEach((node) => {
      node.classList.remove(ARTICLE_CLASS);
      node.removeAttribute(ARTICLE_ATTR);
    });

    const style = this.doc.getElementById(STYLE_ID);
    if (style && style.parentNode) {
      style.parentNode.removeChild(style);
    }

    this.applied = false;
    this.rulePackId = null;
    this.articleRoot = null;
    this.lastMetrics = null;
  }

  private safeFindArticleRoot(rulePack: RulePack): HTMLElement | null {
    try {
      return rulePack.detection.findArticleRoot(this.doc);
    } catch {
      return null;
    }
  }

  private shouldSkipHiding(node: HTMLElement): boolean {
    const criticalTags = new Set(["HTML", "BODY", "MAIN"]);
    if (criticalTags.has(node.tagName)) {
      return true;
    }

    if (this.articleRoot && node === this.articleRoot) {
      return true;
    }

    if (this.articleRoot && node.contains(this.articleRoot)) {
      return true;
    }

    return false;
  }

  private injectStyle(globalSettings: GlobalSettings, siteCss: string): void {
    const existing = this.doc.getElementById(STYLE_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    const style = this.doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = this.buildBaseCss(globalSettings) + "\n" + siteCss;
    this.doc.head.appendChild(style);
  }

  private buildBaseCss(globalSettings: GlobalSettings): string {
    return `
:root {
  --qnr-font-size: ${globalSettings.fontSizePx}px;
  --qnr-line-height: ${globalSettings.lineHeight};
  --qnr-max-width: ${globalSettings.maxWidthPx}px;
  --qnr-paragraph-spacing: ${globalSettings.paragraphSpacingEm}em;
}

html.${ROOT_CLASS} body {
  background: #f7f7f5 !important;
  color: #171717 !important;
  font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif !important;
}

html.${ROOT_CLASS},
html.${ROOT_CLASS} body {
  overflow-x: hidden !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} body {
  background: #101316 !important;
  color: #e8edf2 !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} {
  color-scheme: dark !important;
}

.${HIDDEN_CLASS} {
  display: none !important;
}

.${ARTICLE_CLASS} {
  width: 100% !important;
  max-width: var(--qnr-max-width) !important;
  box-sizing: border-box !important;
  margin-inline: auto !important;
  padding-inline: 18px !important;
}

html.${ROOT_CLASS} .${ARTICLE_CLASS} p {
  font-size: var(--qnr-font-size) !important;
  line-height: var(--qnr-line-height) !important;
  margin-block: 0  var(--qnr-paragraph-spacing) !important;
  letter-spacing: 0.01em;
}

html.${ROOT_CLASS} .${ARTICLE_CLASS} h1,
html.${ROOT_CLASS} .${ARTICLE_CLASS} h2,
html.${ROOT_CLASS} .${ARTICLE_CLASS} h3 {
  line-height: 1.35 !important;
}

html.${ROOT_CLASS} .${ARTICLE_CLASS} img,
html.${ROOT_CLASS} .${ARTICLE_CLASS} video {
  max-width: 100% !important;
  height: auto !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS},
html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} p {
  color: #e8edf2 !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} h1,
html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} h2,
html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} h3 {
  color: #f6f9fc !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} a {
  color: #86c7ff !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} a:visited {
  color: #c3a7ff !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} blockquote {
  border-inline-start: 3px solid #436180 !important;
  background: #182029 !important;
  color: #dce6f1 !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} hr {
  border-color: #33404c !important;
}

html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} figcaption,
html.${ROOT_CLASS}.${DARK_CLASS} .${ARTICLE_CLASS} [class*='caption'] {
  color: #b6c0cb !important;
}

@media (max-width: 900px) {
  .${ARTICLE_CLASS} {
    max-width: 100% !important;
    padding-inline: 14px !important;
  }

  html.${ROOT_CLASS} .${ARTICLE_CLASS} p {
    font-size: calc(var(--qnr-font-size) - 1px) !important;
  }
}
`;
  }

}
