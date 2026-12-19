# One-time local setup on Windows using Docker Desktop. Synthetic data only, mock AI (no API key).
# Run from this folder in PowerShell:  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
$ErrorActionPreference = "Stop"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker Desktop is not installed. Install it from https://www.docker.com/products/docker-desktop/ and start it, then re-run." }
docker info *> $null; if ($LASTEXITCODE -ne 0) { throw "Docker Desktop is installed but not running. Start it and re-run." }
if (-not (Test-Path .env)) {
  $bytes = New-Object byte[] 48; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = [Convert]::ToBase64String($bytes)
  (Get-Content .env.example) -replace '^SESSION_SECRET=""', "SESSION_SECRET=""$secret""" | Set-Content .env -Encoding ascii
  Write-Host "Created .env with a random SESSION_SECRET (AI_PROVIDER=mock)."
}
docker compose up --build -d
Write-Host "Waiting for the app to start..."
for ($i = 0; $i -lt 60; $i++) { try { if ((Invoke-WebRequest -UseBasicParsing http://localhost:3000/api/health -TimeoutSec 3).StatusCode -eq 200) { break } } catch {} ; Start-Sleep 3 }
docker compose exec -T app npx prisma db seed
docker compose exec -T app npx tsx scripts/ingest-corpus.ts
Write-Host ""
Write-Host "Ready: http://localhost:3000   (login ciso@demo.bank / Demo!2026)"
Write-Host "Stop: docker compose stop    Start again: docker compose start"
