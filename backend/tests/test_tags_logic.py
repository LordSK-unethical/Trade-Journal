"""Tag CRUD and tag-based performance aggregation."""

import asyncio


def _seed_user(login_id, password="password123"):
    from app.db import async_session_factory as sf
    from app.models.user import User
    from app.security.passwords import hash_password
    from sqlalchemy import select

    async def seed():
        async with sf() as db:
            existing = (await db.execute(select(User).where(User.login_id == login_id))).scalar_one_or_none()
            if existing is None:
                db.add(User(login_id=login_id, password_hash=hash_password(password), is_active=True, is_admin=False))
                await db.commit()

    asyncio.run(seed())


def _login(client, login_id, password="password123"):
    r = client.post("/api/v1/auth/login", json={"login_id": login_id, "password": password})
    assert r.status_code == 200, r.text


def _csrf(client):
    token = client.cookies.get("tj_csrf")
    return {"X-CSRF-Token": token} if token else {}


def _tag(client, name):
    r = client.post("/api/v1/tags", json={"name": name}, headers=_csrf(client))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _trade(client, pnl, tag_ids=()):
    r = client.post(
        "/api/v1/trades",
        json={"symbol": "EURUSD", "trade_logic": "x", "status": "CLOSED", "outcome": "WIN",
              "pnl": pnl, "closed_at": "2026-12-10T10:00:00Z", "tag_ids": list(tag_ids)},
        headers=_csrf(client),
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_tag_crud(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _tag(client, "breakout")
    r = client.get("/api/v1/tags")
    assert [t["name"] for t in r.json()] == ["breakout"]
    r = client.patch(f"/api/v1/tags/{tid}", json={"name": "breakout-v2"}, headers=_csrf(client))
    assert r.json()["name"] == "breakout-v2"
    assert client.delete(f"/api/v1/tags/{tid}", headers=_csrf(client)).status_code == 204
    assert client.get("/api/v1/tags").json() == []


def test_tag_isolation(client):
    _seed_user("alice")
    _seed_user("bob")
    _login(client, "alice")
    tid = _tag(client, "alice-tag")
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "bob")
    assert client.get("/api/v1/tags").json() == []
    assert client.delete(f"/api/v1/tags/{tid}", headers=_csrf(client)).status_code == 404


def test_logic_performance_aggregation(client):
    _seed_user("alice")
    _login(client, "alice")
    alpha = _tag(client, "alpha")
    beta = _tag(client, "beta")
    _trade(client, "10", [alpha])
    _trade(client, "-5", [alpha, beta])  # counted once in each tag bucket
    _trade(client, "7")                 # untagged

    r = client.get("/api/v1/dashboard/logic-performance")
    assert r.status_code == 200, r.text
    buckets = {b["logic"]: b for b in r.json()}
    assert buckets["alpha"]["trades"] == 2
    assert float(buckets["alpha"]["pnl"]) == 5
    assert buckets["alpha"]["wins"] == 1
    assert buckets["beta"]["trades"] == 1
    assert float(buckets["beta"]["pnl"]) == -5
    assert buckets["(untagged)"]["trades"] == 1
    assert float(buckets["(untagged)"]["pnl"]) == 7
