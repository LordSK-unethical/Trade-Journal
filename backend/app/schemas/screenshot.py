from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ScreenshotResponse(BaseModel):
    id: int
    trade_id: int
    original_filename: str
    mime_type: str
    file_size: int
    width: int | None
    height: int | None
    created_at: datetime

    model_config = {"from_attributes": True}