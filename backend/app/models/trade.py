"""Trade journal models."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from enum import Enum

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    func,
    Table,
    Column,
    Integer,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class TradeDirection(str, Enum):
    BUY = "BUY"
    SELL = "SELL"


class TradeStatus(str, Enum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"


class TradeOutcome(str, Enum):
    WIN = "WIN"
    LOSS = "LOSS"
    BREAK_EVEN = "BREAK_EVEN"
    OPEN = "OPEN"


trade_tags_table = Table(
    "trade_tag_links",
    Base.metadata,
    Column("trade_id", Integer, ForeignKey("trades.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Trade(Base):
    __tablename__ = "trades"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True, index=True)

    symbol: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(8), nullable=False)
    trade_logic: Mapped[str] = mapped_column(Text, nullable=False, default="")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    entry_price: Mapped[Decimal | None] = mapped_column(Numeric(20, 8), nullable=True)
    exit_price: Mapped[Decimal | None] = mapped_column(Numeric(20, 8), nullable=True)
    pnl: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    pnl_currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    commission: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)

    stop_loss_pips: Mapped[Decimal | None] = mapped_column(Numeric(12, 4), nullable=True)
    take_profit_pips: Mapped[Decimal | None] = mapped_column(Numeric(12, 4), nullable=True)

    status: Mapped[str] = mapped_column(String(16), default=TradeStatus.OPEN.value, nullable=False, index=True)
    outcome: Mapped[str] = mapped_column(String(16), default=TradeOutcome.OPEN.value, nullable=False, index=True)

    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    owner: Mapped["User"] = relationship(back_populates="trades")
    account: Mapped["Account | None"] = relationship(back_populates="trades")
    screenshots: Mapped[list["TradeScreenshot"]] = relationship(back_populates="trade", cascade="all, delete-orphan")
    tags: Mapped[list["Tag"]] = relationship(secondary=trade_tags_table, back_populates="trades")

    @property
    def realized_pnl(self) -> Decimal | None:
        if self.status != TradeStatus.CLOSED.value:
            return None
        return self.pnl


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    trades: Mapped[list[Trade]] = relationship(secondary=trade_tags_table, back_populates="tags")