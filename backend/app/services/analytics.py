"""Analytics helpers."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.trade import Trade
from app.services.timeutil import ensure_utc


def _closed_trades_query(user_id: int, date_from: Optional[datetime], date_to: Optional[datetime], account_id: Optional[int] = None):
    stmt = select(Trade).where(Trade.user_id == user_id, Trade.status == "CLOSED")
    if account_id is not None:
        stmt = stmt.where(Trade.account_id == account_id)
    if date_from is not None:
        stmt = stmt.where(Trade.closed_at >= ensure_utc(date_from))
    if date_to is not None:
        stmt = stmt.where(Trade.closed_at <= ensure_utc(date_to))
    return stmt


async def get_closed_trades(
    db: AsyncSession,
    user_id: int,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    with_tags: bool = False,
    account_id: Optional[int] = None,
):
    stmt = _closed_trades_query(user_id, date_from, date_to, account_id=account_id).order_by(Trade.closed_at.asc())
    if with_tags:
        stmt = stmt.options(selectinload(Trade.tags))
    result = await db.execute(stmt)
    return list(result.scalars().all())


def compute_summary(trades):
    total_pnl = Decimal("0")
    wins = []
    losses = []
    gross_profit = Decimal("0")
    gross_loss = Decimal("0")
    best = None
    worst = None
    by_currency: dict[str, Decimal] = {}
    for t in trades:
        pnl = t.pnl or Decimal("0")
        total_pnl += pnl
        if pnl > 0:
            wins.append(pnl)
            gross_profit += pnl
        elif pnl < 0:
            losses.append(pnl)
            gross_loss += abs(pnl)
        if best is None or pnl > best:
            best = pnl
        if worst is None or pnl < worst:
            worst = pnl
        currency = (t.pnl_currency or "USD").upper()
        by_currency[currency] = by_currency.get(currency, Decimal("0")) + pnl
    total = len(trades)
    win_count = len(wins)
    loss_count = len(losses)
    be_count = sum(1 for t in trades if (t.pnl or Decimal("0")) == 0)
    # Definition: wins / all closed trades (break-even included in the
    # denominator). Kept for compatibility; see docs/reliability for the
    # pending owner decision on an alternative definition.
    win_rate = (Decimal(win_count) / Decimal(total) * 100) if total else Decimal("0")
    avg_win = (sum(wins, Decimal("0")) / len(wins)) if wins else None
    avg_loss = (sum(losses, Decimal("0")) / len(losses)) if losses else None
    if gross_loss == 0:
        profit_factor = None  # no losses: undefined/infinite; never emit Infinity
    else:
        profit_factor = gross_profit / gross_loss
    # max drawdown from equity curve
    equity = Decimal("0")
    peak = Decimal("0")
    max_dd = Decimal("0")
    for t in sorted(trades, key=lambda x: (x.closed_at or x.created_at)):
        equity += t.pnl or Decimal("0")
        if equity > peak:
            peak = equity
        dd = peak - equity
        if dd > max_dd:
            max_dd = dd
    return {
        "total_pnl": total_pnl,
        "total_trades": total,
        "winning_trades": win_count,
        "losing_trades": loss_count,
        "break_even_trades": be_count,
        "win_rate": win_rate,
        "average_win": avg_win,
        "average_loss": avg_loss,
        "gross_profit": gross_profit,
        "gross_loss": gross_loss,
        "profit_factor": profit_factor,
        "best_trade": best,
        "worst_trade": worst,
        "max_drawdown": max_dd,
        # Mixed-currency protection: totals combine currencies only when the
        # client decides to; these fields make the mix explicit.
        "pnl_by_currency": {k: v for k, v in sorted(by_currency.items())},
        "mixed_currency": len(by_currency) > 1,
    }


def compute_tag_performance(trades) -> list[dict]:
    """Per-tag aggregates. A trade with N tags counts once in each tag bucket;
    totals across buckets therefore exceed the overall total (documented)."""
    agg: dict[str, dict] = {}
    for t in trades:
        pnl = t.pnl or Decimal("0")
        names = [tag.name for tag in (t.tags or [])] or ["(untagged)"]
        for name in names:
            a = agg.setdefault(name, {"logic": name, "trades": 0, "pnl": Decimal("0"), "wins": 0})
            a["trades"] += 1
            a["pnl"] += pnl
            if pnl > 0:
                a["wins"] += 1
    out = []
    for v in agg.values():
        v["win_rate"] = (Decimal(v["wins"]) / Decimal(v["trades"]) * 100) if v["trades"] else Decimal("0")
        out.append(v)
    return sorted(out, key=lambda v: v["logic"])
