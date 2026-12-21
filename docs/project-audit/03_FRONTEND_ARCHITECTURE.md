# 03 — Frontend Architecture

> Stack: React 19 + TypeScript + Vite 8 + Tailwind v4 (VERIFIED). Electron 45 shell for desktop.

## Entry and providers

- Entry: `frontend/src/main.tsx`
  - Adds class `electron` to `<html>` when `window.desktop` exists (Electron preload bridge).
  - Renders `<StrictMode><ThemeProvider><App/></ThemeProvider></StrictMode>`.
- `frontend/src/App.tsx`
  - `QueryClientProvider` (React Query default client) → `AuthProvider` → `TitleBar` (Electron only) → `BrowserRouter` → `Routes`.
  - `Guard` component: while `loading` shows a pulse; redirects to `/login` when no user.

## Route inventory (react-router-dom 7, BrowserRouter)

| Route | Element | What the user sees / what it does |
|---|---|---|
| `/login` | `pages/Login.tsx` | Glass sign-in card. Submits `POST /auth/login`; errors inline. |
| `/` | `pages/Dashboard.tsx` | 12 stat cards + 4 recharts charts from 5 dashboard endpoints. |
| `/trades` | `pages/Trades.tsx` | Table of trades, symbol search, outcome filter, pagination, delete. |
| `/trades/new` | `pages/TradeForm.tsx` | Create form (sections: trade, pricing/risk, status/outcome, timing, notes/screenshots). |
| `/trades/:id` | `pages/TradeDetail.tsx` | Stats grid, logic, notes, screenshot grid + lightbox viewer + paste button. |
| `/trades/:id/edit` | `pages/TradeForm.tsx` | Same form, pre-filled via `GET /trades/{id}`. |
| `/calendar` | `pages/Calendar.tsx` | Custom Monthly P&L grid (Monday-first), weekly cards, day panel. |
| `/settings` | `pages/Settings.tsx` | Appearance only (System/Light/Dark). |

## Component hierarchy

```
App
└─ QueryClientProvider
   └─ AuthProvider            (lib/auth.tsx: session state, login/logout/refresh)
      ├─ TitleBar             (Electron: draggable strip + Windows caption buttons via IPC)
      └─ BrowserRouter
         ├─ Login
         └─ Guard → Layout    (components/Layout.tsx: glass sidebar, nav, theme tile, user chip)
                    └─ Outlet → page components
```

Reusable pieces:
- `components/ui.tsx` — `PageHeader`, `Card`, `SectionHeader`, `StatCard`, `Badge` + `OutcomeBadge`/`DirectionBadge`/`StatusBadge`, `Pnl`, `EmptyState`, `Divider`, `Skeleton`.
- `components/GlassPanel.tsx` — Tier-0/1/2 glass surface (see 07 for tiers), pointer sheen, tint param.
- `components/PressButton.tsx`, `components/Segmented.tsx` — macOS-style controls.
- `src/lib/ui.ts` — shared class strings and formatting (`formatPnl`, `formatCompact`, tone maps).
- `src/lib/a11y.ts` — `useMediaQuery`, `useReducedTransparency`, `useReducedMotion`.
- `src/lib/refraction.ts` — Chromium-only SVG displacement refraction for glass (Tier 2).

## State management

- No Redux/Zustand. Three layers:
  1. Server state: React Query (`useQuery`/`useMutation`); cache keys `["summary"]`, `["equity"]`, `["symbols"]`, `["daily"]`, `["outcomes"]`, `["trades", page, symbol, outcome]`, `["trade", id]`, `["calendar", year, month]`.
  2. Auth state: React context (`AuthProvider`) driven by `/auth/me`.
  3. Theme: React context (`ThemeProvider`) persisted to `localStorage` (`tj_theme`), applying `.light`/`.dark` to `<html>`.
- Local component state for filters, viewer index, paste errors.

## Styling / design system

- Tailwind v4 with a custom theme in `src/index.css` (`@theme` tokens: surface/card/raised/line/accent/profit/loss/violet, Inter + JetBrains Mono).
- CSS variables flip per theme (`html.dark` / `html.light`): `--label`, `--label-2`, `--label-3`, `--solid-fill`, `--edge-hi/lo`, `--shadow`, `--surface-bg`, `--card-bg`, `--raised-bg`, `--line-color`.
- Glass recipe per the macOS Liquid Glass playbook: inset edge highlights, hairline, `@supports` guard for `backdrop-filter`, `prefers-reduced-transparency` solid fallback, `prefers-reduced-motion` disable.
- Theme colors: dark uses `#0a84ff` accent; light uses `#007aff`. Semantic green `#32d74b` / red `#ff453a` (dark) vs `#28cd41` / `#ff3b30` (light).
- Responsive: mobile top bar with horizontal nav (`md:hidden`); sidebar hidden below `md`; grids use `sm:`/`lg:`/`xl:` breakpoints.

## Data fetching / API integration

- `src/lib/api.ts`: axios instance, `baseURL: "/api/v1"`, `withCredentials: true`; request interceptor copies the `tj_csrf` cookie into `X-CSRF-Token` for non-GET requests.
- Dev: Vite proxies `/api` → `http://127.0.0.1:8000` (override with `VITE_API_PROXY`).
- Electron: local Node server on `127.0.0.1:45123` serves `dist/` and proxies `/api` to `TJ_API_URL` (default `http://13.50.99.13`).

## Desktop shell (Electron)

- `electron/main.cjs`: frameless transparent BrowserWindow (rounded corners), loads the local server URL, Windows-style caption buttons via IPC (`win:minimize/maximize/close`), opens external links in the OS browser.
- `electron/preload.cjs`: `contextBridge` exposes only `window.desktop` controls (sandboxed, context isolation on).
- `electron/server.cjs`: static file server + API proxy; SPA fallback to `index.html`; fixed port 45123 (fallback random) so the login cookie survives restarts.

## Loading / error / empty states

- Loading: text placeholders ("Loading trade...", "Loading trades...") and a pulsing sign-in guard.
- Empty: `EmptyState` component (journal, calendar day panel) and per-chart "EmptyChart" messages.
- Error: form mutations show inline messages; most queries do **not** render error states (see 09).

## Frontend issues (summary; details in 09)

- No error boundary; failed queries silently render nothing.
- No frontend test framework at all.
- `tsconfig.app.json` does not enable `strict`.
- Large single bundle (~1.24 MB JS; recharts + FullCalendar), no code-splitting.
- Lint warnings in `lib/auth.tsx` and `lib/theme.tsx`; `electron/main.cjs` uses a ternary expression statement (lint warning).
