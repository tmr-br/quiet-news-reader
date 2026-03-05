import { mainichiRulePack } from "./mainichi";
import type { RulePack } from "./types";

const RULE_PACKS: RulePack[] = [mainichiRulePack];

function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function matchesWildcard(url: string, pattern: string): boolean {
  return wildcardToRegExp(pattern).test(url);
}

export function matchesWildcardPatterns(url: string, patterns: string[]): boolean {
  return patterns.some((pattern) => matchesWildcard(url, pattern));
}

function matchesHostname(hostname: string, hostRules: string[]): boolean {
  const normalized = hostname.toLowerCase();
  return hostRules.some((hostRule) => {
    const candidate = hostRule.toLowerCase();
    return normalized === candidate || normalized.endsWith(`.${candidate}`);
  });
}

export function resolveSiteKey(hostname: string): string {
  const normalized = hostname.toLowerCase();
  for (const pack of RULE_PACKS) {
    if (matchesHostname(normalized, pack.metadata.hostnames)) {
      return pack.metadata.primaryHostname;
    }
  }
  return normalized;
}

export function getRulePacks(): RulePack[] {
  return RULE_PACKS;
}

export function matchRulePack(urlString: string): RulePack | null {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return null;
  }

  for (const pack of RULE_PACKS) {
    if (!matchesHostname(url.hostname, pack.metadata.hostnames)) {
      continue;
    }

    if (!matchesWildcardPatterns(urlString, pack.metadata.urlIncludePatterns)) {
      continue;
    }

    if (matchesWildcardPatterns(urlString, pack.metadata.urlExcludePatterns)) {
      continue;
    }

    return pack;
  }

  return null;
}

export function isSupportedUrl(urlString: string): boolean {
  return matchRulePack(urlString) !== null;
}
