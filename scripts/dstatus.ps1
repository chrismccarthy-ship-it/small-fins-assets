param([string]$Username)
sf data query --use-tooling-api --target-org $Username --query "SELECT Id, Status, CheckOnly, NumberComponentsDeployed, NumberComponentErrors, NumberTestsCompleted, NumberTestErrors, CompletedDate FROM DeployRequest ORDER BY CreatedDate DESC LIMIT 2" 2>$null
