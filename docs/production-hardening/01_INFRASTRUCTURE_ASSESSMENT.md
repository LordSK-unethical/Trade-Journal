# 01 — Infrastructure Assessment

> Read-only inspection of the live environment, 2026-12-19. Nothing was modified.
> Tags: **VERIFIED** (source/config), **OBSERVED** (live query/probe), **UNKNOWN** (needs AWS console or owner input).

## Target

| Item | Value | Evidence |
|---|---|---|
| Public IPv4 | `13.50.99.13` | OBSERVED (EC2 metadata `public-ipv4`) |
| Instance id | `i-0ded15d17cecd8d93` | OBSERVED (metadata, IMDSv2) |
| OS | Ubuntu 26.04.1 LTS | OBSERVED |
| Resources | 1.9 GiB RAM, 14 GiB disk (22% used) | OBSERVED |

## 1. Elastic IP status

**UNKNOWN.** The metadata service exposes the current public IPv4 but not whether it is an
Elastic IP. This matters: with a short-lived IP certificate (and the Electron default URL), a
plain dynamic public IP that changes after stop/start would break every client and the
certificate. **Action for owner:** confirm in the AWS console (EC2 → Elastic IPs) that
`13.50.99.13` is an Elastic IP associated with `i-0ded15d17cecd8d93`. If it is not, allocate
one and associate it (the outage of a stop/start is acceptable for 2–3 users).

## 2. Live nginx configuration

**OBSERVED** (`/etc/nginx/sites-available/trade-journal`, enabled; `default` site removed):

```nginx
server {
    listen 80 default_server;
    server_name _;
    client_max_body_size 15M;

    location /api/  { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-Proto $scheme; }
    location = /health { proxy_pass http://127.0.0.1:8000; }
    location / { return 404; }
}
```

- nginx 1.28.3 (Ubuntu package).
- No TLS server block, no `/.well-known/acme-challenge/` location.

## 3. AWS security group

**UNKNOWN in detail** (no AWS credentials on the instance or in the project). Behaviour
probed externally (**OBSERVED**):

| Port | Open from internet | Expected |
|---|---|---|
| 22 (SSH) | yes | restrict to owner IP ideally |
| 80 (HTTP) | yes | yes (needed for ACME HTTP-01) |
| 443 (HTTPS) | **no** | must be opened for the TLS plan |
| 8000 (uvicorn) | no | must stay closed ✅ |
| 5432 (PostgreSQL) | no | must stay closed ✅ |

Host firewall `ufw` is **inactive** (OBSERVED); the security group is the only network filter.

## 4. Existing HTTP :80 configuration

Working: `GET http://13.50.99.13/health` → `{"status":"ok"}` (OBSERVED). Proxies `/api/` and
`/health` to uvicorn; everything else 404s (no frontend hosted on the server).

## 5. Port 443 availability

- No process listens on 443 on the host (**OBSERVED**: `ss -tlnp` shows 80, 8000, 5432 only).
- Port 443 is closed from the internet (**OBSERVED**) → the security group needs an inbound
  HTTPS rule. nginx can bind 443 without extra packages (TLS built in).

## 6. Certbot version and installation

- Not installed: no `certbot` binary, no `snap certbot`, no `/etc/letsencrypt` (**OBSERVED**).
- `apt` candidate is **4.0.0** - too old (IP-address support needs **5.3**, webroot-with-IP needs **5.4+**).
- `snapd` package shows as installed in apt metadata but the `snap` command is not available to
  the shell (**OBSERVED**, inconsistent) - the snap route would need snapd service verification first.
- Recommended: install Certbot 5.4+ into its own venv (e.g. `/opt/certbot`) with pip.

## 7. Application API URLs

| Client | Current value | Source |
|---|---|---|
| Electron desktop | `http://13.50.99.13` (default `TJ_API_URL`) | `frontend/electron/main.cjs:7` |
| Electron local proxy | forwards with `http.request`, port 80 | `frontend/electron/server.cjs` |
| Vite dev proxy | `http://127.0.0.1:8000` (override `VITE_API_PROXY`) | `frontend/vite.config.ts` |
| SPA axios | relative `/api/v1` | `frontend/src/lib/api.ts` |
| Backend CORS | `CORS_ORIGINS=["http://13.50.99.13"]` | `/etc/trade-journal/trade-journal.env` (key names only inspected) |

## 8. Electron default API URL

Hardcoded default `http://13.50.99.13` in `electron/main.cjs` (VERIFIED). The local proxy in
`electron/server.cjs` currently speaks **plain HTTP only** (`node:http`, port 80) - it must be
upgraded to HTTPS upstream before the endpoint switches (see 03).

## 9. CORS and production cookies

- `APP_ENV=production` (OBSERVED, key only) → session and CSRF cookies are set with
  `Secure` (VERIFIED in `backend/app/routers/auth.py`), SameSite=Lax, httpOnly session.
- Browser login over plain HTTP from a non-localhost origin is unreliable with `Secure`
  cookies; over HTTPS it works normally.
- CSRF double-submit cookie is unchanged by TLS; the token travels only over HTTPS afterwards.

## 10. Backups and secret locations

| Item | State |
|---|---|
| Backup systemd units | **Not installed** on the host (no `trade-journal-backup.*` units, no timer) |
| Backup scripts | Present in repo (`scripts/backup.sh`, `restore.sh`); expect `/etc/trade-journal/backup.key` |
| Backup key file | **Absent** (`/etc/trade-journal/` contains only `trade-journal.env`) |
| App secrets | `/etc/trade-journal/trade-journal.env` (root dir, file 600, owned by `tradejournal`) |
| SSH private key | `D:\Trade Journal\Trade-Journal-Backend.pem` inside the project folder |
| Local dev env | `D:\Trade Journal\backend\.env` inside the project folder |
| PostgreSQL | Local to the instance, no off-instance backup |

## Summary of gaps

1. No HTTPS / no 443 rule / no certificate.
2. Elastic IP status unconfirmed.
3. Certbot absent and apt version too old.
4. Backups not installed, no off-instance copy, backup key missing.
5. Private key and `.env` inside the project folder.
6. Electron proxy cannot speak HTTPS upstream yet.
