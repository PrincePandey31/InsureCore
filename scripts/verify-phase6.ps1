. "$PSScriptRoot\common.ps1"
Invoke-Checked npm.cmd run verify
Invoke-Checked npm.cmd run verify:access
Invoke-Checked npm.cmd run verify:lifecycle
Invoke-Checked npm.cmd run verify:rating
Invoke-Checked npm.cmd run verify:claims
Invoke-Checked npm.cmd run verify:dashboard
Invoke-Checked npm.cmd run verify:browser
