# Interactive local setup. Never print credentials or overwrite an existing file.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$destination = Join-Path $projectRoot 'firmware/wireless_probe/include/wifi_credentials.h'
if (Test-Path -LiteralPath $destination) {
  throw 'wifi_credentials.h already exists. Edit it locally to change settings; this script will not overwrite it.'
}

function ConvertToCppLiteral([string]$Value) {
  # Escape every UTF-8 byte; fixed 3-digit octal avoids adjacent-character ambiguity.
  $bytes = [Text.Encoding]::UTF8.GetBytes($Value)
  return '"' + (($bytes | ForEach-Object { '\' + [Convert]::ToString($_, 8).PadLeft(3, '0') }) -join '') + '"'
}

$networkName = Read-Host '2.4GHz Wi-Fi network name (SSID)'
$ssidLength = [Text.Encoding]::UTF8.GetByteCount($networkName)
if ($ssidLength -lt 1 -or $ssidLength -gt 32 -or $networkName.Contains([char]0)) {
  throw 'SSID must be 1..32 UTF-8 bytes with no NUL character.'
}
$password = Read-Host 'Wi-Fi password (hidden; leave empty only for an intentionally open test AP)' -AsSecureString
$passwordPointer = [IntPtr]::Zero
$plainPassword = $null
try {
  $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
  $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  $passwordLength = [Text.Encoding]::UTF8.GetByteCount($plainPassword)
  if ($passwordLength -ne 0 -and ($passwordLength -lt 8 -or $passwordLength -gt 63)) {
    throw 'This setup supports an 8..63-byte WPA passphrase, or an empty password for an open test AP.'
  }
  if ($plainPassword.Contains([char]0)) { throw 'NUL characters are not supported.' }
  $header = "#pragma once`n// LOCAL ONLY: contains Wi-Fi credentials. Never share this file or the firmware binary.`n" +
    '#define PROBE_WIFI_SSID ' + (ConvertToCppLiteral $networkName) + "`n" +
    '#define PROBE_WIFI_PASSWORD ' + (ConvertToCppLiteral $plainPassword) + "`n"
  $stream = [IO.File]::Open($destination, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
  try {
    $data = [Text.UTF8Encoding]::new($false).GetBytes($header)
    $stream.Write($data, 0, $data.Length)
  } finally { $stream.Dispose() }
  Write-Output 'Wi-Fi settings saved locally. Now run build.ps1. No AP settings or hardware were changed.'
} finally {
  if ($passwordPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer) }
  $plainPassword = $null
  $header = $null
  $password.Dispose()
}
