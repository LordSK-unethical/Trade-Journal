# Security

- Argon2id password hashing.
- Server-side sessions, HTTP-only Secure SameSite cookies.
- CSRF double-submit cookie for state-changing requests.
- Login rate limiting per IP.
- Ownership enforced on every query (user_id filter).
- Screenshots validated by magic bytes, unpredictable filenames, authenticated retrieval.
- No public registration; accounts via CLI.
- Secrets via environment variables; never committed.