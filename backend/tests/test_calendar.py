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


def _create_trade(client, **over):
    payload = {
        "symbol": "EURUSD", "trade_logic": "x", "status": "CLOSED",
        "outcome": "WIN", "pnl": "10", "closed_at": "2026-01-15T10:00:00Z",
    }
    payload.update(over)
    r = client.post("/api/v1/trades", json=payload, headers=_csrf(client))
    assert r.status_code == 201, r.text
    return r.json()


def test_monthly_summary_month_boundary(client):
    _seed_user("alice")
    _login(client, "alice")
    _create_trade(client, pnl="10", closed_at="2026-12-31T23:59:00Z")
    _create_trade(client, pnl="5", closed_at="2027-01-01T00:00:00Z")
    _create_trade(client, pnl="99", closed_at="2026-12-15T10:00:00Z", status="OPEN", outcome="OPEN")

    r = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12")
    assert r.status_code == 200, r.text
    days = {d["date"]: d for d in r.json()["days"]}
    assert days["2026-12-31"]["pnl"] == 10.0
    assert "2027-01-01" not in days
    # OPEN trade excluded from monthly summary
    assert "2026-12-15" not in days

    r = client.get("/api/v1/calendar/monthly-summary?year=2027&month=1")
    assert r.status_code == 200, r.text
    days = {d["date"]: d for d in r.json()["days"]}
    assert days["2027-01-01"]["pnl"] == 5.0


def test_day_detail_closed_only_and_totals(client):
    _seed_user("alice")
    _login(client, "alice")
    _create_trade(client, pnl="10", closed_at="2026-01-15T09:00:00Z")
    _create_trade(client, symbol="GBPUSD", pnl="-4", outcome="LOSS", closed_at="2026-01-15T15:00:00Z")
    _create_trade(client, symbol="USDJPY", pnl="99", status="OPEN", outcome="OPEN", closed_at="2026-01-15T12:00:00Z")

    r = client.get("/api/v1/calendar/day/2026-01-15")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["count"] == 2
    assert float(data["total_pnl"]) == 6.0
    assert {t["symbol"] for t in data["trades"]} == {"EURUSD", "GBPUSD"}


def test_calendar_validation_and_isolation(client):
    _seed_user("alice")
    _seed_user("bob")
    _login(client, "alice")
    _create_trade(client)

    assert client.get("/api/v1/calendar/monthly-summary?year=2026&month=13").status_code == 400
    assert client.get("/api/v1/calendar/monthly-summary?year=2026&month=0").status_code == 400
    assert client.get("/api/v1/calendar/day/not-a-date").status_code == 400

    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "bob")
    r = client.get("/api/v1/calendar/monthly-summary?year=2026&month=1")
    assert r.json()["days"] == []
    r = client.get("/api/v1/calendar/day/2026-01-15")
    assert r.json()["count"] == 0
    assert r.json()["trades"] == []
