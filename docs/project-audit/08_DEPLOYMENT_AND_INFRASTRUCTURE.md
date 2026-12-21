# 08 — Deployment & Infrastructure

> Mix of **VERIFIED** (repo config/docs), **OBSERVED** (live checks this session over SSH at
> `13.50.99.13`), and **UNKNOWN** (cannot be confirmed from the repo).

## Actual deployment architecture (as observed)

```mermaid
flowchart TD
    U[User Browser] -->|HTTP :80| SG[(EC2 Security Group)]
    E[Electron desktop app] -->|HTTP :80 to 13.50.99.13| SG
    SG --> NG[nginx :80<br/>Ubuntu 26.04 EC2<br/>13.50.99.13]
    NG -->|proxy_pass /api/ + /health| UV[uvicorn :8000<br/>127.0.0.1 · 2 workers<br/>trade-journal.service]
    UV --> PG[(PostgreSQL 18<br/>127.0.0.1:5432)]
    UV --> UP[[/var/lib/trade-journal/uploads]]
    UV --- ENV[/etc/trade-journal/trade-journal.env<br/>mode 600]
```

- **Host**: AWS EC2 instance, Ubuntu 26.04.1 LTS, public IP `13.50.99.13`, private DNS
  `ip-172-31-3-222`, ~1.9 GiB RAM, 14 GiB root volume. SSH login `ubuntu` with
  `Trade-Journal-Backend.pem`. (OBSERVED)
- **Backend**: `/opt/trade-journal/backend` owned by system user `tradejournal`; venv
  `/opt/trade-journal/.venv` (Python 3.14.4); `trade-journal.service` (systemd, enabled, active)
  runs `uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 2`.
- **Database**: PostgreSQL 18, role/database `tradejournal`, listens on `127.0.0.1:5432` only.
  Schema applied via Alembic; data migrated from the dev SQLite file (dummy user + trades).
  DB password lives in the env file (not reproduced here).
- **Reverse proxy**: nginx on `0.0.0.0:80`; proxies `/api/` and `/health` to uvicorn; all other
  paths return 404 (frontend is not hosted on the server).
- **Config/secrets**: `/etc/trade-journal/trade-journal.env` (owned `tradejournal`, mode 600) with
  `APP_ENV=production`, `DEBUG=false`, `SECRET_KEY`, `DATABASE_URL`, `UPLOAD_DIR`, `BACKUP_DIR`,
  `BACKUP_ENCRYPTION_KEY`, `CORS_ORIGINS`, `SESSION_TTL_HOURS` (names only; values never disclosed).
- **Firewall**: host `ufw` was inactive; access is governed by the EC2 security group. Port 80 was
  opened by the owner; port 22 was open for SSH. (OBSERVED)
- **TLS**: none configured. No 443 listener, no certificates, no domain. (OBSERVED/INFERRED from the
  deployment performed this session; the repo's TLS nginx config references cert paths that do not
  exist on the server.)

## How a user reaches the app today

1. **Desktop**: install `Trade Journal Setup 1.0.0.exe` → app opens on `127.0.0.1:45123` (local proxy)
   → API calls go to `http://13.50.99.13` → nginx → uvicorn. Login required once; session persists.
   (VERIFIED in code + OBSERVED proxy round-trip to AWS)
2. **Web**: there is no hosted frontend on the server. A user can run the SPA from a dev machine with
   `VITE_API_PROXY=http://13.50.99.13 npm run dev`, or the built `dist/` could be served by nginx
   (the repo config expects `/opt/trade-journal/frontend/dist`, which is not deployed). (VERIFIED)

## Public vs private

| Service | Exposure | Should be |
|---|---|---|
| nginx :80 | public (security group) | public (ideally :443 only) |
| uvicorn :8000 | 127.0.0.1 only | private ✓ |
| PostgreSQL :5432 | 127.0.0.1 only | private ✓ |
| SSH :22 | public (security group) | owner IP only ideally |

## Suitability for "access from anywhere"

- Reachable over the internet: yes (HTTP verified with `/health` → 200 from an external machine).
- **HTTPS: not working / not configured.** Blockers: no domain name, no certificate, no 443 listener,
  no 443 security-group rule.
- Web login over plain HTTP may fail in browsers because `Secure` cookies are rejected on non-localhost
  HTTP origins in production mode. (INFERRED from cookie flags; desktop via 127.0.0.1 is unaffected.)

## Reproducibility

- **Partial.** The repo has nginx/systemd templates, backup scripts, and a Windows dev setup. There is
  no automation for server provisioning/deploys (no CI/CD, no IaC, no Docker). The live nginx config
  (HTTP-only) is not in the repo. `DEPLOYMENT.md` is a one-paragraph outline.
- Backups: `trade-journal-backup.service/.timer` exist in the repo but were **not** installed on the
  live instance as part of the deployment observed here. Backup status on the live host: **UNKNOWN**.

## Known deployment problems

| ID | Problem | Evidence |
|---|---|---|
| AUD-DEP-01 | No HTTPS (see AUD-SEC-01) | live instance; repo TLS config unusable without certs |
| AUD-DEP-02 | Live nginx config differs from repo (HTTP vs TLS; no static frontend) | OBSERVED vs `deployment/nginx/trade-journal.conf` |
| AUD-DEP-03 | Backup units not installed on live host | OBSERVED deployment steps; live unit list not re-verified after |
| AUD-DEP-04 | No CI/CD or infrastructure-as-code; manual deploy | repo inventory |
| AUD-DEP-05 | Electron app depends on a hardcoded public IP (`http://13.50.99.13`) | `electron/main.cjs` |

## Deployment commands (as executed/available)

Windows dev: `setup-windows.bat`, `run-windows.bat` (see README).
Backend on Linux:
```bash
cd /opt/trade-journal/backend
set -a; . /etc/trade-journal/trade-journal.env; set +a
/opt/trade-journal/.venv/bin/alembic upgrade head
sudo systemctl restart trade-journal
```
