@echo off
cd /d "%~dp0"
echo Uploading FoodHub to GitHub. Vercel then rebuilds foodhotel-liard.vercel.app by itself.
git add -A
git commit -m "Update FoodHub"
git push origin main
if errorlevel 1 (echo.& echo UPLOAD FAILED. Copy the message above and send it to Claude.) else (echo.& echo UPLOAD DONE. Wait 1 minute, then open the site.)
pause
