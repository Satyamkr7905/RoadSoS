# Builds ROADSOS1 — web-only submission package (under 50 MB zipped).
# Excludes: mobile/, node_modules/, .venv/, secrets, caches.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$out = Join-Path $root "ROADSOS1"
$zip = Join-Path $root "ROADSOS1.zip"

if (Test-Path $out) { Remove-Item $out -Recurse -Force }
if (Test-Path $zip) { Remove-Item $zip -Force }
New-Item -ItemType Directory -Path $out | Out-Null

function Copy-Tree {
    param([string]$Source, [string]$Dest)
    New-Item -ItemType Directory -Path $Dest -Force | Out-Null
    robocopy $Source $Dest /E /NFL /NDL /NJH /NJS /NC /NS /NP `
        /XD node_modules .venv __pycache__ .git dist .vite `
        /XF .env *.pyc *.pyo .DS_Store thumbs.db `
        | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE) for $Source" }
}

# Backend (source only)
Copy-Tree (Join-Path $root "backend\app") (Join-Path $out "backend\app")
Copy-Item (Join-Path $root "backend\requirements.txt") (Join-Path $out "backend\")
Copy-Item (Join-Path $root "backend\requirements-ai.txt") (Join-Path $out "backend\")
Copy-Item (Join-Path $root "backend\.env.example") (Join-Path $out "backend\")
if (Test-Path (Join-Path $root "backend\yolov8n.pt")) {
    Copy-Item (Join-Path $root "backend\yolov8n.pt") (Join-Path $out "backend\")
}

# Fresh empty incident store for submission (no local test data)
Set-Content -Path (Join-Path $out "backend\app\data\incidents.json") -Value "[]" -Encoding UTF8

# Frontend (source only — run npm install after unzip)
Copy-Tree (Join-Path $root "frontend") (Join-Path $out "frontend")

# Docs + launcher
Copy-Item (Join-Path $root "README.md") $out
Copy-Item (Join-Path $root "start.ps1") $out
if (Test-Path (Join-Path $root "docs")) {
    Copy-Tree (Join-Path $root "docs") (Join-Path $out "docs")
}

# Submission notes
@'
# ROADSOS1 — Submission package (web only)

This folder contains **source code only** — no `node_modules`, no Python `.venv`, no mobile app.

## What's included
- `backend/` — FastAPI API + AI services
- `frontend/` — React + Vite web dashboard
- `docs/` — architecture notes
- `README.md` — full project documentation

## What's excluded (to stay under 50 MB)
- `mobile/` — React Native app (not required for web demo)
- `frontend/node_modules/` — install with `npm install`
- `backend/.venv/` — create with `python -m venv .venv`
- `backend/.env` — copy `.env.example` → `.env` and add your API keys

## Quick start after unzip

### Backend
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Frontend (new terminal)
```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

Or run `.\start.ps1` from this folder (Windows) to launch both automatically.
'@ | Set-Content -Path (Join-Path $out "SUBMISSION.md") -Encoding UTF8

# Zip
Compress-Archive -Path $out -DestinationPath $zip -CompressionLevel Optimal -Force

$folderMb = [math]::Round((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 2)
$zipMb = [math]::Round((Get-Item $zip).Length / 1MB, 2)

Write-Host ""
Write-Host "Done!"
Write-Host "  Folder : $out  ($folderMb MB uncompressed)"
Write-Host "  Zip    : $zip  ($zipMb MB)"
if ($zipMb -gt 50) {
    Write-Warning "Zip exceeds 50 MB limit!"
    exit 1
}
