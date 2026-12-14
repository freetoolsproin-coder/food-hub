@echo off
cd /d "%~dp0"
echo Publishing FoodHub to GitHub (food-hub) and to the repo Vercel deploys (food)...
git add -A
git commit -m "Update FoodHub" 2>nul
git push origin main
if errorlevel 1 (echo.& echo PUSH TO food-hub FAILED - see above.& pause & exit /b 1)
rem The Vercel project food-pse1 builds from the "food" repo. This replaces its old code with this project.
git push --force https://github.com/freetoolsproin-coder/food.git main:main
if errorlevel 1 (echo.& echo PUSH TO food FAILED - see above.) else (echo.& echo Done. Vercel will now rebuild https://food-pse1.vercel.app in about a minute.)
pause
