# 06 — Trade Domain Logic

> Key question: does the app *compute* trading results or *record* them? **It records them.**
> `pnl` is entered by the user; nothing derives it from entry/exit price, size, or direction.
> (VERIFIED: `backend/app/models/trade.py`, `backend/app/schemas/trade.py`, `frontend/src/pages/TradeForm.tsx`)

## Trade lifecycle

1. Created via `POST /trades` (defaults: `status=OPEN`, `outcome=OPEN`, `pnl_currency=USD`).
2. Edited via `PATCH /trades` (any subset of fields).
3. Appears in analytics only when `status == "CLOSED"`.
4. Deleted via `DELETE /trades/{id}` (cascades to screenshots; files unlinked).

There is no state machine: `status`/`outcome`/`pnl`/`closed_at` are independent free fields.
A trade can be `CLOSED` with `outcome=OPEN`, or `OPEN` with a PnL, without complaint.

## What is stored vs. computed

| Concept | Stored | Computed |
|---|---|---|
| Direction | `direction` (BUY/SELL) | **Never used in any calculation** |
| Entry/exit price | yes (numeric 20,8) | not used for PnL |
| PnL | yes (`pnl`, manual) | summed only |
| Commission | yes | **not subtracted anywhere** |
| SL/TP pips | yes | not used in stats |
| Pip size | `symbol_meta.pip_size` | **unused** (no code reads it) |
| Position size / lot / contract | **absent** | — |
| Swap / fees | **absent** (only commission field) | — |
| Partial closes | **absent** (one row = one trade) | — |
| Currency conversion | `pnl_currency` label only | none |
| Risk/reward ratio | not stored/computed | — |
| R-multiple | stub only (dead loop with `pass`, `analytics.py:73-82`) | not implemented |

## Performance metrics (backend, `app/services/analytics.py` + `routers/dashboard.py`)

Only trades with `status == "CLOSED"` are considered (`_closed_trades_query`).

| Metric | Formula | Notes / edge cases |
|---|---|---|
| total_pnl | Σ pnl (null→0) | mixed currencies silently summed |
| winning_trades | pnl > 0 | |
| losing_trades | pnl < 0 | |
| break_even_trades | pnl == 0 | |
| win_rate | wins / all_closed × 100 | break-even counted in denominator → depresses rate |
| average_win / average_loss | mean of positive / negative pnls | `None` when none |
| gross_profit / gross_loss | Σ wins / Σ abs(losses) | |
| profit_factor | gross_profit / gross_loss | **`None` if gross_loss == 0** (all-win case reported as null, not ∞/high) |
| best_trade / worst_trade | max / min pnl | |
| max_drawdown | peak-to-trough of cumulative equity over trades sorted by `closed_at` | realized-only; no open positions |
| equity-curve | cumulative pnl per closed trade | sorted by `closed_at or created_at` |
| daily-performance | pnl grouped by `(closed_at or created_at).date()` | |
| symbol-performance | per-symbol count/pnl/wins + win_rate | |
| outcome-distribution | counts by `outcome` for closed trades | could include OPEN outcome if data is inconsistent |
| Expectancy | **not implemented** | |

## Calendar logic (`routers/calendar.py`)

- Monthly summary: CLOSED trades with `start ≤ closed_at < next_month_start` where `start` is a
  **naive** `datetime(year, month, 1)`.
- Day detail: CLOSED trades in `[day, day+1)`; `total_pnl` sums closed trades only (fixed during
  this project's history).

## Buy/sell correctness

There is no buy/sell PnL math to be wrong or right: direction is descriptive. If auto-calculation
were added later, it would need pip size, contract size, and account currency — none of which are
modeled today.

## Partial closes / multiple positions

Not supported: one DB row per trade; no parent/child or execution legs.

## Timezone handling

- `closed_at`/`opened_at` are `datetime` fields (Pydantic parses ISO with offset; the form sends
  `datetime-local` values **without** timezone).
- PostgreSQL columns are `TIMESTAMPTZ`; SQLite stores naive text.
- Dashboard range parsing uses **naive `datetime.utcnow()`** while Postgres returns aware datetimes
  → potential aware/naive comparison error in PostgreSQL for `range`/`date_from` filters
  (VERIFIED code path `dashboard.py:20`; INFERRED runtime behaviour; the UI always uses `all`, which
  skips date bounds).
- Calendar boundaries are naive datetimes; with TIMESTAMPTZ columns the server's session timezone
  (UTC on EC2) decides interpretation. Day bucketing is therefore effectively UTC, not the user's
  local timezone → a trade closed at 23:30 local may land on the next UTC day. (INFERRED, matches code)

## Duplicate counting

No double counting found: each endpoint queries trades once and aggregates with a single pass.
(The one exception: `logic-performance` iterates tags per trade and counts a trade once per tag it
has — by design for tag grouping, but a trade with 2 tags contributes to both buckets.)

## Identified calculation issues

| ID | Issue | Evidence |
|---|---|---|
| AUD-004 | Naive `utcnow()` vs aware Postgres timestamps in dashboard ranges | `dashboard.py:20`; `analytics.py:18-20` |
| AUD-005 | Commission never affects PnL or stats | `analytics.py`, `dashboard.py` (no references) |
| AUD-006 | Win rate counts break-even in denominator | `analytics.py:55` |
| AUD-007 | Profit factor `None` when no losses (all-win) | `analytics.py:58-61` |
| AUD-008 | Calendar bucketing is UTC-based, not user-local | `calendar.py:27-31,62-63` |
| AUD-009 | OPEN-status trades with PnL excluded from analytics (by design) but also invisible on calendar if `closed_at` null | `analytics.py:16`, `calendar.py:36` |
| AUD-010 | Dead/stub R-multiple loop and duplicated query in logic-performance | `analytics.py:73-82`, `dashboard.py:128-139,144,152-153` |

No calculation was modified during this audit.
