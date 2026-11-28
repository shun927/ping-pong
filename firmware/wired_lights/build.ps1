# Build only; no upload or global dependency upgrade.
$ErrorActionPreference = 'Stop'
$priorOffline = $env:PLATFORMIO_OFFLINE
try {
  $env:PLATFORMIO_OFFLINE = '1'
  & pio run --project-dir $PSScriptRoot
  if ($LASTEXITCODE -ne 0) { throw "Lighting firmware build failed ($LASTEXITCODE)." }
} finally {
  $env:PLATFORMIO_OFFLINE = $priorOffline
}
