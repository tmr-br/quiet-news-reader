# AGENTS.md

## Project Overview

Quiet News Reader is a Manifest V3 Chrome extension that adds a clean reading mode to supported news article pages.

- Current support includes `mainichi.jp`, `asahi.com`, `yomiuri.co.jp`, `sankei.com`, `nikkei.com`, `tokyo-np.co.jp`, `chunichi.co.jp`, and `hokkaido-np.co.jp`.
- The product improves readability through DOM and CSS changes only.
- Do not add paywall bypassing, scraping pipelines, article redistribution, or external backend dependencies.

## Local Development

Requirements:

- Node.js `>= 18`

Install dependencies:

```bash
pnpm install
```

Build:

```bash
pnpm build
```

Watch mode:

```bash
pnpm dev
```

Type check:

```bash
pnpm typecheck
```

Test:

```bash
pnpm test
```

Load in Chrome:

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click `Load unpacked`.
4. Select this repository's `dist/` directory.

After code changes, rebuild `dist/` and reload the unpacked extension.

## Verification

Minimum verification after changes:

1. `pnpm test`
2. `pnpm typecheck`
3. `pnpm build`

- If you change reading-mode behavior, verify apply and unapply on a Mainichi article page and at least one newly supported newspaper site.
- If you change popup, background, or messaging behavior, verify toolbar toggling and the `Ctrl+Shift+L` / `Command+Shift+L` shortcut.
- If you change settings behavior, verify persistence and restore after reload.

## Implementation Guidelines

- Keep DOM changes reversible. Extension-added state must be removable cleanly.
- Be conservative with hide selectors. Do not hide the article body or its ancestors.
- Prefer defensive, idempotent behavior for page re-evaluation.
- If you add a new supported site, update both the rule registration and the manifest URL coverage.
- Preserve settings compatibility unless a schema change is explicitly intended.
