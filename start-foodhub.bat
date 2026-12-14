@echo off
cd /d "%~dp0"
start "FoodHub API" cmd /k "cd server && npm run dev"
start "FoodHub Web" cmd /k "cd web && npm run dev"
