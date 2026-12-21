# Production Readiness Report

> Assessed 2026-12-19. Status: READY / READY WITH CAVEATS / NOT READY.
> Nothing on AWS or the live host was modified during this assessment.

| Area | Status | Evidence |
|---|---|---|
| **HTTPS** | ❌ NOT READY | The backend is reachable at `http://13.50.99.13` only. No domain, no certificate, no 443 listener, no 443 security-group rule. Production cookies are `Secure`, so a plain-HTTP browser login from a non-localhost origin will generally fail; the Electron app works because its proxy origin is `127.0.0.1`. |
| **Secrets hygiene** | ⚠️ CAVEATS | `Trade-Journal-Backend.pem` (private key) and `backend/.env` live in the project folder. The EC2 key's file ACL was tightened to the owner during this project, but it is still inside the repo folder. Server env file is `600` and owned by the app user. |
| **Backups** | ⚠️ CAVEATS | `scripts/backup.sh`, `restore.sh`, and systemd units exist, but the backup timer was not installed on the live instance as part of the observed deployment. Live state: UNKNOWN. Same-instance storage is a documented limitation. |
| **Restore procedure** | ⚠️ CAVEATS | `restore.sh` is a guided script (verifies the manifest, extracts to a temp dir, restores only to a non-production target DB); it was not executed during this verification (no disposable backup set). |
| **Deployment reproducibility** | ⚠️ CAVEATS | No CI/CD or IaC. The live nginx config (HTTP-only) is not in the repo. Deployment is a documented manual process (README/DEPLOYMENT.md). |
| **Rollback readiness** | ⚠️ CAVEATS | No automated rollback. Code rollback = re-deploy the previous tarball; DB rollback = Alembic downgrade (only one initial revision exists today). The SQLite source DB remains on the dev machine. |
| **Service reliability** | ✅ READY | systemd unit with Restart=on-failure, 2 uvicorn workers, PostgreSQL local; health endpoint; verified on PostgreSQL that the app handles DB failures (503), integrity errors (409), and unhandled errors (500 envelope) without leaking internals. |
| **Data integrity** | ✅ READY (with caveats) | Transactions roll back correctly (verified on PostgreSQL); cascades enforced; ownership isolation tested. Mixed-currency aggregation and NULL-PnL semantics await owner decisions. |
| **Tests** | ✅ READY | 56 backend tests (SQLite and PostgreSQL), 26 frontend tests, build and lint pass. |
| **Frontend hosting on the server** | ❌ NOT DEPLOYED | The server serves the API only; the web UI is not hosted there (Electron and the dev server are). |
| **Audit trail** | ⚠️ CAVEATS | `audit_logs` table exists but nothing writes to it. |

## Verdict

**The application logic is production-ready; the deployment is not.** The blocking item is
HTTPS (AUD-001): credentials and sessions would cross the network in plaintext, and
browser-based login over HTTP is unreliable with `Secure` cookies. After TLS, the next
priorities are moving the private key/secrets out of the project folder, installing and
testing backups, and deciding the open metric definitions (D-01…D-07).

## Recommended sequence

1. Domain + Let's Encrypt certificate + nginx 443 (repo config exists) + redirect 80→443 + security group.
2. Move `Trade-Journal-Backend.pem` to `~/.ssh`, rotate any secret that has been shared.
3. Install the backup timer and prove a restore into a scratch DB.
4. Redeploy the verified build to EC2 and re-run `/health` + a login smoke test.
5. Decide D-01…D-07 and add the frontend to nginx if web access is wanted.
