. "$PSScriptRoot\common.ps1"
# Retain the existing PostgreSQL data volume and all local files.
Invoke-Checked docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml down
Write-Host 'Phase 7 stopped. Database volume and local credentials retained.' -ForegroundColor Green
