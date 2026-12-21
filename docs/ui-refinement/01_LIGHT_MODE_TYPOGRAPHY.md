# 01 — Light Mode Typography

> Scope: light-theme readability and hierarchy only. Dark theme tokens were not changed.
> All contrast values below were computed with the WCAG 2.x relative-luminance formula
> (`contrast_check.py`, executed 2026-12-19).

## Problem

Light mode looked washed out: `--label` was pure black but `--label-2` (50% black) and
`--label-3` (25% black) were extremely faded, semantic colors reused dark-theme values
(`#28cd41` green on white is ~2:1), and many components bypassed the tokens entirely with
hardcoded Tailwind palette classes (`text-white`, `text-gray-500`,
`text-emerald-600 dark:text-emerald-300`, ...) that were tuned for dark mode.

## Updated tokens (`frontend/src/index.css`, `html.light`)

| Token | Before | After | Contrast on white |
|---|---|---|---|
| `--label` | `rgb(0 0 0 / 1)` | `#16191e` (rich charcoal) | **17.6:1** |
| `--label-2` | `rgb(0 0 0 / .50)` | `#4a5260` | **7.9:1** |
| `--label-3` | `rgb(0 0 0 / .25)` | `#5f6773` | **5.6:1** (4.7:1 on raised inputs) |
| `--color-accent` | `#007aff` | `#0062d6` | **5.7:1** |
| `--color-profit` | `#28cd41` | `#0c7a35` | **5.5:1** |
| `--color-loss` | `#ff3b30` | `#c81e1e` | **5.7:1** |
| `--color-warn` | (none) | `#8a5300` | **6.3:1** |
| `--color-violet` | `#af52de` | `#7c3aed` | **5.7:1** |
| `--surface-bg` base | `#f5f5f7` | `#f3f4f7` | — |
| `--raised-bg` | `#f0f0f3` | `#eef0f4` | — |
| `--line-color` | `rgba(0,0,0,.08)` | `rgba(0,0,0,.10)` | — |
| `--line-bright` | `rgba(0,0,0,.14)` | `rgba(0,0,0,.18)` | — |

The hierarchy is preserved: primary (17.6:1) > secondary (7.9:1) > tertiary/placeholder
(5.6:1), all above the 4.5:1 AA threshold for normal text.

## Token-bypass sweep (44 direct color classes audited)

| Pattern | Replacement |
|---|---|
| `text-emerald-600 dark:text-emerald-300` | `text-profit` |
| `text-red-600 dark:text-red-300/400` | `text-loss` |
| `text-amber-700 dark:text-amber-300` | `text-warn` |
| badge `text-emerald-300` etc. | `text-profit` / `text-loss` / `text-warn` / `text-accent` / `text-[color:var(--color-violet)]` |
| `text-gray-500` (labels, table headers, counters) | `text-[color:var(--label-2)]` |
| `text-gray-500` (input icons, placeholders) | `text-[color:var(--label-3)]` |
| `text-gray-400` | `text-[color:var(--label-2)]` |
| `text-red-300` (login error) | `text-loss` |
| `hover:text-red-400/500` | `hover:text-loss` |

Files touched: `lib/ui.ts`, `components/ui.tsx`, `components/ErrorBoundary.tsx`,
`components/Layout.tsx`, `pages/{Login,Dashboard,Trades,TradeForm,TradeDetail,Calendar}.tsx`,
`App.tsx`.

Chart-specific fixes (`pages/Dashboard.tsx`):
- Axis ticks now use `currentColor` with the container colored by `--label-2`, so labels
  follow the theme (previously hardcoded white-ish, invisible on white).
- Tooltip uses `var(--card-bg)` / `var(--line-color)` / `var(--label)` (inline styles resolve
  CSS variables) instead of a hardcoded dark fill.
- Chart fills use mid-tone colors chosen to clear 3:1 **on both** backgrounds:
  profit `#059669`, loss `#dc2626`, neutral `#64748b`, accent `#2563eb`, violet `#8b5cf6`.
- Calendar trade dots: profit `#0a84ff`, loss `#d92626`, break-even `#6e7683` (all ≥ 3:1
  on both surfaces; legend updated to match).

## Contrast verification (executed)

`contrast_check.py` results: **33/33 pass** (12 light text pairs, 5 dark text pairs,
16 graphical-indicator pairs). Minimum margins: light tertiary text 4.58:1 (AA 4.5),
chart violet on dark 4.76:1 (AA 3.0 for graphics).

## Accessibility notes

- AA for normal text is met by every text token in both themes.
- Placeholder/tertiary text is 5.6:1 (light) - above AA, so placeholders are readable, not decorative.
- Disabled controls keep their reduced-opacity treatment (WCAG exempts inactive controls).
- No token relies on color alone; badges keep labels, dots keep a legend.
