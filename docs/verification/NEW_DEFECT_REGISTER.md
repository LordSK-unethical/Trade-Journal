# New Defect Register

> Defects discovered during independent verification that the previous audit missed.
> Status: FIXED (with regression test) or DOCUMENTED (owner decision).

## NEW-01 · Electron local server crashes on a malformed URL
- **Severity**: High (the whole desktop app dies)
- **File**: `frontend/electron/server.cjs`
- **Root cause**: `decodeURIComponent()` throws `URIError` on invalid percent-encoding; the
  exception escaped the request handler → uncaught → Electron main process terminated.
- **Reproduction**: start the server, `GET /%zz`. Evidence: `UNCAUGHT: URI malformed`, exit 3.
- **Expected**: a 400 response, app alive. **Actual**: process crash.
- **Fix**: guarded decode → `400 Bad Request`.
- **Regression check**: re-probe → `status: 400`, `server survived`.

## NEW-02 · Missing CORS headers on middleware-generated error responses
- **Severity**: Medium
- **File**: `backend/app/main.py`
- **Root cause**: `CORSMiddleware` was registered first, so it ran *innermost*. Responses
  produced by the CSRF middleware or the catch-all handler bypassed it.
- **Reproduction**: POST without CSRF + allowed `Origin` → `403` **without**
  `Access-Control-Allow-Origin`; a 500 catch-all likewise. (404/401 from `ExceptionMiddleware` had it.)
- **Fix**: add `CORSMiddleware` last (outermost). Re-probed: 403 and 500 now carry ACAO;
  OPTIONS preflight still 200 with methods/headers.
- **Test**: `tests/test_errors.py::test_cors_headers_on_error_responses`.

## NEW-03 · Client-supplied request id echoed unsanitized (header/log injection)
- **Severity**: Medium
- **File**: `backend/app/main.py`
- **Root cause**: `X-Request-ID` was trusted verbatim for response headers and log lines.
- **Reproduction**: `_sanitize_request_id("abc\r\nInjected: 1")` previously returned the raw value.
- **Fix**: sanitize to `[A-Za-z0-9._-]`, max 64 chars, generate when empty.
- **Test**: `tests/test_errors.py::test_request_id_is_sanitized`.

## NEW-04 · Login rate limiting collapsed to one global bucket behind nginx
- **Severity**: Medium
- **File**: `backend/app/routers/auth.py`
- **Root cause**: the TCP peer is `127.0.0.1` for every proxied request, so all users shared
  one bucket (nginx sets `X-Real-IP`, which was ignored).
- **Fix**: `_client_ip()` trusts `X-Real-IP`/`X-Forwarded-For` **only** from loopback peers
  (the backend listens on loopback in production); direct connections cannot spoof it.
- **Test**: `tests/test_errors.py::test_client_ip_trusts_proxy_headers_only_from_loopback`.

## NEW-05 · `PermissionError` mislabeled as a client authorization error
- **Severity**: Low/Medium
- **File**: `backend/app/errors.py`
- **Root cause**: a filesystem `PermissionError` (server-side) was mapped to `403 FORBIDDEN`.
- **Fix**: `500 INTERNAL_ERROR` + ERROR log. `FileNotFoundError` stays 404.
- **Test**: `tests/test_errors.py::test_permission_error_is_a_server_error`.

## NEW-06 · `datetime-local` sent as naive string (wrong instants for non-UTC users)
- **Severity**: High for correctness outside UTC
- **File**: `frontend/src/pages/TradeForm.tsx`
- **Root cause**: `<input type="datetime-local">` is local wall time; the raw string was sent
  and the backend treats naive timestamps as UTC. Editing also displayed UTC inside a local input.
- **Fix**: `toIsoInstant()` on submit (JS parses it as local time → ISO UTC), `toLocalInput()`
  on prefill.
- **Tests**: `TradeForm.test.tsx` (payload ends with a real UTC instant; prefill shows local time).

## NEW-07 · NULL PnL counted as break-even (DOCUMENTED - owner decision)
- **Severity**: Low
- **File**: `backend/app/services/analytics.py`
- **Finding**: `(t.pnl or 0) == 0` makes a missing PnL indistinguishable from a genuine 0.00 in
  `break_even_trades` and the win-rate denominator.
- **Why not fixed**: it changes reported metrics (business definition). Recorded in
  `docs/reliability/08_OWNER_DECISIONS_REQUIRED.md`.

## Notes (improvements, not defects)

- `backend/tests/conftest.py` hardcoded SQLite; it now honours a pre-set `DATABASE_URL`
  (SQLite remains the default), so the suite can run against PostgreSQL:
  `$env:DATABASE_URL='postgresql+psycopg://postgres@127.0.0.1:54329/tj_verify'; pytest -q`
  → 56 passed on PostgreSQL 18.1. It also sets the Windows SelectorEventLoop required by
  async psycopg (a local-testing-only limitation; production is Linux).
