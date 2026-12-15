$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path.TrimEnd("\")
$projectRootPattern = [regex]::Escape($projectRoot)
$port = 3000

Write-Host "Checking port $port for this project's existing Next.js server..."

try {
    $nodeProcesses = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction Stop)
} catch {
    Write-Error "Could not inspect running processes safely. Open PowerShell as the same Windows user that runs Node, then run npm.cmd run dev again. No process was stopped. Details: $($_.Exception.Message)"
    exit 1
}

$projectNextProcesses = @($nodeProcesses | Where-Object {
    $_.CommandLine -and
    $_.CommandLine -match $projectRootPattern -and
    $_.CommandLine -match '(?i)(next[\\/]dist[\\/]bin[\\/]next|next dev)'
})
$projectPids = @($projectNextProcesses | ForEach-Object { [int]$_.ProcessId })

# Port 3000 is dedicated to this app. Occasionally the listener outlives or
# loses its recognizable Next.js command line, so reclaim its process tree too.

try {
    $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
} catch {
    Write-Error "Could not safely identify the owner of port $port. No process was stopped. Details: $($_.Exception.Message)"
    exit 1
}

$listenerPids = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { [int]$_ })
$staleListenerPids = @($listenerPids | Where-Object { $_ -notin $projectPids })

foreach ($processId in @($projectPids + $staleListenerPids | Select-Object -Unique)) {
    if ($processId -in $staleListenerPids) {
        Write-Host "Reclaiming the dedicated app port $port from its stale listener ($processId)..."
    } else {
        Write-Host "Stopping this project's old Next.js process ($processId)..."
    }
    & taskkill.exe /PID $processId /T /F | Out-Null
}

if ($projectPids.Count -gt 0 -or $staleListenerPids.Count -gt 0) {
    Start-Sleep -Milliseconds 500
}

$remainingListeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
if ($remainingListeners.Count -gt 0) {
    $remainingPids = @($remainingListeners | Select-Object -ExpandProperty OwningProcess -Unique)
    Write-Error "Port $port is still held by process ID $($remainingPids -join ', '). Close that process and run npm.cmd run dev again."
    exit 1
}

$devLock = Join-Path $projectRoot ".next\dev\lock"
if (Test-Path -LiteralPath $devLock) {
    try {
        Remove-Item -LiteralPath $devLock -Force -ErrorAction Stop
        Write-Host "Removed the stale Next.js dev lock."
    } catch {
        Write-Error "Next.js still holds its dev lock. Close the other terminal running this project, then run npm.cmd run dev again. Details: $($_.Exception.Message)"
        exit 1
    }
}

$nextCli = Join-Path $projectRoot "node_modules\next\dist\bin\next"
if (-not (Test-Path -LiteralPath $nextCli)) {
    Write-Error "Next.js is not installed in this project. Run npm.cmd install, then npm.cmd run dev."
    exit 1
}

Write-Host "Starting the studio on http://localhost:$port. Keep this window open while using it."
& node $nextCli dev --port $port
exit $LASTEXITCODE
