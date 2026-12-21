# 09 — Final Reliability Report

> Overall reliability assessment, remaining risks, and recommended next steps
> (2026-12-19). Companion documents: `01`…`08` in this folder and `docs/project-audit/`.

## Summary

The application now fails **visibly and safely** instead of silently or catastrophically:
the backend returns structured errors (never tracebacks), logs them once with a request
id, keeps DB and filesystem consistent, and the frontend has a real error boundary,
normalized API errors, and distinct loading/error/empty states on every page. Ten
verified logical defects were fixed with regression tests; six ambiguous business
definitions were deliberately left unchanged and documented for the owner.

## Reliability scorecard

| Area | Before | After |
|---|---|---|
| Unhandled exception surface (backend) | any DB/file error → raw 500 | typed handlers + catch-all, no leakage |
| Error correlation | none | `X-Request-ID` end to end |
| Frontend crash containment | whole app blanks | page-level + app-level boundaries |
| Failed queries in UI | blank / infinite "Loading" | explicit error + retry |
| File/DB consistency on upload/delete | partial, silent | cleaned up + logged |
| Transaction rollback | commit/rollback present | verified unchanged, `pool_pre_ping` added |
| Date/timezone math | naive vs aware mix | one explicit UTC policy |
| Test coverage | 10 backend tests, 0 frontend | 52 backend + 24 frontend |

## Remaining risks

| Risk | Severity | Notes |
|---|---|---|
| No HTTPS on the public backend | Critical | Deployment issue (project audit AUD-001); out of scope to fix here |
| Secrets/private key in project folder | High | Project audit AUD-002 |
| Backups not installed on live host | High | Project audit AUD-003 |
| Per-worker in-memory rate limiter | Medium | Multi-worker deploy weakens it; DB/Redis or nginx `limit_req` recommended |
| No audit-trail writes | Medium | `audit_logs` unused |
| TS `strict` off, no E2E tests | Medium | Quality items |
| Mixed-currency chart aggregation | Medium | Awaiting D-04 |
| Lost updates on concurrent edits | Low | Single-owner app |
| Deployed EC2 backend runs the previous build | Info | Redeploy when ready (owner action; production was not touched) |

## Recommended next steps

1. Redeploy the backend to EC2 with this build, after a maintenance window (owner).
2. Resolve D-01 … D-07 (see `08_OWNER_DECISIONS_REQUIRED.md`).
3. Add HTTPS + rotate the exposed key/env secrets (project audit AUD-001/002).
4. Install and test the backup timer, including a restore drill.
5. Move the rate limiter out of process memory; write audit events.
6. Add Playwright E2E for login → create trade → screenshot paste → calendar.
7. Enable TypeScript `strict` and a coverage threshold in CI.

## Evidence log

- Backend: `python -m pytest -q` → 52 passed, 1 warning.
- Frontend: `npm test` → 24 passed (6 files); `npm run build` → pass; `npm run lint` → exit 0, warnings only.
- Production: not modified (no deploy, no migration, no service restart, no AWS changes).
