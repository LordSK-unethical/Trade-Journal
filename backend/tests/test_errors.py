"""Error-handling architecture tests: envelopes, request ids, CSRF, limits."""

import asyncio
import os

import pytest
from sqlalchemy.exc import IntegrityError, OperationalError

from app.main import app as fastapi_app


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
    return r


def _csrf(client):
    token = client.cookies.get("tj_csrf")
    return {"X-CSRF-Token": token} if token else {}


@pytest.fixture
def temp_route():
    added = []

    def _add(path, handler):
        fastapi_app.add_api_route(path, handler, methods=["GET"])
        added.append(path)

    yield _add
    for path in added:
        fastapi_app.router.routes = [r for r in fastapi_app.router.routes if getattr(r, "path", None) != path]


def test_error_envelope_and_request_id(client):
    _seed_user("alice")
    _login(client, "alice")

    r = client.get("/api/v1/trades/99999")
    assert r.status_code == 404
    body = r.json()
    assert body["detail"] == "Trade not found"  # legacy field kept
    assert body["error"]["code"] == "RESOURCE_NOT_FOUND"
    assert body["error"]["message"] == "Trade not found"
    assert body["error"]["request_id"] != "-"
    assert body["error"]["request_id"] == r.headers["X-Request-ID"]

    r = client.get("/health")
    assert r.status_code == 200
    assert len(r.headers["X-Request-ID"]) >= 8


def test_unauthenticated_envelope(client):
    r = client.get("/api/v1/trades")
    assert r.status_code == 401
    body = r.json()
    assert body["error"]["code"] == "UNAUTHORIZED"
    assert body["detail"] == "Not authenticated"


def test_validation_error_structure(client):
    _seed_user("alice")
    _login(client, "alice")
    r = client.post("/api/v1/trades", json={"symbol": "", "trade_logic": "x"}, headers=_csrf(client))
    assert r.status_code == 422
    body = r.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    fields = {d["field"] for d in body["error"]["details"]}
    assert "symbol" in fields


def test_csrf_failure_envelope(client):
    _seed_user("alice")
    _login(client, "alice")
    r = client.post("/api/v1/trades", json={"symbol": "EURUSD", "trade_logic": "x"})  # no CSRF header
    assert r.status_code == 403
    body = r.json()
    assert body["error"]["code"] == "CSRF_FAILED"
    assert body["error"]["request_id"] != "-"


def test_login_rate_limit_counts_failures_only(client):
    for _ in range(5):
        r = client.post("/api/v1/auth/login", json={"login_id": "nobody", "password": "wrong"})
        assert r.status_code == 401
    r = client.post("/api/v1/auth/login", json={"login_id": "nobody", "password": "wrong"})
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "RATE_LIMITED"

    # A different IP (simulated by clearing the bucket) can still try:
    from app.routers import auth as auth_router
    auth_router._login_attempts.clear()
    _seed_user("alice")
    r = client.post("/api/v1/auth/login", json={"login_id": "alice", "password": "password123"})
    assert r.status_code == 200


def test_successful_login_does_not_consume_quota(client):
    _seed_user("alice")
    for _ in range(4):
        _login(client, "alice")
        client.post("/api/v1/auth/logout", headers=_csrf(client))
    # 4 successes must not count toward the 5-attempt limit
    _login(client, "alice")


def test_expired_session_rejected(client):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import update

    from app.db import async_session_factory as sf
    from app.models.user import SessionToken

    _seed_user("alice")
    _login(client, "alice")

    async def expire():
        async with sf() as db:
            await db.execute(update(SessionToken).values(expires_at=datetime.now(timezone.utc) - timedelta(hours=1)))
            await db.commit()

    asyncio.run(expire())
    r = client.get("/api/v1/auth/me")
    assert r.status_code == 401


def test_integrity_error_maps_to_409(client, temp_route):
    async def conflict():
        raise IntegrityError("INSERT INTO users ...", {}, Exception("UNIQUE constraint failed: users.login_id"))

    temp_route("/_test/integrity", conflict)
    r = client.get("/_test/integrity")
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "CONFLICT"
    assert "login_id" not in r.text  # no internal constraint values leaked


def test_database_unavailable_maps_to_503(client, temp_route):
    async def down():
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    temp_route("/_test/db-down", down)
    r = client.get("/_test/db-down")
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_request_id_is_sanitized(client):
    from app.main import _sanitize_request_id

    # header/log injection attempts are stripped
    assert _sanitize_request_id("abc\r\nInjected: 1") == "abcInjected1"
    assert len(_sanitize_request_id("x" * 200)) == 64
    assert len(_sanitize_request_id("")) == 16  # generated
    assert _sanitize_request_id(None) != ""

    r = client.get("/health", headers={"X-Request-ID": "abc def:ghi"})
    assert r.headers["X-Request-ID"] == "abcdefghi"


def test_cors_headers_on_error_responses(client, temp_route):
    origin = {"Origin": "http://localhost:5173"}  # default allowed origin

    # CSRF 403 is generated by middleware - must still carry CORS headers
    r = client.post("/api/v1/trades", json={"symbol": "X"}, headers=origin)
    assert r.status_code == 403
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"

    # catch-all 500 too
    async def boom2():
        raise RuntimeError("x")

    temp_route("/_test/boom-cors", boom2)
    r = client.get("/_test/boom-cors", headers=origin)
    assert r.status_code == 500
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_permission_error_is_a_server_error(client, temp_route):
    async def nope():
        raise PermissionError(13, "Permission denied", "C:/secret/file")

    temp_route("/_test/perm", nope)
    r = client.get("/_test/perm")
    # a filesystem failure is not the client's authorization problem
    assert r.status_code == 500
    assert r.json()["error"]["code"] == "INTERNAL_ERROR"


def test_client_ip_trusts_proxy_headers_only_from_loopback():
    from starlette.requests import Request

    from app.routers.auth import _client_ip

    def make(peer, headers):
        scope = {
            "type": "http", "method": "GET", "path": "/",
            "client": (peer, 1234),
            "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        }
        return Request(scope)

    assert _client_ip(make("127.0.0.1", {"X-Real-IP": "8.8.8.8"})) == "8.8.8.8"
    assert _client_ip(make("127.0.0.1", {"X-Forwarded-For": "9.9.9.9, 10.0.0.1"})) == "9.9.9.9"
    assert _client_ip(make("127.0.0.1", {})) == "127.0.0.1"
    # direct (non-proxy) peers cannot spoof their address
    assert _client_ip(make("192.168.1.50", {"X-Real-IP": "8.8.8.8"})) == "192.168.1.50"


def test_unhandled_exception_is_generic_500(client, temp_route):
    async def boom():
        raise RuntimeError("kaboom-secret-detail")

    temp_route("/_test/boom", boom)
    r = client.get("/_test/boom")
    assert r.status_code == 500
    body = r.json()
    assert body["error"]["code"] == "INTERNAL_ERROR"
    assert "kaboom-secret-detail" not in r.text
    assert "RuntimeError" not in r.text
    assert body["error"]["request_id"] in body["error"]["message"] or body["error"]["request_id"] != "-"
    assert r.headers["X-Request-ID"] == body["error"]["request_id"]
