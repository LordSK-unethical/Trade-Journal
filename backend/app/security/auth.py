"""Authentication dependencies."""

from __future__ import annotations

from fastapi import Cookie, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models.user import User
from app.security.sessions import get_session_user


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
    session_cookie: str | None = Cookie(default=None, alias="tj_session"),
) -> User:
    # Allow override cookie name from settings lazily
    from app.config import settings

    cookie_name = settings.session_cookie_name
    token = request.cookies.get(cookie_name) or session_cookie
    user = await get_session_user(db, token or "")
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    return user


async def get_current_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin required")
    return user