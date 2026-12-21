# Architecture

Modular monolith. Frontend: React/TS/Vite/Tailwind. Backend: FastAPI async. Database: PostgreSQL via SQLAlchemy 2.x + Alembic. Auth: server-side sessions in PostgreSQL, Argon2id, HTTP-only cookies, CSRF. Files stored locally on filesystem under upload dir, served via authenticated endpoint. Backup subsystem independent via scripts/systemd.