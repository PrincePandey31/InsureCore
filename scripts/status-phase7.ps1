. "$PSScriptRoot\common.ps1"
Invoke-Checked docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml ps
Invoke-Checked npm.cmd run verify:container
