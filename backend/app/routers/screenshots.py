"""Screenshot routes."""

from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models.screenshot import TradeScreenshot
from app.models.trade import Trade
from app.schemas.screenshot import ScreenshotResponse
from app.security.auth import get_current_user

router = APIRouter(tags=["screenshots"])
logger = logging.getLogger(__name__)

# magic bytes
MAGIC = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"RIFF": "image/webp",  # RIFF....WEBP
}


def _detect_mime(data: bytes) -> str | None:
    for magic, mime in MAGIC.items():
        if data.startswith(magic):
            if mime == "image/webp":
                if len(data) >= 12 and data[8:12] == b"WEBP":
                    return mime
                return None
            return mime
    return None


@router.post("/trades/{trade_id}/screenshots", response_model=ScreenshotResponse, status_code=status.HTTP_201_CREATED)
async def upload_screenshot(
    trade_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user=Depends(get_current_user),
):
    # verify trade ownership
    stmt = select(Trade).where(Trade.id == trade_id, Trade.user_id == user.id)
    result = await db.execute(stmt)
    trade = result.scalar_one_or_none()
    if trade is None:
        raise HTTPException(status_code=404, detail="Trade not found")

    if file.content_type not in settings.allowed_image_types:
        raise HTTPException(status_code=400, detail="Unsupported content type")

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="File too large")

    mime = _detect_mime(data)
    if mime is None or mime not in settings.allowed_image_types:
        raise HTTPException(status_code=400, detail="Invalid image content")

    # dimensions (optional) - use pillow if available
    width = height = None
    try:
        from PIL import Image
        import io

        img = Image.open(io.BytesIO(data))
        width, height = img.size
    except ImportError:
        pass  # Pillow is optional metadata only
    except Exception:
        logger.debug("could not read image dimensions", exc_info=True)

    import uuid

    user_dir = settings.upload_dir / str(user.id)
    try:
        user_dir.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        logger.error("cannot create upload directory %s: %s", user_dir, exc)
        raise HTTPException(status_code=500, detail="Could not store the uploaded file")

    ext = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}[mime]
    stored = f"{uuid.uuid4().hex}{ext}"
    target = user_dir / stored
    tmp = target.with_suffix(target.suffix + ".tmp")
    try:
        tmp.write_bytes(data)
        os.replace(tmp, target)  # atomic
    except OSError as exc:
        logger.error("failed to write screenshot %s: %s", target, exc)
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            logger.warning("could not clean up temp file %s", tmp)
        raise HTTPException(status_code=500, detail="Could not store the uploaded file")

    record = TradeScreenshot(
        user_id=user.id,
        trade_id=trade.id,
        stored_filename=stored,
        original_filename=file.filename or "upload",
        mime_type=mime,
        file_size=len(data),
        width=width,
        height=height,
    )
    db.add(record)
    try:
        await db.commit()
    except Exception:
        # keep DB and filesystem consistent: drop the file we just wrote
        try:
            target.unlink(missing_ok=True)
        except OSError:
            logger.warning("could not remove orphaned screenshot file %s", target)
        logger.exception("screenshot DB commit failed; stored file removed")
        raise
    await db.refresh(record)
    return record


@router.get("/screenshots/{screenshot_id}")
async def get_screenshot(screenshot_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    stmt = select(TradeScreenshot).where(TradeScreenshot.id == screenshot_id, TradeScreenshot.user_id == user.id)
    result = await db.execute(stmt)
    shot = result.scalar_one_or_none()
    if shot is None:
        raise HTTPException(status_code=404, detail="Screenshot not found")
    path = settings.upload_dir / str(user.id) / shot.stored_filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File missing")
    from fastapi.responses import FileResponse

    return FileResponse(path, media_type=shot.mime_type, filename=shot.original_filename)


@router.delete("/screenshots/{screenshot_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_screenshot(screenshot_id: int, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    stmt = select(TradeScreenshot).where(TradeScreenshot.id == screenshot_id, TradeScreenshot.user_id == user.id)
    result = await db.execute(stmt)
    shot = result.scalar_one_or_none()
    if shot is None:
        raise HTTPException(status_code=404, detail="Screenshot not found")
    path = settings.upload_dir / str(user.id) / shot.stored_filename
    shot_id = shot.id
    await db.delete(shot)
    await db.commit()
    # DB row is gone; file cleanup is best effort but logged, never silent.
    try:
        path.unlink(missing_ok=True)
    except OSError as exc:
        logger.warning("screenshot %s deleted but file %s could not be removed: %s", shot_id, path, exc)
    return None
