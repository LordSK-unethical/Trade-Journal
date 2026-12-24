"""Dashboard routes."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.security.auth import get_current_user
from app.services.analytics import compute_summary, compute_tag_performance, get_closed_trades
from app.services.timeutil import local_date

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _now() -> datetime:
    """Seam for tests: current time as timezone-aware UTC."""
    return datetime.now(timezone.utc)


def _parse_range(range_key: Optional[str], date_from: Optional[datetime], date_to: Optional[datetime]):
    """Return (start, end) as timezone-aware UTC datetimes (or None bounds).

    Boundaries are inclusive on both ends for explicit date_from/date_to
    (comparisons use >= and <=), and [start, now] for named ranges.
    """
    now = _now()
    if date_from or date_to:
        return date_from, date_to
    if range_key == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        return start, now
    if range_key == "7d":
        return now - timedelta(days=7), now
    if range_key == "30d":
        return now - timedelta(days=30), now
    if range_key == "month":
        start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return start, now
    if range_key == "prev_month":
        first = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        end = first - timedelta(microseconds=1)
        start = end.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return start, end
    if range_key == "year":
        start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        return start, now
    return None, None


@router.get("/summary")
async def dashboard_summary(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, account_id=account_id)
    return compute_summary(trades)


@router.get("/equity-curve")
async def equity_curve(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, account_id=account_id)
    trades = sorted(trades, key=lambda t: (t.closed_at or t.created_at))
    points = []
    equity = Decimal("0")
    for t in trades:
        equity += t.pnl or Decimal("0")
        points.append({"date": (t.closed_at or t.created_at).isoformat(), "equity": equity})
    return points


@router.get("/daily-performance")
async def daily_performance(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, account_id=account_id)
    agg: dict[str, Decimal] = {}
    for t in trades:
        # Same timezone policy as the calendar so daily totals agree there.
        d = local_date(t.closed_at or t.created_at).isoformat()
        agg[d] = agg.get(d, Decimal("0")) + (t.pnl or Decimal("0"))
    return [{"date": k, "pnl": v} for k, v in sorted(agg.items())]


@router.get("/symbol-performance")
async def symbol_performance(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, account_id=account_id)
    agg: dict[str, dict] = {}
    for t in trades:
        a = agg.setdefault(t.symbol, {"symbol": t.symbol, "trades": 0, "pnl": Decimal("0"), "wins": 0})
        a["trades"] += 1
        a["pnl"] += t.pnl or Decimal("0")
        if (t.pnl or Decimal("0")) > 0:
            a["wins"] += 1
    out = []
    for v in agg.values():
        v["win_rate"] = (Decimal(v["wins"]) / Decimal(v["trades"]) * 100) if v["trades"] else Decimal("0")
        out.append(v)
    return out


@router.get("/logic-performance")
async def logic_performance(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, with_tags=True, account_id=account_id)
    return compute_tag_performance(trades)


@router.get("/outcome-distribution")
async def outcome_distribution(
    range: Optional[str] = Query(default="all"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    account_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    df, dt = _parse_range(range, date_from, date_to)
    trades = await get_closed_trades(db, user.id, df, dt, account_id=account_id)
    dist = {"WIN": 0, "LOSS": 0, "BREAK_EVEN": 0}
    for t in trades:
        dist[t.outcome] = dist.get(t.outcome, 0) + 1
    return dist
