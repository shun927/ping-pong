param(
    [string]$ScriptPath,
    [switch]$ReadOnly,
    [string]$ToolName = 'fusion_mcp_execute',
    [string]$ArgumentsJson
)
$ErrorActionPreference = 'Stop'
$fusionUri = 'http://127.0.0.1:27182/mcp'
$fusionHeaders = @{ Accept = 'application/json, text/event-stream' }
$fusionInit = @{ jsonrpc='2.0'; id=1; method='initialize'; params=@{
    protocolVersion='2024-11-05'; capabilities=@{}; clientInfo=@{name='Codex';version='1'}
} } | ConvertTo-Json -Depth 12
$fusionResponse=Invoke-WebRequest -Uri $fusionUri -Method Post -ContentType 'application/json' -Headers $fusionHeaders -Body $fusionInit
$fusionHeaders['MCP-Session-Id']=[string]$fusionResponse.Headers['MCP-Session-Id'][0]
Invoke-WebRequest -Uri $fusionUri -Method Post -ContentType 'application/json' -Headers $fusionHeaders -Body '{"jsonrpc":"2.0","method":"notifications/initialized"}' | Out-Null
if ($ScriptPath) {
    $fusionScript=Get-Content -LiteralPath $ScriptPath -Raw -Encoding utf8
    $fusionScript=[regex]::Replace($fusionScript,'[^\x00-\x7F]',{param($m) '\u'+([int][char]$m.Value).ToString('x4')})
    $fusionArgs=@{featureType='script';object=@{script=$fusionScript;readOnly=[bool]$ReadOnly}}
} else {
    $fusionArgs=$ArgumentsJson | ConvertFrom-Json -AsHashtable
}
$fusionBody=@{jsonrpc='2.0';id=2;method='tools/call';params=@{name=$ToolName;arguments=$fusionArgs}} | ConvertTo-Json -Depth 24
$fusionBody=[regex]::Replace($fusionBody,'[^\x00-\x7F]',{param($m) '\u'+([int][char]$m.Value).ToString('x4')})
(Invoke-WebRequest -Uri $fusionUri -Method Post -ContentType 'application/json' -Headers $fusionHeaders -Body $fusionBody -TimeoutSec 180).Content
