# 07 — Security Audit

> Defensive, non-invasive review of source and configuration. No exploit attempts were made.
> Findings classified CRITICAL / HIGH / MEDIUM / LOW / INFORMATIONAL with confidence tags.

## Controls verified in place (strengths)

| Control | Implementation | Evidence |
|---|---|---|
| Password hashing | Argon2id (argon2-cffi defaults) | `security/passwords.py` |
| Session storage | Random 48-byte token; only SHA-256 hash persisted; unique index | `security/sessions.py`, `models/user.py` |
| Session cookies | httpOnly, SameSite=Lax, Secure in production, max-age = TTL | `routers/auth.py:49-70` |
| Session expiry/revocation | `expires_at`, `revoked_at`, revoke-all on password change | `sessions.py` |
| CSRF (state-changing) | Double-submit cookie vs `X-CSRF-Token` middleware; login exempt | `main.py:38-49`, `lib/api.ts` |
| Authorization / IDOR | Every trade/tag/screenshot query filters `user_id`; 404 (not 403) on foreign IDs | routers |
| SQL injection | SQLAlchemy expression API only; no raw SQL string interpolation found | all routers/services |
| XSS | React auto-escaping; no `dangerouslySetInnerHTML`; no raw HTML injection from user data | frontend source |
| File uploads | Content-type allowlist (jpeg/png/webp), magic-byte check, 10 MB cap, UUID filenames, private dir, authenticated retrieval with ownership | `routers/screenshots.py` |
| Registration | Disabled by design; CLI-only account creation | `cli.py` |
| Login rate limit | 5 attempts / 300 s per IP (in-memory) | `routers/auth.py:23-35` |
| No enumeration | Foreign resources return 404; login returns generic "Invalid credentials" | code |
| Electron hardening | `contextIsolation:true`, `sandbox:true`, `nodeIntegration:false`, minimal preload bridge | `electron/main.cjs`, `preload.cjs` |

## Findings

### AUD-SEC-01 · CRITICAL · No HTTPS on the publicly reachable deployment
- **Description**: The backend is exposed on `http://13.50.99.13:80` without TLS. Credentials and
  session cookies cross the network in plaintext.
- **Evidence**: nginx HTTP-only config on the instance (OBSERVED); repo TLS config
  (`deployment/nginx/trade-journal.conf`) references certificates that do not exist on the server;
  no 443 listener was configured during this session's deployment.
- **Impact**: Credential/session interception, tampering on any untrusted network.
- **Additional effect**: With `APP_ENV=production`, cookies are `Secure`; browsers will generally
  refuse `Secure` cookies on plain-HTTP non-localhost origins, which can break web login until TLS
  exists. (INFERRED: the Electron proxy origin `127.0.0.1` is treated as trustworthy, so desktop
  login works.)
- **Remediation**: Obtain a domain, issue a certificate (e.g. Let's Encrypt), enable the repo's 443
  server block, redirect 80→443, and expose only 443 in the security group.
- **Confidence**: VERIFIED (no TLS configured); impact INFERRED for the cookie nuance.

### AUD-SEC-02 · HIGH · Private key and env secrets inside the project directory
- **Description**: `Trade-Journal-Backend.pem` (EC2 private key) and `backend/.env` (live-looking
  SECRET_KEY, etc.) sit in the project folder alongside source.
- **Evidence**: file inventory of `D:\Trade Journal`.
- **Impact**: A single folder share/copy/commit leaks server access and signing secrets.
- **Remediation**: Move the key outside the project (e.g. `~/.ssh`), rotate the secret if it ever
  leaves the machine, keep `.env` out of any archive/share, add `.gitignore` entries before
  initializing git.
- **Confidence**: VERIFIED.

### AUD-SEC-03 · MEDIUM · CSRF token is not bound to the session
- **Description**: Plain double-submit: the middleware only checks `cookie == header`. Any party
  able to inject a cookie (e.g. a sibling subdomain over plain HTTP, or network injection) can
  satisfy it. The CSRF token also never rotates with the session.
- **Evidence**: `main.py:38-49`; `auth.py:59-70` generates a fresh CSRF cookie only at login.
- **Remediation**: Bind the CSRF value to the session (HMAC of session id) or use SameSite=Strict
  for the session cookie plus origin checks; rotate on login/logout.
- **Confidence**: VERIFIED mechanism; exploitability INFERRED.

### AUD-SEC-04 · MEDIUM · In-memory rate limiter is per-worker and resets on restart
- **Description**: The login limiter lives in process memory. The deployed unit runs `--workers 2`,
  so the effective limit is per worker, and a service restart clears it. Multi-instance deployments
  would weaken it further.
- **Evidence**: `routers/auth.py:23-35`; `deployment/systemd/trade-journal.service`.
- **Remediation**: Move counters to PostgreSQL/Redis, or enforce at nginx (`limit_req`).
- **Confidence**: VERIFIED.

### AUD-SEC-05 · MEDIUM · No application audit trail
- **Description**: `audit_logs` exists but nothing writes to it; no logging of login failures,
  trade mutations, or admin actions beyond uvicorn access logs (which the deployed service keeps
  only in journald).
- **Evidence**: `models/audit.py`; no references elsewhere.
- **Remediation**: Emit audit rows on auth events and mutations; ship logs to durable storage.
- **Confidence**: VERIFIED.

### AUD-SEC-06 · MEDIUM · No security headers from the app; live nginx lacks them too
- **Description**: The backend adds no headers (CSP, HSTS, X-Content-Type-Options, etc.). The repo
  nginx TLS config adds a few headers, but the live HTTP config does not.
- **Evidence**: `main.py` (no middleware); `deployment/nginx/trade-journal.conf` vs live config.
- **Remediation**: Add headers in nginx for every server block (and HSTS once TLS exists).
- **Confidence**: VERIFIED.

### AUD-SEC-07 · LOW · CORS allows credentialed requests with wildcard methods/headers
- **Description**: `allow_methods=["*"]`, `allow_headers=["*"]`, `allow_credentials=True` against a
  fixed origin list. Exploitable only if an allowed origin is compromised.
- **Evidence**: `main.py:29-35`.
- **Remediation**: Restrict to the exact methods/headers used.
- **Confidence**: VERIFIED config; impact LOW.

### AUD-SEC-08 · LOW · Login limiter counts successful attempts as failures
- **Description**: Every login attempt is appended before credential checks, so a user who logs in
  often can hit 429. It also never decrements on success.
- **Evidence**: `auth.py:27-41`.
- **Confidence**: VERIFIED.

### AUD-SEC-09 · LOW · Weak password policy
- **Description**: Minimum 8 characters only; no complexity/breach checks. CLI and API both accept
  trivial passwords like `password123`.
- **Evidence**: `schemas/auth.py:15`; `cli.py`.
- **Confidence**: VERIFIED.

### AUD-SEC-10 · LOW · Session expiry is fixed, not sliding
- **Description**: `last_activity_at` is updated, but `expires_at` never extends; active users are
  logged out after the TTL (7 days default).
- **Evidence**: `sessions.py:38-57`.
- **Confidence**: VERIFIED.

### AUD-SEC-11 · LOW · Electron `shell.openExternal` without URL scheme validation
- **Description**: Any `window.open` target opens in the OS browser/handler, including custom
  schemes. The UI only generates http(s) links today.
- **Evidence**: `electron/main.cjs`.
- **Remediation**: Allow only `https:`/`http:`.
- **Confidence**: VERIFIED code; impact depends on future content.

### AUD-SEC-12 · INFORMATIONAL · Dependency posture
- Frontend: `npm install` reported **0 vulnerabilities** (OBSERVED 2026-12-19). Python deps are
  version-pinned but there is no lockfile with hashes and no automated vulnerability scanning.
- **Remediation**: Add `pip-audit`/Dependabot-style checks to the workflow.

### AUD-SEC-13 · INFORMATIONAL · Error message leakage
- API errors are terse and generic (`Invalid credentials`, `Not authenticated`, `Trade not found`).
  No stack traces observed in normal responses.
- SQLAlchemy/uvicorn debug echo can log full SQL when `DEBUG=true` (`create_async_engine(echo=settings.debug)`) → in development only; ensure `DEBUG=false` in production (deployed env does).

## Data isolation test

The pytest suite includes `test_cross_user_isolation` (bob cannot read/patch/delete alice's trade) and
screenshot isolation in `test_screenshot_upload_and_access`; both pass. (OBSERVED)

## Verdict

Core auth mechanics are solid (hashed sessions, Argon2id, ownership checks, upload validation). The
pressing risks are operational: **no TLS on the public endpoint**, **secrets/private key inside the
project folder**, and the per-worker rate limiter. The application cannot be considered "secure"
by default on the open internet until AUD-SEC-01 is resolved.
