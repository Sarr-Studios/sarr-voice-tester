@echo off
setlocal
cd /d "%~dp0"
title Sarr Voice Bridge

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install it from https://nodejs.org/ then run this file again.
  pause
  exit /b 1
)

if "%SARR_STT_BIN%"=="" set "SARR_STT_BIN=C:\SarrVoice\whisper\whisper-cli.exe"
if "%SARR_STT_MODEL%"=="" set "SARR_STT_MODEL=C:\SarrVoice\whisper\ggml-base.en.bin"

if not exist "%SARR_STT_BIN%" (
  echo WARNING: whisper.cpp not found at "%SARR_STT_BIN%".
  echo Voice input needs it. Text input and the phone app's Demo mode still work. See WINDOWS-SETUP.md.
)
if not exist "%SARR_STT_MODEL%" (
  echo WARNING: whisper model not found at "%SARR_STT_MODEL%".
)

if not exist node_modules (
  echo Installing bridge dependencies ^(first run only^)...
  call npm install --no-fund --no-audit
  if errorlevel 1 (
    echo npm install failed. Check the internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Starting Sarr Voice bridge on port 8790. Keep this window open while testing.
echo Press Ctrl+C to stop.
echo.
node sarr-bridge.mjs
pause
