export interface PageObserverHandle {
  disconnect: () => void;
}

interface ObserverOptions {
  onChange: (reason: string) => void;
  debounceMs?: number;
  urlPollMs?: number;
}

export function startPageObserver(options: ObserverOptions): PageObserverHandle {
  const debounceMs = options.debounceMs ?? 350;
  const urlPollMs = options.urlPollMs ?? 900;
  let lastUrl = location.href;
  let timer: number | undefined;

  const schedule = (reason: string) => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      timer = undefined;
      options.onChange(reason);
    }, debounceMs);
  };

  const mutationObserver = new MutationObserver(() => {
    schedule("mutation");
  });

  const bootstrapObserver = new MutationObserver(() => {
    startMutationObserver();
  });

  const startMutationObserver = (): boolean => {
    if (!document.body) {
      return false;
    }
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
    bootstrapObserver.disconnect();
    return true;
  };

  if (!startMutationObserver() && document.documentElement) {
    bootstrapObserver.observe(document.documentElement, {
      childList: true
    });
  }

  const urlTimer = window.setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      schedule("url-change");
    }
  }, urlPollMs);

  const historyHandler = () => schedule("history");
  window.addEventListener("popstate", historyHandler);
  window.addEventListener("hashchange", historyHandler);

  return {
    disconnect: () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
      window.clearInterval(urlTimer);
      bootstrapObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("popstate", historyHandler);
      window.removeEventListener("hashchange", historyHandler);
    }
  };
}
