# Generate local-only credentials for the router-free lab. No network changes.
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$destination = Join-Path $projectRoot 'firmware/wireless_probe/include/ap_credentials.h'
if (Test-Path -LiteralPath $destination) { throw 'AP credentials already exist; refusing overwrite.' }
$randomBytes = New-Object byte[] 12
$generator = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $generator.GetBytes($randomBytes) } finally { $generator.Dispose() }
$key = ([BitConverter]::ToString($randomBytes)).Replace('-', '')
$ssid = 'Ping-Probe-' + $key.Substring(0, 6)
$header = "#pragma once`n// LOCAL SECRET: do not share this file or the firmware binary.`n" +
  '#define PROBE_AP_SSID "' + $ssid + "`"`n" + '#define PROBE_AP_PASSWORD "' + $key + "`"`n"
$stream = [IO.File]::Open($destination, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
try {
  $data = [Text.UTF8Encoding]::new($false).GetBytes($header)
  $stream.Write($data, 0, $data.Length)
} finally { $stream.Dispose() }
$key = $null; $header = $null; $data = $null
Write-Output 'Private AP credentials generated locally. No passwords displayed.'
