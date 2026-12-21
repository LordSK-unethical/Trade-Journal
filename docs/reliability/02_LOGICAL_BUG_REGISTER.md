# 02 — Logical Bug Register

> Verified defects found in this pass (2026-12-19), with root cause, evidence,
> reproduction, expected vs actual, correction and regression test.
> Severity: Critical / High / Medium / Low.

## LB-001 · MissingGreenlet when creating a trade with tags
- **Severity**: High (500 on a normal API call)
- **Affected files**: `backend/app/routers/trades.py` (`create_trade`)
- **Root cause**: tags were assigned to `trade.tags` *after* `db.flush()`. The flushed
  instance became persistent, so assigning the collection triggered a lazy load of
  `trade_tag_links` inside async code → `sqlalchemy.exc.MissingGreenlet`.
- **Reproduction**: `POST /api/v1/trades` with `tag_ids` (see
  `tests/test_tags_logic.py::test_logic_performance_aggregation` before the fix).
- **Expected**: 201 with tags linked. **Actual**: 500 `MissingGreenlet`.
- **Correction**: resolve tags first, assign while the object is transient, then `add` + commit.
- **Test**: `test_tags_logic.py::test_logic_performance_aggregation`.

## LB-002 · Naive/aware datetime comparison in trade PATCH
- **Severity**: Medium
- **Affected files**: `backend/app/routers/trades.py`, `backend/app/schemas/trade.py`
- **Root cause**: `closed_at`/`opened_at` loaded from SQLite are naive, incoming payload
  values are aware → `TypeError` during validation → 500.
- **Expected**: 422 for an invalid order, 200 for a valid one. **Actual**: 500.
- **Correction**: compare via `ensure_utc()` (`services/timeutil.py`, `schemas/trade.py::_as_utc`).
- **Test**: `test_trade_validation.py::test_patch_merged_state_validated`.

## LB-003 · Dashboard date ranges used naive `datetime.utcnow()`
- **Severity**: Medium
- **Affected files**: `backend/app/routers/dashboard.py` (`_parse_range`), `services/analytics.py`
- **Root cause**: naive bounds compared against timezone-aware `TIMESTAMPTZ` columns in
  PostgreSQL; also deprecated API.
- **Correction**: `_now()` returns `datetime.now(timezone.utc)`; `_closed_trades_query`
  normalizes bounds through `ensure_utc()`.
- **Reproduction/verification**: range filters (`today/7d/30d/month/prev_month/year`) and
  explicit `date_from/date_to` covered deterministically in
  `test_dashboard_reliability.py::test_range_filters` (frozen clock via the `_now` seam).
- **Limitation**: tests run on SQLite; the PostgreSQL-specific comparison is verified by
  type reasoning (aware == aware), not by a live Postgres run.

## LB-004 · Calendar bucketing ignored the owner's timezone
- **Severity**: Medium
- **Affected files**: `backend/app/routers/calendar.py` (+ new `services/timeutil.py`, `config.py`)
- **Root cause**: month/day boundaries and day grouping used naive datetimes → effectively
  server time (UTC). A trade closed at 20:00 UTC Dec 31 showed on Dec 31 even if the owner's
  local date was Jan 1; dashboard daily totals used a different grouping rule.
- **Correction**: explicit timezone policy via `APP_TIMEZONE` (default `UTC` = previous
  behaviour). `month_bounds`/`day_bounds` convert local boundaries to UTC; grouping uses
  `local_date`. Dashboard daily-performance uses the same helper so both agree.
- **Tests**: `test_calendar_reliability.py` (month boundaries, leap year, midnight, policy
  helpers, cross-day movement with `Asia/Kolkata`).
- **Owner decision**: which timezone production should use.

## LB-005 · Tag aggregation in logic-performance (duplicated query, dead code)
- **Severity**: Medium (maintenance + consistency)
- **Affected files**: `backend/app/routers/dashboard.py`
- **Root cause**: leftover experimental code - the closed-trades query ran twice, a `for`
  loop overwrote `key`, and dead assignments remained. Aggregation semantics ("a tagged
  trade counts in each tag bucket once") were implicit.
- **Correction**: single query via `get_closed_trades(..., with_tags=True)` +
  `analytics.compute_tag_performance()` (explicit, sorted, documented).
- **Test**: `test_tags_logic.py::test_logic_performance_aggregation`.

## LB-006 · Rate limiter counted successful logins
- **Severity**: Medium
- **Affected files**: `backend/app/routers/auth.py`
- **Root cause**: attempts were appended before credential verification and never cleared.
- **Correction**: check → verify → record only on failure; clear on success.
- **Tests**: `test_errors.py::test_login_rate_limit_counts_failures_only`,
  `test_errors.py::test_successful_login_does_not_consume_quota`.

## LB-007 · Sorting by `closed_at` put undated trades first on PostgreSQL
- **Severity**: Low
- **Affected files**: `backend/app/routers/trades.py`
- **Root cause**: PG sorts NULLs first for DESC by default.
- **Correction**: `.nulls_last()` on both directions.
- **Test**: `test_trade_validation.py::test_sorting_with_nulls`.

## LB-008 · Pagination/filtering edge cases
- **Severity**: Low
- **Affected files**: `backend/app/routers/trades.py`
- **Findings**: page beyond the end returns an empty list with the correct total (verified
  correct); `page=0` and `page_size=1000` correctly 422. No change needed - locked with
  `test_trade_validation.py::test_pagination_boundaries`.

## LB-009 · Dead R-multiple stub in analytics
- **Severity**: Low
- **Affected files**: `backend/app/services/analytics.py`
- **Root cause**: placeholder loop that computed nothing (`pass`) and an unused variable.
- **Correction**: removed. R-multiple is not supported (needs pip size, risk, and price math).

## LB-010 · Trade input accepted meaningless values
- **Severity**: Medium
- **Affected files**: `backend/app/schemas/trade.py`
- **Findings**: blank symbol (`"   "`), inconsistent outcome for OPEN trades,
  closed-before-opened timestamps, unbounded text, and numeric values exceeding the DB
  precision (→ DB error later).
- **Correction**: symbol strip/upper + non-blank, `opened_at <= closed_at`,
  OPEN ⇒ no final outcome, text ≤ 20 000 chars, numeric `max_digits`/`decimal_places` matching the schema.
- **Tests**: `test_trade_validation.py` (6 tests).

## Potential risks (not verified bugs)

| Risk | Reason not classified as a bug |
|---|---|
| Win rate denominator includes break-even | A metric *definition*; changing it silently would falsify historical reports. Owner decision. |
| Commission not included in PnL | The PnL convention (gross vs net) is ambiguous. Owner decision. |
| Profit factor `null` when no losses | Semantically correct (undefined), frontend displays "∞"; documented. |
| Concurrent-edit lost updates | No optimistic locking; single-owner app; schema change required. Documented. |
| Dashboard/calendar daily totals for CLOSED-without-`closed_at` trades | Calendar excludes (can't place), dashboard groups by `created_at` fallback; surfaced via warning count. Documented. |
