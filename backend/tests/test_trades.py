import asyncio

import pytest


def _csrf(client):
    token = client.cookies.get("tj_csrf")
    return {"X-CSRF-Token": token} if token else {}


def _seed_user(login_id, password="password123", admin=False):
    from app.db import async_session_factory as sf
    from app.models.user import User
    from app.security.passwords import hash_password

    async def seed():
        async with sf() as db:
            from sqlalchemy import select
            existing = (await db.execute(select(User).where(User.login_id == login_id))).scalar_one_or_none()
            if existing is None:
                db.add(User(login_id=login_id, password_hash=hash_password(password), is_active=True, is_admin=admin))
                await db.commit()

    asyncio.run(seed())


def _login(client, login_id, password="password123"):
    r = client.post("/api/v1/auth/login", json={"login_id": login_id, "password": password})
    assert r.status_code == 200, r.text
    return r


def test_trade_crud_and_list(client):
    _seed_user("alice")
    _login(client, "alice")
    # create
    r = client.post("/api/v1/trades", json={
        "symbol": "EURUSD",
        "direction": "BUY",
        "trade_logic": "breakout",
        "pnl": "10.5",
        "stop_loss_pips": "20",
        "take_profit_pips": "40",
        "status": "CLOSED",
        "outcome": "WIN",
    }, headers=_csrf(client))
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    # get
    r = client.get(f"/api/v1/trades/{tid}")
    assert r.status_code == 200
    assert r.json()["symbol"] == "EURUSD"
    # update
    r = client.patch(f"/api/v1/trades/{tid}", json={"notes": "good"}, headers=_csrf(client))
    assert r.status_code == 200
    assert r.json()["notes"] == "good"
    # list
    r = client.get("/api/v1/trades")
    assert r.json()["total"] == 1
    # delete
    r = client.delete(f"/api/v1/trades/{tid}", headers=_csrf(client))
    assert r.status_code == 204
    r = client.get(f"/api/v1/trades/{tid}")
    assert r.status_code == 404


def test_cross_user_isolation(client):
    _seed_user("alice")
    _seed_user("bob")
    _login(client, "alice")
    r = client.post("/api/v1/trades", json={"symbol": "GBPUSD", "trade_logic": "x", "status": "CLOSED", "outcome": "WIN", "pnl": "5"}, headers=_csrf(client))
    tid = r.json()["id"]
    # logout
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "bob")
    # bob cannot read alice trade
    r = client.get(f"/api/v1/trades/{tid}")
    assert r.status_code == 404
    r = client.patch(f"/api/v1/trades/{tid}", json={"notes": "hack"}, headers=_csrf(client))
    assert r.status_code == 404
    r = client.delete(f"/api/v1/trades/{tid}", headers=_csrf(client))
    assert r.status_code in (404, 403)
    # list empty
    r = client.get("/api/v1/trades")
    assert r.json()["total"] == 0


def test_screenshot_upload_and_access(client):
    _seed_user("alice")
    _seed_user("bob")
    _login(client, "alice")
    r = client.post("/api/v1/trades", json={"symbol": "EURUSD", "trade_logic": "x"}, headers=_csrf(client))
    tid = r.json()["id"]
    # upload a small PNG
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
    files = {"file": ("test.png", png_bytes, "image/png")}
    r = client.post(f"/api/v1/trades/{tid}/screenshots", files=files, headers=_csrf(client))
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    r = client.get(f"/api/v1/screenshots/{sid}")
    assert r.status_code == 200
    # bob cannot access
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "bob")
    r = client.get(f"/api/v1/screenshots/{sid}")
    assert r.status_code == 404
    # delete by alice
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "alice")
    r = client.delete(f"/api/v1/screenshots/{sid}", headers=_csrf(client))
    assert r.status_code == 204