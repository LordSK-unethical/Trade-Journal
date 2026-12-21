#requires -Version 5.1
# Start only the backend in this window: uvicorn on http://127.0.0.1:8000
$ErrorActionPreference = 'Stop'
$Root       = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root 'backend'
$VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $VenvPython)) {
    throw "Backend venv not found ($VenvPython). Run setup-windows.bat first."
}
Set-Location -LiteralPath $BackendDir
& $VenvPython -m uvicorn app.main:app --reload --port 8000
