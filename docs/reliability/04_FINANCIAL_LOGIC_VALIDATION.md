# 04 — Financial Logic Validation

> What was verified, what was corrected, and which definitions need the owner's decision.
> PnL is manually entered by the user; the app aggregates and reports it (see the project
> audit `06_TRADE_DOMAIN_LOGIC.md`).

## Verified formulas (backend `app/services/analytics.py`, `routers/dashboard.py`)

Closed trades only (`status == "CLOSED"`); `pnl` NULL counts as 0.

| Metric | Formula | Edge cases (tested) |
|---|---|---|
| total_pnl | Σ pnl | empty → 0 |
| wins / losses / break-even | pnl > 0 / < 0 / == 0 | |
| win_rate | wins / all closed × 100 | empty → 0. **Definition unchanged** (break-even in denominator). |
| average_win / average_loss | mean of positive / negative pnls | none → null |
| gross_profit / gross_loss | Σ wins / Σ abs(losses) | |
| profit_factor | gross_profit / gross_loss | no losses → **null** (not Infinity/NaN); only losses → 0; empty → null. Frontend shows "∞" when null with wins, "—" otherwise. |
| best / worst trade | max / min pnl | empty → null |
| max_drawdown | max peak-to-trough of cumulative equity over trades ordered by `closed_at` | realized only; no open trades |
| equity curve | cumulative pnl per closed trade | sorted `closed_at or created_at` |
| daily performance | Σ pnl per `local_date(closed_at or created_at)` | agrees with the calendar day bucket |
| symbol performance | per-symbol trades/pnl/wins + win_rate | |
| tag performance | per-tag trades/pnl/wins + win_rate; a trade with N tags counts once per tag | untagged bucket `(untagged)` |
| pnl_by_currency | Σ pnl per currency | new field |
| mixed_currency | distinct currencies > 1 | new field |

## Corrections in this pass

1. **Profit factor never emits non-standard JSON** - `None` is explicit; display handles ∞.
   Verified by `test_dashboard_reliability.py::test_profit_factor_edge_cases`,
   `test_only_losses_profit_factor_zero`, `test_break_even_only`.
2. **Mixed-currency totals are no longer silent** - `pnl_by_currency` + `mixed_currency`
   are returned; the dashboard shows a warning banner listing per-currency values when
   more than one currency exists (`test_mixed_currency_is_exposed`). Chart endpoints still
   sum raw values (see decision D-04).
3. **Daily totals and calendar agree** - both use `local_date` from `services/timeutil.py`
   (`test_daily_performance_matches_calendar_days`).
4. **Date ranges are timezone-aware** - `_now()` + `ensure_utc()` (`LB-003`).
5. **Tag aggregation made explicit** (`LB-005`).

## Deterministic verification data

The regression tests use fixed `closed_at` values and a frozen clock (`_now` seam), e.g.
`test_range_filters`: today=10, 7d=15, 30d=18, month=11, prev_month=7, year=21, all=121,
explicit bounds `[2026-11-01, 2026-12-02]` = 3. Covering positive, negative, zero, missing
PnL, empty datasets, and multiple trades.

## Not verified / not changed (owner decisions)

| ID | Topic | Current behaviour | Why no change |
|---|---|---|---|
| D-01 | **Win rate definition** | wins / all closed (break-even counts against you) | A business definition; the alternative wins/(wins+losses) would silently change every historical report. Frontend shows the backend value unchanged. |
| D-02 | **Commission semantics** | `commission` stored, never subtracted | Unknown whether the entered PnL is gross or net. Subtracting could double-count costs. |
| D-03 | **Timezone policy** | `APP_TIMEZONE` (default UTC) | The owner must choose the production timezone (e.g. `Asia/Kolkata`). |
| D-04 | **Currency conversion** | Summary exposes the mix; charts still sum raw values | No conversion system exists; inventing rates is prohibited. |
| D-05 | **Swap/fees** | Not modeled | Requires new fields + migration; out of scope for correctness fixes. |
| D-06 | **R-multiple** | Not supported (stub removed) | Needs pip size, risk, and price math; would claim false precision today. |

## Suspected but unconfirmed issues

- None additional. (The previous audit's list is fully accounted for: fixed or documented above.)
