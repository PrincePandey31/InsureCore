. "$PSScriptRoot\common.ps1"
Enable-LocalPython
Start-Dependencies
foreach ($task in 'typecheck','test','test:db') { Invoke-Checked npm.cmd run $task }
