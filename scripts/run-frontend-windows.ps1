#requires -Version 5.1
# Start only the frontend in this window: Vite dev on http://localhost:5173
$ErrorActionPreference = 'Stop'
$Root        = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $Root 'frontend'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $base = Join-Path $env:LOCALAPPDATA 'TradeJournal\node'
    $exe = Get-ChildItem -LiteralPath $base -Recurse -Filter 'node.exe' -ErrorAction SilentlyContinue |
           Sort-Object FullName -Descending | Select-Object -First 1
    if ($exe) { $env:PATH = "$($exe.DirectoryName);$env:PATH" }
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Node.js/npm not found. Run setup-windows.bat first.'
}
Set-Location -LiteralPath $FrontendDir
npm.cmd run dev
