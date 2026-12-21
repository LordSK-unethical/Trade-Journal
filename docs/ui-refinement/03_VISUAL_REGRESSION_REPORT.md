# 03 — Visual Regression Report

> Rendered and inspected in a real browser (Chromium) at 1280×920-ish viewport, 2026-12-19,
> with a seeded test account (5 trades: wins, loss, break-even, open position, screenshots).
> Dark mode was rechecked on the same screens after the light-mode changes.

## Pages tested

| Page | Light mode | Dark mode |
|---|---|---|
| Login | inspected (earlier pass; unchanged by this task) | ✅ screenshot |
| Dashboard | ✅ screenshot | ✅ screenshot |
| Trade journal (list) | ✅ screenshot | ✅ screenshot |
| New trade form | ✅ screenshot | (shared components verified via other pages) |
| Trade detail | ✅ screenshot | ✅ screenshot |
| Edit trade | same component as New (`TradeForm`), prefill verified in tests | — |
| Calendar | ✅ screenshot | ✅ screenshot |
| Settings | ✅ screenshot | (theme tiles verified when switching) |

## Light mode results

- Headings and values are deep charcoal, clearly defined on white cards.
- Secondary text (subtitles, table dates, counters) is legible instead of faded.
- Placeholders in inputs are readable (5.6:1).
- Financial values: green profits and red losses are vivid but AA-readable
  (`#0c7a35` / `#c81e1e` on white).
- Chart axes and tooltips are visible on white (previously white-on-white).
- Calendar day numbers, weekly amounts and dots are readable; the legend matches the dots.
- Badges (BUY/WIN/LOSS/OPEN/CLOSED) keep their tinted backgrounds with readable labels.

## Dark mode regression

- Same layout, glass sidebar, dark cards, bright values - visually unchanged from the
  pre-refinement build.
- Chart palette moved to mid-tones (slightly deeper bars), still clear on the dark canvas.
- No contrast regressions; dark text tokens were not modified.

## Electron window

- Verified via CDP against the running app: transparent corners, 12px rounded clipped
  surface, drag region, caption buttons, maximize → square corners, restore → rounded,
  minimize/restore. Details in `02_ELECTRON_WINDOW_DESIGN.md`.
- Packaged build: the installer was rebuilt after these changes
  (`frontend\release\Trade Journal Setup 1.0.0.exe`); `win-unpacked` contains the new
  renderer bundle and the updated `main.cjs`/`preload.cjs`.

## Automated results

| Command | Result |
|---|---|
| `npm test` | **26 passed** (6 files) |
| `npm run build` | ✓ built (chunk-size warning only) |
| `npm run lint` | exit 0 - 1 informational warning (`react(incompatible-library)` for `watch()` in TradeForm) |
| `npm run electron:dist` | installer rebuilt |

## Remaining visual limitations

- Pixel-level corner transparency can only be judged on the owner's desktop with a real
  wallpaper (DOM/CSS state was verified programmatically).
- Window dragging and edge-resizing are manual checks (not automatable through CDP).
- No visual-regression tooling (screenshot diffing) is set up; comparisons were manual.
- macOS-specific behaviour (`roundedCorners`, `hasShadow`, traffic-light conventions) was
  not testable on this Windows machine.
