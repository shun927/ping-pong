# Interactive runner. Uses only the IPs explicitly provided by the user.
[CmdletBinding()]
param(
  [string]$LeftIP,
  [string]$RightIP,
  [ValidateSet('scheduled', 'immediate')][string]$Mode = 'scheduled',
  [ValidateRange(0, 150)][int]$LeadMs = 50,
  [ValidateRange(1, 1000000)][int]$Count = 240,
  [string]$Label = 'desk-test',
  [switch]$AudioReference
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
if (-not $LeftIP) { $LeftIP = Read-Host 'Left XIAO IP (shown in its USB serial monitor)' }
if (-not $RightIP) { $RightIP = Read-Host 'Right XIAO IP (shown in its USB serial monitor)' }

$python = Join-Path $env:USERPROFILE '.platformio/penv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) {
  $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
  if (-not $pythonCommand) { throw 'Python 3.10 or newer was not found.' }
  $python = $pythonCommand.Source
}
& $python -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'
if ($LASTEXITCODE -ne 0) { throw 'Python could not start or is older than 3.10.' }

if ($AudioReference) {
  Write-Warning 'Lower headphone volume and check the Windows default output before starting. This is a diagnostic click, not artwork audio.'
  if ((Read-Host 'Type YES to enable the diagnostic sound') -cne 'YES') { throw 'Sound test cancelled.' }
}
$runName = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 6)
$destination = Join-Path $projectRoot "output/wireless/$runName"
$arguments = @((Join-Path $PSScriptRoot 'probe.py'), '--left', $LeftIP, '--right', $RightIP,
  '--mode', $Mode, '--lead-ms', "$LeadMs", '--count', "$Count", '--label', $Label, '--output', $destination)
if ($AudioReference) { $arguments += '--audio-reference' }
Write-Output "Results will be saved to: $destination"
& $python @arguments
if ($LASTEXITCODE -ne 0) { throw 'The test did not complete normally. Check the saved report if one was created.' }
