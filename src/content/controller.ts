import { ApplyPipeline } from "../core/apply";
import {
  MESSAGE_TYPES,
  type ContentMessage,
  type ContentStatus
} from "../core/messaging";
import { PreloadPipeline } from "../core/preload";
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
  preloadPipeline?: PreloadPipeline;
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
  const preloadPipeline = deps.preloadPipeline ?? new PreloadPipeline(doc);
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
  let refreshSequence = 0;

  async function refresh(reason: string, phase: "auto" | "full" = "auto"): Promise<void> {
    const sequence = ++refreshSequence;
    const currentUrl = loc.href;
    const pack = matchRulePackFn(currentUrl);

    if (!pack) {
      if (sequence !== refreshSequence || currentUrl !== loc.href) {
        return;
      }
      preloadPipeline.clear();
      pipeline.unapply();
      return;
    }

    const settings = await getSettingsFn();
    if (sequence !== refreshSequence || currentUrl !== loc.href) {
      return;
    }
    const hostname = new URLCtor(currentUrl).hostname;
    const siteSettings = toEffectiveSiteSettingsFn(settings, resolveSiteKeyFn(hostname));

    if (!siteSettings.enabled) {
      preloadPipeline.clear();
      pipeline.unapply();
      return;
    }

    if (matchesWildcardPatternsFn(currentUrl, siteSettings.excludePatterns)) {
      preloadPipeline.clear();
      pipeline.unapply();
      return;
    }

    const shouldApply = manualOverride ?? siteSettings.autoApply;
    if (!shouldApply) {
      preloadPipeline.clear();
      pipeline.unapply();
      return;
    }

    if (phase === "auto" && doc.readyState === "loading") {
      preloadPipeline.apply(pack, siteSettings, settings.global);
      return;
    }

    const metrics = pipeline.apply(pack, siteSettings, settings.global);
    if (!metrics.articleFound) {
      pipeline.unapply();
      preloadPipeline.apply(pack, siteSettings, settings.global);
      if (settings.global.debugMode) {
        console.info("[QNR] skipped: article root not found", {
          reason,
          url: currentUrl,
          pack: pack.metadata.id
        });
      }
      return;
    }

    preloadPipeline.clear();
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

  async function evaluate(reason: string): Promise<void> {
    await refresh(reason, "full");
  }

  function currentStatus(): ContentStatus {
    const status = pipeline.getStatus();
    const supported = matchRulePackFn(loc.href) !== null;
    const applied = status.applied || preloadPipeline.isApplied();

    return {
      supported,
      applied,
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
        manualOverride = !(pipeline.getStatus().applied || preloadPipeline.isApplied());
        await refresh("toggle-message", "full");
        sendResponse(currentStatus());
      })();
      return true;
    }

    if (message.type === MESSAGE_TYPES.CONTENT_REEVALUATE) {
      void (async () => {
        await refresh("reevaluate-message", "full");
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
        void refresh("storage-change");
      });
    }

    startPageObserverFn({
      onChange: (reason) => {
        if (loc.href !== lastEvaluatedUrl) {
          lastEvaluatedUrl = loc.href;
          manualOverride = null;
        }
        void refresh(reason);
      }
    });

    if (doc.readyState === "loading") {
      void refresh("startup");
      doc.addEventListener(
        "DOMContentLoaded",
        () => {
          void refresh("dom-content-loaded", "full");
        },
        { once: true }
      );
    } else {
      void refresh("startup", "full");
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
