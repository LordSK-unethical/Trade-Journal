#requires -Version 5.1
<#
.SYNOPSIS
  Start backend (uvicorn :8000) and frontend (Vite :5173) on Windows.

.DESCRIPTION
  Opens each server in its own PowerShell window and then opens
  http://localhost:5173 in the default browser. Close a server window
  to stop that server. Run scripts\setup-windows.ps1 once first.
#>
[CmdletBinding()]
param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$Root        = Split-Path -Parent $PSScriptRoot
$BackendDir  = Join-Path $Root 'backend'
$FrontendDir = Join-Path $Root 'frontend'
$VenvPython  = Join-Path $BackendDir '.venv\Scripts\python.exe'

if (-not (Test-Path -LiteralPath $VenvPython)) {
    throw "Backend venv not found ($VenvPython). Run setup-windows.bat first."
}
if (-not (Test-Path -LiteralPath (Join-Path $BackendDir '.env'))) {
    throw "backend\.env not found. Run setup-windows.bat first."
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $base = Join-Path $env:LOCALAPPDATA 'TradeJournal\node'
    $exe = Get-ChildItem -LiteralPath $base -Recurse -Filter 'node.exe' -ErrorAction SilentlyContinue |
           Sort-Object FullName -Descending | Select-Object -First 1
    if ($exe) { $env:PATH = "$($exe.DirectoryName);$env:PATH" }
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Node.js/npm not found. Run setup-windows.bat first (it installs a portable Node.js if needed).'
}
if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'node_modules\.bin\vite.cmd'))) {
    throw 'Frontend dependencies not installed for Windows. Run setup-windows.bat first.'
}

Write-Host 'Starting backend  http://127.0.0.1:8000  (uvicorn --reload)...'
Start-Process -FilePath $VenvPython `
    -ArgumentList '-m', 'uvicorn', 'app.main:app', '--reload', '--port', '8000' `
    -WorkingDirectory $BackendDir

Write-Host 'Starting frontend http://localhost:5173  (vite dev)...'
Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'dev' -WorkingDirectory $FrontendDir

if (-not $NoBrowser) {
    Start-Sleep -Seconds 3
    Start-Process 'http://localhost:5173'
}
Write-Host 'Both servers started in separate windows. Close those windows to stop them.'
