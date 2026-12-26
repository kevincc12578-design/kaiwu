@echo off
setlocal
set "GFLOW_CLI_UPDATE_CHECK=0"
set "bridge=%~dp0studio-server.mjs"
if not exist "%bridge%" set "bridge=%~dp0..\demos\swiss-overprint-studio\studio-server.mjs"
if not exist "%bridge%" (
  echo studio-server.mjs is missing. Please restore the studio folder.
  pause
  exit /b 1
)
node -v
if errorlevel 1 (
  echo Please install Node.js 24 and add it to PATH.
  pause
  exit /b 1
)
echo Starting Swiss Overprint Studio. Press Ctrl+C to stop.
node "%bridge%" --port 4388
if errorlevel 1 (
  pause
  exit /b 1
)
