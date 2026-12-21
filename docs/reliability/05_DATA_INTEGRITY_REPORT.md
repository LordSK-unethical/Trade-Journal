# 05 — Data Integrity Report

> Database, transaction, validation, and consistency findings (2026-12-19).
> No schema change was made; the initial Alembic revision remains the only one.

## Transaction boundaries

- `get_db` (`backend/app/db.py`): commit on success, rollback on any exception, session
  closed by the async context manager. Verified by the rollback-on-error behaviour of the
  catch-all tests (a failing route leaves no rows behind).
- Routers commit explicitly in some handlers (login, change-password, screenshots,
  tags, trades) and `get_db` commits again afterwards - the second commit is a no-op on a
  clean session. No partial-commit paths found.
- `pool_pre_ping=True` added: stale connections are recycled instead of failing requests.

## Foreign keys and cascades

- All user-owned tables have `ON DELETE CASCADE` FKs; `audit_logs.user_id` is `SET NULL`.
- **SQLite caveat (dev/tests)**: `PRAGMA foreign_keys` is not enabled, so cascade deletes
  are not enforced there. PostgreSQL (production) enforces them. Tests therefore cannot
  prove cascade behaviour; the trade-delete cleanup was additionally verified through
  the ORM path in `test_screenshot_reliability.py::test_trade_delete_removes_screenshot_files`.

## File ↔ database consistency

| Operation | Behaviour after this pass |
|---|---|
| Upload, disk write fails | `.tmp` removed (logged), 500, no DB row |
| Upload, commit fails | stored file removed (logged), error re-raised, `get_db` rolls back |
| Upload, success | atomic `os.replace` then commit |
| Screenshot delete | row committed first, file unlink best-effort **with logged warning** |
| Trade delete | screenshot files unlinked (logged on failure), then row cascade |
| Orphan risk | If the process dies between file write and commit, or unlink fails, an orphaned file can remain on disk - documented limitation (no recovery job). |

## Validation (backend authoritative)

- Symbol: stripped, uppercased, non-blank, ≤32.
- Timestamps: `opened_at <= closed_at` (create + merged PATCH state), naive values treated as UTC.
- Outcome/status: literals; `OPEN` trade cannot carry a final outcome.
- Numerics: precision/scale constrained to the DB schema (`max_digits`, `decimal_places`).
- Text: 20 000-character cap for logic/notes.
- `tag_ids`: only tags owned by the user are linked.

## Ownership / isolation

Every trade, tag, and screenshot query filters by `user_id` (verified across all
routers). Cross-user tests pass for trades, screenshots, and tags
(`test_trades.py`, `test_screenshot_reliability.py::test_upload_to_foreign_trade_is_404`,
`test_tags_logic.py::test_tag_isolation`).

## Consistency observations (open)

| ID | Observation | Status |
|---|---|---|
| DI-01 | `status` and `outcome` can disagree in existing rows (no cross-field rule on update) | Documented; create-time guard added |
| DI-02 | Duplicate tag names allowed (no unique constraint) | Documented; schema change deferred |
| DI-03 | `pnl_currency` is a free 1-8 char string; analytics group it but do not convert | Documented (D-04) |
| DI-4 | SQLite dev DB stores naive timestamps; offset-bearing inputs are not converted there | Dev-only quirk; PostgreSQL normalizes correctly |
| DI-05 | `create_all()` at startup can mask migration drift | Pre-existing design; documented |

## Verification

- Backend suite: **52 passed** (10 original + 42 new) on SQLite.
- No data was modified in production; no migration was run against production.
