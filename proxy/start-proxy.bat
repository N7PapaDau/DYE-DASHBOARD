@echo off
title Dyeing Plan Proxy Bridge (Port 8787)
cd /d "%~dp0"
if not exist ".env" (
  echo [ERROR] File .env chua ton tai trong thu muc proxy\
  echo Hay copy .env.example thanh .env va dien ERP_BASE_URL + ERP_API_KEY.
  pause
  exit /b 1
)
node server.js
pause
