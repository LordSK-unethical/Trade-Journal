# Decisions

- SQLite for tests, PostgreSQL for production.
- Integer PKs instead of UUID.
- In-memory rate limiter (single instance).
- CSRF double-submit cookie.
- Magic-byte validation for uploads.
- Same-instance backups with documented limitation.