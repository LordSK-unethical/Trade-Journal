"""Trade journal routes."""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.models.trade import Trade, Tag, trade_tags_table
from app.models.screenshot import TradeScreenshot
from app.schemas.trade import TradeCreate, TradeListResponse, TradeResponse, TradeUpdate
from app.security.auth import get_current_user
from app.services.timeutil import ensure_utc

router = APIRouter(prefix="/trades", tags=["trades"])
logger = logging.getLogger(__name__)


async def _load_trade(db: AsyncSession, trade_id: int, user_id: int) -> Trade:
    stmt = (
        select(Trade)
        .where(Trade.id == trade_id, Trade.user_id == user_id)
        .options(selectinload(Trade.tags), selectinload(Trade.screenshots))
    )
    result = await db.execute(stmt)
    trade = result.scalar_one_or_none()
    if trade is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trade not found")
    return trade


def _to_response(trade: Trade) -> TradeResponse:
    return TradeResponse(
        id=trade.id,
        user_id=trade.user_id,
        symbol=trade.symbol,
        direction=trade.direction,
        trade_logic=trade.trade_logic,
        notes=trade.notes,
        entry_price=trade.entry_price,
        exit_price=trade.exit_price,
        pnl=trade.pnl,
        pnl_currency=trade.pnl_currency,
        commission=trade.commission,
        stop_loss_pips=trade.stop_loss_pips,
        take_profit_pips=trade.take_profit_pips,
        status=trade.status,
        outcome=trade.outcome,
        opened_at=trade.opened_at,
        closed_at=trade.closed_at,
        created_at=trade.created_at,
        updated_at=trade.updated_at,
        tag_ids=[t.id for t in trade.tags],
        screenshot_ids=[s.id for s in trade.screenshots],
        account_id=trade.account_id,
    )


@router.get("", response_model=TradeListResponse)
async def list_trades(
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    symbol: Optional[str] = None,
    direction: Optional[str] = None,
    outcome: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: str = Query("created_at", pattern="^(created_at|closed_at|pnl|opened_at)$"),
    sort_dir: str = Query("desc", pattern="^(asc|desc)$"),
    account_id: Optional[int] = Query(default=None),
):
    stmt = select(Trade).where(Trade.user_id == user.id).options(selectinload(Trade.tags), selectinload(Trade.screenshots))
    if account_id is not None:
        stmt = stmt.where(Trade.account_id == account_id)
    if symbol:
        stmt = stmt.where(Trade.symbol.ilike(f"%{symbol}%"))
    if direction:
        stmt = stmt.where(Trade.direction == direction)
    if outcome:
        stmt = stmt.where(Trade.outcome == outcome)
    if status:
        stmt = stmt.where(Trade.status == status)
    if search:
        stmt = stmt.where(Trade.trade_logic.ilike(f"%{search}%") | Trade.notes.ilike(f"%{search}%"))
    if date_from:
        stmt = stmt.where(Trade.closed_at >= date_from)
    if date_to:
        stmt = stmt.where(Trade.closed_at <= date_to)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar_one()

    order_col = getattr(Trade, sort_by)
    # NULLs last in both directions so undated trades don't lead the list.
    if sort_dir == "desc":
        stmt = stmt.order_by(order_col.desc().nulls_last())
    else:
        stmt = stmt.order_by(order_col.asc().nulls_last())
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(stmt)
    trades = result.scalars().all()
    return TradeListResponse(
        items=[_to_response(t) for t in trades],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=TradeResponse, status_code=status.HTTP_201_CREATED)
async def create_trade(payload: TradeCreate, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    if payload.account_id is not None:
        from app.models.account import Account
        from sqlalchemy import select as _select
        acc = (await db.execute(_select(Account).where(Account.id == payload.account_id, Account.user_id == user.id))).scalar_one_or_none()
        if acc is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    trade = Trade(
        user_id=user.id,
        account_id=payload.account_id,
        symbol=payload.symbol.upper(),
        direction=payload.direction,
        trade_logic=payload.trade_logic,
        notes=payload.notes,
        entry_price=payload.entry_price,
        exit_price=payload.exit_price,
        pnl=payload.pnl,
        pnl_currency=payload.pnl_currency,
        commission=payload.commission,
        stop_loss_pips=payload.stop_loss_pips,
        take_profit_pips=payload.take_profit_pips,
        status=payload.status,
        outcome=payload.outcome,
        opened_at=payload.opened_at,
        closed_at=payload.closed_at,
    )
    # Resolve tags and assign them while the object is transient: assigning
    # after flush would trigger a lazy load (MissingGreenlet in async).
    if payload.tag_ids:
        tags = (await db.execute(select(Tag).where(Tag.id.in_(payload.tag_ids), Tag.user_id == user.id))).scalars().all()
        trade.tags = list(tags)
    db.add(trade)
    await db.commit()
    await db.refresh(trade)
    # reload relationships
    trade = await _load_trade(db, trade.id, user.id)
    return _to_response(trade)


@router.get("/{trade_id}", response_model=TradeResponse)
async def get_trade(trade_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    trade = await _load_trade(db, trade_id, user.id)
    return _to_response(trade)


@router.patch("/{trade_id}", response_model=TradeResponse)
async def update_trade(trade_id: int, payload: TradeUpdate, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    trade = await _load_trade(db, trade_id, user.id)
    data = payload.model_dump(exclude_unset=True)
    tag_ids = data.pop("tag_ids", None)
    if "account_id" in data and data["account_id"] is not None:
        from app.models.account import Account
        from sqlalchemy import select as _select
        acc = (await db.execute(_select(Account).where(Account.id == data["account_id"], Account.user_id == user.id))).scalar_one_or_none()
        if acc is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    for k, v in data.items():
        setattr(trade, k, v)
    # Validate the merged state (a partial update can produce an invalid trade).
    if trade.opened_at and trade.closed_at and ensure_utc(trade.closed_at) < ensure_utc(trade.opened_at):
        raise HTTPException(status_code=422, detail="closed_at must not be before opened_at")
    if tag_ids is not None:
        tags = (await db.execute(select(Tag).where(Tag.id.in_(tag_ids), Tag.user_id == user.id))).scalars().all()
        trade.tags = list(tags)
    await db.commit()
    trade = await _load_trade(db, trade_id, user.id)
    return _to_response(trade)


@router.delete("/{trade_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trade(trade_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    trade = await _load_trade(db, trade_id, user.id)
    # delete screenshot files (DB is the source of truth; file cleanup is
    # best-effort but never silent)
    from app.config import settings

    for s in trade.screenshots:
        path = settings.upload_dir / str(user.id) / s.stored_filename
        try:
            path.unlink(missing_ok=True)
        except OSError as exc:
            logger.warning("could not remove screenshot file %s: %s", path, exc)
    await db.delete(trade)
    await db.commit()
    return None