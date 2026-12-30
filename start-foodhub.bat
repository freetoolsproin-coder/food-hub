@echo off
cd /d "%~dp0"
net start MariaDB >nul 2>&1
if not exist "C:\Program Files\MariaDB 13.1\bin\mysqld.exe" goto startapp
for /f "tokens=1" %%P in ('powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1',3306); 'up' } catch { 'down' }; $c.Close()"') do if "%%P"=="down" (
  start "FoodHub MariaDB" cmd /k ""C:\Program Files\MariaDB 13.1\bin\mysqld.exe" --console --standalone --datadir="C:\Program Files\MariaDB 13.1\data""
  timeout /t 5 /nobreak >nul
)
:startapp
start "FoodHub API" cmd /k "cd server && npm run dev"
start "FoodHub Web" cmd /k "cd web && npm run dev"
