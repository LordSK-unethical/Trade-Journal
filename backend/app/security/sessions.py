"""Server-side session management."""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.user import SessionToken, User


def generate_session_token() -> str:
    return secrets.token_urlsafe(48)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def create_session(db: AsyncSession, user: User) -> str:
    token = generate_session_token()
    expires = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)
    record = SessionToken(
        user_id=user.id,
        session_token_hash=hash_token(token),
        expires_at=expires,
    )
    db.add(record)
    await db.flush()
    user.last_login_at = datetime.now(timezone.utc)
    return token


async def get_session_user(db: AsyncSession, token: str) -> User | None:
    if not token:
        return None
    token_hash = hash_token(token)
    now = datetime.now(timezone.utc)
    stmt = (
        select(SessionToken)
        .where(SessionToken.session_token_hash == token_hash)
        .where(SessionToken.revoked_at.is_(None))
        .where(SessionToken.expires_at > now)
    )
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if session is None:
        return None
    session.last_activity_at = now
    user = await db.get(User, session.user_id)
    if user is None or not user.is_active:
        return None
    return user


async def revoke_session(db: AsyncSession, token: str) -> None:
    token_hash = hash_token(token)
    stmt = select(SessionToken).where(SessionToken.session_token_hash == token_hash)
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if session is not None:
        session.revoked_at = datetime.now(timezone.utc)


async def revoke_all_user_sessions(db: AsyncSession, user_id: int) -> None:
    stmt = select(SessionToken).where(SessionToken.user_id == user_id).where(SessionToken.revoked_at.is_(None))
    result = await db.execute(stmt)
    for s in result.scalars().all():
        s.revoked_at = datetime.now(timezone.utc)