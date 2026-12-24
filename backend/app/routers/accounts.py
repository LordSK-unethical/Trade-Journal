"""Account routes."""

from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models.account import Account
from app.models.trade import Trade
from app.schemas.account import AccountCreate, AccountResponse, AccountUpdate
from app.security.auth import get_current_user
from app.services.mt5_parser import parse_mt5_report

router = APIRouter(prefix="/accounts", tags=["accounts"])
logger = logging.getLogger(__name__)


def _to_response(account: Account, trade_count: int = 0) -> AccountResponse:
    return AccountResponse(
        id=account.id,
        user_id=account.user_id,
        name=account.name,
        mode=account.mode,
        account_id=account.external_account_id,
        broker=account.broker,
        mt5_id=account.mt5_id,
        currency=account.currency,
        win_rate=float(account.win_rate) if account.win_rate is not None else None,
        total_pnl=float(account.total_pnl) if account.total_pnl is not None else None,
        max_drawdown=float(account.max_drawdown) if account.max_drawdown is not None else None,
        trade_count=trade_count,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


async def _trade_count(db: AsyncSession, account_id: int) -> int:
    return (await db.execute(select(func.count()).select_from(Trade).where(Trade.account_id == account_id))).scalar_one()


@router.get("", response_model=list[AccountResponse])
async def list_accounts(db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    result = await db.execute(select(Account).where(Account.user_id == user.id).order_by(Account.created_at.asc()))
    accounts = list(result.scalars().all())
    out = []
    for a in accounts:
        tc = await _trade_count(db, a.id)
        # For manual accounts, compute metrics from trades if none cached.
        if a.mode == "manual" or a.win_rate is None or a.total_pnl is None or a.max_drawdown is None:
            trades = (await db.execute(select(Trade).where(Trade.account_id == a.id))).scalars().all()
            if trades:
                from app.services.analytics import compute_summary

                summary = compute_summary(list(trades))
                # Only override when cached values missing; keep parsed for automatic.
                if a.mode == "manual":
                    a.win_rate = float(summary["win_rate"]) if summary["win_rate"] is not None else a.win_rate
                    a.total_pnl = float(summary["total_pnl"]) if summary["total_pnl"] is not None else a.total_pnl
                    a.max_drawdown = float(summary["max_drawdown"]) if summary["max_drawdown"] is not None else a.max_drawdown
        out.append(_to_response(a, tc))
    return out


@router.post("", response_model=AccountResponse, status_code=status.HTTP_201_CREATED)
async def create_account(payload: AccountCreate, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    account = Account(
        user_id=user.id,
        name=payload.name,
        mode=payload.mode,
        external_account_id=payload.account_id,
        broker=payload.broker,
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return _to_response(account, 0)


@router.get("/{account_id}", response_model=AccountResponse)
async def get_account(account_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    acc = (await db.execute(select(Account).where(Account.id == account_id, Account.user_id == user.id))).scalar_one_or_none()
    if acc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    tc = await _trade_count(db, acc.id)
    return _to_response(acc, tc)


@router.patch("/{account_id}", response_model=AccountResponse)
async def update_account(account_id: int, payload: AccountUpdate, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    acc = (await db.execute(select(Account).where(Account.id == account_id, Account.user_id == user.id))).scalar_one_or_none()
    if acc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    data = payload.model_dump(exclude_unset=True)
    if "account_id" in data:
        acc.external_account_id = data.pop("account_id")
    for k, v in data.items():
        setattr(acc, k, v)
    await db.commit()
    await db.refresh(acc)
    tc = await _trade_count(db, acc.id)
    return _to_response(acc, tc)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(account_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    acc = (await db.execute(select(Account).where(Account.id == account_id, Account.user_id == user.id))).scalar_one_or_none()
    if acc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    await db.delete(acc)
    await db.commit()
    return None


@router.post("/import-mt5", response_model=AccountResponse, status_code=status.HTTP_201_CREATED)
async def import_mt5(
    file: UploadFile = File(...),
    account_name: Optional[str] = Form(default=None),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    raw = await file.read()
    parsed = parse_mt5_report(raw)

    name = account_name or parsed.get("name") or "MT5 Account"
    account = Account(
        user_id=user.id,
        name=name,
        mode="automatic",
        external_account_id=None,
        broker=parsed.get("broker"),
        mt5_id=parsed.get("mt5_id"),
        currency=parsed.get("currency") or "USD",
        win_rate=parsed.get("win_rate"),
        total_pnl=parsed.get("total_pnl"),
        max_drawdown=parsed.get("max_drawdown"),
    )
    db.add(account)
    await db.flush()

    # Import trades
    from datetime import timezone as _tz

    for t in parsed.get("trades", []):
        trade = Trade(
            user_id=user.id,
            account_id=account.id,
            symbol=t["symbol"],
            direction=t["direction"],
            trade_logic="Imported from MT5 report",
            notes=t.get("ticket") and f"Ticket {t['ticket']}" or None,
            entry_price=t.get("entry_price"),
            exit_price=t.get("exit_price"),
            pnl=t.get("pnl"),
            pnl_currency=parsed.get("currency") or "USD",
            commission=t.get("commission"),
            stop_loss_pips=t.get("stop_loss"),
            take_profit_pips=t.get("take_profit"),
            status="CLOSED",
            outcome=t.get("outcome", "OPEN"),
            opened_at=t.get("opened_at").replace(tzinfo=_tz.utc) if t.get("opened_at") else None,
            closed_at=t.get("closed_at").replace(tzinfo=_tz.utc) if t.get("closed_at") else None,
        )
        db.add(trade)

    await db.commit()
    await db.refresh(account)
    tc = await _trade_count(db, account.id)
    return _to_response(account, tc)
