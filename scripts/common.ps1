$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:npm_config_cache = Join-Path $PWD '.npm-cache'
function Invoke-Checked {
    $Program = $args[0]
    $remaining = $args[1..($args.Length - 1)]
    & $Program @remaining
    if ($LASTEXITCODE -ne 0) { throw "$Program $args failed (exit $LASTEXITCODE)." }
}
function Test-AppPorts {
    foreach ($port in 3085,5085,8181,8182) {
        if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
            throw "Port $port is occupied. No processes were stopped. Check whether InsureCore is already running."
        }
    }
}
function Enable-LocalPython {
    if (!(Test-Path '.venv\Scripts\python.exe')) { throw 'Run setup-phase1.ps1 first.' }
    $env:Path = (Join-Path $PWD '.venv\Scripts') + ';' + $env:Path
}
function Start-Dependencies {
    Invoke-Checked docker compose up -d --wait --wait-timeout 120 db redis
}
