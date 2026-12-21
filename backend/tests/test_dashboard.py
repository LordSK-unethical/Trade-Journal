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
    assert r.status_code == 200


def _csrf(client):
    token = client.cookies.get("tj_csrf")
    return {"X-CSRF-Token": token} if token else {}


def test_dashboard_and_calendar(client):
    _seed_user("alice")
    _login(client, "alice")
    # create two closed trades
    for pnl in ["10", "-4"]:
        client.post("/api/v1/trades", json={
            "symbol": "EURUSD", "trade_logic": "x", "status": "CLOSED", "outcome": "WIN" if pnl == "10" else "LOSS",
            "pnl": pnl, "closed_at": "2026-01-15T10:00:00Z",
        }, headers=_csrf(client))
    r = client.get("/api/v1/dashboard/summary")
    assert r.status_code == 200
    data = r.json()
    assert float(data["total_pnl"]) == 6.0
    assert data["total_trades"] == 2
    assert data["winning_trades"] == 1
    r = client.get("/api/v1/calendar/monthly-summary?year=2026&month=1")
    assert r.status_code == 200
    days = r.json()["days"]
    assert len(days) == 1
    assert days[0]["trades"] == 2