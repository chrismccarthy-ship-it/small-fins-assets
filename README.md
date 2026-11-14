# Small FinServ demo assets

Five Lightning Web Components for a retail-banking service demo. A contact-center rep working a member's Case (or the member's Contact record) sees who the member is, what they hold and what they have been doing, disputes a card charge without leaving the page, and checks where the member's onboarding stands.

| Component                                        | What it shows                                                                                         | Writes                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `finDemoMember360`                               | Member card: photo, contact details, credit score, tier, rollups of balances and accounts             | none                                                                   |
| `finDemoTransactions`                            | Card, bank or all transactions in a datatable, filterable by source, type and row count               | inline edit of `Notes__c` on card transactions, where the field exists |
| `finDemoFinancialAccounts`                       | The member's financial accounts and balances                                                          | none                                                                   |
| `finDemoDisputeLauncher` + `finDemoDisputeModal` | "Dispute a charge" button that opens a modal: pick a transaction, reason, details                     | see Dispute modes below                                                |
| `finDemoOnboardingChecklist`                     | Progress ring plus tick-off list from `DocumentChecklistItem`, or from Tasks when the member has none | Task or checklist item Status                                          |
| `finDemoUtils`                                   | Shared JS helpers (no UI)                                                                             | -                                                                      |

All five target Case and Contact record pages. The member is resolved from the page record: Case to its Contact, Contact to itself, Person Account to its person Contact.

## Org requirements

The Apex adapts to the org at runtime (`FinDemoSchema` checks objects, fields, FLS and picklist values), so one source tree deploys to orgs with different data models. It uses whichever of these exist:

- Custom `Financial_Account__c` (Contact__c, Account_Type__c, Status__c, Current_Balance__c, Available_Balance__c, Last_4_Digits__c)
- `Bank_Transaction__c` and `Credit_Card_Transaction__c` (Amount__c, Transaction_Date__c, status and type fields)
- Core Financial Services Cloud objects (`FinancialAccount`, `FinancialAccountParty`, `FinancialAccountBalance`, `FinancialAccountTransaction`)
- Contact fields used by the member card when present: `Credit_Score__c`, `SDO_Cust360_ChurnRisk__c`, `SDO_Cust360_Contact_Picture_URL__c`, `Account.Tier__c`

Built and tested on API 68.0 in Salesforce demo (SDO) orgs.

### Dispute modes

- **Transaction mode**, when `Credit_Card_Transaction__c` has dispute fields: sets `Transaction_Status__c = Disputed`, `Dispute_Reason__c`, `Dispute_Filed_Date__c`, links `Related_Case__c` to the page Case and appends the details to `Notes__c`.
- **Case mode**, otherwise: creates a child Case with Subject `Card dispute: <merchant> <amount>`. The transaction is not changed.

## Deploy

Target orgs by full username, not alias.

```bash
sf project deploy start --source-dir force-app --target-org you@example.com.yourorg --dry-run
sf project deploy start --source-dir force-app --target-org you@example.com.yourorg
sf apex run test --target-org you@example.com.yourorg --class-names FinDemoControllersTest --code-coverage --result-format json --wait 15
```

Demo and trial orgs often skip Apex tests during deploy, so run them separately as above.

**If Case inserts fail in tests** with `Missing required input parameter: helperConfig`, the org's Case-create flows need an active `SDO_Service_Einstein_Agent_Helper__c` row. The test setup seeds one automatically when that object exists.

## Place on pages

In Lightning App Builder, open the Case and Contact record pages (use **Save As** if other demos share them) and add the five components. Useful properties:

- `finDemoTransactions`:
  - **Default transactions to show** = Card, Bank or All
  - **Maximum rows**: the most rows the card loads (5 to 200)
  - **Only these transaction types**: comma-separated, for example `Purchase, Refund` or `ACH Credit, Wire In`. Blank means all types; matching ignores case
  - **Hide filter controls**: hides the in-card pickers

  Unless hidden, the card shows **Source**, **Type** and **Show** pickers so the rep can narrow the list live. The Type list comes from the member's own data, or from the App Builder list when one is set. The type filter runs in the query before the row limit, so "10 rows of Wire In" means up to 10 wire transfers, not wire transfers among the latest 10.

- `finDemoOnboardingChecklist`: **Only items starting with** (for example `Application step:`), **Maximum items**
- `finDemoMember360`: **Member label** (Member, Client, Customer)
- `finDemoFinancialAccounts`: **Show data source column** (useful for SEs, usually off for customers)

## Reset after a demo

`scripts/reset-disputes.ps1` undoes disputes and Notes edits. Take a baseline before the demo, then restore. The default is a dry run; add `-Apply` to write.

```powershell
.\scripts\reset-disputes.ps1 -Username you@example.com.yourorg -Snapshot   # once, while the org is clean
.\scripts\reset-disputes.ps1 -Username you@example.com.yourorg             # see what changed
.\scripts\reset-disputes.ps1 -Username you@example.com.yourorg -Apply      # restore
```

In transaction mode it restores every card transaction's status, dispute fields and Notes from the baseline (saved under `scripts/baseline/`, which git ignores). In case mode it deletes the Cases the dispute modal created. Checklist ticks are not reset: untick them in the UI.

## Local checks

```bash
npm install
npm run lint
npm run test:unit
```

Jest mocks for `lightning/refresh`, `lightning/modal` and `lightning-empty-state` live in `jest-mocks/`, since `sfdx-lwc-jest` ships no stubs for them.
