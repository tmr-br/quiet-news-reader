# Quiet News Reader (Chrome Extension, MV3)

Quiet News Reader is a Manifest V3 Chrome Extension that adds a **Clean Reading Mode** to supported news sites.

## What it does

- Improves readability on supported article pages with DOM/CSS only.
- Hides visual clutter modules (rankings, related/recommended blocks, social/share widgets, ad containers).
- Applies typography/layout improvements (font size, line height, readable width, spacing).
- Supports one-click toggle per tab from toolbar popup or keyboard shortcut.
- Supports per-site enable/disable and auto-apply settings.

## What it does NOT do

- No paywall bypass.
- No extraction or redistribution of article content.
- No re-hosting/scraping pipeline.
- No external server required.
- No browsing-history tracking beyond domain-level settings needed for extension behavior.

## Current supported sites

- `mainichi.jp`
- `asahi.com`
- `yomiuri.co.jp`
- `sankei.com`
- `nikkei.com`
- `tokyo-np.co.jp`
- `chunichi.co.jp`
- `hokkaido-np.co.jp`

## Architecture

- `src/rules/*`: RulePack definitions and matcher registry.
- `src/core/apply.ts`: idempotent apply/unapply pipeline (soft hide via class/attribute + style tag injection).
- `src/core/storage.ts`: settings persistence (`chrome.storage.sync` preferred, local fallback).
- `src/core/messaging.ts`: shared message contract between popup/background/content.
- `src/core/observer.ts`: DOM + URL change observer for SPA-like navigation.
- `src/content/index.ts`: content runtime orchestration.
- `src/background.ts`: action/hotkey handling and tab-context bridge.
- `src/ui/popup.*`: quick controls.
- `src/ui/options.*`: global and per-site advanced settings.

## Local development

### 1. Install dependencies

```bash
pnpm install
```

### 2. Build

```bash
pnpm build
```

Output is generated to `dist/`.

### 3. Load as unpacked extension

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this project's `dist/` directory

## Development watch mode

```bash
pnpm dev
```

## Tests

```bash
pnpm test
```

Site-specific smoke coverage lives in `test/rules/site-fixtures.test.mjs` with representative HTML
fixtures under `test/fixtures/sites/`. When adding or retuning a supported newspaper, update the
corresponding fixture so selector regressions are caught in CI.

Nightly live smoke runs in GitHub Actions via `.github/workflows/nightly-live-smoke.yml`. It builds
the extension, loads `dist/` as an unpacked Chromium extension through Playwright, opens one live
article URL per supported newspaper, and stores screenshots/HTML/trace files under
`test-results/live-smoke/`.

## Keyboard shortcut

- Command name: `toggle-clean-mode`
- Default:
  - Windows/Linux: `Ctrl+Shift+L`
  - macOS: `Command+Shift+L`

## Selector tuning notes

Supported news sites can change their DOM. If layout breaks:

1. Open Options page.
2. Enable **Debug mode**.
3. Reload the page and inspect console logs (`[QNR] apply`) to see selector hit counts.
4. Adjust per-site `Custom hide selectors` and `Exclude URL patterns`.

## Add a new site RulePack

1. Create `src/rules/<site>.ts` exporting a `RulePack`.
2. Define:
   - `metadata` (`id`, `name`, `hostnames`, include/exclude patterns)
   - `dom.hideSelectors`
   - `css`
   - `detection.findArticleRoot`
   - `debugSelectors`
3. Register it in `src/rules/registry.ts`.
4. Add domain to `manifest.json` (`host_permissions` + `content_scripts.matches`).
5. Rebuild and reload extension.

## Notes on safety

- Unapply restores by removing extension-added classes/attributes/style tags.
- DOM operations are defensive and idempotent.
- No network request blocking and no script tampering intended for paywall circumvention.
