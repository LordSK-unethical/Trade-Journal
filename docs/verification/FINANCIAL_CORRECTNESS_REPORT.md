# Financial Correctness Report

> Independent verification: a hand-calculated reference dataset compared against the
> live API output (2026-12-19). No business definition was changed.

## Reference dataset

Six CLOSED trades, PnL in order of `closed_at`:
`[100, -40, 0, 25, -10, NULL]` (USD)

Manual calculation (done independently, before running the code):

| Metric | Hand calc | API output | Match |
|---|---|---|---|
| total_pnl | 100−40+0+25−10+0 = **75** | 75.0 | ✅ |
| winning_trades | 100, 25 → **2** | 2 | ✅ |
| losing_trades | −40, −10 → **2** | 2 | ✅ |
| win_rate | 2 / 6 × 100 = **33.33…** | 33.333… | ✅ (rounding only) |
| average_win | 125 / 2 = **62.5** | 62.5 | ✅ |
| average_loss | −50 / 2 = **−25** | −25.0 | ✅ |
| gross_profit | 100 + 25 = **125** | 125.0 | ✅ |
| gross_loss | 40 + 10 = **50** | 50.0 | ✅ |
| profit_factor | 125 / 50 = **2.5** | 2.5 | ✅ |
| best_trade | **100** | 100.0 | ✅ |
| worst_trade | **−40** | −40.0 | ✅ |
| equity curve | 100, 60, 60, 85, 75, 75 | identical | ✅ |
| max_drawdown | peak 100 → trough 60 = **40** | 40.0 | ✅ |
| pnl_by_currency | {USD: 75} | {USD: 75} | ✅ |
| mixed_currency | false | false | ✅ |

## Edge cases verified by the regression suite

| Case | Expected | Verified |
|---|---|---|
| Empty dataset | totals 0, `win_rate` 0, `profit_factor` null, avg null | ✅ |
| Only wins | `profit_factor` **null** (not Infinity - JSON-safe), gross_loss 0; UI shows "∞" | ✅ |
| Only losses | `profit_factor` **0** | ✅ |
| All break-even | `profit_factor` null, `break_even_trades` = n | ✅ |
| Missing PnL on a CLOSED trade | treated as 0 for totals | ✅ |
| Mixed currencies | `mixed_currency: true` + per-currency values | ✅ |
| Date filtering | today/7d/30d/month/prev_month/year + explicit bounds | ✅ |
| Drawdown with recovery | peak-to-trough, not final difference | ✅ |

## Findings

### NEW-07 · NULL PnL is counted as break-even (definition issue)
A CLOSED trade with `pnl = NULL` is counted in `break_even_trades` **and** in the win-rate
denominator (reference run: `break_even_trades = 2` for one real 0.00 and one NULL).
A missing PnL is arguably "unknown", not "break-even". Fixing that would change reported
metrics, so it stays an owner decision (D-01/D-02 in `docs/reliability/08_OWNER_DECISIONS_REQUIRED.md`).

### Currency aggregation (D-04)
The summary now exposes the mix; the chart endpoints (daily PnL, symbol, equity) still sum
raw values across currencies. No exchange rates were invented. Owner decision pending.

### Commission (D-02)
Still stored but never applied - the gross/net convention is unknown, so nothing changed.

## Limitations

- Verified against SQLite (fast run) and the same assertions pass on PostgreSQL (full suite).
- Floating-point display of Decimals is exact to 2 dp; arithmetic uses Decimal on the backend.
