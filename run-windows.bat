@echo off
rem Start backend + frontend (after running setup-windows.bat once).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\run-windows.ps1" %*
pause
