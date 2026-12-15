[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$version = "9.0.2"
$packageName = "ffmpeg-$version-essentials_build"
$archiveUrl = "https://www.gyan.dev/ffmpeg/builds/packages/$packageName.zip"
$checksumUrl = "$archiveUrl.sha256"
$expectedSha256 = "60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba"
$toolRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.tools\ffmpeg"))
$installRoot = Join-Path $toolRoot $packageName
$ffmpegPath = Join-Path $installRoot "bin\ffmpeg.exe"
$ffprobePath = Join-Path $installRoot "bin\ffprobe.exe"

$workspaceRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
if (-not $toolRoot.StartsWith($workspaceRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to install FFmpeg outside the project workspace."
}

if (-not (Test-Path -LiteralPath $ffmpegPath -PathType Leaf) -or -not (Test-Path -LiteralPath $ffprobePath -PathType Leaf)) {
  if (Test-Path -LiteralPath $installRoot) {
    throw "The local FFmpeg folder is incomplete. Review '$installRoot' and remove it manually before retrying."
  }

  New-Item -ItemType Directory -Path $toolRoot -Force | Out-Null
  $stageRoot = Join-Path $toolRoot (".install-" + [Guid]::NewGuid().ToString("N"))
  $archivePath = Join-Path $stageRoot "$packageName.zip"
  $extractRoot = Join-Path $stageRoot "extracted"
  New-Item -ItemType Directory -Path $extractRoot -Force | Out-Null

  try {
    Write-Host "Downloading the pinned FFmpeg $version Windows essentials archive (about 109 MB)."
    Invoke-WebRequest -Uri $archiveUrl -OutFile $archivePath -TimeoutSec 180
    $actualSha256 = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualSha256 -ne $expectedSha256) {
      throw "FFmpeg archive checksum did not match the pinned upstream SHA-256. No files were installed."
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
    try {
      $extractPrefix = $extractRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
      foreach ($entry in $zip.Entries) {
        $portableName = $entry.FullName.Replace("\", "/")
        if ($portableName.StartsWith("/") -or $portableName -match "^[A-Za-z]:" -or $portableName.Split("/") -contains "..") {
          throw "The verified FFmpeg archive contains an unsafe entry path."
        }
        $candidate = [System.IO.Path]::GetFullPath((Join-Path $extractRoot $entry.FullName))
        if (-not $candidate.StartsWith($extractPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
          throw "The verified FFmpeg archive contains an entry outside the installation folder."
        }
      }
    } finally {
      $zip.Dispose()
    }

    Expand-Archive -LiteralPath $archivePath -DestinationPath $extractRoot
    $binary = Get-ChildItem -LiteralPath $extractRoot -Filter "ffmpeg.exe" -File -Recurse | Select-Object -First 1
    if (-not $binary) { throw "The FFmpeg archive did not contain ffmpeg.exe." }
    $packageRoot = $binary.Directory.Parent.FullName
    if (-not (Test-Path -LiteralPath (Join-Path $binary.Directory.FullName "ffprobe.exe") -PathType Leaf)) {
      throw "The FFmpeg archive did not contain ffprobe.exe beside ffmpeg.exe."
    }
    Move-Item -LiteralPath $packageRoot -Destination $installRoot
  } finally {
    if (Test-Path -LiteralPath $stageRoot) {
      Remove-Item -LiteralPath $stageRoot -Recurse -Force
    }
  }
}

$versionOutput = (& $ffmpegPath -hide_banner -version 2>&1 | Out-String)
if ($LASTEXITCODE -ne 0 -or $versionOutput -notmatch "ffmpeg version") { throw "The installed FFmpeg executable failed its version check." }
$probeOutput = (& $ffprobePath -hide_banner -version 2>&1 | Out-String)
if ($LASTEXITCODE -ne 0 -or $probeOutput -notmatch "ffprobe version") { throw "The installed ffprobe executable failed its version check." }
$encoderOutput = (& $ffmpegPath -hide_banner -encoders 2>&1 | Out-String)
if ($LASTEXITCODE -ne 0 -or $encoderOutput -notmatch "libx264") { throw "This FFmpeg build does not report the H.264 encoder required by the current renderer." }
$filterOutput = (& $ffmpegPath -hide_banner -filters 2>&1 | Out-String)
if ($LASTEXITCODE -ne 0 -or $filterOutput -notmatch "drawtext") { throw "This FFmpeg build does not report the drawtext filter required by the current renderer." }

$env:FFMPEG_PATH = $ffmpegPath
$env:FFPROBE_PATH = $ffprobePath
Write-Host "Verified: $($versionOutput.Split([Environment]::NewLine)[0].Trim())"
Write-Host "Verified: ffprobe is available; libx264 and drawtext are present."
Write-Host "Current PowerShell process only: FFMPEG_PATH and FFPROBE_PATH are set. Run the app and worker from this same shell."
Write-Host "The downloaded binary remains under .tools/ffmpeg and is excluded from source control. Check FFmpeg's license/build configuration before redistributing any binary."
