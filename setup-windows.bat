@echo off
rem One-time Windows setup. Uses -ExecutionPolicy Bypass for this run only,
rem because PowerShell otherwise blocks scripts such as npm.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-windows.ps1" %*
pause
