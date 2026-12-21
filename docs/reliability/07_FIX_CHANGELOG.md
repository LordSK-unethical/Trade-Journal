# 07 — Fix Changelog

> Every implemented correction in this pass (2026-12-19), with files and rationale.
> No production infrastructure was touched. No schema change was made.

## Backend

| Change | Files | Rationale |
|---|---|---|
| Central error handling (`error_body`, handlers for HTTPException, validation, IntegrityError → 409, OperationalError → 503, SQLAlchemyError → 500, FileNotFoundError → 404, PermissionError → 403) | `app/errors.py` (new), `app/main.py` | Consistent, safe responses; no tracebacks to clients |
| Request-id + access-log middleware with catch-all 500 handler | `app/main.py` | Correlation, duration logging, single log point per error |
| Structured logging configuration (INFO / DEBUG in debug mode) | `app/main.py` (`configure_logging`) | Observability without secrets |
| CSRF failure response: envelope + request id + warning log | `app/main.py` | Consistency (E-14) |
| `pool_pre_ping` on the async engine | `app/db.py` | Recover from dropped DB connections (E-05) |
| `APP_TIMEZONE` setting (default UTC) | `app/config.py`, `.env.example` files | Explicit timezone policy (LB-004) |
| Timezone helpers `ensure_utc`, `local_date`, `day_bounds`, `month_bounds` | `app/services/timeutil.py` (new) | One policy shared by calendar and dashboard |
| Aware UTC `_now()`/`_parse_range`; `nulls_last` sorting; logic-performance rewritten via service; dead query removed | `app/routers/dashboard.py` | LB-003, LB-005, LB-007 |
| Calendar month/day bounds from timezone policy; grouping via `local_date`; `closed_without_date` count; year validation; `date.fromisoformat` | `app/routers/calendar.py` | LB-004, AUD-009 fallback |
| Merged-state timestamp validation on PATCH; logged file cleanup on trade delete; tag assignment before flush | `app/routers/trades.py` | LB-001, LB-002, E-09 |
| Robust upload/delete file handling (tmp cleanup, orphan removal, logged unlink failures, dimension-read exception split) | `app/routers/screenshots.py` | E-07…E-11 |
| Rate limiter counts failures only and clears on success; auth-failure logging (IP only) | `app/routers/auth.py` | LB-006 |
| Schema hardening (symbol normalization, timestamp order, OPEN/outcome rule, numeric precision, text caps) + UTC-safe comparison | `app/schemas/trade.py` | LB-010, LB-002 |
| CLI `change-password` command (backend-only account management) | `app/cli.py` | Supports the "manage accounts from the backend" workflow |

## Frontend

| Change | Files | Rationale |
|---|---|---|
| Error normalization (`normalizeError`, `errorMessage`, `ApiError`), status→code map, 401 `tj:unauthorized` event, CSRF distinction, 60 s timeout | `src/lib/api.ts` | E-17, E-18, E-19, E-23, E-24 |
| Auth context listens for `tj:unauthorized` | `src/lib/auth.tsx` | Expired sessions bounce to login |
| App-level + page-level `ErrorBoundary` with safe retry | `src/components/ErrorBoundary.tsx` (new), `src/main.tsx`, `src/components/Layout.tsx` | E-15 |
| `QueryError` component (message, request id, retry) | `src/components/ui.tsx` | E-16 |
| Dashboard: distinct loading/error/empty per chart, summary error banner, mixed-currency warning, profit-factor "∞" display | `src/pages/Dashboard.tsx` | E-16, D-04 |
| Journal list: error state, delete failure message | `src/pages/Trades.tsx` | E-16 |
| Trade detail: 404 vs error states, viewer delete error alert | `src/pages/TradeDetail.tsx` | E-16, E-22 |
| Calendar: month error banner, day error ≠ empty day, closed-without-date notice | `src/pages/Calendar.tsx` | E-20 |
| Trade form: server error message, edit-load error, closed-without-date warning | `src/pages/TradeForm.tsx` | E-21 |
| Login: normalized error message | `src/pages/Login.tsx` | E-17 |
| Electron maximize handler: if/else instead of a ternary expression | `electron/main.cjs` | Lint correctness |

## Tooling

| Change | Files |
|---|---|
| Vitest + jsdom + Testing Library dev dependencies and `test` script | `frontend/package.json`, `frontend/vitest.config.ts` (new), `src/test/setup.ts`, `src/test/utils.tsx` |
| Regression test suites (backend 6 files, frontend 6 files) | `backend/tests/*`, `frontend/src/**/*.test.ts(x)` |

## Not changed (by design)

- No database schema or migration changes.
- No API path/shape removals (error responses only gained fields; summary gained additive fields).
- No changes to glass/theme styling beyond error surfaces using existing tokens.
- Production AWS/nginx/systemd/env untouched; the deployed backend runs the earlier version until the owner redeploys.
