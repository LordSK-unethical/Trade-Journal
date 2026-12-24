"""Account schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    mode: Literal["manual", "automatic"] = "manual"
    account_id: Optional[str] = Field(default=None, max_length=64)  # manual optional account number
    broker: Optional[str] = Field(default=None, max_length=128)


class AccountUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=128)
    account_id: Optional[str] = Field(default=None, max_length=64)
    broker: Optional[str] = Field(default=None, max_length=128)


class AccountResponse(BaseModel):
    id: int
    user_id: int
    name: str
    mode: str
    account_id: Optional[str] = None
    broker: Optional[str] = None
    mt5_id: Optional[str] = None
    currency: str = "USD"
    win_rate: Optional[float] = None
    total_pnl: Optional[float] = None
    max_drawdown: Optional[float] = None
    trade_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
