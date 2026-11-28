$ErrorActionPreference = 'Stop'

$launcher = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'start-ping.ps1'))
$startupDirectory = [Environment]::GetFolderPath('Startup')
$startupFile = Join-Path $startupDirectory 'Ping.cmd'

if (-not (Test-Path -LiteralPath $launcher)) {
  throw "Launcher was not found: $launcher"
}

$command = "@echo off`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`"`r`n"
Set-Content -LiteralPath $startupFile -Value $command -Encoding Ascii

Write-Output "ping-pong autostart installed: $startupFile"
