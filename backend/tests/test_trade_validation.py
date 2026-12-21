"""Input validation and pagination boundaries for trades."""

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


def _create(client, **over):
    payload = {"symbol": "EURUSD", "direction": "BUY", "trade_logic": "x", "status": "OPEN", "outcome": "OPEN"}
    payload.update(over)
    return client.post("/api/v1/trades", json=payload, headers=_csrf(client))


def test_blank_symbol_rejected(client):
    _seed_user("alice")
    _login(client, "alice")
    r = _create(client, symbol="   ")
    assert r.status_code == 422
    assert any(d["field"] == "symbol" for d in r.json()["error"]["details"])


def test_symbol_normalized(client):
    _seed_user("alice")
    _login(client, "alice")
    r = _create(client, symbol="  eurusd ")
    assert r.status_code == 201
    assert r.json()["symbol"] == "EURUSD"


def test_timestamp_order_validated(client):
    _seed_user("alice")
    _login(client, "alice")
    r = _create(client, opened_at="2026-12-10T12:00:00Z", closed_at="2026-12-10T10:00:00Z", status="CLOSED", outcome="WIN", pnl="1")
    assert r.status_code == 422

    r = _create(client, opened_at="2026-12-10T10:00:00Z", closed_at="2026-12-10T12:00:00Z", status="CLOSED", outcome="WIN", pnl="1")
    assert r.status_code == 201


def test_open_trade_cannot_have_final_outcome(client):
    _seed_user("alice")
    _login(client, "alice")
    r = _create(client, status="OPEN", outcome="WIN")
    assert r.status_code == 422
    r = _create(client, status="CLOSED", outcome="WIN", pnl="1")
    assert r.status_code == 201


def test_patch_merged_state_validated(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _create(client, opened_at="2026-12-10T10:00:00Z").json()["id"]
    r = client.patch(f"/api/v1/trades/{tid}", json={"closed_at": "2026-12-09T10:00:00Z"}, headers=_csrf(client))
    assert r.status_code == 422
    r = client.patch(f"/api/v1/trades/{tid}", json={"closed_at": "2026-12-11T10:00:00Z"}, headers=_csrf(client))
    assert r.status_code == 200


def test_numeric_precision_limits(client):
    _seed_user("alice")
    _login(client, "alice")
    assert _create(client, pnl="1.123456").status_code == 422          # > 4 dp for pnl
    assert _create(client, pnl="123456789012345678901234567890").status_code == 422  # > 20 digits
    assert _create(client, pnl="12.3456").status_code == 201
    assert _create(client, entry_price="1.123456789").status_code == 422  # > 8 dp for price


def test_text_length_limits(client):
    _seed_user("alice")
    _login(client, "alice")
    assert _create(client, notes="x" * 20_001).status_code == 422
    assert _create(client, notes="x" * 20_000).status_code == 201


def test_pagination_boundaries(client):
    _seed_user("alice")
    _login(client, "alice")
    for i in range(3):
        _create(client, symbol=f"SYM{i}")
    r = client.get("/api/v1/trades?page=1&page_size=2").json()
    assert r["total"] == 3 and len(r["items"]) == 2
    r = client.get("/api/v1/trades?page=2&page_size=2").json()
    assert r["total"] == 3 and len(r["items"]) == 1
    r = client.get("/api/v1/trades?page=9&page_size=2").json()
    assert r["total"] == 3 and r["items"] == []
    assert client.get("/api/v1/trades?page=0").status_code == 422
    assert client.get("/api/v1/trades?page_size=1000").status_code == 422


def test_sorting_with_nulls(client):
    _seed_user("alice")
    _login(client, "alice")
    _create(client, symbol="AAA", closed_at="2026-12-10T10:00:00Z", status="CLOSED", outcome="WIN", pnl="1")
    _create(client, symbol="BBB")  # no closed_at
    r = client.get("/api/v1/trades?sort_by=closed_at&sort_dir=desc").json()
    # undated trade must not lead the list
    assert r["items"][0]["symbol"] == "AAA"
