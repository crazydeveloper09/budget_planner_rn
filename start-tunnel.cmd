@echo off
setlocal
cd /d "%~dp0" || exit /b 1

set "EXPO_GLOBAL_MODULES="
for /f "delims=" %%I in ('npm.cmd root -g') do set "EXPO_GLOBAL_MODULES=%%I"
if not defined EXPO_GLOBAL_MODULES exit /b 1

if defined NODE_PATH (
  set "NODE_PATH=%EXPO_GLOBAL_MODULES%;%NODE_PATH%"
) else (
  set "NODE_PATH=%EXPO_GLOBAL_MODULES%"
)

set "APP_VARIANT=development"
call "%~dp0node_modules\.bin\expo.cmd" start --dev-client --scheme budgetplanner-dev --tunnel=ngrok %*
exit /b %errorlevel%
