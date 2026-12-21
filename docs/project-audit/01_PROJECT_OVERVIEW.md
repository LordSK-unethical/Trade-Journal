# 01 — Project Overview

> Audit date: 2026-12-19 · Evidence tags: **VERIFIED** (source/config), **OBSERVED** (safe execution), **INFERRED**, **UNKNOWN**.

## Application purpose

Trade Journal is a **private, multi-account trade journaling web application**: a trader logs
trades (symbol, direction, logic, notes, prices, PnL, risk pips, status/outcome, timestamps,
screenshot attachments) and gets performance analytics (summary statistics, equity curve,
daily/symbol/outcome breakdowns) plus a monthly PnL calendar. It is single-deployment,
personal-use software: there is **no public registration**; accounts are created by an operator
via a backend CLI. (VERIFIED: `backend/app/cli.py`, `backend/app/routers/auth.py`.)

It also ships as a **Windows desktop app** via an Electron shell that embeds the frontend and
proxies API traffic to the deployed backend. (VERIFIED: `frontend/electron/main.cjs`,
`frontend/electron/server.cjs`, `frontend/package.json` build config.)

## Product overview

- Purpose: private journal + analytics for one trader (or a small set of trusted accounts).
- Intended users: the owner and possibly a few invited accounts; not a public SaaS.
- Core value: record trades with context (logic, notes, screenshots) and review performance
  by day/month/symbol/outcome.

## Main user workflows

1. **Sign in** with an operator-provisioned account → session cookie → dashboard.
2. **Log a trade** (Journal → New trade): symbol, direction, logic, PnL, SL/TP pips, entry/exit,
   status/outcome, opened/closed timestamps, notes, screenshots.
3. **Attach screenshots** during create/edit, or paste an image on the trade detail page;
   view them in a lightbox; delete from the viewer.
4. **Review performance**: Dashboard stat cards + equity/daily/symbol/outcome charts.
5. **Review by date**: Calendar with daily PnL pills, weekly summaries, and a per-day trade panel.
6. **Find trades**: Journal list with symbol search, outcome filter, pagination, delete.
7. **Theme**: System / Light / Dark (persisted in `localStorage`).
8. **Desktop usage**: install the Electron app; it remembers the login session.

## Complete technology stack (VERIFIED)

### Frontend (`frontend/`)
| Area | Technology | Version |
|---|---|---|
| Framework | React | 19.3.1 |
| Language | TypeScript | ~7.0.2 |
| Build | Vite | 8.4.3 |
| CSS | Tailwind CSS v4 (`@tailwindcss/vite`) | 4.3.5 |
| Routing | react-router-dom | 7.18.8 |
| Data fetching | @tanstack/react-query | 5.108.8 |
| HTTP | axios | 1.22 |
| Forms | react-hook-form + @hookform/resolvers + zod | 7.93 / 7.0.22 / 4.6.7 |
| Charts | recharts | 3.11.3 |
| Calendar | @fullcalendar/react (+ temporal-polyfill) | 7.2.0 / 1.0.9 |
| Icons | lucide-react | 1.94 |
| Utils | clsx, tailwind-merge, date-fns | 2.1.1 / 3.7.3 / 4.4.0 |
| Desktop | electron / electron-builder | 45.8.2 / 26.18.0 |
| Lint | oxlint | 1.97 |

### Backend (`backend/`)
| Area | Technology | Version |
|---|---|---|
| Language | Python | 3.13 local venv; 3.14.4 on EC2 |
| Framework | FastAPI | 0.168.1 |
| Server | uvicorn[standard] | 0.58.0 |
| ORM | SQLAlchemy (async) | 2.1.10 |
| Migrations | Alembic | 1.20.1 |
| DB driver | psycopg[binary] (+ aiosqlite for dev/test) | 3.3.10 / 0.22.1 |
| Hashing | argon2-cffi (Argon2id) | 25.1.0 |
| Validation | pydantic / pydantic-settings | 2.14.4 / 2.16.4 |
| Tests | pytest | 9.2.0 (`requirements-dev.txt`) |

### Database
- **Development/test**: SQLite (`backend/trade_journal.db`, `sqlite+aiosqlite`). (VERIFIED)
- **Production**: PostgreSQL 18 on the EC2 instance (`postgresql+psycopg`). (OBSERVED via SSH during this session's deployment)

### Runtime / package managers
- Frontend: npm (Windows dev machine; Node 26.15.1 available locally).
- Backend: pip + venv.
- No Docker/container configuration in the repo. (VERIFIED: full file inventory)

## Project structure (important paths)

```
D:\Trade Journal\
├─ backend\                      FastAPI service
│  ├─ app\
│  │  ├─ main.py                 FastAPI app, CORS, CSRF middleware, router mounting
│  │  ├─ config.py               pydantic-settings; project-anchored .env/uploads/backups
│  │  ├─ db.py                   async engine/session, Base, init_db()
│  │  ├─ cli.py                  create-user / deactivate / activate / change-password
│  │  ├─ models\                 user.py, trade.py (+Tag), screenshot.py, audit.py, symbol.py
│  │  ├─ routers\                auth, trades, screenshots, tags, dashboard, calendar
│  │  ├─ schemas\                auth.py, trade.py, tag.py, screenshot.py
│  │  ├─ security\               auth.py (dependency), sessions.py, passwords.py
│  │  └─ services\analytics.py    summary/statistics computation
│  ├─ alembic\versions\16469405e1d6_initial.py   (single initial migration)
│  ├─ tests\                     pytest suite (conftest + 4 test modules)
│  └─ requirements.txt / requirements-dev.txt
├─ frontend\                     React SPA + Electron shell
│  ├─ src\
│  │  ├─ App.tsx, main.tsx, index.css   routes, providers, design tokens
│  │  ├─ lib\                    api.ts, auth.tsx, theme.tsx, ui.ts, a11y.ts, refraction.ts
│  │  ├─ components\             Layout, ui.tsx, GlassPanel, PressButton, Segmented, TitleBar
│  │  └─ pages\                  Login, Dashboard, Trades, TradeForm, TradeDetail, Calendar, Settings
│  ├─ electron\                 main.cjs, preload.cjs, server.cjs
│  ├─ vite.config.ts             dev proxy /api (VITE_API_PROXY override)
│  └─ package.json               scripts + electron-builder config
├─ deployment\                   nginx conf + systemd units (main, backup)
├─ scripts\                      backup.sh, restore.sh, Windows setup/run scripts
├─ docs\project-audit\           this audit (created 2026-12-19)
├─ *.md                          project docs (README, ARCHITECTURE, API_SPECIFICATION, ...)
└─ .env.example                  production env template (names only)
```

## Architecture overview

Modular monolith:

```mermaid
flowchart LR
    subgraph Client
        B[Browser SPA<br/>React + Vite]
        E[Electron desktop<br/>app + local proxy 127.0.0.1:45123]
    end
    N[nginx :80<br/>reverse proxy]
    A[FastAPI / uvicorn<br/>127.0.0.1:8000 · 2 workers]
    P[(PostgreSQL 18<br/>127.0.0.1:5432)]
    F[[Uploads on disk<br/>/var/lib/trade-journal/uploads]]

    B -- "/api (dev proxy)" --> A
    E -- "http://13.50.99.13/api" --> N
    N -- proxy_pass --> A
    A -- SQLAlchemy async --> P
    A -- file I/O --> F
```

(VERIFIED from code; deployment shape OBSERVED via SSH.)

## Current development state

- Actively developed (most recent changes today). Backend is deployed and reachable on
  `http://13.50.99.13` (HTTP only, port 80). (OBSERVED)
- Frontend is a complete SPA; it is **not hosted on the EC2 server** (nginx serves only the API).
  It runs via the Vite dev server locally and inside the Electron app. (OBSERVED/VERIFIED)
- Desktop installer builds successfully (`frontend/release/Trade Journal Setup 1.0.0.exe`). (OBSERVED)
- Test coverage exists for the backend only (10 tests); the frontend has no automated tests. (VERIFIED)
- No CI/CD, no containers, no git repository present in the folder. (VERIFIED)
