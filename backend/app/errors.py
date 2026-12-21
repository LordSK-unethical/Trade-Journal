"""Consistent API error responses and exception handlers.

Every error response keeps the legacy ``detail`` field (existing frontend
expectations) and adds a structured ``error`` object:

    {
      "detail": "Trade not found",
      "error": {
        "code": "RESOURCE_NOT_FOUND",
        "message": "Trade not found",
        "request_id": "0f3a...",
        "details": null
      }
    }
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("trade_journal.errors")

CODE_BY_STATUS = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "RESOURCE_NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    500: "INTERNAL_ERROR",
    502: "BAD_GATEWAY",
    503: "SERVICE_UNAVAILABLE",
}


def request_id_of(request: Request) -> str:
    return getattr(request.state, "request_id", None) or "-"


def error_body(
    request: Request,
    code: str,
    message: str,
    details: Any = None,
    legacy_detail: Any = None,
) -> dict:
    return {
        "detail": legacy_detail if legacy_detail is not None else message,
        "error": {
            "code": code,
            "message": message,
            "request_id": request_id_of(request),
            "details": details,
        },
    }


def _safe_db_detail(exc: Exception) -> str:
    """A short, value-free description of a database error for logs."""
    orig = getattr(exc, "orig", None)
    diag = getattr(orig, "diag", None)
    constraint = getattr(diag, "constraint_name", None) if diag is not None else None
    if constraint:
        return f"constraint={constraint}"
    text = str(orig) if orig is not None else str(exc)
    # First line only; SQLite says "UNIQUE constraint failed: table.column"
    # (no values), PostgreSQL detail values live on later lines.
    return text.splitlines()[0][:200]


async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = CODE_BY_STATUS.get(exc.status_code, "HTTP_ERROR")
    detail = exc.detail
    message = detail if isinstance(detail, str) else "Request failed"
    return JSONResponse(
        status_code=exc.status_code,
        content=error_body(request, code, message, legacy_detail=detail),
        headers=getattr(exc, "headers", None),
    )


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {
            "field": ".".join(str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")),
            "message": err.get("msg", "Invalid value"),
            "type": err.get("type", ""),
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content=error_body(
            request,
            "VALIDATION_ERROR",
            "One or more fields are invalid.",
            details=details,
            legacy_detail=[{k: v for k, v in err.items() if k != "ctx"} for err in exc.errors()],
        ),
    )


async def integrity_error_handler(request: Request, exc: IntegrityError) -> JSONResponse:
    logger.warning(
        "integrity error on %s %s [%s]: %s",
        request.method, request.url.path, request_id_of(request), _safe_db_detail(exc),
    )
    return JSONResponse(
        status_code=409,
        content=error_body(request, "CONFLICT", "The request conflicts with existing data."),
    )


async def operational_error_handler(request: Request, exc: OperationalError) -> JSONResponse:
    logger.error(
        "database unavailable on %s %s [%s]: %s",
        request.method, request.url.path, request_id_of(request), _safe_db_detail(exc),
    )
    return JSONResponse(
        status_code=503,
        content=error_body(request, "SERVICE_UNAVAILABLE", "The database is temporarily unavailable. Try again shortly."),
    )


async def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.error(
        "database error on %s %s [%s]: %s",
        request.method, request.url.path, request_id_of(request), type(exc).__name__,
    )
    # Full statement/parameters go to DEBUG only: they can contain sensitive values.
    logger.debug("database error detail", exc_info=exc)
    return JSONResponse(
        status_code=500,
        content=error_body(request, "INTERNAL_ERROR", "A database error occurred."),
    )


async def file_not_found_handler(request: Request, exc: FileNotFoundError) -> JSONResponse:
    logger.warning("file not found on %s %s [%s]: %s", request.method, request.url.path, request_id_of(request), exc.filename)
    return JSONResponse(
        status_code=404,
        content=error_body(request, "RESOURCE_NOT_FOUND", "The requested file or resource was not found."),
    )


async def permission_error_handler(request: Request, exc: PermissionError) -> JSONResponse:
    # A filesystem PermissionError is a server-side condition, not a client
    # authorization failure: 403 would wrongly tell the user *they* lack access.
    logger.error("filesystem permission denied on %s %s [%s]: %s", request.method, request.url.path, request_id_of(request), exc.filename)
    return JSONResponse(
        status_code=500,
        content=error_body(request, "INTERNAL_ERROR", "The server could not access a required file."),
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register handlers for expected error classes (the catch-all lives in middleware)."""
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(IntegrityError, integrity_error_handler)
    app.add_exception_handler(OperationalError, operational_error_handler)
    app.add_exception_handler(SQLAlchemyError, sqlalchemy_error_handler)
    app.add_exception_handler(FileNotFoundError, file_not_found_handler)
    app.add_exception_handler(PermissionError, permission_error_handler)
