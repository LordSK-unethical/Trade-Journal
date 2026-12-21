"""Symbol metadata (pip size configuration)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, func, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class SymbolMeta(Base):
    __tablename__ = "symbol_meta"
    __table_args__ = (UniqueConstraint("user_id", "symbol", name="uq_symbol_meta_user_symbol"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    symbol: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    pip_size: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False, default=Decimal("0.0001"))
    price_precision: Mapped[int] = mapped_column(default=5, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)