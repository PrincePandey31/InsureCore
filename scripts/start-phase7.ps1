param([switch]$Development)
. "$PSScriptRoot\common.ps1"
foreach ($file in '.env','.env.phase7','.local\signing.key','.local\demo.json') {
    if (!(Test-Path $file -PathType Leaf)) { throw "Missing $file. Run scripts\setup-phase7.ps1." }
}
if ($Development) {
    Test-AppPorts
    Enable-LocalPython
    Start-Dependencies
    $original=$env:DATABASE_URL
    try {
        $env:DATABASE_URL=Invoke-Checked node --env-file=.env --env-file=.env.phase7 -e "const u=new URL(process.env.DATABASE_URL);u.username='insure_runtime';u.password=process.env.RUNTIME_DB_PASSWORD;process.stdout.write(String(u))"
        Invoke-Checked npm.cmd run dev
    } finally { $env:DATABASE_URL=$original }
} else {
    Invoke-Checked npm.cmd run verify:topology
    Invoke-Checked docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml up -d --build --wait --wait-timeout 300
    Invoke-Checked docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml ps
    Invoke-Checked npm.cmd run verify:containers
    Write-Host 'Open http://127.0.0.1:3085. Only the web port is published.' -ForegroundColor Green
}
