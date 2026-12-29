@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动《佛经》拼音阅读器本地预览...
start http://localhost:5179
call npm run dev
