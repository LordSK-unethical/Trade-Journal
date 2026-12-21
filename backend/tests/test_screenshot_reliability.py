"""Screenshot upload validation and file/DB consistency."""

import asyncio
import os

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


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


def _trade(client):
    r = client.post("/api/v1/trades", json={"symbol": "EURUSD", "trade_logic": "x"}, headers=_csrf(client))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _upload(client, tid, data, content_type="image/png", filename="test.png"):
    files = {"file": (filename, data, content_type)}
    return client.post(f"/api/v1/trades/{tid}/screenshots", files=files, headers=_csrf(client))


def _user_upload_dir(login_id):
    from app.config import settings
    from app.db import async_session_factory as sf
    from app.models.user import User
    from sqlalchemy import select

    async def get():
        async with sf() as db:
            u = (await db.execute(select(User).where(User.login_id == login_id))).scalar_one()
            return u.id

    return settings.upload_dir / str(asyncio.run(get()))


def test_invalid_image_content_rejected(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _trade(client)
    # claims to be a PNG but the bytes are text
    r = _upload(client, tid, b"just some text pretending to be an image")
    assert r.status_code == 400
    assert "Invalid image" in r.json()["detail"]


def test_unsupported_content_type_rejected(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _trade(client)
    r = _upload(client, tid, PNG, content_type="text/plain")
    assert r.status_code == 400


def test_empty_file_rejected(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _trade(client)
    r = _upload(client, tid, b"")
    assert r.status_code == 400


def test_delete_screenshot_removes_file(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _trade(client)
    up = _upload(client, tid, PNG)
    assert up.status_code == 201, up.text
    sid = up.json()["id"]

    from app.config import settings
    files = list((_user_upload_dir("alice")).iterdir()) if _user_upload_dir("alice").exists() else []
    assert len(files) == 1
    path = files[0]
    assert path.exists()

    r = client.delete(f"/api/v1/screenshots/{sid}", headers=_csrf(client))
    assert r.status_code == 204
    assert not path.exists()
    assert client.get(f"/api/v1/screenshots/{sid}").status_code == 404


def test_trade_delete_removes_screenshot_files(client):
    _seed_user("alice")
    _login(client, "alice")
    tid = _trade(client)
    assert _upload(client, tid, PNG).status_code == 201
    d = _user_upload_dir("alice")
    files_before = [f for f in d.iterdir()] if d.exists() else []
    assert files_before

    assert client.delete(f"/api/v1/trades/{tid}", headers=_csrf(client)).status_code == 204
    files_after = [f for f in d.iterdir()] if d.exists() else []
    assert files_after == []


def test_upload_to_foreign_trade_is_404(client):
    _seed_user("alice")
    _seed_user("bob")
    _login(client, "alice")
    tid = _trade(client)
    client.post("/api/v1/auth/logout", headers=_csrf(client))
    _login(client, "bob")
    assert _upload(client, tid, PNG).status_code == 404
