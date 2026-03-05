export interface RulePackMetadata {
  id: string;
  name: string;
  primaryHostname: string;
  hostnames: string[];
  urlIncludePatterns: string[];
  urlExcludePatterns: string[];
}

export interface RulePackDomRules {
  hideSelectors: string[];
}

export interface RulePackDetection {
  findArticleRoot: (doc: Document) => HTMLElement | null;
}

export interface RulePack {
  metadata: RulePackMetadata;
  dom: RulePackDomRules;
  css: string;
  detection: RulePackDetection;
  debugSelectors: string[];
}
