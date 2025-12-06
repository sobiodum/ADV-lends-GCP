# Backend Startup Instructions

## ⚠️ IMPORTANT: Do NOT run from this directory!

The backend must be started from the **project root directory**, not from `backend/`.

## Quick Start (Windows)

From the project root:
```bash
.\start_backend.bat
```

## Manual Start

### Option 1: Python Module Mode (recommended)
```bash
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
backend\venv\Scripts\activate
python -m backend.main
```

### Option 2: Uvicorn Direct
```bash
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
backend\venv\Scripts\activate
uvicorn backend.main:app --reload --host 0.0.0.0 --port 5174
```

## Why?

The code uses imports like `from backend.config import settings`, which requires `backend` to be a package in the current directory. Running from `backend/` causes:

```
ModuleNotFoundError: No module named 'backend'
```

## Port Configuration

- Backend runs on port **5174** (configured in `.env`)
- Frontend runs on port **5173** (Vite default)
- Always specify `--port 5174` with uvicorn to avoid defaulting to 8000

## Troubleshooting

If the backend starts but frontend can't connect:
1. Check backend is on port 5174: `netstat -ano | findstr :5174`
2. Check frontend is calling correct port in `src/lib/api.ts` (should be `http://localhost:5174`)
3. Kill any processes on port 8000 that might be lingering
