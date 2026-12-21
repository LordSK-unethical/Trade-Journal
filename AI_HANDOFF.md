# AI Handoff

This project (Trade Journal) was audited and then hardened for reliability on 2026-12-19.
If you are an AI assistant picking up this project, start with the context document, then
dig into the audit and reliability files:

**Start here:** [`docs/project-audit/11_AI_HANDOFF_CONTEXT.md`](docs/project-audit/11_AI_HANDOFF_CONTEXT.md)

## Reliability work (2026-12-19)

A full exception-handling and logical-error pass was completed after the audit:
central backend error handling with request ids and structured logging, a frontend
error boundary with normalized API errors, timezone-aware date handling, file/DB
consistency on screenshot uploads/deletes, and regression suites (backend 52 tests,
frontend 24 tests via vitest). See
[`docs/reliability/09_FINAL_RELIABILITY_REPORT.md`](docs/reliability/09_FINAL_RELIABILITY_REPORT.md)
and the documents below.

| File | Contents |
|---|---|
| [01_ERROR_INVENTORY.md](docs/reliability/01_ERROR_INVENTORY.md) | Every exception-handling problem found and its status |
| [02_LOGICAL_BUG_REGISTER.md](docs/reliability/02_LOGICAL_BUG_REGISTER.md) | Verified bugs (LB-001…LB-010) with root cause and tests |
| [03_EXCEPTION_HANDLING_ARCHITECTURE.md](docs/reliability/03_EXCEPTION_HANDLING_ARCHITECTURE.md) | How backend/frontend errors are handled now |
| [04_FINANCIAL_LOGIC_VALIDATION.md](docs/reliability/04_FINANCIAL_LOGIC_VALIDATION.md) | Verified formulas, edge cases, open definitions |
| [05_DATA_INTEGRITY_REPORT.md](docs/reliability/05_DATA_INTEGRITY_REPORT.md) | Transactions, cascades, file/DB consistency |
| [06_TEST_COVERAGE_REPORT.md](docs/reliability/06_TEST_COVERAGE_REPORT.md) | New tests and executed results |
| [07_FIX_CHANGELOG.md](docs/reliability/07_FIX_CHANGELOG.md) | Every correction with files |
| [08_OWNER_DECISIONS_REQUIRED.md](docs/reliability/08_OWNER_DECISIONS_REQUIRED.md) | Business definitions awaiting the owner |
| [09_FINAL_RELIABILITY_REPORT.md](docs/reliability/09_FINAL_RELIABILITY_REPORT.md) | Scorecard, remaining risks, next steps |

## Audit documents

| File | Contents |
|---|---|
| [01_PROJECT_OVERVIEW.md](docs/project-audit/01_PROJECT_OVERVIEW.md) | Purpose, users, stack, structure, architecture, state |
| [02_FEATURE_INVENTORY.md](docs/project-audit/02_FEATURE_INVENTORY.md) | Every feature, where it lives, implementation status |
| [03_FRONTEND_ARCHITECTURE.md](docs/project-audit/03_FRONTEND_ARCHITECTURE.md) | React architecture, routes, components, theming, Electron |
| [04_BACKEND_API_REFERENCE.md](docs/project-audit/04_BACKEND_API_REFERENCE.md) | FastAPI architecture and every endpoint |
| [05_DATABASE_ARCHITECTURE.md](docs/project-audit/05_DATABASE_ARCHITECTURE.md) | Tables, fields, constraints, ER diagram, integrity risks |
| [06_TRADE_DOMAIN_LOGIC.md](docs/project-audit/06_TRADE_DOMAIN_LOGIC.md) | What is stored vs computed, metric formulas, calculation issues |
| [07_SECURITY_AUDIT.md](docs/project-audit/07_SECURITY_AUDIT.md) | Verified controls and findings by severity |
| [08_DEPLOYMENT_AND_INFRASTRUCTURE.md](docs/project-audit/08_DEPLOYMENT_AND_INFRASTRUCTURE.md) | EC2/nginx/systemd/PostgreSQL deployment, HTTPS status |
| [09_TESTING_AND_CODE_QUALITY.md](docs/project-audit/09_TESTING_AND_CODE_QUALITY.md) | Test inventory, executed results, quality findings |
| [10_PROJECT_HEALTH_AND_ROADMAP.md](docs/project-audit/10_PROJECT_HEALTH_AND_ROADMAP.md) | Health verdict, prioritized issue register, roadmap |

## Independent verification (2026-12-19)

The reliability work was re-verified by an independent pass, including the full test suite
against a disposable **PostgreSQL 18.1** cluster. Six new defects were found and fixed
(Electron malformed-URL crash, CORS header gaps on error responses, request-id injection,
per-proxy rate-limit bucketing, `PermissionError` → 500, `datetime-local` timezone
conversion); one finding needs an owner decision (NULL PnL counted as break-even).
Backend suite: **56 passed on SQLite and PostgreSQL**; frontend: **26 passed**.

See [`docs/verification/FINAL_VERIFICATION_SUMMARY.md`](docs/verification/FINAL_VERIFICATION_SUMMARY.md)
and the other files in [`docs/verification/`](docs/verification/) - notably
`PRODUCTION_READINESS_REPORT.md`: the app logic is production-ready, the deployment is
blocked on HTTPS.

## Production deployment (2026-12-19)

- **Deployed release**: the reliability build (exception handling, logical corrections,
  PostgreSQL compatibility, request-id handling, rate-limiter fix, timezone policy, trade
  validation, frontend error handling, Electron proxy fixes) - no formal version number; the
  source tree is the reference.
- **Target**: EC2 `i-0ded15d17cecd8d93`, `13.50.99.13`, Ubuntu 26.04, Python 3.14.4,
  `/opt/trade-journal`, systemd `trade-journal.service`, PostgreSQL 18, nginx (HTTP :80).
- **Electron installer**: `Trade Journal Setup 1.0.0.exe` (API URL `http://13.50.99.13`).
  Previous installer archived at `frontend\release\archive\Trade Journal Setup 1.0.0-pre-reliability.exe`.
- **Tests at deploy time**: backend 56 passed (SQLite; earlier also 56/56 on PostgreSQL 18.1),
  frontend 26 passed, build ✓, lint exit 0.
- **Production smoke checks**: `/health` 200 (uvicorn, nginx, external), 401 error envelope with
  request id, request-id passthrough, CORS preflight 200 for `http://13.50.99.13`, auth endpoint
  responds, uploads intact, PostgreSQL healthy, existing sessions preserved (2 before/after).
- **Database**: no migrations were needed (`alembic_version = 16469405e1d6` = head); production
  data untouched (users=1, trades=15 before and after).
- **Backups of this release**: `/opt/trade-journal-rollback/backend-pre-reliability.tar.gz` and
  `/opt/trade-journal-rollback/db-pre-reliability.dump` (verified by restoring into a scratch
  database: users=1, trades=15).
- **Rollback**: extract the rollback archive over `/opt/trade-journal/backend`, restore
  ownership (`tradejournal:tradejournal`), `systemctl restart trade-journal`, verify `/health`.
  Restore the DB dump only for a verified database-level problem.
- **Remaining limitations**: HTTP only (no TLS - owner accepted as deferred), backups not
  automated/off-instance, `.pem`/`.env` still in the project folder, frontend not hosted on the
  server (Electron + dev server only).

## UI refinement (2026-12-19)

- **Light-mode typography**: token-level overhaul - rich charcoal hierarchy
  (`--label #16191e` 17.6:1, `--label-2 #4a5260` 7.9:1, `--label-3 #5f6773` 5.6:1 on white),
  vivid AA-safe semantic colors (`--color-accent #0062d6`, `--color-profit #0c7a35`,
  `--color-loss #c81e1e`, `--color-warn #8a5300`), and a sweep of ~44 hardcoded color
  classes onto the tokens. Chart axes/tooltips are theme-aware; 33/33 contrast checks pass.
- **Electron window**: real rounded outer window on Windows - transparent frameless
  `BrowserWindow`, transparent `html`+`body`, and the painted/clipped surface moved to `#root`
  (12px radius, hairline inset border). This was required because on Windows the body's own
  background was not clipped to `border-radius` in the packaged app (opaque corner pixels);
  `#root` clipping yields transparent corner pixels. Square corners when maximized
  (`electron-max` class via new `win:state` IPC). Verified against the running app via CDP
  (corner-pixel alpha, maximize/restore, drag region, caption buttons). Dragging/resizing and
  corner appearance over a real wallpaper remain manual checks.
- Details: `docs/ui-refinement/01_LIGHT_MODE_TYPOGRAPHY.md`,
  `02_ELECTRON_WINDOW_DESIGN.md`, `03_VISUAL_REGRESSION_REPORT.md`.

## Ground rules for working on this project

- Preserve existing behaviour unless explicitly asked; no destructive DB operations.
- Never expose the contents of `backend/.env` or `Trade-Journal-Backend.pem` (real secrets/keys).
- Backend account management is CLI-only by design (`python -m app.cli ...`).
- Verify claims against source code; run `pytest` (backend) and `npm run build` + `npm run lint`
  (frontend) after changes.
