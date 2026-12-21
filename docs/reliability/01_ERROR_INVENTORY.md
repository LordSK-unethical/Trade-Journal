# 01 — Error Inventory

> Complete list of exception-handling problems and failure scenarios discovered
> (2026-12-19). Status: `FIXED` (with regression test) or `DOCUMENTED` (decision/limitation).

## Backend

| # | Problem | Location | Status |
|---|---|---|---|
| E-01 | No global exception handling: unexpected errors returned uvicorn's raw 500 behaviour with no consistent body; DB errors surfaced as bare 500s | `app/main.py` (before) | **FIXED** - `app/errors.py` + catch-all middleware |
| E-02 | No request correlation: no request id in logs or responses | `app/main.py` | **FIXED** - `X-Request-ID` header + error payload |
| E-03 | No structured logging; no access log with duration; auth failures not logged | all routers | **FIXED** - middleware access log + auth/db/file logging |
| E-04 | `IntegrityError` (e.g. unique violation) → unhandled 500 | any write path | **FIXED** - 409 `CONFLICT` |
| E-05 | `OperationalError` (DB down) → unhandled 500 | `app/db.py` | **FIXED** - 503 + `pool_pre_ping` |
| E-06 | `FileNotFoundError` / `PermissionError` unhandled | file paths | **FIXED** - 404 handler; `PermissionError` → 500 (a filesystem failure is a server fault, not client authorization - corrected during independent verification) |
| E-07 | Screenshot upload: disk write failure left a half-written `.tmp` file; no logging | `routers/screenshots.py` | **FIXED** - tmp cleanup + logged errors |
| E-08 | Screenshot upload: DB commit failure removed the file but silently | `routers/screenshots.py` | **FIXED** - logged, re-raised |
| E-09 | Screenshot/trade delete: file unlink failures swallowed (`except: pass`) | `routers/screenshots.py`, `routers/trades.py` | **FIXED** - logged warnings |
| E-10 | `mkdir` failure unhandled (permission) | `routers/screenshots.py` | **FIXED** - 500 with message |
- E-11 | Image dimension read swallowed every exception | `routers/screenshots.py` | **FIXED** - `ImportError` vs decode error, debug log |
| E-12 | Naive/aware datetime comparison could raise `TypeError` → 500 on PATCH | `routers/trades.py`, `schemas/trade.py` | **FIXED** - normalized UTC comparison |
| E-13 | Rate limiter counted successful logins and never cleared | `routers/auth.py` | **FIXED** - failures only, cleared on success |
| E-14 | CSRF failure response had no request id / error envelope and was not logged | `main.py` | **FIXED** |

## Frontend

| # | Problem | Location | Status |
|---|---|---|---|
| E-15 | No application-level error boundary: a render error blanked the whole app | `src/App.tsx`, `src/main.tsx` | **FIXED** - global + page-level `ErrorBoundary` |
| E-16 | Query failures rendered as blank areas or "Loading..." forever (indistinguishable from empty data) | Dashboard, Trades, TradeDetail, Calendar, TradeForm | **FIXED** - `QueryError` states with retry |
| E-17 | API errors were read ad-hoc (`err?.response?.data?.detail`) and 401/403/429/5xx/network had no consistent messaging | all pages | **FIXED** - `normalizeError`/`errorMessage` in `lib/api.ts` |
| E-18 | Expired session during a mutation left the UI stale with no redirect | `lib/auth.tsx`, `lib/api.ts` | **FIXED** - `tj:unauthorized` event drops the user to login |
| E-19 | CSRF 403 looked like a normal permission error | `lib/api.ts` | **FIXED** - `CSRF_FAILED` code with a specific message |
| E-20 | Calendar day fetch failure rendered as "No closed trades on this day" (error disguised as empty) | `pages/Calendar.tsx` | **FIXED** - distinct inline error |
| E-21 | Trade form save errors were a generic "Could not save" | `pages/TradeForm.tsx` | **FIXED** - server message shown |
| E-22 | Screenshot delete failure was silent | `pages/TradeDetail.tsx` | **FIXED** - inline alert in the viewer |
| E-23 | Malformed responses (no structured envelope) would show "Request failed" only | `lib/api.ts` | **FIXED** - status-based fallback messages |
| E-24 | No axios timeout: a hung server left buttons spinning forever | `lib/api.ts` | **FIXED** - 60 s timeout + explicit timeout message |

## Failure scenarios reviewed and accepted as-is

| Scenario | Behaviour | Why accepted |
|---|---|---|
| Concurrent edits of the same trade | Last write wins (no optimistic locking) | Single-owner app; adding versioning needs a schema change. DOCUMENTED. |
| Double trade creation on double click | Submit button disabled while the mutation is pending; mutations are not retried | Sufficient without idempotency keys |
| Session expiry mid-form | 401 → redirect to login; unsaved form state is lost | Standard SPA behaviour; documented |
| Mixed-currency totals | Explicit `mixed_currency` + `pnl_by_currency`; UI warns | No conversion rates exist; owner decision recorded |
| Closed trade without `closed_at` | Accepted for backward compatibility; calendar shows a warning count; dashboard uses `created_at` fallback for daily/equity grouping | Existing historical rows; never fabricate timestamps |
| Screenshot row deleted but file unlink fails | Logged warning, row stays deleted | DB is the source of truth |
