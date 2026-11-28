# Host simulation only. Does not access or flash USB devices.
$ErrorActionPreference = 'Stop'
$testOutput = Join-Path $PSScriptRoot '../../tmp/wired-lights-tests'
New-Item -ItemType Directory -Force -Path $testOutput | Out-Null
foreach ($testName in @('queue_test','protocol_test')) {
  $testSource = Join-Path $PSScriptRoot "test/$testName.cpp"
  $testBinary = Join-Path $testOutput "$testName.exe"
  & g++ -std=c++11 -Wall -Wextra -Werror -I (Join-Path $PSScriptRoot 'test/stubs') $testSource -o $testBinary
  if ($LASTEXITCODE -ne 0) {throw "Failed to compile $testName"}
  & $testBinary
  if ($LASTEXITCODE -ne 0) {throw "Failed: $testName"}
}
