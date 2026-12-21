"""Authentication routes."""

from __future__ import annotations

import logging
from collections import defaultdict, deque
from datetime import datetime, timezone
from time import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models.user import User
from app.schemas.auth import ChangePasswordRequest, LoginRequest, UserResponse
from app.security.auth import get_current_user
from app.security.passwords import hash_password, verify_password
from app.security.sessions import create_session, revoke_session, revoke_all_user_sessions

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger(__name__)

# In-memory rate limiter: ip -> deque of failed-attempt timestamps.
# Limitation (documented): per worker process, resets on restart.
_login_attempts: dict[str, deque[float]] = defaultdict(deque)


def _prune(ip: str, now: float) -> deque[float]:
    window = settings.login_rate_limit_window_seconds
    attempts = _login_attempts[ip]
    while attempts and now - attempts[0] > window:
        attempts.popleft()
    return attempts


def _check_rate_limit(ip: str) -> None:
    if len(_prune(ip, time())) >= settings.login_rate_limit_attempts:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many login attempts")


def _record_failure(ip: str) -> None:
    _login_attempts[ip].append(time())


_TRUSTED_PEERS = {"127.0.0.1", "::1"}


def _client_ip(request: Request) -> str:
    """Real client address for rate limiting.

    Behind nginx the TCP peer is 127.0.0.1 for everyone, so a single global
    bucket would throttle all users together. The backend only listens on
    loopback in production, so proxy headers are trusted from loopback peers
    and ignored otherwise (no spoofing from a direct connection).
    """
    peer = request.client.host if request.client else "unknown"
    if peer in _TRUSTED_PEERS:
        forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return peer


@router.post("/login")
async def login(payload: LoginRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    ip = _client_ip(request)
    _check_rate_limit(ip)
    stmt = select(User).where(User.login_id == payload.login_id.strip().lower())
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        _record_failure(ip)
        # Never log the submitted login id or password (it could be a secret
        # typed into the wrong field) - only the client address.
        logger.info("login failed from %s", ip)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    _login_attempts.pop(ip, None)  # successful login clears the failure window
    token = await create_session(db, user)
    await db.commit()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    # CSRF cookie (readable by JS)
    import secrets

    csrf = secrets.token_urlsafe(32)
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf,
        httponly=False,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return {"user": UserResponse.model_validate(user)}


@router.post("/logout")
async def logout(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    from app.config import settings as s

    token = request.cookies.get(s.session_cookie_name)
    if token:
        await revoke_session(db, token)
        await db.commit()
    response.delete_cookie(s.session_cookie_name, path="/")
    response.delete_cookie(s.csrf_cookie_name, path="/")
    return {"ok": True}


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    user.updated_at = datetime.now(timezone.utc)
    await revoke_all_user_sessions(db, user.id)
    await db.commit()
    # issue new session
    token = await create_session(db, user)
    await db.commit()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return {"ok": True}