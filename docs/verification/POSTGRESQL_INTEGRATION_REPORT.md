# PostgreSQL Integration Report

> Disposable, local PostgreSQL 18.1 cluster (portable binaries, port 54329, temp folder).
> The production database on EC2 was **never** contacted or modified.

## Setup (reproducible)

```
# official portable Windows binaries (enterprisedb) extracted to %TEMP%\opencode\pg
initdb -D pg\data -U postgres -A trust -E UTF8 --locale=C
pg_ctl -D pg\data -o "-p 54329 -c listen_addresses=127.0.0.1" start
createdb -h 127.0.0.1 -p 54329 -U postgres tj_verify
```

Test URL (disposable): `postgresql+psycopg://postgres@127.0.0.1:54329/tj_verify`.
The cluster was stopped and deleted after verification.

## Full application test suite on PostgreSQL

The suite's `conftest.py` hardcodes SQLite, so it was parameterized **in a temp copy**
(repo untouched during the review): `DATABASE_URL` is only defaulted and the session
engine uses it; the conftest sets `WindowsSelectorEventLoopPolicy` because psycopg's
async mode cannot run on the Windows ProactorEventLoop (Linux production is unaffected).

| Run | Result |
|---|---|
| Suite before the new fixes (52 tests) | **52 passed**, 1 warning (9.96 s) |
| Suite after the new fixes (56 tests) | **56 passed**, 1 warning (9.92 s) |

This covers, on real PostgreSQL: TIMESTAMPTZ round-trips, dashboard ranges incl.
`prev_month`, calendar month/day boundaries + leap day, NULLS LAST ordering,
FK-enforced deletes, pagination, CSRF, sessions, screenshots, cross-user isolation.

## Dedicated PostgreSQL checks (script, disposable DB)

| Check | Result |
|---|---|
| Login | 200 |
| Create trade with `closed_at = 2026-12-10T10:00:00+05:30` | 201; stored as **2026-12-10T04:30:00Z** (TIMESTAMPTZ normalizes the offset - on SQLite the wall time is kept, a dev-only difference) |
| `GET /dashboard/summary?range=month` | 200, total_pnl = 10.0 (no naive/aware failure) |
| Explicit bounds with mixed offsets (`+05:30` / `Z`) | 200, total_pnl = 10.0 |
| Unique violation through the app | **409** `CONFLICT` |
| Route that inserts then raises | 500 envelope; **row absent** afterwards (rollback) |
| Delete user → cascade | 0 trades, 0 screenshots left |
| 6 parallel inserts (separate sessions) | 6 committed |
| 2 concurrent updates of one row | final value "B" (last write wins), no corruption |
| FK violation (bad `user_id`) rejected | `IntegrityError` |

## Differences from SQLite (dev/test)

1. **FK cascades**: enforced on PostgreSQL; SQLite ignores them unless `PRAGMA foreign_keys=ON` (not set) - so cascade behaviour is only provable on PostgreSQL.
2. **TIMESTAMPTZ**: offset-bearing inputs are normalized to UTC; SQLite stores naive wall time.
3. **NULLS LAST**: needed explicitly on both; default ordering differs.
4. **Numeric overflow**: both enforce via Pydantic before the DB; PostgreSQL additionally raises `DataError` if bypassed.
5. **Event loop**: async psycopg needs a SelectorEventLoop on Windows only.

## Limitations

- PostgreSQL 18.1 (latest available portable build); production runs PostgreSQL 18 on Ubuntu - same major version.
- Tests still run through `TestClient` (in-process ASGI), not a network socket.
- No load/concurrency stress beyond the 6 parallel inserts shown above.
