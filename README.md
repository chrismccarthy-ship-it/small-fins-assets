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

All five target Case, Contact, Account, Voice Call and Messaging Session record pages. The member is resolved from the page record:

- **Case**: its Contact. **Contact**: itself. **Person Account**: its person Contact. A business Account shows its accounts but no member card.
- **Voice Call**: `Contact__c`, then `RelatedRecordId` (a Contact, Account or Case), then `Case__c`, then the messaging end user's Contact.
- **Messaging Session**: `EndUserContactId`, then `Contact__c`, `EndUserAccountId`, `CaseId`, then the `MessagingEndUser` Contact.

Only the lookup fields the org has are queried, so orgs without Service Cloud Voice or Messaging still deploy. When the call or session is linked to a Case, a dispute filed from it is attached to that Case.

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

In Lightning App Builder, open the record pages you demo from (Case, Contact, Account, Voice Call or Messaging Session) (use **Save As** if other demos share them) and add the five components. Useful properties:

- `finDemoTransactions`:
  - **Default transactions to show** = Card, Bank or All
  - **Maximum rows**: the most rows the card loads (5 to 200)
  - **Only these transaction types**: comma-separated, for example `Purchase, Refund` or `ACH Credit, Wire In`. Blank means all types; matching ignores case
  - **Hide filter controls**: hides the in-card pickers

  Unless hidden, the card shows **Source**, **Type** and **Show** pickers so the rep can narrow the list live. The Type list comes from the member's own data, or from the App Builder list when one is set. The type filter runs in the query before the row limit, so "10 rows of Wire In" means up to 10 wire transfers, not wire transfers among the latest 10.

- `finDemoOnboardingChecklist`: **Only items starting with** (for example `Application step:`), **Maximum items**
- `finDemoMember360`: **Member label** (Member, Client, Customer)
- `finDemoFinancialAccounts`: **Show data source column** (useful for SEs, usually off for customers)

## Demo walkthrough: Lauren Bailey

Lauren Bailey is the seeded demo member: 9 financial accounts, 28 card and 86 bank transactions, and a four-step onboarding checklist with the first step done. The story takes about five minutes.

> "Before I say hello I can see who Lauren is, what she holds and what she has been doing. She says a charge is wrong, I dispute it in two clicks without leaving the page, and I can see where her onboarding stands."

| #   | Do                                                       | What appears                                                                                                   | Say                                                                                                   |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Open Lauren's record and go to the Member tab            | Her Contact, Account, Case, live Voice Call or Messaging Session, wherever the components are placed           | "Lauren is calling in. Everything I need is already on screen."                                       |
| 2   | Point at Member 360                                      | Photo, contact details, credit score, tier and the rollup of her balances and accounts                         | "Before I say hello I know who she is and how valuable the relationship is."                          |
| 3   | Scroll to Financial accounts                             | All 9 accounts with current and available balances                                                             | "Checking, savings, cards and loans in one list. No swivel-chair to the core system."                 |
| 4   | Filter Transactions                                      | Switch Source to Bank, set Type to Wire In, then back to All. Rows are newest first                            | "She asks about a wire. Two clicks and I have it."                                                    |
| 5   | Lauren says a card charge is wrong: **Dispute a charge** | Pick the charge, choose a reason, add a line of detail, submit                                                 | "I never left her record. The dispute is filed and linked to this conversation."                      |
| 6   | Show the result                                          | Transaction mode: the charge reads Disputed in Transactions. Case mode: a new child Case appears under Related | "The back office sees it immediately, with the reason and my notes."                                  |
| 7   | Close on the Onboarding checklist                        | The ring shows 25%. Tick the next step and it moves to 50%                                                     | "She is a new member, so I can see where she is in onboarding and move her forward on the same call." |

On a Voice Call or Messaging Session, link the conversation to Lauren first (Contact, or a Case of hers) so the components can find her. Reset afterwards, as below, so the next run starts clean.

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
