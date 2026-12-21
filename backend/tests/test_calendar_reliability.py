"""Calendar boundaries, leap years, timezone policy, and missing-date handling."""

import asyncio
from datetime import date, datetime, timezone

import pytest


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


def _trade(client, **over):
    payload = {
        "symbol": "EURUSD", "direction": "BUY", "trade_logic": "x",
        "status": "CLOSED", "outcome": "WIN", "pnl": "10",
        "closed_at": "2026-12-10T10:00:00Z",
    }
    payload.update(over)
    r = client.post("/api/v1/trades", json=payload, headers=_csrf(client))
    assert r.status_code == 201, r.text
    return r.json()


def test_month_boundaries(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, closed_at="2026-12-31T23:59:59Z", pnl="1")
    _trade(client, closed_at="2027-01-01T00:00:00Z", pnl="2")
    _trade(client, closed_at="2026-12-01T00:00:00Z", pnl="3")

    dec = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12").json()
    dates = {d["date"] for d in dec["days"]}
    assert dates == {"2026-12-01", "2026-12-31"}

    jan = client.get("/api/v1/calendar/monthly-summary?year=2027&month=1").json()
    assert {d["date"] for d in jan["days"]} == {"2027-01-01"}


def test_leap_year(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, closed_at="2028-02-29T12:00:00Z", pnl="1")
    feb = client.get("/api/v1/calendar/monthly-summary?year=2028&month=2").json()
    assert {d["date"] for d in feb["days"]} == {"2028-02-29"}
    day = client.get("/api/v1/calendar/day/2028-02-29").json()
    assert day["count"] == 1


def test_day_detail_first_last_and_midnight(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, closed_at="2026-12-01T00:00:00Z", pnl="1")   # exactly midnight
    _trade(client, closed_at="2026-12-01T23:59:59Z", pnl="2")
    _trade(client, closed_at="2026-12-02T00:00:00Z", pnl="4")

    first = client.get("/api/v1/calendar/day/2026-12-01").json()
    assert first["count"] == 2
    assert float(first["total_pnl"]) == 3
    second = client.get("/api/v1/calendar/day/2026-12-02").json()
    assert second["count"] == 1

    last = client.get("/api/v1/calendar/day/2026-12-31").json()
    assert last["count"] == 0


def test_invalid_month_and_year(client):
    _seed_user("alice")
    _login(client, "alice")
    assert client.get("/api/v1/calendar/monthly-summary?year=2026&month=13").status_code == 400
    assert client.get("/api/v1/calendar/monthly-summary?year=2026&month=0").status_code == 400
    assert client.get("/api/v1/calendar/monthly-summary?year=0&month=5").status_code == 400
    assert client.get("/api/v1/calendar/day/not-a-date").status_code == 400


def test_closed_without_date_is_surfaced(client):
    _seed_user("alice")
    _login(client, "alice")
    # Accepted by the API (kept for backward compatibility) but reported.
    r = client.post(
        "/api/v1/trades",
        json={"symbol": "EURUSD", "trade_logic": "x", "status": "CLOSED", "outcome": "WIN", "pnl": "5"},
        headers=_csrf(client),
    )
    assert r.status_code == 201
    data = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12").json()
    assert data["closed_without_date"] == 1
    assert data["days"] == []


def test_timezone_policy_helpers(monkeypatch):
    from app.config import settings
    from app.services import timeutil

    monkeypatch.setattr(settings, "app_timezone", "Asia/Kolkata")
    start, end = timeutil.month_bounds(2026, 12)
    assert start == datetime(2026, 11, 30, 18, 30, tzinfo=timezone.utc)
    assert end == datetime(2026, 12, 31, 18, 30, tzinfo=timezone.utc)
    assert timeutil.local_date(datetime(2026, 12, 31, 20, 0, tzinfo=timezone.utc)) == date(2027, 1, 1)
    s, e = timeutil.day_bounds(date(2026, 12, 5))
    assert s == datetime(2026, 12, 4, 18, 30, tzinfo=timezone.utc)
    assert e == datetime(2026, 12, 5, 18, 30, tzinfo=timezone.utc)

    # default policy is UTC - identical to the previous behaviour
    monkeypatch.setattr(settings, "app_timezone", "UTC")
    assert timeutil.month_bounds(2026, 12) == (
        datetime(2026, 12, 1, tzinfo=timezone.utc),
        datetime(2027, 1, 1, tzinfo=timezone.utc),
    )


def test_timezone_moves_trades_across_days(client, monkeypatch):
    from app.config import settings

    _seed_user("alice")
    _login(client, "alice")
    _trade(client, closed_at="2026-12-31T20:00:00Z", pnl="1")  # 01:30 Jan 1 in Kolkata

    dec_utc = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12").json()
    assert {d["date"] for d in dec_utc["days"]} == {"2026-12-31"}

    monkeypatch.setattr(settings, "app_timezone", "Asia/Kolkata")
    dec_kol = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12").json()
    assert dec_kol["days"] == []
    jan_kol = client.get("/api/v1/calendar/monthly-summary?year=2027&month=1").json()
    assert {d["date"] for d in jan_kol["days"]} == {"2027-01-01"}
