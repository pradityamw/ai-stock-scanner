# dev.ps1 - Run Go Backend + Next.js Frontend simultaneously
# Usage: .\dev.ps1

$ErrorActionPreference = "Stop"

# Find Go
$goPath = $null
$candidates = @("C:\Program Files\Go\bin\go.exe", "C:\Users\$env:USERNAME\go\bin\go.exe", "go")
foreach ($c in $candidates) {
    try {
        & $c version 2>$null | Out-Null
        $goPath = $c
        break
    } catch {}
}

if (-not $goPath) {
    $cmd = Get-Command go -ErrorAction SilentlyContinue
    if ($cmd) {
        $goPath = $cmd.Source
    }
}

if (-not $goPath) {
    Write-Host "[ERROR] Go not found. Install Go from https://go.dev/dl/" -ForegroundColor Red
    exit 1
}

Write-Host "[START] AI Stock Scanner - Dev Mode" -ForegroundColor Cyan
Write-Host "   Go:      $goPath" -ForegroundColor Gray
Write-Host "   Backend: http://localhost:8080" -ForegroundColor Gray
Write-Host "   Frontend: http://localhost:3000" -ForegroundColor Gray
Write-Host ""

# Job 1: Go Backend
$backendJob = Start-Job -ScriptBlock {
    param($goExe, $projectRoot)
    Set-Location "$projectRoot\backend"
    & $goExe run main.go 2>&1
} -ArgumentList $goPath, $PSScriptRoot

# Job 2: Next.js Frontend
$frontendJob = Start-Job -ScriptBlock {
    param($projectRoot)
    Set-Location $projectRoot
    & npm run dev 2>&1
} -ArgumentList $PSScriptRoot

Write-Host "[SUCCESS] Both servers starting... Press Ctrl+C to stop." -ForegroundColor Green
Write-Host ""

# Stream output from both jobs
try {
    while ($true) {
        # Backend output
        $backendOutput = Receive-Job $backendJob
        if ($backendOutput) {
            $backendOutput | ForEach-Object { Write-Host "[GO]  $_" -ForegroundColor Blue }
        }

        # Frontend output
        $frontendOutput = Receive-Job $frontendJob
        if ($frontendOutput) {
            $frontendOutput | ForEach-Object { Write-Host "[NEXT] $_" -ForegroundColor Green }
        }

        # Check if jobs died
        if ($backendJob.State -eq "Failed") {
            Write-Host "[ERROR] Go backend crashed!" -ForegroundColor Red
            Receive-Job $backendJob -ErrorAction SilentlyContinue
        }
        if ($frontendJob.State -eq "Failed") {
            Write-Host "[ERROR] Next.js crashed!" -ForegroundColor Red
            Receive-Job $frontendJob -ErrorAction SilentlyContinue
        }

        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Host "Stopping servers..." -ForegroundColor Yellow
    Stop-Job $backendJob, $frontendJob -ErrorAction SilentlyContinue
    Remove-Job $backendJob, $frontendJob -ErrorAction SilentlyContinue
    Write-Host "[SUCCESS] Done." -ForegroundColor Green
}
