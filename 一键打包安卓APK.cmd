@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "JAVA_HOME=D:\Android\jdk-21"
set "ANDROID_HOME=D:\Android\Sdk"

echo [1/3] 正在编译前端资源...
call npm run build
if errorlevel 1 goto :error

echo [2/3] 正在同步到 Android 工程...
call npx cap sync android
if errorlevel 1 goto :error

echo [3/3] 正在打包 Android APK...
cd /d "%~dp0android"
call gradlew.bat assembleDebug --no-daemon
if errorlevel 1 goto :error

copy /y "%~dp0android\app\build\outputs\apk\debug\app-debug.apk" "%~dp0佛经-v1.0.0-拼音版.apk" >nul
echo.
echo 打包完成！APK 位置：%~dp0佛经-v1.0.0-拼音版.apk
pause
exit /b 0

:error
echo.
echo 打包过程中出现错误，请检查上方日志。
pause
exit /b 1
