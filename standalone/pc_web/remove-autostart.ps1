$ErrorActionPreference = 'Stop'

$startupDirectory = [Environment]::GetFolderPath('Startup')
$startupFile = Join-Path $startupDirectory 'Ping.cmd'

if (Test-Path -LiteralPath $startupFile) {
  Remove-Item -LiteralPath $startupFile -Force
  Write-Output "ping-pong autostart removed: $startupFile"
} else {
  Write-Output 'ping-pong autostart was not installed.'
}
