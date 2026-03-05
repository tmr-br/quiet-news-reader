import { ApplyPipeline } from "../core/apply";
import {
  MESSAGE_TYPES,
  type ContentMessage,
  type ContentStatus
} from "../core/messaging";
import { getSettings } from "../core/storage";
import { startPageObserver } from "../core/observer";
import { toEffectiveSiteSettings } from "../core/types";
import {
  matchRulePack,
  matchesWildcardPatterns,
  resolveSiteKey
} from "../rules/registry";

const pipeline = new ApplyPipeline(document);

let manualOverride: boolean | null = null;
let lastEvaluatedUrl = location.href;

async function evaluate(reason: string): Promise<void> {
  const currentUrl = location.href;
  const pack = matchRulePack(currentUrl);

  if (!pack) {
    pipeline.unapply();
    return;
  }

  const settings = await getSettings();
  const hostname = new URL(currentUrl).hostname;
  const siteSettings = toEffectiveSiteSettings(settings, resolveSiteKey(hostname));

  if (!siteSettings.enabled) {
    pipeline.unapply();
    return;
  }

  if (matchesWildcardPatterns(currentUrl, siteSettings.excludePatterns)) {
    pipeline.unapply();
    return;
  }

  const shouldApply = manualOverride ?? siteSettings.autoApply;
  if (!shouldApply) {
    pipeline.unapply();
    return;
  }

  const metrics = pipeline.apply(pack, siteSettings, settings.global);
  if (!metrics.articleFound) {
    pipeline.unapply();
    if (settings.global.debugMode) {
      console.info("[QNR] skipped: article root not found", {
        reason,
        url: currentUrl,
        pack: pack.metadata.id
      });
    }
    return;
  }

  if (settings.global.debugMode) {
    console.info("[QNR] apply", {
      reason,
      url: currentUrl,
      pack: pack.metadata.id,
      hiddenCount: metrics.hiddenCount,
      selectorHits: metrics.selectorHits,
      debugSelectors: pack.debugSelectors
    });
  }
}

function currentStatus(): ContentStatus {
  const status = pipeline.getStatus();
  const supported = matchRulePack(location.href) !== null;

  return {
    supported,
    applied: status.applied,
    rulePackId: status.rulePackId,
    lastUrl: location.href,
    hiddenCount: status.hiddenCount
  };
}

function handleMessage(
  message: ContentMessage,
  sendResponse: (response?: unknown) => void
): boolean {
  if (message.type === MESSAGE_TYPES.CONTENT_GET_STATUS) {
    sendResponse(currentStatus());
    return true;
  }

  if (message.type === MESSAGE_TYPES.CONTENT_TOGGLE) {
    void (async () => {
      manualOverride = !pipeline.getStatus().applied;
      await evaluate("toggle-message");
      sendResponse(currentStatus());
    })();
    return true;
  }

  if (message.type === MESSAGE_TYPES.CONTENT_REEVALUATE) {
    void (async () => {
      await evaluate("reevaluate-message");
      sendResponse(currentStatus());
    })();
    return true;
  }

  return false;
}

if (chrome.runtime?.onMessage?.addListener) {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!message || typeof message !== "object" || !("type" in message)) {
      return false;
    }
    return handleMessage(message as ContentMessage, sendResponse);
  });
}

if (chrome.storage?.onChanged?.addListener) {
  chrome.storage.onChanged.addListener(() => {
    void evaluate("storage-change");
  });
}

startPageObserver({
  onChange: (reason) => {
    if (location.href !== lastEvaluatedUrl) {
      lastEvaluatedUrl = location.href;
      manualOverride = null;
    }
    void evaluate(reason);
  }
});

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      void evaluate("dom-content-loaded");
    },
    { once: true }
  );
} else {
  void evaluate("startup");
}
