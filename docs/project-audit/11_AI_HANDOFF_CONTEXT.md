# 11 — AI Handoff Context

> Primary context document for another AI assistant (e.g. ChatGPT) picking up this project.
> Read this first, then the linked audit files for depth. All paths relative to project root
> `D:\Trade Journal`.

## Project identity

- **Name**: Trade Journal (private, single-user-ish trade journaling + analytics app).
- **Purpose**: log trades with context (logic, notes, screenshots, PnL, risk) and review
  performance via dashboard analytics and a monthly PnL calendar.
- **Users**: the owner (login `dummy` in dev data) and any accounts created by the operator via CLI.
  No public registration.
- **Current state (2026-12-19)**: backend deployed and reachable on `http://13.50.99.13` (HTTP only);
  frontend runs locally (Vite) and as a packaged Electron desktop app; full feature set for trade
  journaling, analytics, calendar, screenshots, theming.

## Verified technology stack

- **Frontend** `frontend/`: React 19.3, TypeScript ~7.0, Vite 8.4, Tailwind CSS 4.3, react-router-dom 7.18,
  @tanstack/react-query 5.108, axios 1.22, react-hook-form 7.93 + zod 4.6, recharts 3.11,
  @fullcalendar/react 7.2 (+ temporal-polyfill), lucide-react 1.94, Electron 45.8 + electron-builder 26.18,
  oxlint 1.97. Node 26 used locally for builds.
- **Backend** `backend/`: Python 3.13 (local) / 3.14 (EC2), FastAPI 0.168, uvicorn 0.58,
  SQLAlchemy 2.1 async, Alembic 1.20, psycopg 3.3 (PostgreSQL) + aiosqlite (dev/tests), argon2-cffi 25.1,
  pydantic 2.14, pydantic-settings 2.16, pytest 9.2.
- **Database**: SQLite for dev/tests; PostgreSQL 18 in production (EC2).
- **Desktop**: Electron shell in `frontend/electron/` (installer built via `npm run electron:dist`).

## Directory map (important paths)

```
backend/app/main.py          FastAPI app, CORS, CSRF middleware, routers, /health
backend/app/config.py        pydantic-settings; backend/.env anchored; uploads/backups defaults
backend/app/db.py            async engine, get_db, init_db (create_all)
backend/app/cli.py           create-user / deactivate-user / activate-user / change-password
backend/app/models/          user.py (User, SessionToken), trade.py (Trade, Tag, trade_tag_links),
                             screenshot.py, audit.py, symbol.py
backend/app/routers/         auth.py, trades.py, screenshots.py, tags.py, dashboard.py, calendar.py
backend/app/schemas/         auth.py, trade.py, tag.py, screenshot.py
backend/app/security/        auth.py (dependency), sessions.py, passwords.py
backend/app/services/        analytics.py
backend/alembic/versions/16469405e1d6_initial.py
backend/tests/               conftest.py + 4 test modules (10 tests)
frontend/src/App.tsx         routes
frontend/src/main.tsx        providers (ThemeProvider)
frontend/src/lib/           api.ts, auth.tsx, theme.tsx, ui.ts, a11y.ts, refraction.ts
frontend/src/components/    Layout.tsx, ui.tsx, GlassPanel.tsx, PressButton.tsx, Segmented.tsx, TitleBar.tsx
frontend/src/pages/         Login, Dashboard, Trades, TradeForm, TradeDetail, Calendar, Settings
frontend/electron/          main.cjs, preload.cjs, server.cjs
frontend/vite.config.ts     dev proxy /api → VITE_API_PROXY || http://127.0.0.1:8000
deployment/                 nginx + systemd templates (main service, backup service/timer)
scripts/                    backup.sh, restore.sh, Windows setup/run scripts
docs/project-audit/         this audit
```

## Architecture summary

- **Monolith backend**: FastAPI routers → SQLAlchemy async models → PostgreSQL/SQLite.
- **Auth**: server-side sessions (hashed token in `sessions`), Argon2id passwords, httpOnly
  `tj_session` cookie + JS-readable `tj_csrf` cookie; double-submit CSRF middleware for
  non-GET requests (login exempt).
- **Frontend**: SPA with React Query for server state, context for auth/theme; Tailwind v4 design
  tokens with light/dark; macOS-style Liquid Glass chrome (glass only on nav/control layer).
- **Desktop**: Electron main process runs a local Node server (static `dist/` + `/api` proxy to
  `TJ_API_URL`, default `http://13.50.99.13`) on fixed port 45123 so login cookies persist.

## API conventions

- Base path `/api/v1` (except `GET /health`); JSON; cookie auth everywhere except login/health;
  `X-CSRF-Token` header required for POST/PATCH/DELETE (except login).
- Ownership-scoped resources return 404 when not owned.
- Errors: FastAPI `{"detail": "..."}` with 400/401/403/404/413/422/429.

## Feature inventory summary

Implemented end-to-end: login/logout/me, trade CRUD + filtered/paginated list, screenshot
upload/view/delete (+ paste image in the detail viewer), dashboard summary & 5 chart endpoints,
calendar monthly/day, appearance themes, Electron desktop app with remembered session.
API-only/CLI-only: tags CRUD (no UI), change-password (UI intentionally removed; API+CLI),
dashboard `logic-performance` (no UI), range/date filters on dashboard (no UI).
Model-only (unused): `symbol_meta`, `audit_logs`. Absent: registration, accounts/brokers, partial
closes, psychology fields, goals, watchlists, import/export, notifications, AI features.

## Trade business logic essentials

- `pnl` is **manually entered**; nothing computes it from entry/exit/size. Direction is descriptive.
- Closed trades (`status == "CLOSED"`) drive analytics; commission is stored but ignored; no
  position size, pip math, swap, or currency conversion exists.
- Metrics in `backend/app/services/analytics.py`: total PnL, win rate (break-even in denominator),
  avg win/loss, gross profit/loss, profit factor (null if no losses), best/worst, max drawdown
  (realized only), equity curve, daily/symbol/outcome aggregates in `dashboard.py`.
- Calendar buckets by `closed_at` in UTC-ish naive boundaries; trades without `closed_at` are
  invisible there.

## Deployment

- EC2 `13.50.99.13` (Ubuntu 26.04): nginx :80 → uvicorn 127.0.0.1:8000 (systemd `trade-journal.service`,
  2 workers, user `tradejournal`) → PostgreSQL 18 :5432; env in `/etc/trade-journal/trade-journal.env`;
  app in `/opt/trade-journal`. No HTTPS, no domain. Frontend is **not** hosted there.
- Electron connects to that IP; web use requires running Vite with `VITE_API_PROXY`.

## Commands

```powershell
# backend (Windows dev)
cd backend; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
# frontend
cd frontend; npm.cmd run dev            # http://localhost:5173 (proxy → 127.0.0.1:8000)
$env:VITE_API_PROXY="http://13.50.99.13"; npm.cmd run dev   # against AWS backend
# tests / quality
cd backend; .\.venv\Scripts\python.exe -m pytest -q
cd frontend; npm.cmd run build; npm.cmd run lint
# desktop
cd frontend; npm.cmd run electron:dist  # installer → release/Trade Journal Setup 1.0.0.exe
# account management (backend-only by design)
cd backend; .\.venv\Scripts\python.exe -m app.cli create-user
.\.venv\Scripts\python.exe -m app.cli change-password <login_id>
```

## Conventions & decisions (from DECISIONS.md + code)

- SQLite for tests, PostgreSQL for production; integer PKs; in-memory rate limiter
  (single instance); CSRF double-submit; magic-byte upload validation; same-instance backups
  (documented limitation).
- Theme tokens via CSS variables; glass restricted to the navigation/control layer.
- Accounts managed only from the backend (no registration/reset UI).

## Cautions for the next AI

1. **Do not enable `prefers-reduced-transparency` regressions**: `.glass` must keep the solid fallback.
2. Never put glass on content cards (skill/design rule).
3. `backend/.env` and `Trade-Journal-Backend.pem` contain real secrets/keys. Never print their
   contents, copy them into docs, or send them anywhere. Prefer moving them out of the folder.
4. Production cookies are `Secure`: testing the web UI over plain HTTP to a remote IP may fail to
   keep the session. The Electron proxy (127.0.0.1) avoids this.
5. The SQLite test DB does not enforce foreign keys; cascade behaviour must be reasoned about, not
   assumed from tests.
6. Dashboard date filters can break under PostgreSQL due to naive/aware datetime mixing
   (`dashboard.py:20`). Fix at the source with timezone-aware UTC datetimes.
7. Frontend `tsconfig` is not `strict`; do not assume types are checked thoroughly.
8. The trade page's image viewer and paste-to-upload live in `frontend/src/pages/TradeDetail.tsx`.
9. When changing the Electron shell, rebuild the installer (`electron:dist`); the packaged app is
   the primary desktop entry point.
10. Docs in the repo root (`ARCHITECTURE.md`, `API_SPECIFICATION.md`, ...) are terse summaries;
    treat this audit as the authoritative, evidence-based description.

## Known issues

See `10_PROJECT_HEALTH_AND_ROADMAP.md` (register AUD-001 … AUD-020). Top items: no HTTPS, secrets in
project folder, backups not installed, timezone/date-filter bug, commission ignored, per-worker rate
limiter, no audit trail, TS strict off, no frontend tests.

## Outstanding questions / unknowns

- Live AWS security-group rules beyond 22/80 (UNKNOWN).
- Whether backup units are installed on the live host (UNKNOWN).
- Actual multi-account usage expectations (single trader vs team) (UNKNOWN).
- Whether the frontend should be hosted on the same EC2 instance or elsewhere (UNKNOWN).

## Audit documents

- `docs/project-audit/01_PROJECT_OVERVIEW.md` … `11_AI_HANDOFF_CONTEXT.md` (this file)
- Root pointer: `AI_HANDOFF.md`
