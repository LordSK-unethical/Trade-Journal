# Private Trade Journal Platform

A private, multi-account trade journal web application. React + FastAPI + PostgreSQL.

## Quick start (Windows)

Requires Python 3.11+ (the `py` launcher is used if present) and Node.js LTS.
Node is installed by the setup script if missing (winget if available, else a
portable copy under `%LOCALAPPDATA%\TradeJournal\node` — no admin rights needed).

```bat
setup-windows.bat   :: one-time: creates backend\.venv, backend\.env, installs deps
run-windows.bat     :: starts backend (:8000) and frontend (:5173) in separate windows
```

Then open http://localhost:5173. First account (if none exists):
```powershell
cd backend
.\.venv\Scripts\python.exe -m app.cli create-user
```

Manual equivalent:
```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
Copy-Item .env.example .env   # then set a real SECRET_KEY in .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
```powershell
cd frontend
npm.cmd install   # use npm.cmd, not npm — PowerShell blocks npm.ps1 by default
npm.cmd run dev
```

Notes for Windows:
- Do not name the project folder with a trailing space (e.g. `Trade Journal `):
  Windows path resolution strips it, which breaks venv/Python/Node tooling.
- A `.venv` or `node_modules` created on Linux/macOS will not work on Windows;
  `setup-windows.bat` detects and recreates them.

## Quick start (development, Linux/macOS)

Backend:
```bash
cd backend
python -m venv .venv
pip install -r requirements.txt
cp .env.example .env  # adjust
alembic upgrade head
python -m app.cli create-user
uvicorn app.main:app --reload --port 8000
```

Frontend:
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Tests
```bash
cd backend
pip install -r requirements-dev.txt   # pytest; Windows: .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
pytest -q                             # Windows: .\.venv\Scripts\python.exe -m pytest -q
```

## Deployment
See DEPLOYMENT.md. PostgreSQL/Nginx/Systemd configs in deployment/.