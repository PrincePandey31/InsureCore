param([switch]$Development)
. "$PSScriptRoot\common.ps1"
if ($Development) {
    Invoke-Checked npm.cmd run verify
    $env:INSURECORE_ALLOW_DEV_CSP='1'
} else {
    Invoke-Checked docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml ps
    Invoke-Checked npm.cmd run verify:containers
    Invoke-Checked npm.cmd run verify:container
    Remove-Item Env:INSURECORE_ALLOW_DEV_CSP -ErrorAction SilentlyContinue
}
foreach ($task in 'verify:security','verify:access','verify:lifecycle','verify:rating','verify:claims','verify:dashboard','verify:browser') {
    Invoke-Checked npm.cmd run $task
}
Write-Host 'Phase 7 live regression and browser verification passed.' -ForegroundColor Green
