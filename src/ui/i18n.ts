export function t(key: string, substitutions?: string | string[]): string {
  try {
    const message = chrome.i18n?.getMessage?.(key, substitutions as string | string[]);
    if (message) {
      return message;
    }
  } catch {
    // Ignore and fallback to key.
  }
  return key;
}

function localizeText(root: ParentNode): void {
  const elements = root.querySelectorAll<HTMLElement>("[data-i18n]");
  elements.forEach((element) => {
    const key = element.dataset.i18n;
    if (!key) {
      return;
    }
    element.textContent = t(key);
  });
}

function localizeAttributes(root: ParentNode): void {
  const titleElements = root.querySelectorAll<HTMLElement>("[data-i18n-title]");
  titleElements.forEach((element) => {
    const key = element.dataset.i18nTitle;
    if (!key) {
      return;
    }
    element.title = t(key);
  });

  const placeholderElements = root.querySelectorAll<HTMLElement>(
    "[data-i18n-placeholder]"
  );
  placeholderElements.forEach((element) => {
    const key = element.dataset.i18nPlaceholder;
    if (!key) {
      return;
    }

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      element.placeholder = t(key);
    }
  });
}

export function applyI18n(root: ParentNode = document): void {
  localizeText(root);
  localizeAttributes(root);
}
