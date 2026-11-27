@echo off
cd /d "%~dp0"
where python >nul 2>nul || (echo Python not found. Install it from https://www.python.org & pause & exit /b)
echo Kuznya Svitiv: http://localhost:5173  (close this window to stop)
rem Open the browser 2 seconds later, when the server is already running
start "" cmd /c "timeout /t 2 >nul & start http://localhost:5173"
python -m http.server 5173
echo.
echo Server stopped (maybe port 5173 is busy?).
pause
