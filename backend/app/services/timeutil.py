"""Explicit timezone policy for date bucketing and range filters.

Timestamps are stored in UTC. Calendar days, month boundaries and daily
aggregations are computed in the configured application timezone
(``APP_TIMEZONE``, default ``UTC``), so reports match the owner's wall clock
once a timezone is configured. Naive datetimes coming from SQLite (or from
clients sending ``datetime-local`` values) are treated as UTC.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.config import settings

logger = logging.getLogger(__name__)


def app_tz() -> ZoneInfo:
    try:
        return ZoneInfo(settings.app_timezone)
    except Exception:
        logger.warning("Unknown APP_TIMEZONE %r - falling back to UTC", settings.app_timezone)
        return ZoneInfo("UTC")


def ensure_utc(dt: datetime) -> datetime:
    """Naive datetimes are assumed to already be UTC (storage convention)."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def local_date(dt: datetime) -> date:
    """The calendar date of a UTC timestamp in the application timezone."""
    return ensure_utc(dt).astimezone(app_tz()).date()


def day_bounds(d: date) -> tuple[datetime, datetime]:
    """[start, end) of a calendar day in app timezone, expressed as UTC."""
    tz = app_tz()
    start = datetime.combine(d, time.min, tzinfo=tz)
    end = datetime.combine(d + timedelta(days=1), time.min, tzinfo=tz)
    return start.astimezone(timezone.utc), end.astimezone(timezone.utc)


def month_bounds(year: int, month: int) -> tuple[datetime, datetime]:
    """[start, end) of a calendar month in app timezone, expressed as UTC."""
    tz = app_tz()
    start = datetime(year, month, 1, tzinfo=tz)
    end = datetime(year + 1, 1, 1, tzinfo=tz) if month == 12 else datetime(year, month + 1, 1, tzinfo=tz)
    return start.astimezone(timezone.utc), end.astimezone(timezone.utc)
