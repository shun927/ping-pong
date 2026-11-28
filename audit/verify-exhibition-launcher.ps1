$ErrorActionPreference = 'Stop'
$env:PING_RUNTIME_DIR = Join-Path $PSScriptRoot '../tmp/launcher-verification'
$global:PingLauncherProbeContent = '<html><div id="phaseDisplay">ping-pong</div></html>'
function Invoke-WebRequest {
  param($Uri, [switch]$UseBasicParsing, $TimeoutSec)
  [pscustomobject]@{ StatusCode = 200; Content = $global:PingLauncherProbeContent }
}
& (Join-Path $PSScriptRoot '../standalone/pc_web/start-exhibition.ps1') -Port 4197 -NoWindow
$global:PingLauncherProbeContent = '<html>another application</html>'
$rejected = $false
try { & (Join-Path $PSScriptRoot '../standalone/pc_web/start-ping.ps1') -Port 4197 -NoBrowser }
catch {
  if ($_.Exception.Message -notlike '*used by another application*') { throw }
  $rejected = $true
}
if (-not $rejected) { throw 'Unrelated server was accepted.' }
Write-Output 'PASS: exhibition entry point reuses the app and rejects unrelated port content (mocked HTTP; no browser or server started).'
Remove-Variable PingLauncherProbeContent -Scope Global
