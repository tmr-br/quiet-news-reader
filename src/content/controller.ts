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

export interface ContentControllerDeps {
  chromeApi?: typeof chrome;
  doc?: Document;
  loc?: Location;
  pipeline?: ApplyPipeline;
  getSettingsFn?: typeof getSettings;
  startPageObserverFn?: typeof startPageObserver;
  toEffectiveSiteSettingsFn?: typeof toEffectiveSiteSettings;
  matchRulePackFn?: typeof matchRulePack;
  matchesWildcardPatternsFn?: typeof matchesWildcardPatterns;
  resolveSiteKeyFn?: typeof resolveSiteKey;
  urlCtor?: typeof URL;
}

export interface ContentController {
  init: () => void;
  evaluate: (reason: string) => Promise<void>;
  currentStatus: () => ContentStatus;
  handleMessage: (
    message: ContentMessage,
    sendResponse: (response?: unknown) => void
  ) => boolean;
  getManualOverride: () => boolean | null;
  setManualOverride: (next: boolean | null) => void;
}

export function createContentController(
  deps: ContentControllerDeps = {}
): ContentController {
  const chromeApi = deps.chromeApi ?? chrome;
  const doc = deps.doc ?? document;
  const loc = deps.loc ?? location;
  const pipeline = deps.pipeline ?? new ApplyPipeline(doc);
  const getSettingsFn = deps.getSettingsFn ?? getSettings;
  const startPageObserverFn = deps.startPageObserverFn ?? startPageObserver;
  const toEffectiveSiteSettingsFn =
    deps.toEffectiveSiteSettingsFn ?? toEffectiveSiteSettings;
  const matchRulePackFn = deps.matchRulePackFn ?? matchRulePack;
  const matchesWildcardPatternsFn =
    deps.matchesWildcardPatternsFn ?? matchesWildcardPatterns;
  const resolveSiteKeyFn = deps.resolveSiteKeyFn ?? resolveSiteKey;
  const URLCtor = deps.urlCtor ?? URL;

  let manualOverride: boolean | null = null;
  let lastEvaluatedUrl = loc.href;

  async function evaluate(reason: string): Promise<void> {
    const currentUrl = loc.href;
    const pack = matchRulePackFn(currentUrl);

    if (!pack) {
      pipeline.unapply();
      return;
    }

    const settings = await getSettingsFn();
    const hostname = new URLCtor(currentUrl).hostname;
    const siteSettings = toEffectiveSiteSettingsFn(settings, resolveSiteKeyFn(hostname));

    if (!siteSettings.enabled) {
      pipeline.unapply();
      return;
    }

    if (matchesWildcardPatternsFn(currentUrl, siteSettings.excludePatterns)) {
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
    const supported = matchRulePackFn(loc.href) !== null;

    return {
      supported,
      applied: status.applied,
      rulePackId: status.rulePackId,
      lastUrl: loc.href,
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

  function init(): void {
    if (chromeApi.runtime?.onMessage?.addListener) {
      chromeApi.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
        if (!message || typeof message !== "object" || !("type" in message)) {
          return false;
        }
        return handleMessage(message as ContentMessage, sendResponse);
      });
    }

    if (chromeApi.storage?.onChanged?.addListener) {
      chromeApi.storage.onChanged.addListener(() => {
        void evaluate("storage-change");
      });
    }

    startPageObserverFn({
      onChange: (reason) => {
        if (loc.href !== lastEvaluatedUrl) {
          lastEvaluatedUrl = loc.href;
          manualOverride = null;
        }
        void evaluate(reason);
      }
    });

    if (doc.readyState === "loading") {
      doc.addEventListener(
        "DOMContentLoaded",
        () => {
          void evaluate("dom-content-loaded");
        },
        { once: true }
      );
    } else {
      void evaluate("startup");
    }
  }

  return {
    init,
    evaluate,
    currentStatus,
    handleMessage,
    getManualOverride: () => manualOverride,
    setManualOverride: (next) => {
      manualOverride = next;
    }
  };
}
