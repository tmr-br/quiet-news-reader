import type { RulePack } from "./types";

export interface NewspaperCssOptions {
  wrapperSelectors?: string[];
  pageSelectors?: string[];
  articleSelectors?: string[];
  extraCss?: string;
}

function scopeSelectors(selectors: string[]): string {
  return selectors.map((selector) => `html.qnr-clean-mode ${selector}`).join(",\n");
}

export function firstVisibleBySelectors(doc: Document, selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const candidate = doc.querySelector<HTMLElement>(selector);
    if (!candidate) {
      continue;
    }

    const rect = candidate.getBoundingClientRect();
    const hasSize = rect.width > 0 && rect.height > 0;
    if (hasSize || candidate.offsetParent !== null) {
      return candidate;
    }
  }

  return null;
}

export function findFirstMatching(doc: Document, selectors: string[]): HTMLElement | null {
  return firstVisibleBySelectors(doc, selectors) ?? doc.querySelector<HTMLElement>(selectors.join(", "));
}

export function uniqueSelectors(...groups: string[][]): string[] {
  return Array.from(new Set(groups.flat().filter(Boolean)));
}

export function buildConservativeNewsCss(options: NewspaperCssOptions): string {
  const blocks: string[] = [];

  if (options.wrapperSelectors?.length) {
    blocks.push(`${scopeSelectors(options.wrapperSelectors)} {
  min-width: 0 !important;
  width: 100% !important;
}`);
  }

  if (options.pageSelectors?.length) {
    blocks.push(`${scopeSelectors(options.pageSelectors)} {
  width: min(100%, calc(var(--qnr-max-width) + 120px)) !important;
  max-width: calc(var(--qnr-max-width) + 120px) !important;
  margin-inline: auto !important;
  box-sizing: border-box !important;
}`);
  }

  if (options.articleSelectors?.length) {
    blocks.push(`${scopeSelectors(options.articleSelectors)} {
  width: 100% !important;
  max-width: var(--qnr-max-width) !important;
  box-sizing: border-box !important;
  margin-inline: auto !important;
  float: none !important;
}`);
  }

  blocks.push(`html.qnr-clean-mode header[role='banner'] {
  box-shadow: none !important;
}`);

  if (options.extraCss?.trim()) {
    blocks.push(options.extraCss.trim());
  }

  return `${blocks.join("\n\n")}\n`;
}

export const COMMON_NEWS_HIDE_SELECTORS = [
  "main > aside",
  "[role='main'] > aside",
  "aside",
  "[role='complementary']",
  "[class*='ranking']",
  "[id*='ranking']",
  "[class*='related']",
  "[id*='related']",
  "[class*='recommend']",
  "[id*='recommend']",
  "[class*='share']",
  "[class*='sns']",
  "[class*='social']",
  "[class*='follow']",
  "[class*='outbrain']",
  "[id*='outbrain']",
  "[class*='taboola']",
  "[id*='taboola']",
  "[class^='ad-']",
  "[class*=' ad-']",
  "[id^='ad-']",
  "[data-ad]",
  "iframe[src*='doubleclick.net']",
  "iframe[src*='adnxs.com']",
  "iframe[src*='googlesyndication.com']",
  "iframe[src*='outbrain.com']",
  "iframe[src*='taboola.com']"
];

export const COMMON_NEWS_DEBUG_SELECTORS = [
  "aside",
  "[class*='ranking']",
  "[class*='related']",
  "[class*='recommend']",
  "[class*='share']",
  "[class*='sns']",
  "[class*='social']",
  "[data-ad]"
];

export function createRulePack(
  pack: Omit<RulePack, "dom" | "debugSelectors" | "css"> & {
    dom: { hideSelectors?: string[] };
    css?: string;
    debugSelectors?: string[];
  }
): RulePack {
  return {
    ...pack,
    dom: {
      hideSelectors: uniqueSelectors(
        COMMON_NEWS_HIDE_SELECTORS,
        pack.dom.hideSelectors ?? []
      )
    },
    css: pack.css ?? "",
    debugSelectors: uniqueSelectors(
      COMMON_NEWS_DEBUG_SELECTORS,
      pack.debugSelectors ?? []
    )
  };
}
