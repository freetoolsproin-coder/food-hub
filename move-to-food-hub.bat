@echo off
cd /d "%~dp0"
echo Moving FoodHub to https://github.com/freetoolsproin-coder/food-hub.git
git remote set-url origin https://github.com/freetoolsproin-coder/food-hub.git
git add -A
git commit -m "Update FoodHub" 2>nul
git push -u origin main
if errorlevel 1 (echo.& echo PUSH FAILED - see the message above.) else (echo.& echo Done. Code is now on food-hub.)
pause
