"""CLI for account management."""

from __future__ import annotations

import argparse
import asyncio
import getpass
import sys

from sqlalchemy import delete, select

from app.config import settings
from app.db import async_session_factory, init_db
from app.models.user import SessionToken, User
from app.security.passwords import hash_password


async def _create_user(login_id: str, password: str, is_admin: bool):
    await init_db()
    async with async_session_factory() as db:
        stmt = select(User).where(User.login_id == login_id.strip().lower())
        existing = (await db.execute(stmt)).scalar_one_or_none()
        if existing is not None:
            print("User already exists", file=sys.stderr)
            return 1
        user = User(
            login_id=login_id.strip().lower(),
            password_hash=hash_password(password),
            is_admin=is_admin,
            is_active=True,
        )
        db.add(user)
        await db.commit()
        print(f"Created user '{user.login_id}' (admin={is_admin})")
        return 0


async def _change_password(login_id: str, password: str):
    await init_db()
    async with async_session_factory() as db:
        stmt = select(User).where(User.login_id == login_id.strip().lower())
        user = (await db.execute(stmt)).scalar_one_or_none()
        if user is None:
            print("User not found", file=sys.stderr)
            return 1
        user.password_hash = hash_password(password)
        # Same behavior as the API: changing a password revokes all sessions.
        await db.execute(delete(SessionToken).where(SessionToken.user_id == user.id))
        await db.commit()
        print(f"Password changed for '{user.login_id}' (sessions revoked)")
        return 0


async def _set_active(login_id: str, active: bool):
    await init_db()
    async with async_session_factory() as db:
        stmt = select(User).where(User.login_id == login_id.strip().lower())
        user = (await db.execute(stmt)).scalar_one_or_none()
        if user is None:
            print("User not found", file=sys.stderr)
            return 1
        user.is_active = active
        await db.commit()
        print(f"User '{user.login_id}' active={active}")
        return 0


def main():
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)

    c = sub.add_parser("create-user")
    c.add_argument("--admin", action="store_true")

    de = sub.add_parser("deactivate-user")
    de.add_argument("login_id")

    ac = sub.add_parser("activate-user")
    ac.add_argument("login_id")

    cp = sub.add_parser("change-password")
    cp.add_argument("login_id")

    args = parser.parse_args()
    if args.command == "create-user":
        login_id = input("Login ID: ").strip()
        password = getpass.getpass("Password: ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Passwords do not match", file=sys.stderr)
            sys.exit(1)
        if len(password) < 8:
            print("Password too short", file=sys.stderr)
            sys.exit(1)
        code = asyncio.run(_create_user(login_id, password, args.admin))
        sys.exit(code)
    elif args.command == "deactivate-user":
        code = asyncio.run(_set_active(args.login_id, False))
        sys.exit(code)
    elif args.command == "activate-user":
        code = asyncio.run(_set_active(args.login_id, True))
        sys.exit(code)
    elif args.command == "change-password":
        password = getpass.getpass("New password: ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Passwords do not match", file=sys.stderr)
            sys.exit(1)
        if len(password) < 8:
            print("Password too short", file=sys.stderr)
            sys.exit(1)
        code = asyncio.run(_change_password(args.login_id, password))
        sys.exit(code)


if __name__ == "__main__":
    main()