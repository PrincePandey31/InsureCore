. "$PSScriptRoot\common.ps1"
foreach ($cmd in 'git','node','npm.cmd','docker') { Get-Command $cmd | Out-Null }
Invoke-Checked node -e "if(Number(process.versions.node.split('.')[0])<22)process.exit(1)"
Invoke-Checked docker compose version
Invoke-Checked docker info --format '{{.OSType}}'
Test-AppPorts
if (!(Test-Path .env)) {
    $db = Invoke-Checked node -p "require('crypto').randomBytes(24).toString('hex')"
    $cache = Invoke-Checked node -p "require('crypto').randomBytes(24).toString('hex')"
    $template = Get-Content .env.example -Raw
    $template.Replace('DB_PLACEHOLDER',$db).Replace('CACHE_PLACEHOLDER',$cache) | Set-Content .env -Encoding ascii
}
if (!(Test-Path '.venv\Scripts\python.exe')) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        $versions = (& py -0p) -join " "
        if ($versions -match "3[.]12") { Invoke-Checked py -3.12 -m venv .venv }
        else { Invoke-Checked py -3 -m venv .venv }
    } else { Invoke-Checked python -m venv .venv }
}
Enable-LocalPython
Invoke-Checked python -c "import sys; assert (3,11)<=sys.version_info[:2]<=(3,14),'Use Python 3.11-3.14'"
Start-Dependencies
Invoke-Checked python -m pip install --retries 5 --timeout 90 --cache-dir .local\pip-cache -r requirements.txt
Invoke-Checked npm.cmd ci --no-fund --no-audit
foreach ($task in 'db:generate','db:deploy','db:seed','demo','demo:analytics','typecheck','test','test:db','db:runtime','test:privileges','build:api') {
    Invoke-Checked npm.cmd run $task
}
if (!(Test-Path .git)) { Invoke-Checked git init -b main }
Write-Host 'Phase 7 setup passed. Run scripts\start-phase7.ps1 next.' -ForegroundColor Green
