# 04 — Backend & API Reference

> FastAPI 0.168 + SQLAlchemy 2.1 async + Pydantic 2 (VERIFIED from `backend/requirements.txt` and source).

## Backend architecture

```
FastAPI app (app/main.py)
├─ CORSMiddleware            allow_origins=settings.cors_origins, credentials, all methods/headers
├─ HTTP middleware (CSRF)    compares tj_csrf cookie vs X-CSRF-Token header on non-GET/HEAD/OPTIONS
│                            (login path exempt); mismatch → 403 {"detail":"CSRF validation failed"}
├─ lifespan                  settings.validate_production(); mkdir upload_dir; init_db() (Base.metadata.create_all)
└─ Routers under /api/v1     auth, trades, screenshots, tags, dashboard, calendar
   GET /health               (no prefix) → {"status":"ok"}
```

- **Config**: `app/config.py` (pydantic-settings). `.env` is anchored at `backend/.env`; `uploads/` and
  `backups/` default to the project root (overridable). `validate_production()` enforces: strong
  `SECRET_KEY` (>=32, not default), non-SQLite `DATABASE_URL`, and `BACKUP_ENCRYPTION_KEY` when
  `APP_ENV=production`.
- **DB**: `app/db.py` — async engine from `DATABASE_URL`, `async_sessionmaker`, `Base`,
  `get_db` dependency (commit on success, rollback on exception), `init_db()` creates tables.
- **Request lifecycle**: CSRF middleware → route → `get_current_user` (session cookie →
  `sessions.get_session_user`) → handler with `AsyncSession` → commit → response model.
- **Auth model**: server-side sessions. Token = `secrets.token_urlsafe(48)`; only its SHA-256 hash is
  stored (`sessions.session_token_hash`). Expiry = `now + SESSION_TTL_HOURS` (fixed, not sliding).
  Cookie `tj_session` (httpOnly, SameSite=Lax, Secure when `APP_ENV=production`, max-age = TTL).
  Separate JS-readable `tj_csrf` cookie.
- **Passwords**: Argon2id via argon2-cffi.
- **No logging config, no global exception handler, no admin routes** beyond the `get_current_admin`
  dependency (unused by any route). (VERIFIED)

## API inventory

Base path: `/api/v1`. All endpoints below require a session **except** `/auth/login` and `GET /health`.
State-changing requests (POST/PATCH/DELETE) also require the CSRF header, except login.

### Auth (`app/routers/auth.py`)
| Method | Path | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|
| POST | `/auth/login` | Create session | `{login_id, password}` | `{user:{id,login_id,is_admin,is_active}}` + cookies | Rate-limited per IP (5/300s defaults, in-memory). 401 on bad credentials. |
| POST | `/auth/logout` | Revoke session | cookie | `{ok:true}` | Deletes both cookies. CSRF required. |
| GET | `/auth/me` | Current user | cookie | `UserResponse` | 401 if not authenticated. |
| POST | `/auth/change-password` | Change password | `{current_password, new_password(min 8)}` + CSRF | `{ok:true}` | Revokes all sessions, issues a new one. UI removed intentionally; also available via CLI. |

### Trades (`app/routers/trades.py`) — all scoped by `Trade.user_id == user.id`
| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/trades` | Paginated list | Query: `page`(≥1), `page_size`(1–100), `symbol` (ilike), `direction`, `outcome`, `status`, `search` (logic/notes ilike), `date_from`, `date_to` (closed_at), `sort_by` (created_at/closed_at/pnl/opened_at), `sort_dir`. Response `{items,total,page,page_size}`. Uses `selectinload` for tags+screenshots. |
| POST | `/trades` | Create | `TradeCreate` (symbol 1–32, direction BUY/SELL, status OPEN/CLOSED, outcome WIN/LOSS/BREAK_EVEN/OPEN, optional prices/pnl/commission/pips/timestamps, `tag_ids`). Symbol uppercased. 201. |
| GET | `/trades/{id}` | Detail | 404 if not owned. |
| PATCH | `/trades/{id}` | Partial update | `TradeUpdate` (`exclude_unset`); `tag_ids` replaced if provided. |
| DELETE | `/trades/{id}` | Delete | Also unlinks screenshot files from disk; 204. |

### Screenshots (`app/routers/screenshots.py`)
| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/trades/{id}/screenshots` | Upload image | multipart `file`; trade ownership checked; content-type must be jpeg/png/webp; magic-byte check; 10 MB limit; UUID filename; stored at `UPLOAD_DIR/{user_id}/{uuid}.ext`; 201 with metadata. |
| GET | `/screenshots/{id}` | Fetch image | Ownership-scoped; `FileResponse` with stored mime/name. 404 if missing. |
| DELETE | `/screenshots/{id}` | Delete image | Removes DB row + file; 204. |

### Tags (`app/routers/tags.py`) — all scoped by user
| Method | Path | Notes |
|---|---|---|
| GET | `/tags` | Ordered by name. |
| POST | `/tags` | `{name}` 1–64 chars; **no uniqueness constraint** (duplicates possible). |
| PATCH | `/tags/{id}` | Rename. |
| DELETE | `/tags/{id}` | 204; link rows cascade. |

### Dashboard (`app/routers/dashboard.py`) — closed trades only
| Method | Path | Response |
|---|---|---|
| GET | `/dashboard/summary` | `{total_pnl,total_trades,winning_trades,losing_trades,break_even_trades,win_rate,average_win,average_loss,gross_profit,gross_loss,profit_factor,best_trade,worst_trade,max_drawdown}` |
| GET | `/dashboard/equity-curve` | `[{date, equity}]` cumulative |
| GET | `/dashboard/daily-performance` | `[{date, pnl}]` |
| GET | `/dashboard/symbol-performance` | `[{symbol, trades, pnl, wins, win_rate}]` |
| GET | `/dashboard/logic-performance` | `[{logic, trades, pnl, wins, win_rate}]` grouped by tag name |
| GET | `/dashboard/outcome-distribution` | `{WIN, LOSS, BREAK_EVEN}` counts |

Common query params: `range` (`all|today|7d|30d|month|prev_month|year`), `date_from`, `date_to`.

### Calendar (`app/routers/calendar.py`)
| Method | Path | Notes |
|---|---|---|
| GET | `/calendar/monthly-summary?year&month` | 400 if month invalid. Groups CLOSED trades by `closed_at` date within `[start, next month)`. Returns `{year,month,days:[{date,pnl,trades,wins,losses}]}`. |
| GET | `/calendar/day/{date}` | 400 invalid date. CLOSED trades with `closed_at` in that day. Returns `{date,trades:[{id,symbol,direction,pnl,outcome,status}],total_pnl,count}`. |

### Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` (no auth, no prefix). |

## Error handling

- HTTPException-driven: 400 (validation of month/date/current password), 401 (unauthenticated /
  bad credentials), 403 (CSRF mismatch), 404 (not found or not owned), 413 (file too large), 429
  (login rate limit), 422 (Pydantic validation).
- Pydantic validation errors use FastAPI defaults.
- No custom exception handlers; stack traces are hidden by uvicorn's default.

## Cross-cutting observations

- CSRF middleware exempts any path starting `/api/v1/auth/login` (prefix match).
- The `get_current_admin` dependency exists but no endpoint uses it. (VERIFIED)
- `logic-performance` contains duplicated queries and dead code (see 09, AUD-010).
- Dashboard date parsing uses naive `datetime.utcnow()` while `closed_at` is timezone-aware in
  PostgreSQL (see 06, AUD-004).
