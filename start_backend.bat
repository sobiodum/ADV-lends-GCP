@echo off
REM Investment Insight Generator - Backend Startup Script
REM This script ensures the backend starts on the correct port (5174)

echo Starting Research Lens Playground backend...
echo.

REM Change to project root directory
cd /d "%~dp0"

REM Activate virtual environment if it exists
if exist "backend\venv\Scripts\activate.bat" (
    echo Activating virtual environment...
    call backend\venv\Scripts\activate.bat
)

REM Start backend using python module syntax (respects .env PORT setting)
echo Starting backend on port 5174...
echo.
python -m backend.main

pause
