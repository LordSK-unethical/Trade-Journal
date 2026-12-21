import pytest


def _csrf(client, resp=None):
    token = client.cookies.get("tj_csrf")
    return {"X-CSRF-Token": token} if token else {}


def test_login_logout_me(client):
    # create user via db? Use CLI already? DB empty in tests. Create user directly.
    import asyncio
    from app.db import async_session_factory as sf
    from app.models.user import User
    from app.security.passwords import hash_password

    async def seed():
        async with sf() as db:
            from sqlalchemy import select
            existing = (await db.execute(select(User).where(User.login_id == "alice"))).scalar_one_or_none()
            if existing is None:
                db.add(User(login_id="alice", password_hash=hash_password("password123"), is_active=True, is_admin=False))
                await db.commit()

    asyncio.run(seed())

    r = client.post("/api/v1/auth/login", json={"login_id": "alice", "password": "password123"})
    assert r.status_code == 200, r.text
    assert "tj_session" in r.cookies

    r = client.get("/api/v1/auth/me")
    assert r.status_code == 200
    assert r.json()["login_id"] == "alice"

    r = client.post("/api/v1/auth/logout", headers=_csrf(client))
    assert r.status_code == 200
    r = client.get("/api/v1/auth/me")
    assert r.status_code == 401


def test_invalid_login(client):
    r = client.post("/api/v1/auth/login", json={"login_id": "nope", "password": "x"})
    assert r.status_code == 401


def test_change_password(client):
    import asyncio
    from app.db import async_session_factory as sf
    from app.models.user import User
    from app.security.passwords import hash_password

    async def seed():
        async with sf() as db:
            from sqlalchemy import select
            existing = (await db.execute(select(User).where(User.login_id == "bob"))).scalar_one_or_none()
            if existing is None:
                db.add(User(login_id="bob", password_hash=hash_password("oldpass123"), is_active=True, is_admin=False))
                await db.commit()

    asyncio.run(seed())

    client.post("/api/v1/auth/login", json={"login_id": "bob", "password": "oldpass123"})
    r = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "oldpass123", "new_password": "newpass1234"},
        headers=_csrf(client),
    )
    assert r.status_code == 200, r.text
    # old session revoked, new cookie issued
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    r = client.post("/api/v1/auth/login", json={"login_id": "bob", "password": "oldpass123"})
    assert r.status_code == 401
    r = client.post("/api/v1/auth/login", json={"login_id": "bob", "password": "newpass1234"})
    assert r.status_code == 200