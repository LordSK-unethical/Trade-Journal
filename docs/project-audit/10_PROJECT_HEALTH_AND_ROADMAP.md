# 10 — Project Health & Roadmap

## Overall health

| Question | Answer | Evidence |
|---|---|---|
| Runnable? | Yes (Windows scripts; Linux backend live on EC2) | OBSERVED |
| Frontend buildable? | Yes | OBSERVED |
| Backend runnable? | Yes (tests + live service) | OBSERVED |
| Database configured? | Yes (SQLite dev, PostgreSQL prod) | VERIFIED/OBSERVED |
| Env vars documented? | Partially (`.env.example`, `backend/.env.example`) | VERIFIED |
| Setup instructions complete? | Windows yes (README); Linux minimal (`DEPLOYMENT.md`) | VERIFIED |
| Tests available? | Backend only (10 tests) | VERIFIED |
| Deployment reproducible? | Partially (manual, no IaC/CI) | VERIFIED |
| Architecture maintainable? | Yes, with caveats (modular monolith, clear boundaries) | INFERRED |
| Production blockers? | Yes (HTTPS, backups, secrets in project dir) | VERIFIED |
| Ready for real users? | Desktop use over HTTP: usable. Public web: **not** until TLS. | INFERRED |

## Prioritized issue register

| ID | Title | Severity | Category | Evidence | Impact | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| AUD-001 | No HTTPS on public backend | Critical | Deployment/Security | live nginx :80 only; `deployment/nginx` needs certs | credential/session interception; web cookie issues | domain + Let's Encrypt, 443, redirect, security-group only 443 | Verified |
| AUD-002 | Private key + `.env` inside project folder | High | Security | `Trade-Journal-Backend.pem`, `backend/.env` | server access/secrets leak on share/commit | move key to `~/.ssh`, ignore/exclude `.env` | Verified |
| AUD-003 | No backups installed on live instance | High | Operations | repo has backup units; deployment session didn't install them; live status UNKNOWN | data loss on volume failure | install timer, verify restore, off-instance storage | Inferred/Observed |
| AUD-004 | Naive `utcnow()` vs aware timestamps | Medium | Backend | `dashboard.py:20`, `analytics.py:18-20` | date-filter 500s/off-by-TZ in Postgres | use `datetime.now(timezone.utc)` consistently | Verified code / runtime inferred |
| AUD-005 | Commission not included in PnL/stats | Medium | Domain | no references in analytics | overstated performance | subtract commission (and add swap/fees) or hide the field | Verified |
| AUD-006 | Win rate includes break-even in denominator | Medium | Domain | `analytics.py:55` | understated win rate | wins / (wins + losses) or document | Verified |
| AUD-007 | Profit factor null when no losses | Low | Domain | `analytics.py:58-61` | all-win case shows "—" | return ∞ sentinel or cap | Verified |
| AUD-008 | Calendar bucketing UTC-based | Medium | Domain | `calendar.py:27-31` | trades land on wrong local day | bucket by user timezone | Verified code / impact inferred |
| AUD-009 | CLOSED trades without `closed_at` invisible in calendar | Low | Domain | `calendar.py:36` | silent omission | require closed_at on close or fallback to created_at | Verified |
| AUD-010 | Logic-performance messy implementation | Medium | Backend | `dashboard.py:126-158` | maintenance risk, possible inconsistency | rewrite via service layer | Verified |
| AUD-011 | Stub/dead code in analytics | Low | Backend | `analytics.py:73-82` | confusion | remove or implement R-multiple | Verified |
| AUD-012 | Bad `TradeTag` export | Low | Backend | `models/__init__.py:13` | `from app.models import *` breaks | remove the name | Verified |
| AUD-013 | Rate limiter per-worker/in-memory | Medium | Security | `auth.py:23-35`, 2 workers | brute-force window wider than intended | DB/Redis or nginx `limit_req` | Verified |
| AUD-014 | No audit trail usage | Medium | Security/Backend | `models/audit.py` unused | no forensics | write audit events | Verified |
| AUD-015 | TS strict mode off | Medium | Frontend | `tsconfig.app.json` | type-safety gaps | enable `strict` and fix | Verified |
| AUD-016 | No frontend tests | Medium | Testing | `package.json` | regressions unguarded | add vitest + a few component tests | Verified |
| AUD-017 | No error boundary / query error UI | Medium | Frontend | `App.tsx`, pages | blank screens on failure | add boundary + error states | Verified |
| AUD-018 | Fragile single-instance/backup/rate-limit architecture | Low | Scaling | design | single point of failure | document limits; scale later | Inferred |
| AUD-019 | Electron hardcodes public IP; no auto-update | Low | Deployment | `electron/main.cjs` | breaks if IP changes; stale clients | domain name + update channel | Verified |
| AUD-020 | Unused dependencies | Info | Frontend | `package.json` | bloat | prune | Verified |

## Technical debt

- Single initial migration while running `create_all()` at startup (drift risk).
- SQLite tests don't enforce FKs → cascade behaviour untested.
- No CI, no containers, no IaC; live config differs from repo config.
- Frontend: no strict TS, no tests, large bundle, mixed inline utility strings vs component library.

## Scalability concerns (theoretical unless noted)

- Dashboard/calendar endpoints load all closed trades into memory per request (no aggregation in SQL) → grows linearly with trade count. (VERIFIED pattern; impact INFERRED)
- In-memory login limiter incompatible with multi-worker/multi-instance. (VERIFIED)
- Uploads served through the Python process (FileResponse) rather than nginx. (VERIFIED)
- SQLite dev DB serializes writes; production uses PostgreSQL. (VERIFIED)
- No pagination on dashboard/calendar data; trades list paginates. (VERIFIED)

## Recommended implementation order

1. **AUD-001 HTTPS** (domain + cert + 443 + redirect).
2. **AUD-002 secrets hygiene** (move key, rotate if exposed).
3. **AUD-003 backups** installed + restore drill + off-instance copy.
4. **AUD-004/006/008 domain correctness** + tests for each.
5. **AUD-013/014 security hardening** (rate limit, audit log).
6. **AUD-015/016/017 frontend quality** (strict, tests, error handling).
7. **AUD-005 commission/fees model**, then AUD-007/009/010/011/012 cleanup.
8. Frontend hosting on the server (serve `dist/` via nginx) if web access is wanted.
9. CI/CD + IaC when the workflow stabilizes.
