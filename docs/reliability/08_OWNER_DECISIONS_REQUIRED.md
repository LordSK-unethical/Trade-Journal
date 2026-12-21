# 08 — Owner Decisions Required

> Only genuine decisions that cannot be safely inferred from existing behaviour.
> Everything else was fixed. These items are handled conservatively (documented, visible,
> unchanged math) until you decide.

## D-01 · Win rate definition
- **Current**: wins ÷ all closed trades × 100 (break-even trades count against you).
- **Alternative**: wins ÷ (wins + losses) - a break-even no longer lowers the rate.
- **Impact**: changes every historical report. Backend `win_rate`, dashboard card.
- **Default until decided**: unchanged.

## D-02 · Commission: gross or net PnL?
- The `commission` field is stored but never applied. Is the PnL you enter already net of
  commission (then leave it), or gross (then analytics should subtract commission - and
  possibly per-trade fees should be modeled separately)?
- **Impact**: changes all totals if switched to net. **Default**: unchanged.

## D-03 · Production timezone
- `APP_TIMEZONE` (default `UTC`) controls which calendar day a trade belongs to.
  Should the deployed instance use your local timezone (e.g. `Asia/Kolkata`)?
- **Impact**: day/month grouping and boundaries only. **Default**: UTC (= previous behaviour).

## D-04 · Currency conversion
- PnL can be recorded in different currencies. The summary now exposes the mix
  (`mixed_currency`, `pnl_by_currency`) but charts still sum raw values.
- Options: enforce a single account currency, add exchange rates, or split charts per currency.
- **Default**: no invented rates; UI warns when mixed.

## D-05 · Closed trades without a closing date
- The API still accepts `status=CLOSED` with no `closed_at` (backward compatibility). The
  calendar now shows a warning count; the form warns before saving.
- Options: hard-reject (422), auto-fill from created_at (fabrication - not recommended), or keep accepting.
- **Default**: accept + warn.

## D-06 · Swap / fees
- Only `commission` exists. Do you need swap and other fees? That requires new columns +
  a migration.

## D-07 · Sliding session expiry
- Sessions expire at a fixed time (7 days) even when active. Switch to sliding expiry?
