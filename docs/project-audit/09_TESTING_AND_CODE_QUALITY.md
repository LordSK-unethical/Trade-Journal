# 09 — Testing & Code Quality

## Test frameworks (VERIFIED)

| Layer | Framework | Notes |
|---|---|---|
| Backend | pytest 9.2.0 (`backend/requirements-dev.txt`) | `fastapi.testclient.TestClient`, in-memory-ish SQLite file via `aiosqlite` |
| Frontend | **none** | no vitest/jest/playwright/cypress configured in `frontend/package.json` |

## Test inventory (backend)

`backend/tests/`
- `conftest.py` — sets `DATABASE_URL` to a temp SQLite file, temp `UPLOAD_DIR`, `APP_ENV=development`,
  fixed test `SECRET_KEY`; overrides `get_db`; truncates tables between tests; `client` fixture.
- `test_auth.py` (3): login/logout/me, invalid login 401, change password + session revocation.
- `test_trades.py` (3): trade CRUD + list, cross-user isolation, screenshot upload/access/delete isolation.
- `test_dashboard.py` (1): summary math (total pnl 6.0, 2 trades, 1 winner) + monthly calendar summary.
- `test_calendar.py` (3): month boundary + OPEN exclusion, day detail closed-only totals, validation 400s + isolation.

## Execution results (OBSERVED, 2026-12-19)

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q
→ 10 passed, 2 warnings in 2.61s
   warnings: StarletteDeprecationWarning (httpx testclient), DeprecationWarning utcnow() in dashboard.py
```

```
cd frontend
npm.cmd run build
→ tsc -b && vite build ✓ (warning: JS chunk > 500 kB)
npm.cmd run lint
→ oxlint: 3 warnings, exit 0
   src/lib/auth.tsx  react(only-export-components)
   src/lib/auth.tsx  react(set-state-in-effect)
   src/lib/theme.tsx react(only-export-components)
   electron/main.cjs no-unused-expressions (ternary statement)
```

## Coverage gaps

- No tests for: tags router, screenshots magic-byte rejection, dashboard range/date filtering,
  logic-performance, CSRF middleware, rate limiting, session expiry, CLI commands, Electron proxy.
- No frontend unit/component/E2E tests; UI verified only manually in this project's history.
- No coverage measurement tool configured.
- Tests run on SQLite, which does not enforce FK cascades (see 05) → cascade behaviour is untested.

## Code quality findings

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| AUD-010 | `logic-performance` contains a duplicated tag query and dead assignments | `routers/dashboard.py:126-158` | Medium |
| AUD-011 | Stub R-multiple loop with `pass` and unused `avg_r` | `services/analytics.py:73-82` | Low |
| AUD-012 | `models/__init__.py` exports `TradeTag`, which does not exist | `models/__init__.py:13` | Low |
| AUD-013 | Tag model lives inside `models/trade.py` (poor module separation) | `models/trade.py:91-99` | Low |
| AUD-014 | TypeScript `strict` mode not enabled | `frontend/tsconfig.app.json` | Medium |
| AUD-015 | No React error boundary; query errors render blank areas | `frontend/src/App.tsx`, pages | Medium |
| AUD-016 | Large monolithic bundle (~1.24 MB JS) without code-splitting | build output | Low |
- Duplicated formatting logic between pages (each page re-implements money/badge rendering; partly
  consolidated in `lib/ui.ts` and `components/ui.tsx`).
- No circular dependencies observed; module boundaries are generally clean.
- `dashboard.py` mixes SQL directly in the router (service layer bypassed).
- Naming is consistent (snake_case API, PascalCase components).
- Unused dependency check: `date-fns`, `@hookform/resolvers`, `zod`, `clsx`, `tailwind-merge` are
  declared; `clsx`/`tailwind-merge`/`date-fns` are not imported by app code (only in `package.json`).
  `@fullcalendar/daygrid`/`interaction` were removed after the v7 migration.
- Accessibility: icon-only buttons generally have `aria-label`/`title`; focus styles exist on most
  controls; color contrast in light mode was fixed during this project's history but remains a
  manual, unautomated concern.
