@echo off
title Dyeing Plan HTTPS Tunnel (Cloudflare)
echo Dang khoi dong Cloudflare Quick Tunnel cho http://127.0.0.1:8787 ...
echo [LUU Y] Hay bat PROXY_ACCESS_TOKEN trong proxy\.env truoc khi chia se link HTTPS!
echo.
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo [INFO] Chua cai cloudflared. Cai nhanh bang lenh:
  echo   winget install --id Cloudflare.cloudflared
  pause
  exit /b 1
)
cloudflared tunnel --url http://127.0.0.1:8787
pause
