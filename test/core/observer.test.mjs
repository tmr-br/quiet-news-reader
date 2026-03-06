import assert from "node:assert/strict";
import test from "node:test";

import { startPageObserver } from "../../src/core/observer.ts";

function createFakeObserverEnv(initialUrl = "https://example.com/a", withBody = true) {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const listeners = new Map();
  const mutationObservers = [];

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.connected = false;
      mutationObservers.push(this);
    }

    observe(target, options) {
      this.target = target;
      this.options = options;
      this.connected = true;
    }

    disconnect() {
      this.connected = false;
    }

    trigger() {
      if (this.connected) {
        this.callback([]);
      }
    }
  }

  const window = {
    setTimeout(callback, delay) {
      const id = nextId++;
      timers.set(id, { type: "timeout", at: now + delay, delay, callback });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    setInterval(callback, delay) {
      const id = nextId++;
      timers.set(id, { type: "interval", at: now + delay, delay, callback });
      return id;
    },
    clearInterval(id) {
      timers.delete(id);
    },
    addEventListener(type, handler) {
      const current = listeners.get(type) ?? [];
      current.push(handler);
      listeners.set(type, current);
    },
    removeEventListener(type, handler) {
      const current = listeners.get(type) ?? [];
      listeners.set(
        type,
        current.filter((entry) => entry !== handler)
      );
    }
  };

  const document = { body: withBody ? {} : null, documentElement: {} };
  const location = { href: initialUrl };

  function runDueTimers(targetTime) {
    while (true) {
      let dueId = null;
      let dueTimer = null;
      for (const [id, timer] of timers) {
        if (timer.at <= targetTime && (!dueTimer || timer.at < dueTimer.at)) {
          dueId = id;
          dueTimer = timer;
        }
      }

      if (!dueTimer || dueId === null) {
        break;
      }

      now = dueTimer.at;
      if (dueTimer.type === "timeout") {
        timers.delete(dueId);
      } else {
        dueTimer.at += dueTimer.delay;
      }
      dueTimer.callback();
    }
    now = targetTime;
  }

  return {
    install() {
      globalThis.window = window;
      globalThis.document = document;
      globalThis.location = location;
      globalThis.MutationObserver = FakeMutationObserver;
    },
    advance(ms) {
      runDueTimers(now + ms);
    },
    dispatch(type) {
      for (const handler of listeners.get(type) ?? []) {
        handler();
      }
    },
    setUrl(nextUrl) {
      location.href = nextUrl;
    },
    setBody(nextBody) {
      document.body = nextBody;
    },
    triggerMutation() {
      for (const observer of mutationObservers) {
        observer.trigger();
      }
    }
  };
}

test("startPageObserver debounces mutation callbacks", () => {
  const env = createFakeObserverEnv();
  env.install();
  const reasons = [];

  startPageObserver({
    debounceMs: 100,
    urlPollMs: 500,
    onChange: (reason) => reasons.push(reason)
  });

  env.triggerMutation();
  env.triggerMutation();
  env.advance(99);
  assert.deepEqual(reasons, []);
  env.advance(1);
  assert.deepEqual(reasons, ["mutation"]);
});

test("startPageObserver reacts to url changes and history events", () => {
  const env = createFakeObserverEnv();
  env.install();
  const reasons = [];

  const handle = startPageObserver({
    debounceMs: 50,
    urlPollMs: 100,
    onChange: (reason) => reasons.push(reason)
  });

  env.setUrl("https://example.com/b");
  env.advance(100);
  env.advance(50);
  env.dispatch("popstate");
  env.advance(50);
  env.dispatch("hashchange");
  env.advance(50);

  assert.deepEqual(reasons, ["url-change", "history", "history"]);

  handle.disconnect();
});

test("disconnect stops future observer callbacks", () => {
  const env = createFakeObserverEnv();
  env.install();
  const reasons = [];

  const handle = startPageObserver({
    debounceMs: 50,
    urlPollMs: 100,
    onChange: (reason) => reasons.push(reason)
  });

  handle.disconnect();
  env.triggerMutation();
  env.setUrl("https://example.com/c");
  env.dispatch("popstate");
  env.advance(500);

  assert.deepEqual(reasons, []);
});

test("startPageObserver waits for body before starting the DOM observer", () => {
  const env = createFakeObserverEnv("https://example.com/a", false);
  env.install();
  const reasons = [];

  startPageObserver({
    debounceMs: 50,
    urlPollMs: 100,
    onChange: (reason) => reasons.push(reason)
  });

  env.triggerMutation();
  env.advance(100);
  assert.deepEqual(reasons, []);

  env.setBody({});
  env.triggerMutation();
  env.triggerMutation();
  env.advance(50);

  assert.deepEqual(reasons, ["mutation"]);
});
