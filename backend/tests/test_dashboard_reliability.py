"""Dashboard date ranges, profit-factor edges, and currency isolation."""

import asyncio
from datetime import datetime, timezone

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


@pytest.fixture
def frozen_now(monkeypatch):
    from app.routers import dashboard as dashboard_module

    monkeypatch.setattr(dashboard_module, "_now", lambda: datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc))
    yield


def _pnl(client, url):
    r = client.get(url)
    assert r.status_code == 200, r.text
    return float(r.json()["total_pnl"])


def test_range_filters(client, frozen_now):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="10", closed_at="2026-12-19T10:00:00Z")   # today
    _trade(client, pnl="5", closed_at="2026-12-15T10:00:00Z")    # within 7d/30d/month
    _trade(client, pnl="-4", closed_at="2026-12-01T10:00:00Z")   # month
    _trade(client, pnl="7", closed_at="2026-11-20T10:00:00Z")    # prev month
    _trade(client, pnl="3", closed_at="2026-03-01T10:00:00Z")    # year
    _trade(client, pnl="100", closed_at="2025-12-31T10:00:00Z")  # last year

    assert _pnl(client, "/api/v1/dashboard/summary?range=today") == 10
    assert _pnl(client, "/api/v1/dashboard/summary?range=7d") == 15      # 10 + 5
    assert _pnl(client, "/api/v1/dashboard/summary?range=30d") == 18     # Dec 19..Nov 19: 10+5-4+7
    assert _pnl(client, "/api/v1/dashboard/summary?range=month") == 11   # 10 + 5 - 4
    assert _pnl(client, "/api/v1/dashboard/summary?range=prev_month") == 7
    assert _pnl(client, "/api/v1/dashboard/summary?range=year") == 21    # 2026: 10+5-4+7+3
    assert _pnl(client, "/api/v1/dashboard/summary?range=all") == 121
    # explicit bounds are inclusive
    assert _pnl(client, "/api/v1/dashboard/summary?date_from=2026-11-01T00:00:00Z&date_to=2026-12-02T00:00:00Z") == 3  # 7 + (-4)


def test_profit_factor_edge_cases(client):
    _seed_user("alice")
    _login(client, "alice")

    r = client.get("/api/v1/dashboard/summary")
    empty = r.json()
    assert empty["total_trades"] == 0
    assert empty["profit_factor"] is None
    assert float(empty["win_rate"]) == 0

    _trade(client, pnl="10")
    _trade(client, pnl="5")
    only_wins = client.get("/api/v1/dashboard/summary").json()
    assert only_wins["profit_factor"] is None  # infinite -> explicit null, never Infinity
    assert float(only_wins["gross_profit"]) == 15
    assert float(only_wins["gross_loss"]) == 0

    _trade(client, pnl="-3")
    mixed = client.get("/api/v1/dashboard/summary").json()
    assert float(mixed["profit_factor"]) == 5.0  # 15 / 3


def test_only_losses_profit_factor_zero(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="-4", outcome="LOSS")
    data = client.get("/api/v1/dashboard/summary").json()
    assert float(data["profit_factor"]) == 0


def test_break_even_only(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="0", outcome="BREAK_EVEN")
    data = client.get("/api/v1/dashboard/summary").json()
    assert data["profit_factor"] is None
    assert data["break_even_trades"] == 1
    assert float(data["win_rate"]) == 0  # documented definition: wins / all closed


def test_win_rate_documented_definition(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="10", outcome="WIN")
    _trade(client, pnl="-5", outcome="LOSS")
    _trade(client, pnl="0", outcome="BREAK_EVEN")
    _trade(client, pnl="4", outcome="WIN")
    data = client.get("/api/v1/dashboard/summary").json()
    # wins / all closed trades = 2 / 4 (break-even included in denominator)
    assert float(data["win_rate"]) == 50.0
    assert data["winning_trades"] == 2
    assert data["losing_trades"] == 1
    assert data["break_even_trades"] == 1


def test_mixed_currency_is_exposed(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="100", pnl_currency="USD")
    _trade(client, pnl="50", pnl_currency="EUR")
    data = client.get("/api/v1/dashboard/summary").json()
    assert data["mixed_currency"] is True
    assert float(data["pnl_by_currency"]["USD"]) == 100
    assert float(data["pnl_by_currency"]["EUR"]) == 50

    # single-currency case stays clean
    r = client.get("/api/v1/dashboard/summary?date_from=2026-12-10T10:00:01Z")
    assert r.json()["mixed_currency"] is False


def test_daily_performance_matches_calendar_days(client):
    _seed_user("alice")
    _login(client, "alice")
    _trade(client, pnl="10", closed_at="2026-12-10T08:00:00Z")
    _trade(client, pnl="5", closed_at="2026-12-10T16:00:00Z")
    daily = client.get("/api/v1/dashboard/daily-performance").json()
    day = [p for p in daily if p["date"] == "2026-12-10"][0]
    assert float(day["pnl"]) == 15
    cal = client.get("/api/v1/calendar/monthly-summary?year=2026&month=12").json()
    cal_day = [d for d in cal["days"] if d["date"] == "2026-12-10"][0]
    assert cal_day["pnl"] == 15
