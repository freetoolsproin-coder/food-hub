@echo off
cd /d "%~dp0mobile"
echo Building the Android app. You need a free account at https://expo.dev
echo The first time it asks two questions: answer Y to both.
echo.
call npm install
if errorlevel 1 (echo.& echo INSTALL FAILED - see the message above.& pause & exit /b 1)
call npx eas-cli@latest login
call npm run build:apk
if errorlevel 1 (echo.& echo BUILD FAILED. Copy the message above and send it to Claude.) else (echo.& echo DONE. Open the link above on an Android phone to install the app.)
pause
