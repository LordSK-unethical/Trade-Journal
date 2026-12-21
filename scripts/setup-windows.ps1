#requires -Version 5.1
<#
.SYNOPSIS
  One-time Windows setup for the Trade Journal app (development).

.DESCRIPTION
  * Creates/repairs the backend Python venv (backend\.venv) with the
    Windows Python launcher (py -3.13 preferred, then -3.12, -3, python),
    and installs backend\requirements.txt + requirements-dev.txt.
    A venv created on Linux/macOS (no Scripts\python.exe) is replaced.
  * Creates backend\.env from backend\.env.example (with a generated
    SECRET_KEY) if it does not already exist.
  * Ensures Node.js is available: system Node if present, else winget
    LTS install if winget exists, else the official portable LTS zip
    under %LOCALAPPDATA%\TradeJournal\node (no admin rights needed).
  * Runs npm install in frontend\ (replacing a non-Windows node_modules).

  Run via ..\setup-windows.bat (double-click) or:
    powershell -ExecutionPolicy Bypass -File .\scripts\setup-windows.ps1
#>
[CmdletBinding()]
param([switch]$SkipFrontend)

$ErrorActionPreference = 'Stop'
$Root        = Split-Path -Parent $PSScriptRoot
$BackendDir  = Join-Path $Root 'backend'
$FrontendDir = Join-Path $Root 'frontend'
$VenvDir     = Join-Path $BackendDir '.venv'
$VenvPython  = Join-Path $VenvDir 'Scripts\python.exe'

function Write-Step([string]$Message) { Write-Host "`n==> $Message" -ForegroundColor Cyan }

# ---------------------------------------------------------------- Python venv
Write-Step 'Backend: Python virtual environment (backend\.venv)'
if (-not (Test-Path -LiteralPath $VenvPython)) {
    if (Test-Path -LiteralPath $VenvDir) {
        Write-Host 'Existing backend\.venv is not a Windows venv (no Scripts\python.exe) - replacing it.'
        Remove-Item -LiteralPath $VenvDir -Recurse -Force
    }
    $pyCmd = $null; $pyPre = @()
    if (Get-Command py -ErrorAction SilentlyContinue) {
        foreach ($candidate in @('-3.13', '-3.12', '-3')) {
            & py $candidate --version *> $null
            if ($LASTEXITCODE -eq 0) { $pyCmd = 'py'; $pyPre = @($candidate); break }
        }
    }
    if (-not $pyCmd -and (Get-Command python -ErrorAction SilentlyContinue)) {
        $pyCmd = 'python'; $pyPre = @()
    }
    if (-not $pyCmd) {
        throw 'Python 3.11+ not found. Install from https://www.python.org/downloads/ (tick "Add python.exe to PATH") and re-run setup.'
    }
    Write-Host "Creating venv using: $pyCmd $($pyPre -join ' ')"
    & $pyCmd @pyPre -m venv $VenvDir
}
& $VenvPython --version
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $BackendDir 'requirements.txt') -r (Join-Path $BackendDir 'requirements-dev.txt')

# ---------------------------------------------------------------- Backend .env
Write-Step 'Backend: .env'
$EnvFile = Join-Path $BackendDir '.env'
if (-not (Test-Path -LiteralPath $EnvFile)) {
    $example = Join-Path $BackendDir '.env.example'
    Copy-Item -LiteralPath $example -Destination $EnvFile
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 32
    $rng.GetBytes($bytes)
    $secret = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
    $lines = (Get-Content -LiteralPath $EnvFile) -replace '^SECRET_KEY=.*', "SECRET_KEY=$secret"
    [System.IO.File]::WriteAllLines($EnvFile, [string[]]$lines, (New-Object System.Text.UTF8Encoding $false))
    Write-Host "Created backend\.env from .env.example with a generated SECRET_KEY."
} else {
    Write-Host 'backend\.env already exists - leaving it unchanged.'
}
# SQLite/uploads/backups folders the app expects for local development.
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'uploads'), (Join-Path $Root 'backups') | Out-Null

# ---------------------------------------------------------------- Node.js
function Add-PortableNodeToPath {
    $base = Join-Path $env:LOCALAPPDATA 'TradeJournal\node'
    if (Test-Path -LiteralPath $base) {
        $exe = Get-ChildItem -LiteralPath $base -Recurse -Filter 'node.exe' -ErrorAction SilentlyContinue |
               Sort-Object FullName -Descending | Select-Object -First 1
        if ($exe) {
            $env:PATH = "$($exe.DirectoryName);$env:PATH"
            return $exe.FullName
        }
    }
    return $null
}

Write-Step 'Frontend: Node.js'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    if (-not (Add-PortableNodeToPath)) {
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Write-Host 'Installing Node.js LTS via winget...'
            winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
            $env:PATH = [Environment]::GetEnvironmentVariable('PATH', 'Machine') + ';' +
                        [Environment]::GetEnvironmentVariable('PATH', 'User')
        }
    }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    if (-not (Add-PortableNodeToPath)) {
        Write-Host 'Downloading portable Node.js LTS (no admin rights needed)...'
        $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json'
        $version = ($index | Where-Object { $_.lts } | Select-Object -First 1).version
        $zip = Join-Path $env:TEMP "node-$version-win-x64.zip"
        $dest = Join-Path $env:LOCALAPPDATA 'TradeJournal\node'
        Invoke-WebRequest -Uri "https://nodejs.org/dist/$version/node-$version-win-x64.zip" -OutFile $zip
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
        Expand-Archive -LiteralPath $zip -DestinationPath $dest -Force
        Add-PortableNodeToPath | Out-Null
    }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js is still not available. Install Node.js LTS from https://nodejs.org/ and re-run setup.'
}
node --version
npm.cmd --version

# ---------------------------------------------------------------- Frontend deps
if (-not $SkipFrontend) {
    Write-Step 'Frontend: npm install'
    Push-Location $FrontendDir
    try {
        if ((Test-Path -LiteralPath '.\node_modules') -and -not (Test-Path -LiteralPath '.\node_modules\.bin\vite.cmd')) {
            Write-Host 'Existing node_modules has no Windows binaries (vite.cmd) - reinstalling.'
            Remove-Item -LiteralPath '.\node_modules' -Recurse -Force
        }
        npm.cmd install
    } finally {
        Pop-Location
    }
}

Write-Host "`nSetup complete." -ForegroundColor Green
Write-Host 'Start the app with:  .\run-windows.bat'
Write-Host '  Backend : http://127.0.0.1:8000  (uvicorn, reload)'
Write-Host '  Frontend: http://localhost:5173  (Vite dev server, proxies /api to :8000)'
Write-Host 'First account (if none exists):  cd backend; .\.venv\Scripts\python.exe -m app.cli create-user'
