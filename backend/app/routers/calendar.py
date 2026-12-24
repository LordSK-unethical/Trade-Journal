"""Calendar routes."""

from __future__ import annotations

from datetime import date as date_type, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models.trade import Trade
from app.security.auth import get_current_user
from app.services.timeutil import day_bounds, local_date, month_bounds

router = APIRouter(prefix="/calendar", tags=["calendar"])


@router.get("/monthly-summary")
async def monthly_summary(
    year: int,
    month: int,
    account_id: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Invalid month")
    if year < 1970 or year > 9999:
        raise HTTPException(status_code=400, detail="Invalid year")
    start, end = month_bounds(year, month)

    conds = [
        Trade.user_id == user.id,
        Trade.status == "CLOSED",
        Trade.closed_at >= start,
        Trade.closed_at < end,
    ]
    if account_id is not None:
        conds.append(Trade.account_id == account_id)
    stmt = select(Trade).where(*conds)
    result = await db.execute(stmt)
    trades = list(result.scalars().all())

    days: dict[str, dict] = {}
    for t in trades:
        d = local_date(t.closed_at).isoformat()
        agg = days.setdefault(d, {"date": d, "pnl": 0.0, "trades": 0, "wins": 0, "losses": 0})
        pnl = float(t.pnl or 0)
        agg["pnl"] += pnl
        agg["trades"] += 1
        if pnl > 0:
            agg["wins"] += 1
        elif pnl < 0:
            agg["losses"] += 1

    # Closed trades without a closing date cannot be placed on any day;
    # surface the count instead of silently hiding them.
    missing_conds = [Trade.user_id == user.id, Trade.status == "CLOSED", Trade.closed_at.is_(None)]
    if account_id is not None:
        missing_conds.append(Trade.account_id == account_id)
    missing = (
        await db.execute(
            select(func.count())
            .select_from(Trade)
            .where(*missing_conds)
        )
    ).scalar_one()

    return {"year": year, "month": month, "days": list(days.values()), "closed_without_date": missing}


@router.get("/day/{date}")
async def day_detail(date: str, account_id: Optional[int] = None, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    try:
        d = date_type.fromisoformat(date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")
    start, end = day_bounds(d)
    conds = [
        Trade.user_id == user.id,
        Trade.status == "CLOSED",
        Trade.closed_at >= start,
        Trade.closed_at < end,
    ]
    if account_id is not None:
        conds.append(Trade.account_id == account_id)
    stmt = select(Trade).where(*conds)
    result = await db.execute(stmt)
    trades = list(result.scalars().all())
    total = sum(float(t.pnl or 0) for t in trades)
    return {
        "date": date,
        "trades": [
            {
                "id": t.id,
                "symbol": t.symbol,
                "direction": t.direction,
                "pnl": float(t.pnl) if t.pnl is not None else None,
                "outcome": t.outcome,
                "status": t.status,
            }
            for t in trades
        ],
        "total_pnl": total,
        "count": len(trades),
    }
