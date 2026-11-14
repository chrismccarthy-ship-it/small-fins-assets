param([string]$Username, [string]$Path = 'force-app', [string]$Out)
Set-Location C:\Users\chris.mccarthy\lwc-demo-test
$r = sf project deploy start --dry-run --source-dir $Path --target-org $Username --test-level RunSpecifiedTests --tests FinDemoControllersTest --wait 30 --json 2>$null
$r | Out-File -Encoding utf8 $Out
