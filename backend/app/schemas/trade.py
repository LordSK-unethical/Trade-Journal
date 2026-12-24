"""Trade schemas."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

MAX_TEXT = 20_000


def _normalize_symbol(v: str) -> str:
    v = v.strip().upper()
    if not v:
        raise ValueError("symbol must not be blank")
    return v


def _as_utc(dt: datetime) -> datetime:
    """Naive datetimes are assumed UTC (storage convention); avoids naive/aware compare errors."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


class TradeCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    direction: Literal["BUY", "SELL"] = "BUY"
    trade_logic: str = Field(default="", max_length=MAX_TEXT)
    notes: str | None = Field(default=None, max_length=MAX_TEXT)
    entry_price: Decimal | None = Field(default=None, max_digits=20, decimal_places=8)
    exit_price: Decimal | None = Field(default=None, max_digits=20, decimal_places=8)
    pnl: Decimal | None = Field(default=None, max_digits=20, decimal_places=4)
    pnl_currency: str = Field(default="USD", min_length=1, max_length=8)
    commission: Decimal | None = Field(default=None, max_digits=20, decimal_places=4)
    stop_loss_pips: Decimal | None = Field(default=None, max_digits=12, decimal_places=4)
    take_profit_pips: Decimal | None = Field(default=None, max_digits=12, decimal_places=4)
    status: Literal["OPEN", "CLOSED"] = "OPEN"
    outcome: Literal["WIN", "LOSS", "BREAK_EVEN", "OPEN"] = "OPEN"
    opened_at: datetime | None = None
    closed_at: datetime | None = None
    tag_ids: list[int] = Field(default_factory=list)
    account_id: int | None = None

    @field_validator("symbol")
    @classmethod
    def _symbol(cls, v: str) -> str:
        return _normalize_symbol(v)

    @model_validator(mode="after")
    def _check_consistency(self):
        if self.opened_at and self.closed_at and _as_utc(self.closed_at) < _as_utc(self.opened_at):
            raise ValueError("closed_at must not be before opened_at")
        if self.status == "OPEN" and self.outcome in ("WIN", "LOSS", "BREAK_EVEN"):
            raise ValueError("an OPEN trade cannot have a final outcome (WIN/LOSS/BREAK_EVEN)")
        return self


class TradeUpdate(BaseModel):
    symbol: str | None = Field(default=None, min_length=1, max_length=32)
    direction: Literal["BUY", "SELL"] | None = None
    trade_logic: str | None = Field(default=None, max_length=MAX_TEXT)
    notes: str | None = Field(default=None, max_length=MAX_TEXT)
    entry_price: Decimal | None = Field(default=None, max_digits=20, decimal_places=8)
    exit_price: Decimal | None = Field(default=None, max_digits=20, decimal_places=8)
    pnl: Decimal | None = Field(default=None, max_digits=20, decimal_places=4)
    pnl_currency: str | None = Field(default=None, min_length=1, max_length=8)
    commission: Decimal | None = Field(default=None, max_digits=20, decimal_places=4)
    stop_loss_pips: Decimal | None = Field(default=None, max_digits=12, decimal_places=4)
    take_profit_pips: Decimal | None = Field(default=None, max_digits=12, decimal_places=4)
    status: Literal["OPEN", "CLOSED"] | None = None
    outcome: Literal["WIN", "LOSS", "BREAK_EVEN", "OPEN"] | None = None
    opened_at: datetime | None = None
    closed_at: datetime | None = None
    tag_ids: list[int] | None = None
    account_id: int | None = None

    @field_validator("symbol")
    @classmethod
    def _symbol(cls, v: str | None) -> str | None:
        return None if v is None else _normalize_symbol(v)


class TradeResponse(BaseModel):
    id: int
    user_id: int
    symbol: str
    direction: str
    trade_logic: str
    notes: str | None
    entry_price: Decimal | None
    exit_price: Decimal | None
    pnl: Decimal | None
    pnl_currency: str
    commission: Decimal | None
    stop_loss_pips: Decimal | None
    take_profit_pips: Decimal | None
    status: str
    outcome: str
    opened_at: datetime | None
    closed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    tag_ids: list[int] = Field(default_factory=list)
    screenshot_ids: list[int] = Field(default_factory=list)
    account_id: int | None = None

    model_config = {"from_attributes": True}


class TradeListResponse(BaseModel):
    items: list[TradeResponse]
    total: int
    page: int
    page_size: int
