# Build only. Never flash hardware, change the AP, or update global Python packages.
[CmdletBinding()]
param(
  [ValidateSet('xiao_s3_probe', 'xiao_c6_probe', 'xiao_s3_ap_probe')]
  [string]$Board = 'xiao_s3_probe'
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$firmwareRoot = Join-Path $projectRoot 'firmware/wireless_probe'
$pioCommand = Get-Command pio -ErrorAction SilentlyContinue
if (-not $pioCommand) {
  throw 'PlatformIO was not found. Install/configure it before building.'
}
$pioPython = Join-Path (Split-Path $pioCommand.Source -Parent) 'python.exe'
if (-not (Test-Path -LiteralPath $pioPython)) {
  throw 'The Python executable for PlatformIO was not found beside pio.'
}

$priorPythonPath = $env:PYTHONPATH
$priorOffline = $env:PLATFORMIO_OFFLINE
try {
  # pioarduino otherwise attempts an automatic global dependency upgrade on each build.
  $env:PLATFORMIO_OFFLINE = '1'
  & $pioPython -c 'import platformio, requests, idna' *> $null
  if ($LASTEXITCODE -ne 0) {
    $versionsRoot = Join-Path $env:USERPROFILE '.pyenv/pyenv-win/versions'
    $fallback = $null
    if (Test-Path -LiteralPath $versionsRoot) {
      foreach ($version in (Get-ChildItem -LiteralPath $versionsRoot -Directory | Sort-Object Name -Descending)) {
        $packages = Join-Path $version.FullName 'Lib/site-packages'
        if (-not (Test-Path -LiteralPath (Join-Path $packages 'idna/__init__.py'))) { continue }
        $env:PYTHONPATH = (@($packages, $priorPythonPath) | Where-Object { $_ }) -join [IO.Path]::PathSeparator
        & $pioPython -c 'import platformio, requests, idna' *> $null
        if ($LASTEXITCODE -eq 0) { $fallback = $packages; break }
      }
    }
    if (-not $fallback) {
      throw 'Local PlatformIO Python dependencies are incomplete; no compatible local fallback was found. No packages were installed.'
    }
    Write-Output 'Using existing local Python libraries for this build only.'
  }

  if ($Board -eq 'xiao_s3_ap_probe' -and -not (Test-Path -LiteralPath (Join-Path $firmwareRoot 'include/ap_credentials.h'))) {
    throw 'Generate local AP credentials with configure-ap.ps1 first.'
  }
  if ($Board -ne 'xiao_s3_ap_probe' -and -not (Test-Path -LiteralPath (Join-Path $firmwareRoot 'include/wifi_credentials.h'))) {
    Write-Warning 'Wi-Fi is not configured. This build is for validation only; run configure-wifi.ps1 before preparing hardware.'
  }
  Write-Output "Building: $Board"
  & $pioCommand.Source run --project-dir $firmwareRoot --environment $Board
  if ($LASTEXITCODE -ne 0) { throw "Firmware build failed (exit $LASTEXITCODE)." }
  Write-Output 'Build complete. No microcontroller was flashed.'
} finally {
  $env:PYTHONPATH = $priorPythonPath
  $env:PLATFORMIO_OFFLINE = $priorOffline
}
