# 02 — Feature Inventory

> Evidence tags: **VERIFIED** (code), **OBSERVED** (executed), **INFERRED**, **UNKNOWN**.
> Status: `FULL` = UI+API+DB working · `PARTIAL` · `API-ONLY` · `CLI-ONLY` · `MODEL-ONLY` · `ABSENT`.

## Summary table

| # | Feature | Where (UI) | API | DB | Status |
|---|---|---|---|---|---|
| 1 | Login | `/login` (`pages/Login.tsx`) | `POST /api/v1/auth/login` | users, sessions | FULL |
| 2 | Logout | sidebar / mobile bar | `POST /auth/logout` | sessions (revoked) | FULL |
| 3 | Current user | implicit (guard) | `GET /auth/me` | users | FULL |
| 4 | Change password | *(UI removed intentionally)* | `POST /auth/change-password`; CLI `change-password` | users, sessions | API-ONLY + CLI-ONLY |
| 5 | Create/deactivate/activate account | none | CLI only (`app.cli`) | users | CLI-ONLY |
| 6 | Dashboard summary | `/` | `GET /dashboard/summary` | trades | FULL (UI ignores range filter) |
| 7 | Equity curve | `/` | `GET /dashboard/equity-curve` | trades | FULL |
| 8 | Daily PnL chart | `/` | `GET /dashboard/daily-performance` | trades | FULL |
| 9 | Symbol performance | `/` | `GET /dashboard/symbol-performance` | trades | FULL |
| 10 | Outcome distribution | `/` | `GET /dashboard/outcome-distribution` | trades | FULL |
| 11 | Logic/tag performance | none | `GET /dashboard/logic-performance` | trades, tags | API-ONLY (messy impl., see 09) |
| 12 | Trade list | `/trades` | `GET /trades` | trades | FULL (UI exposes symbol+outcome only of many filters) |
| 13 | Trade create | `/trades/new` | `POST /trades` | trades, tags | FULL |
| 14 | Trade detail | `/trades/:id` | `GET /trades/{id}` | trades | FULL |
| 15 | Trade edit | `/trades/:id/edit` | `PATCH /trades/{id}` | trades | FULL |
| 16 | Trade delete | `/trades` row action | `DELETE /trades/{id}` | trades, screenshots | FULL |
| 17 | Screenshot upload (form) | `/trades/new`, `/trades/:id/edit` | `POST /trades/{id}/screenshots` | trade_screenshots | FULL |
| 18 | Screenshot view | detail lightbox | `GET /screenshots/{id}` | trade_screenshots | FULL |
| 19 | Screenshot paste (image only) | detail page button + Ctrl+V | `POST /trades/{id}/screenshots` | trade_screenshots | FULL |
| 20 | Screenshot delete | detail lightbox | `DELETE /screenshots/{id}` | trade_screenshots | FULL |
| 21 | Tags CRUD | none | `/tags` endpoints | tags, trade_tag_links | API-ONLY |
| 22 | Calendar monthly | `/calendar` | `GET /calendar/monthly-summary` | trades | FULL |
| 23 | Calendar day panel | `/calendar` | `GET /calendar/day/{date}` | trades | FULL |
| 24 | Appearance theme | `/settings`, sidebar | none (localStorage) | — | FULL |
| 28 | Desktop app | Electron shell | proxies `/api` | — | FULL (installer built) |
| 25 | Symbol metadata (pip size) | none | none | symbol_meta | MODEL-ONLY |
| 26 | Audit log | none | none | audit_logs | MODEL-ONLY (never written) |
| 27 | Backups | none | scripts + systemd units | pg_dump | PARTIAL (not installed on live instance) |

## Features investigated and found ABSENT

Registration/signup, password reset by email, email verification, broker/account management,
position sizing/lot size, partial entries/exits, multiple positions per trade, swap/fees beyond
a stored commission field, trading sessions, strategy library, setup classification beyond free
tags, emotion/psychology fields, mistake tracking, goals, watchlists, import/export, notifications,
AI features, admin UI. (VERIFIED: no routes, models, or components exist for these.)

## Detail notes

- **Trade model fields actually stored**: symbol, direction, trade_logic, notes, entry/exit price,
  pnl, pnl_currency, commission, stop_loss_pips, take_profit_pips, status, outcome, opened_at,
  closed_at, timestamps. (`backend/app/models/trade.py`)
- **Filters supported by the API** (`GET /trades`): page, page_size, symbol (ilike), direction,
  outcome, status, search (logic/notes), date_from/date_to (on closed_at), sort_by
  (created_at|closed_at|pnl|opened_at), sort_dir. **UI exposes only symbol + outcome.**
- **Dashboard range filtering** (`range=today|7d|30d|month|prev_month|year` or date_from/to) exists
  in all dashboard endpoints but the UI always requests the default (`all`).
- **Tags**: the API supports create/update/delete/list and trades accept `tag_ids`, but no frontend
  UI manages or displays tags (trade form does not send tag_ids).
- **Intentional UI removal**: password change UI was removed per owner instruction; account
  management is backend-only. (VERIFIED: `frontend/src/pages/Settings.tsx` comment)
- **Electron**: window controls (Windows-style caption buttons), remembered session via fixed
  local proxy port, auto-connect to `http://13.50.99.13` (override `TJ_API_URL`).
