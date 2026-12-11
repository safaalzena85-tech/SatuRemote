@echo off
title SatuRemote - Hub Remote TV & AC
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [X] Node.js tidak ditemukan.
  echo       Install Node.js 20+ dari https://nodejs.org lalu jalankan lagi.
  echo.
  pause
  exit /b 1
)

echo.
echo   ============================================
echo     SatuRemote - Menjalankan hub...
echo   ============================================
echo.
echo   Biarkan jendela ini tetap terbuka selama
echo   aplikasi dipakai dari HP.
echo.

node server.js %1

echo.
echo   Hub berhenti. Tekan tombol apa saja untuk menutup.
pause >nul
