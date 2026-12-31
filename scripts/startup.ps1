<#
.SYNOPSIS
    Boots the full DeployLane stack in the correct order after a reboot/login.

.DESCRIPTION
    Chain:  Docker Desktop -> postgres + redis (docker compose) -> backend (8080) -> frontend (5173)
    The cloudflared tunnel runs as its own Windows service (auto-start) and simply forwards
    deploylane.online -> localhost:5173 and api.deploylane.online -> localhost:8080 once these are up.

    Designed to be launched by a Scheduled Task at user logon. It is idempotent: if something is
    already running it is left alone, so running it twice does no harm.

    A transcript of every boot is written to logs\startup-<date>.log for debugging.
#>

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$log = Join-Path $logDir ("startup-" + (Get-Date -Format 'yyyy-MM-dd') + ".log")

function Log($msg) {
    $line = "[{0}] {1}" -f (Get-Date -Format 'HH:mm:ss'), $msg
    Add-Content -Path $log -Value $line
    Write-Host $line
}

Log "=== DeployLane startup begin ==="

# ---------------------------------------------------------------------------
# 1. Docker Desktop
# ---------------------------------------------------------------------------
function Docker-Ready {
    docker info *> $null
    return ($LASTEXITCODE -eq 0)
}

if (Docker-Ready) {
    Log "Docker already running."
} else {
    Log "Starting Docker Desktop..."
    $dd = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    if (Test-Path $dd) { Start-Process $dd }
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 6
        if (Docker-Ready) { Log "Docker ready after ~$($i*6)s."; break }
    }
    if (-not (Docker-Ready)) { Log "WARN: Docker still not ready; continuing anyway." }
}

# ---------------------------------------------------------------------------
# 2. Datastores (postgres + redis)
# ---------------------------------------------------------------------------
Log "Bringing up datastores via docker compose..."
Push-Location $root
try {
    $composeOut = cmd /c "docker compose up -d postgres redis 2>&1"
    Log ("docker compose: " + (($composeOut | Out-String).Trim()))
    # Traefik apps-router: routes *.deploylane.online -> deployed app containers.
    # restart:unless-stopped already brings it back with Docker, this is a safety net.
    $traefikOut = cmd /c "docker compose -f infra/traefik/docker-compose.apps-router.yml up -d 2>&1"
    Log ("traefik apps-router: " + (($traefikOut | Out-String).Trim()))
} catch {
    Log "WARN: docker compose up failed: $($_.Exception.Message)"
} finally {
    Pop-Location
}

# Wait for postgres (5442) and redis (6389) to accept connections
function Port-Open($port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}
for ($i = 0; $i -lt 20; $i++) {
    if ((Port-Open 5442) -and (Port-Open 6389)) { Log "Datastores up (5442 + 6389)."; break }
    Start-Sleep -Seconds 3
}

# ---------------------------------------------------------------------------
# 3. Backend (8080)
# ---------------------------------------------------------------------------
if (Port-Open 8080) {
    Log "Backend already listening on 8080."
} else {
    Log "Starting backend..."
    $backendScript = Join-Path $PSScriptRoot 'run-backend-dev.ps1'
    Start-Process powershell -ArgumentList @(
        '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', "`"$backendScript`""
    ) -WorkingDirectory $root
}

# ---------------------------------------------------------------------------
# 4. Frontend (5173)
# ---------------------------------------------------------------------------
if (Port-Open 5173) {
    Log "Frontend already listening on 5173."
} else {
    Log "Starting frontend..."
    $frontendDir = Join-Path $root 'frontend'
    Start-Process powershell -ArgumentList @(
        '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', 'npm run dev'
    ) -WorkingDirectory $frontendDir
}

# ---------------------------------------------------------------------------
# 5. Wait for backend + frontend to answer, then report
# ---------------------------------------------------------------------------
Log "Waiting for backend (8080) to answer health check..."
for ($i = 0; $i -lt 40; $i++) {
    try {
        $r = Invoke-WebRequest -Uri 'http://localhost:8080/actuator/health' -TimeoutSec 5 -UseBasicParsing
        if ($r.StatusCode -eq 200) { Log "Backend healthy."; break }
    } catch { }
    Start-Sleep -Seconds 5
}
for ($i = 0; $i -lt 20; $i++) {
    if (Port-Open 5173) { Log "Frontend listening."; break }
    Start-Sleep -Seconds 3
}

# cloudflared tunnel service should already be running; nudge it if stopped.
$svc = Get-Service cloudflared -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -ne 'Running') {
    Log "cloudflared service was $($svc.Status); attempting start."
    Start-Service cloudflared -ErrorAction SilentlyContinue
}

Log "=== DeployLane startup complete ==="
