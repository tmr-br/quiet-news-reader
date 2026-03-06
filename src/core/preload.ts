import type { EffectiveSiteSettings, GlobalSettings } from "./types";
import type { RulePack } from "../rules/types";

const CLEAN_MODE_CLASS = "qnr-clean-mode";
export const PRELOAD_CLASS = "qnr-clean-preload";
export const PRELOAD_STYLE_ID = "qnr-clean-preload-style";

function appendStyle(doc: Document, style: HTMLStyleElement): void {
  if (doc.head) {
    doc.head.appendChild(style);
    return;
  }

  if (doc.documentElement) {
    doc.documentElement.appendChild(style);
  }
}

function rewriteScope(css: string): string {
  return css.replaceAll(`html.${CLEAN_MODE_CLASS}`, `html.${PRELOAD_CLASS}`);
}

function buildVarsCss(globalSettings: GlobalSettings): string {
  return `
:root {
  --qnr-font-size: ${globalSettings.fontSizePx}px;
  --qnr-line-height: ${globalSettings.lineHeight};
  --qnr-max-width: ${globalSettings.maxWidthPx}px;
  --qnr-paragraph-spacing: ${globalSettings.paragraphSpacingEm}em;
}

html.${PRELOAD_CLASS},
html.${PRELOAD_CLASS} body {
  overflow-x: hidden !important;
}
`.trim();
}

function buildHideCss(selectors: string[]): string {
  return selectors
    .map((selector) => {
      return `html.${PRELOAD_CLASS} ${selector} {
  display: none !important;
}`;
    })
    .join("\n\n");
}

export function buildPreloadCss(
  rulePack: RulePack,
  siteSettings: EffectiveSiteSettings,
  globalSettings: GlobalSettings
): string {
  const selectors = Array.from(
    new Set([...rulePack.dom.hideSelectors, ...siteSettings.customHideSelectors])
  );

  return [buildVarsCss(globalSettings), buildHideCss(selectors), rewriteScope(rulePack.css)]
    .filter((block) => block.trim().length > 0)
    .join("\n\n");
}

export class PreloadPipeline {
  private readonly doc: Document;

  constructor(doc: Document) {
    this.doc = doc;
  }

  public isApplied(): boolean {
    return this.doc.documentElement.classList.contains(PRELOAD_CLASS);
  }

  public apply(
    rulePack: RulePack,
    siteSettings: EffectiveSiteSettings,
    globalSettings: GlobalSettings
  ): void {
    const css = buildPreloadCss(rulePack, siteSettings, globalSettings);
    if (!css.trim()) {
      this.clear();
      return;
    }

    let style = this.doc.getElementById(PRELOAD_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = this.doc.createElement("style");
      style.id = PRELOAD_STYLE_ID;
      appendStyle(this.doc, style);
    }

    style.textContent = css;
    this.doc.documentElement.classList.add(PRELOAD_CLASS);
  }

  public clear(): void {
    this.doc.documentElement.classList.remove(PRELOAD_CLASS);

    const style = this.doc.getElementById(PRELOAD_STYLE_ID);
    if (style && style.parentNode) {
      style.parentNode.removeChild(style);
    }
  }
}
