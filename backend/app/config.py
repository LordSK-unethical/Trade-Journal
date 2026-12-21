"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Anchor local files to the project layout (backend/.env, <root>/uploads,
# <root>/backups) so the app runs the same from any working directory and
# on any OS (no Linux-only paths such as /var/lib/...).
BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Trade Journal"
    app_env: str = Field(default="development", alias="APP_ENV")
    debug: bool = Field(default=False, alias="DEBUG")
    secret_key: str = Field(default="change-me-in-production", alias="SECRET_KEY")

    # Database
    database_url: str = Field(
        default="sqlite+aiosqlite:///./trade_journal.db",
        alias="DATABASE_URL",
    )

    # Sessions
    session_cookie_name: str = "tj_session"
    session_ttl_hours: int = 24 * 7
    csrf_cookie_name: str = "tj_csrf"

    # Reporting timezone: calendar days and month boundaries are computed in
    # this IANA timezone. Defaults to UTC (the previous implicit behaviour).
    app_timezone: str = Field(default="UTC", alias="APP_TIMEZONE")

    # Uploads
    upload_dir: Path = Field(default=PROJECT_ROOT / "uploads", alias="UPLOAD_DIR")
    max_upload_bytes: int = 10 * 1024 * 1024
    allowed_image_types: tuple[str, ...] = ("image/jpeg", "image/png", "image/webp")

    # CORS
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"], alias="CORS_ORIGINS")

    # Security
    login_rate_limit_attempts: int = 5
    login_rate_limit_window_seconds: int = 300

    # Backup (operational)
    backup_dir: Path = Field(default=PROJECT_ROOT / "backups", alias="BACKUP_DIR")
    backup_encryption_key: str | None = Field(default=None, alias="BACKUP_ENCRYPTION_KEY")

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    def validate_production(self) -> None:
        if self.is_production:
            if self.secret_key == "change-me-in-production" or len(self.secret_key) < 32:
                raise RuntimeError("SECRET_KEY must be set in production")
            if "sqlite" in self.database_url:
                raise RuntimeError("PostgreSQL is required in production")
            if not self.backup_encryption_key:
                raise RuntimeError("BACKUP_ENCRYPTION_KEY must be set in production")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()