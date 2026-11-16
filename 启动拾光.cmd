@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动拾光创作台，启动后请打开 http://127.0.0.1:4318
call npm start
pause
