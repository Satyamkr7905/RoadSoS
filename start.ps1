# RoadSoS — one-shot dev launcher (Windows / PowerShell).
# Starts the FastAPI backend and the Vite frontend in two new windows.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

# --- Backend ---------------------------------------------------------------
Push-Location "$root\backend"
if (-not (Test-Path ".venv")) {
    Write-Host "Creating Python venv..."
    python -m venv .venv
    .\.venv\Scripts\pip install -q -r requirements.txt
}
Pop-Location

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd `"$root\backend`"; .\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000"
)

# --- Frontend --------------------------------------------------------------
Push-Location "$root\frontend"
if (-not (Test-Path "node_modules")) {
    Write-Host "Installing frontend deps..."
    npm install --silent
}
Pop-Location

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd `"$root\frontend`"; npm run dev"
)

Write-Host ""
Write-Host "RoadSoS is starting:"
Write-Host "   Backend  → http://localhost:8000/docs"
Write-Host "   Frontend → http://localhost:5173"
