import asyncio
import os
import sys
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Async psycopg cannot run on the Windows ProactorEventLoop (PostgreSQL testing
# only; production runs on Linux).
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

DB_PATH = os.path.join(tempfile.gettempdir(), "tj_test.db")
# remove stale
try:
    os.remove(DB_PATH)
except FileNotFoundError:
    pass

# Defaults to SQLite. To run the suite against PostgreSQL, set DATABASE_URL
# (e.g. postgresql+psycopg://user:pass@127.0.0.1:5432/disposable_test_db).
os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{DB_PATH}")
os.environ.setdefault("UPLOAD_DIR", tempfile.mkdtemp())
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SECRET_KEY", "test-secret-key-abcdefghijklmnopqrstuvwxyz")

from app.config import get_settings

get_settings.cache_clear()
from app import config

config.settings = config.get_settings()

import app.models  # noqa
from app.db import Base
from app.main import app
from app.db import get_db

engine = create_async_engine(os.environ["DATABASE_URL"], future=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


# Tables created by app lifespan (init_db) on TestClient startup.


@pytest.fixture
def db_session():
    # not used directly
    pass


async def override_get_db():
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_state():
    from app.routers import auth as auth_router
    auth_router._login_attempts.clear()
    # truncate tables
    import asyncio
    from app.db import async_session_factory as sf
    from app.models.user import User, SessionToken
    from app.models.account import Account
    from app.models.trade import Trade, Tag
    from app.models.screenshot import TradeScreenshot
    from sqlalchemy import delete

    async def _clean():
        from app.db import init_db
        await init_db()
        async with sf() as db:
            await db.execute(delete(TradeScreenshot))
            await db.execute(delete(Trade))
            await db.execute(delete(Tag))
            await db.execute(delete(Account))
            await db.execute(delete(SessionToken))
            await db.execute(delete(User))
            await db.commit()

    asyncio.run(_clean())
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c