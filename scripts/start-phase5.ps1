. "$PSScriptRoot\common.ps1"
Test-AppPorts
Enable-LocalPython
Start-Dependencies
Invoke-Checked npm.cmd run dev
