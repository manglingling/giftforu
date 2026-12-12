@echo off
py -3 "%~dp0gifts_server.py" --serve-web --port 0 --open
if errorlevel 1 pause
