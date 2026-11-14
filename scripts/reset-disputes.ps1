<#
.SYNOPSIS
  Undo what the finDemoDisputeLauncher / finDemoTransactions components changed during a demo or test run.

.DESCRIPTION
  Transaction mode orgs (Credit_Card_Transaction__c has dispute fields):
    A dispute sets Transaction_Status__c, Dispute_Reason__c, Dispute_Filed_Date__c and Related_Case__c,
    and appends to Notes__c. Inline edit also changes Notes__c. Those values cannot be guessed back, so
    this script restores them from a baseline snapshot you take BEFORE the demo (-Snapshot).
  Case mode orgs (no dispute fields):
    A dispute creates a Case whose Subject starts "Card dispute:" and whose Description starts "Reason: ".
    Those Cases are deleted.
  Both checks run in every org; whichever does not apply finds nothing.

  Default is a dry run: it only prints what it would change. Add -Apply to write.
  Always target by full username (aliases can point at the wrong org).

.EXAMPLE
  .\scripts\reset-disputes.ps1 -Username you@example.com.yourorg -Snapshot
  .\scripts\reset-disputes.ps1 -Username you@example.com.yourorg
  .\scripts\reset-disputes.ps1 -Username you@example.com.yourorg -Apply
#>
param(
    [Parameter(Mandatory = $true)][string]$Username,
    [switch]$Snapshot,
    [switch]$Force,
    [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$env:SF_SKIP_NEW_VERSION_CHECK = 'true'
$Object = 'Credit_Card_Transaction__c'
$RestorableFields = @('Transaction_Status__c', 'Dispute_Reason__c', 'Dispute_Filed_Date__c', 'Related_Case__c', 'Notes__c')
$BaselineDir = Join-Path $PSScriptRoot 'baseline'

function Invoke-SfJson {
    param([string[]]$SfArgs)
    # Windows PowerShell 5.1 turns any native stderr line (e.g. the CLI update warning) into a
    # terminating error under 'Stop', so relax it for the call and read only the JSON on stdout.
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $raw = & sf @SfArgs --json 2>$null | Out-String } finally { $ErrorActionPreference = $prev }
    $start = $raw.IndexOf('{')
    if ($start -lt 0) { throw "sf $($SfArgs -join ' ') returned no JSON" }
    $o = $raw.Substring($start) | ConvertFrom-Json
    if ($o.status -ne 0) { throw "sf $($SfArgs[0..2] -join ' ') failed: $($o.message)" }
    return $o.result
}

function Get-Records {
    param([string]$Soql)
    return @((Invoke-SfJson @('data', 'query', '--target-org', $Username, '--query', $Soql)).records)
}

function Normalize { param($v) if ($null -eq $v) { return '' } return ([string]$v).Replace("`r`n", "`n") }

function Csv { param([string]$v) return '"' + $v.Replace('"', '""') + '"' }

# --- Org check -------------------------------------------------------------
$org = Invoke-SfJson @('org', 'display', '--target-org', $Username)
Write-Host "Org: $($org.username)  ($($org.id))" -ForegroundColor Cyan
$mode = if ($Apply) { 'APPLY' } elseif ($Snapshot) { 'SNAPSHOT' } else { 'DRY RUN (add -Apply to write)' }
Write-Host "Mode: $mode`n"

# --- Which restorable fields exist and are updateable here ------------------
$describe = Invoke-SfJson @('sobject', 'describe', '--target-org', $Username, '--sobject', $Object)
$fields = @($describe.fields | Where-Object { $RestorableFields -contains $_.name -and $_.updateable } | ForEach-Object { $_.name })
$transactionMode = $fields -contains 'Dispute_Reason__c'
Write-Host "Restorable fields on ${Object}: $($fields -join ', ')"
Write-Host ("Dispute mode in this org: " + $(if ($transactionMode) { 'transaction (restore from baseline)' } else { 'case (delete dispute Cases)' })) "`n"

$baselineFile = Join-Path $BaselineDir "$($org.id)-$Object.json"
$soql = "SELECT Id, $($fields -join ', ') FROM $Object"

# --- Snapshot ---------------------------------------------------------------
if ($Snapshot) {
    if ((Test-Path $baselineFile) -and -not $Force) {
        throw "Baseline already exists: $baselineFile`nTaking a new one now could capture demo changes. Reset first, or add -Force if the org is clean."
    }
    $rows = Get-Records $soql
    New-Item -ItemType Directory -Force -Path $BaselineDir | Out-Null
    $payload = [ordered]@{ username = $org.username; orgId = $org.id; object = $Object; fields = $fields; takenAt = (Get-Date).ToString('s'); records = @($rows | Select-Object -Property (@('Id') + $fields)) }
    [IO.File]::WriteAllText($baselineFile, ($payload | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding($false)))
    Write-Host "Saved baseline of $($rows.Count) $Object rows to $baselineFile" -ForegroundColor Green
    return
}

$problems = 0

# --- Part A: restore transactions from baseline -----------------------------
Write-Host "== $Object changes since baseline" -ForegroundColor Cyan
if (-not (Test-Path $baselineFile)) {
    if ($transactionMode) {
        Write-Host "No baseline for this org ($baselineFile). Run with -Snapshot before the next demo." -ForegroundColor Yellow
        $disputed = Get-Records "SELECT Id, Name, Transaction_Status__c FROM $Object WHERE Transaction_Status__c = 'Disputed'"
        Write-Host "Rows currently 'Disputed' (not changed): $($disputed.Count)"
        $disputed | ForEach-Object { Write-Host "  $($_.Id)  $($_.Name)" }
        $problems++
    } else {
        Write-Host "No baseline and no dispute fields here: nothing to restore."
    }
} else {
    $base = Get-Content -Raw -Encoding UTF8 $baselineFile | ConvertFrom-Json
    if ($base.orgId -ne $org.id) { throw "Baseline is for org $($base.orgId), not $($org.id)" }
    Write-Host "Baseline taken $($base.takenAt), $($base.records.Count) rows"
    $current = @{}
    foreach ($r in (Get-Records $soql)) { $current[$r.Id] = $r }
    $changes = @()
    foreach ($b in $base.records) {
        $now = $current[$b.Id]
        if ($null -eq $now) { Write-Host "  $($b.Id) no longer exists (deleted?), skipped" -ForegroundColor Yellow; continue }
        foreach ($f in $base.fields) {
            $was = Normalize $b.$f; $is = Normalize $now.$f
            if ($was -ne $is) { $changes += [pscustomobject]@{ Id = $b.Id; Field = $f; Now = $is; Restore = $was } }
        }
    }
    $newRows = @($current.Keys | Where-Object { -not ($base.records.Id -contains $_) })
    if ($newRows.Count) { Write-Host "  $($newRows.Count) rows created since the baseline (left alone): $($newRows -join ', ')" -ForegroundColor Yellow }

    if (-not $changes.Count) {
        Write-Host "  No changes. Transactions match the baseline." -ForegroundColor Green
    } else {
        foreach ($c in $changes) {
            $n = if ($c.Now.Length -gt 50) { $c.Now.Substring(0, 50) + '...' } else { $c.Now }
            $w = if ($c.Restore.Length -gt 50) { $c.Restore.Substring(0, 50) + '...' } else { $c.Restore }
            Write-Host ("  {0}  {1,-22} '{2}' -> '{3}'" -f $c.Id, $c.Field, $n, $w)
        }
        if ($Apply) {
            $changedFields = @($changes | Select-Object -ExpandProperty Field -Unique)
            $lines = @((@('Id') + $changedFields) -join ',')
            foreach ($id in ($changes | Select-Object -ExpandProperty Id -Unique)) {
                $b = $base.records | Where-Object { $_.Id -eq $id }
                $vals = @(Csv $id)
                foreach ($f in $changedFields) {
                    $v = Normalize $b.$f
                    if ($v -eq '') { $v = '#N/A' }   # Bulk API: #N/A clears the field
                    $vals += (Csv $v)
                }
                $lines += ($vals -join ',')
            }
            $csv = Join-Path ([IO.Path]::GetTempPath()) "reset-$($org.id)-$Object.csv"
            [IO.File]::WriteAllText($csv, (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))
            $res = Invoke-SfJson @('data', 'update', 'bulk', '--target-org', $Username, '--sobject', $Object, '--file', $csv, '--line-ending', 'LF', '--wait', '10')
            Remove-Item $csv -ErrorAction SilentlyContinue
            Write-Host "  Bulk update: processed $($res.processedRecords), failed $($res.failedRecords)"
            $left = 0
            foreach ($r in (Get-Records $soql)) {
                $b = $base.records | Where-Object { $_.Id -eq $r.Id }
                if ($b) { foreach ($f in $base.fields) { if ((Normalize $b.$f) -ne (Normalize $r.$f)) { $left++ } } }
            }
            if ($left) { Write-Host "  $left field values still differ from the baseline" -ForegroundColor Red; $problems++ }
            else { Write-Host "  Restored. Transactions match the baseline." -ForegroundColor Green }
        }
    }
}

# --- Part B: delete dispute Cases created by the component ------------------
Write-Host "`n== Cases created by the dispute modal" -ForegroundColor Cyan
$cases = @(Get-Records "SELECT Id, CaseNumber, Subject, Description, Parent.CaseNumber, CreatedDate FROM Case WHERE Subject LIKE 'Card dispute:%'" |
    Where-Object { (Normalize $_.Description).StartsWith('Reason: ') })
if (-not $cases.Count) {
    Write-Host "  None." -ForegroundColor Green
} else {
    foreach ($c in $cases) { Write-Host "  $($c.CaseNumber)  $($c.Subject)  (parent $($c.Parent.CaseNumber), created $($c.CreatedDate))" }
    if ($Apply) {
        foreach ($c in $cases) { Invoke-SfJson @('data', 'delete', 'record', '--target-org', $Username, '--sobject', 'Case', '--record-id', $c.Id) | Out-Null }
        Write-Host "  Deleted $($cases.Count) Case(s) (they stay in the Recycle Bin for 15 days)." -ForegroundColor Green
    }
}

if (-not $Apply -and -not $Snapshot) { Write-Host "`nDry run only. Re-run with -Apply to make these changes." -ForegroundColor Yellow }
if ($problems) { exit 1 }
