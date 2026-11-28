param(
  [int]$Port = 4173,
  [switch]$NoBrowser,
  [string]$PythonPath
)

$ErrorActionPreference = 'Stop'
$webRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\web'))
$runtimeRoot = if ($env:PING_RUNTIME_DIR) {
  [System.IO.Path]::GetFullPath($env:PING_RUNTIME_DIR)
} else {
  Join-Path $env:LOCALAPPDATA 'Ping'
}
$stdoutLog = Join-Path $runtimeRoot 'web-server.log'
$stderrLog = Join-Path $runtimeRoot 'web-server-error.log'
$url = "http://127.0.0.1:$Port/"

if (-not (Test-Path -LiteralPath (Join-Path $webRoot 'index.html'))) {
  throw "Web application was not found: $webRoot"
}

New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null

$alreadyRunning = $false
try {
  $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 1
  if ($response.StatusCode -eq 200 -and $response.Content -notmatch 'id="phaseDisplay"') {
    throw 'PORT_IN_USE_BY_OTHER_APPLICATION'
  }
  $alreadyRunning = $response.StatusCode -eq 200
} catch {
  if ($_.Exception.Message -eq 'PORT_IN_USE_BY_OTHER_APPLICATION') { throw "Port $Port is used by another application. Choose another -Port." }
  $alreadyRunning = $false
}

if (-not $alreadyRunning) {
  $pythonExecutable = $null
  $pythonPrefix = @()
  $candidates = if ($PythonPath) { @($PythonPath) } else { @('py', 'python') }
  if (-not $PythonPath) {
    $candidates += @(Get-ChildItem -Path "$env:USERPROFILE\.pyenv\pyenv-win\versions\*\python.exe", "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName)
  }
  foreach ($candidate in $candidates) {
    $command = Get-Command $candidate -ErrorAction SilentlyContinue
    if (-not $command) { continue }
    $candidatePrefix = if ($candidate -eq 'py') { @('-3') } else { @() }
    try {
      $version = & $command.Source @candidatePrefix -c 'import sys; print(sys.version_info.major)' 2>$null
      if ($LASTEXITCODE -eq 0 -and $version -eq '3') {
        $pythonExecutable = $command.Source
        $pythonPrefix = $candidatePrefix
        break
      }
    } catch { }
  }
  if (-not $pythonExecutable) {
    throw 'Working Python 3 was not found. Specify -PythonPath with the full path to python.exe.'
  }
  # serve.py adds Cache-Control: no-cache so an updated app never runs with stale CSS/JS.
  $serverScript = Join-Path $PSScriptRoot 'serve.py'
  $pythonArgs = $pythonPrefix + @(('"' + $serverScript + '"'), "$Port", ('"' + $webRoot + '"'))

  Start-Process -FilePath $pythonExecutable -ArgumentList $pythonArgs -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog | Out-Null

  $deadline = (Get-Date).AddSeconds(10)
  do {
    Start-Sleep -Milliseconds 200
    try {
      $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 1
      $alreadyRunning = $response.StatusCode -eq 200 -and $response.Content -match 'id="phaseDisplay"'
    } catch {
      $alreadyRunning = $false
    }
  } until ($alreadyRunning -or (Get-Date) -ge $deadline)

  if (-not $alreadyRunning) {
    throw "ping-pong server did not start. Check $stderrLog"
  }
}

if (-not $NoBrowser) {
  Start-Process $url
}

Write-Output "ping-pong is ready: $url"
