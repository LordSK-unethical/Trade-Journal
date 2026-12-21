# 06 — Test Coverage Report

> Executed 2026-12-19 on this machine.
> Commands: `backend\.venv\Scripts\python.exe -m pytest -q` (in `backend/`),
> `npm.cmd test` / `npm.cmd run build` / `npm.cmd run lint` (in `frontend/`).

## Results

| Suite | Command | Result |
|---|---|---|
| Backend (pytest) | `python -m pytest -q` | **56 passed, 1 warning** (~12 s) - includes the independent-verification additions |
| Frontend (vitest) | `npm test` | **26 passed (6 files)** (~2 s), stable across repeated runs |
| Frontend build | `npm run build` | **passes** (warning: JS chunk > 500 kB) |
| Frontend lint | `npm run lint` | **exit 0**, warnings only (see below) |

Backend: 10 pre-existing tests + 42 new. Frontend: new framework (vitest + jsdom +
@testing-library/react + jest-dom + user-event), 24 tests.

## New backend tests

| File | Tests | Covers |
|---|---|---|
| `tests/test_errors.py` | 10 | error envelope + request id, 401, 422 structure, CSRF envelope, 429 rate limit (failures only), success does not consume quota, expired session, 409 IntegrityError, 503 OperationalError, generic 500 (no internals leaked) |
| `tests/test_dashboard_reliability.py` | 6 | all date ranges + explicit bounds (frozen clock), profit-factor edges (empty/all-win/mixed/only-loss/break-even), win-rate definition lock, mixed currency, daily vs calendar agreement |
| `tests/test_calendar_reliability.py` | 7 | month boundaries, leap year (Feb 2028), first/last day + midnight, invalid month/year/date, closed-without-date surfaced, timezone policy helpers, timezone day movement (`Asia/Kolkata`) |
| `tests/test_trade_validation.py` | 9 | blank symbol, normalization, timestamp order (create + patch), OPEN/final-outcome, numeric precision, text cap, pagination boundaries, NULLS LAST sorting |
| `tests/test_screenshot_reliability.py` | 6 | fake-PNG magic bytes, unsupported type, empty file, delete removes file, trade delete removes files, foreign trade 404 |
| `tests/test_tags_logic.py` | 3 | tag CRUD, tag isolation, tag aggregation buckets |

## New frontend tests

| File | Tests | Covers |
|---|---|---|
| `src/lib/api.test.ts` | 10 | normalizeError: envelope, 401, CSRF vs plain 403, 422 (structured + legacy), 429, 5xx, network, timeout, unknown values |
| `src/components/ErrorBoundary.test.tsx` | 3 | normal render, catches render error, retry does not loop |
| `src/pages/Login.test.tsx` | 2 | login failure message, network-specific message |
| `src/pages/Trades.test.tsx` | 4 | query error ≠ empty state, empty state, data table, retry refetches |
| `src/pages/TradeForm.test.tsx` | 2 | creation failure shows server message, closed-without-date warning |
| `src/pages/Calendar.test.tsx` | 3 | month query error state + retry, grid renders with data, closed-without-date warning |

## Uncovered areas

- No browser E2E tests (Electron window, image viewer, paste, drag interactions).
- No tests against PostgreSQL: cascades, `TIMESTAMPTZ` comparisons, and `NULLS LAST` are
  reasoned + covered on SQLite only.
- Tags router UI, CSRF token rotation, session sliding expiry, and rate limiting under
  multiple workers remain untested.
- No coverage measurement tool is configured.
- Frontend: no visual regression tests for the glass/theme system.

## Lint warnings (documented, exit 0)

- `src/lib/auth.tsx` - only-export-components, set-state-in-effect (pre-existing pattern).
- `src/lib/theme.tsx` - only-export-components.
- `src/pages/TradeForm.tsx` - react(incompatible-library): `watch()` cannot be memoized;
  React Compiler skips this component. Informational.
- `electron/main.cjs` - no-unused-expressions: **fixed** (ternary statement → if/else).
