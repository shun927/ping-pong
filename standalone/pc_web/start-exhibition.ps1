param(
  [int]$Port = 4173,
  [string]$PythonPath,
  [switch]$NoWindow
)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'start-ping.ps1') -Port $Port -PythonPath $PythonPath -NoBrowser
if ($NoWindow) { return }
$candidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $browser) { throw 'Microsoft Edge or Google Chrome is required for the exhibition window.' }
# Same origin/profile as the normal browser keeps saved tuning and USB permissions.
# The page itself takes over from an older window (it stops and frees the lights), so a relaunch is safe.
# Keep timers and rendering at full speed even when the window is covered or minimized; these flags only
# apply when the browser is not already running, so close other Edge/Chrome windows before the show.
$browserArgs = @(
  "--app=http://127.0.0.1:$Port/?exhibition=1",
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows'
)
$name = [System.IO.Path]::GetFileNameWithoutExtension($browser)
if (Get-Process -Name $name -ErrorAction SilentlyContinue) {
  Write-Warning "$name is already running, so the anti-throttling flags may be ignored. For the show, close all $name windows and run this again."
}
Start-Process -FilePath $browser -ArgumentList $browserArgs
