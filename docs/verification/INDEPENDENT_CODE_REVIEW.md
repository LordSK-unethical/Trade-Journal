# Independent Code Review

> Reviewer stance: verify, don't trust. Every claim from the reliability pass was checked
> against the actual source (2026-12-19), plus targeted runtime probes.
> Verdicts: **VERIFIED** (behaviour confirmed), **VERIFIED WITH CAVEAT**, **NOT VERIFIED**.

## Claim-by-claim verification

| Claim | Evidence | Verdict |
|---|---|---|
| Central error handlers (409/503/500/404/validation) | `backend/app/errors.py`; exercised live: unique violation → `409 CONFLICT`, DB down → `503`, `RuntimeError` → generic 500 with reference id, bad payload → `422 VALIDATION_ERROR` with field list | VERIFIED |
| No internals leak to clients | 500 body contains only `INTERNAL_ERROR` + reference; traceback logged server-side (captured in test output) | VERIFIED |
| Request id correlation | `X-Request-ID` header equals `error.request_id` on 404/500 | VERIFIED |
| Catch-all middleware ordering | The outermost middleware catches; `HTTPException`/validation are handled inside `ExceptionMiddleware` and pass through normally (404/401 got envelopes and CORS headers) | VERIFIED |
| **CORS on all responses** | **Failed**: CSRF-403 and catch-all-500 responses lacked `Access-Control-Allow-Origin` (CORS was added first → innermost). Fixed by adding `CORSMiddleware` last; re-probed: both responses now carry ACAO, and OPTIONS preflight still returns 200 with methods/headers | **DEFECT FOUND & FIXED** (NEW-02) |
| **Request ID validation** | **Failed**: the client-supplied `X-Request-ID` was echoed verbatim into response headers and logs → header/log injection with CRLF. Now sanitized to `[A-Za-z0-9._-]{1,64}` | **DEFECT FOUND & FIXED** (NEW-03) |
| Rate limiter fix | `_record_failure` only on failed credentials; `pop` on success; 5 failures → 6th is 429; 4 successes don't consume quota | VERIFIED |
| **Rate limiter behind nginx** | **Failed**: `request.client.host` is `127.0.0.1` for every proxied request → one global bucket. Now `_client_ip()` trusts `X-Real-IP`/`X-Forwarded-For` only from loopback peers | **DEFECT FOUND & FIXED** (NEW-04) |
| **PermissionError mapping** | **Failed (semantics)**: a filesystem `PermissionError` returned `403 FORBIDDEN`, blaming the client for a server fault. Now `500 INTERNAL_ERROR` | **DEFECT FOUND & FIXED** (NEW-05) |
| `get_db` commit/rollback | `commit` after yield; `except → rollback → raise`. Verified on PostgreSQL: a route that inserts then raises leaves **no row** | VERIFIED |
| Screenshot file/DB consistency | Upload: tmp cleanup, orphan removal on commit failure (logged); delete: commit then logged unlink; trade delete: logged unlink. Tests cover the file actually disappearing | VERIFIED (orphans on process crash remain a documented limitation) |
| Session expiry & 401 | Expired session → 401; axios dispatches `tj:unauthorized` only for non-auth URLs (no redirect loop); auth context clears the user | VERIFIED |
| PnL null vs break-even | A CLOSED trade with `pnl = NULL` is counted in `break_even_trades` and in the win-rate denominator (reference dataset below) | **DEFINITION ISSUE - documented for owner** (NEW-07) |
| **datetime-local → backend** | **Failed**: the form sent naive `2026-12-10T14:30` and the backend assumed UTC → wrong instant for non-UTC users; the edit form displayed UTC in a local input. Now converted with `toIsoInstant`/`toLocalInput` (JS `Date` semantics) | **DEFECT FOUND & FIXED** (NEW-06) |
| Dashboard ↔ calendar consistency | Both bucket by `local_date()` in `services/timeutil.py`; test `test_daily_performance_matches_calendar_days`; PostgreSQL run passes | VERIFIED (only trades without `closed_at` differ, by design, and are surfaced) |
| Currency aggregation | `mixed_currency` + `pnl_by_currency` exposed in the summary; UI warns. Chart endpoints still sum raw values (documented, owner decision) | VERIFIED WITH CAVEAT |
| Concurrent trade edits | Lost-update possible (last write wins); no versioning. Concurrent update tested on PG: final value consistent, no corruption | DOCUMENTED (no owner-independent fix) |
| Financial metrics | Independent reference dataset (see FINANCIAL_CORRECTNESS_REPORT.md): all metrics match hand calculations | VERIFIED |

## Additional findings from the review

- `backend/tests/conftest.py` hardcodes SQLite → the suite could never run against PostgreSQL (fixed in temp copy for verification; a repo-level parameterization is recommended, see NEW-08 note in the final summary).
- Windows + PostgreSQL: psycopg async requires `WindowsSelectorEventLoopPolicy` (ProactorEventLoop is the default). Not a production issue (Linux), documented for local PG testing.

## Residual risks (unchanged by this review)

- CSRF token is not bound to the session (double-submit only).
- No HTTPS on the public endpoint; secrets/private key live in the project folder.
- No audit-trail writes.
