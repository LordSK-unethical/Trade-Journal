"""Trading account models (one user can have many accounts)."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    name: Mapped[str] = mapped_column(String(128), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), default="manual", nullable=False)  # manual | automatic

    # Optional identifiers
    external_account_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    broker: Mapped[str | None] = mapped_column(String(128), nullable=True)
    mt5_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)

    # Cached metrics (primarily for automatic/MT5 accounts parsed from a report)
    win_rate: Mapped[float | None] = mapped_column(Numeric(8, 4), nullable=True)
    total_pnl: Mapped[float | None] = mapped_column(Numeric(20, 4), nullable=True)
    max_drawdown: Mapped[float | None] = mapped_column(Numeric(20, 4), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    @property
    def account_id(self) -> str | None:
        return self.external_account_id

    owner: Mapped["User"] = relationship(back_populates="accounts")
    trades: Mapped[list["Trade"]] = relationship(back_populates="account", cascade="all, delete-orphan")
