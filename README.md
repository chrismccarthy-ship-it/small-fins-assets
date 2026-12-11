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

## Configurable Customer 360 (`finDemoMember360`)

`finDemoMember360` is a config-driven Customer 360. With no config it renders the header, Profile, Opportunities, Marketing campaigns, Web and portal engagement and a 24-month Trends chart. The RM Loan List section is off until you turn it on. Everything below is optional.

### Where config comes from

Lowest to highest priority, merged key by key (objects merge, arrays and scalars replace):

1. Built-in defaults (`DEFAULT_CONFIG` in `finDemoC360Config`).
2. **App Builder properties** (next section). Untouched properties equal the defaults, so they change nothing.
3. A `Customer360_Config__mdt` record, chosen with the **Config name** property (its DeveloperName). Use this for long configs and to reuse one config across pages.
4. The **Config JSON (overrides)** property. Use this for quick per-page tweaks.

Because JSON layers sit above the properties, a section set in JSON ignores the matching App Builder control. Leave JSON blank if you want the controls to win.

`false` on any section or field is shorthand for `{ "show": false }`. Invalid JSON shows a small warning in the card and falls back to the lower layer.

### App Builder properties

Select the component in Lightning App Builder and use the properties pane. Defaults keep the original behavior.

| Control                | Properties                                                                                                              | Default                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Show a section         | `showProfile`, `showLoans`, `showOpportunities`, `showCampaigns`, `showEngagement`, `showTrend` (checkboxes)         | all on except Loans      |
| Rename a section       | `profileTitle`, `loansTitle`, `opportunitiesTitle`, `campaignsTitle`, `engagementTitle`, `trendTitle`               | the current names        |
| Section color          | `profileColor` ... `trendColor` (text). Each section has its own default color.                                           | blank = that section's default |
| Section text color     | `profileTextColor` ... `trendTextColor` (text): title, labels and values in that section                                  | blank = theme text color |
| Cases and Applications | `showCases`, `showApplications`, `casesTitle`, `casesColor`, `casesLimit`, `casesOpenOnly`, `casesFields`, `casesLinks` and the same for `applications*`. Cases are the member's account or contact cases, newest open first. Applications are standard `ApplicationForm` records for the account or submitted by the contact; two illustrative mortgage applications (no record links) appear when there are none and `data.sampleWhenEmpty` is on. | shown |
| Width                  | `profileWidth` ... `trendWidth`: Default, Full or Half. Half sections share a row 50/50 (Cases with Applications, Opportunities with Campaigns by default) and stack to one column in a narrow region. | Default |
| Open state             | `profileOpen`, `loansOpen`, `opportunitiesOpen`, `campaignsOpen`, `engagementOpen`, `trendOpen`: Default, Expanded, Collapsed or Always open. Expanded and Collapsed keep the toggle. | Default |
| Fields to show         | `profileFields`, `opportunitiesFields`, `campaignsFields`, `engagementFields`: comma separated field names or labels, in the order to display. `name=New label` renames. Unlisted fields are hidden. | blank = default fields |
| Record links           | `opportunitiesLinks`: Opportunity, Account, Owner (any mix, or `none`). `campaignsLinks`: Campaign or `none`. A value with no record Id stays plain text. | blank = name links |
| Section height         | `profileHeightPx` ... `trendHeightPx` (whole pixels). Loans defaults to 320 so the loan list is not huge.                  | blank = default, 0 = auto |
| Record limits          | `opportunitiesLimit` (1 to 50), `campaignsLimit` (1 to 50), `trendMonths` (1 to 36, data points per metric)             | 5, 5, 24                 |
| Engagement values      | `engagementRateValue` (0 to 100), `engagementRateChange` (percent vs last month, default 14), `visitsValue`, `visitsChange` (default -8) | blank = live data or default |
| Engagement box colors  | `engagementRateBoxColor`, `visitsBoxColor`, `viewingBoxColor` (text)                                                      | blue, orange, purple |
| Topics of interest     | `topicsOfInterest` (comma separated)                                                                                      | blank = Rocket mortgage topics |
| Articles viewed        | `article1Title`/`article1Url` ... `article3Title`/`article3Url` (https or root-relative links only)                       | blank = the three defaults below |
| Trend series           | `trendEngagementRate`, `trendCsat`, `trendNps` (checkboxes)                                                             | all on                   |
| Header picture or logo | `imageUrl` (https URL, `/resource/...` path or a static resource name), `imageType` (Logo or Photo)                       | blank = the member photo |
| Card                   | `cardTitle`, `memberLabel`                                                                                              | Member 360, Member       |

Notes and limits:

- **Look.** Each section is a softly rounded card with a light gradient built from its color (`color-mix` of the color into the SLDS surface hook), a faint shadow and no accent border. With no color set it tints from `--slds-g-color-accent-1`. Every value uses an SLDS 2 styling hook with a light-mode fallback.
- **Height.** `heightPx` sets the section height exactly (border-box, so it includes padding). The title row stays put and the body scrolls (`overflow-y: auto`) when content is taller. Blank, 0, negative or non-numeric means auto. A collapsed section drops the fixed height and shows only its title row.
- **Colors are text, not a picker.** Lightning App Builder rejects the Color property type on record pages (the dry run failed on it), so each color is a text box. Enter a hex (`#0b5cab`), `rgb()`, a color name, or an SLDS hook such as `var(--slds-g-color-accent-1)`. Invalid values are ignored.
- **Web and portal engagement** shows three rounded boxes, each its own color. *Engagement rate* is a half-circle gauge with a month over month trend (default up 14%), *Visits this month* has a trend (default down 8%), and *Viewing* holds *Topics of interest* (default: Mortgage refinance, Home equity loan, Escrow and payments, Mortgage rates) and *Articles viewed* (three real, hyperlinked Rocket Mortgage Learn articles: [how refinancing works](https://www.rocketmortgage.com/learn/how-does-refinancing-work), [what is escrow](https://www.rocketmortgage.com/learn/what-is-escrow), [what is a home equity loan](https://www.rocketmortgage.com/learn/home-equity-loan)). Every value, percent, topic, article title and link is editable in App Builder, and the percents, topics and articles are shown whether or not live data exists. Up is green with an up arrow, down is red with a down arrow. Last click was removed. The old `viewingValue` property is kept but retired and unused, because Salesforce does not allow removing a property from a component that is on a page.
- **Nothing is labelled as sample data.** Without real rows the numbers come from a generated fallback, shown without any marking. Load real rows or type values in App Builder to replace them.
- **Text color** per section changes the title, labels and values. The embedded RM Loan List draws its own white card, so only its section frame follows the colors.
- **Loans** defaults to a 320px section with the loan list scrolling inside. Set Loans height to 0 for automatic height.
- **Record limits** exist where the section lists records: opportunities, campaigns and trend months. Profile and engagement have no record list, and the RM Loan List sizes its own list.
- **Image.** A bare name such as `acme_logo` becomes `/resource/acme_logo`. For a path inside a zipped static resource, enter the full `/resource/acme_logo/img/logo.png`. Logo keeps the image shape, Photo crops it to a circle. If the image is blank, unsafe or fails to load, the member photo is shown.
- Properties that are not set (for example on a page saved before these controls existed) fall back to the defaults.

### Schema

```jsonc
{
  "card": { "title": "", "iconName": "standard:person_account" },
  "header": {
    "show": true,
    "imageMode": "photo", // photo | logo | none
    "logoUrl": "", // https URL, /resource/... path, static resource name or data:image URL. Anything else is ignored
    "photoUrl": "", // replaces the member photo when imageMode is photo
    "logoAlt": "",
    "showName": true,
    "nameLink": true,
    "showSubtitle": true,
    "showTier": true,
    "showRisk": true,
    "background": "",
    "color": "" // hex, rgb(), hsl() or var(--slds-g-...) hook
  },
  "order": ["profile", "loans", "opportunities", "campaigns", "engagement", "trend"],
  "data":  { "sampleWhenEmpty": true },
  "sections": {
    "<id>": {
      // profile | loans | opportunities | campaigns | engagement | trend
      "show": true,
      "title": "Opportunities",
      "collapsible": true,
      "expanded": true, // expanded = starting state
      "color": "", // section accent: tints the gradient background
      "heightPx": 0, // whole pixels, 0 or blank = auto, body scrolls if taller
      "link": {
        "show": true,
        "label": "View all",
        "objectApiName": "Opportunity"
      },
      "fields": { "<field>": { "show": true, "label": "..." } }
    }
  }
}
```

Section-specific keys:

| Section         | Keys                                                                                                                                                   | Fields                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `profile`       | `columns` (1 to 6)                                                                                                                                     | phone, email, creditScore, lastContact, deposits, lending, products, openCases |
| `loans`         | `innerTitle` (title inside the embedded RM Loan List). The list loads only when the section is expanded                                                | none (RM Loan List draws its own)                                              |
| `cases`         | `limit` (1 to 50), `openOnly`, `recordLinks`, `linkFields` (caseNumber, subject, owner), `fieldOrder`                                                  | caseNumber, subject, status, priority, createdDate, origin, owner               |
| `applications`  | `limit` (1 to 50), `recordLinks`, `linkFields` (name, title), `fieldOrder`                                                                             | name, title, stage, status, submissionDate, dueDate                            |
| `opportunities` | `limit` (1 to 50), `openOnly`, `recordLinks`, `linkFields` (name, account, owner), `fieldOrder`                                                                                                         | name, stage, amount, closeDate, probability, owner, account                    |
| `campaigns`     | `limit` (1 to 50), `recordLinks`, `linkFields` (name), `fieldOrder`                                                                                                                     | name, type, campaignStatus, memberStatus, responded, startDate                 |
| `engagement`    | `activityDays` (1 to 365, default 30), `boxColors`: `{ engagementRate, visits, viewing }`, `topicsLabel`, `articlesLabel`, `overrides`: `{ engagementRate, rateChange, visits, visitsChange, topics, articles }` (`topics` is an array or comma-separated string, `articles` is `[{ title, url }]`)                                                                                                                | engagementRate, visits, viewing (the Viewing box shows topics and articles) |
| `trend`         | `months` (1 to 36), `scale` (`normalized` or `shared`), `metrics`: `[{ key, label, unit, decimals, color, show }]`                                      | none                                                                           |

- **Links.** A section `link` takes `objectApiName` (opens the Recent list), `url`, or `"target": "contact"` (opens the member). Record names in the Opportunity and Campaign tables link to the record unless `recordLinks` is `false`. The header name links to the Contact unless `header.nameLink` is `false`.
- **Colors** are validated: hex, `rgb()/hsl()`, a color name, or `var(--slds-g-...)`. Anything else is dropped. Prefer SLDS styling hooks so the card follows the org theme.
- **Trend metrics.** `key` matches `Member_Metric__c.Metric_Key__c`. Defaults: `engagement_rate`, `csat`, `nps` on, `digital_logins` off. Add any key you load data for. With `normalized` each metric is drawn against its own range (so CSAT 1 to 5 and NPS -100 to 100 share one chart); `shared` uses one y axis. Click a legend chip to hide a line.
- **Logo.** Use `imageMode: "logo"` with `logoUrl` for commercial clients. An external https image host must be allowed in Setup > CSP Trusted Sites (img-src); a `/resource/<name>` static resource needs nothing. If the logo fails to load the photo is shown.

### Example

```json
{
  "card": { "title": "Client 360" },
  "header": {
    "imageMode": "logo",
    "logoUrl": "/resource/acme_logo",
    "logoAlt": "Acme Holdings",
    "showRisk": false,
    "background": "var(--slds-g-color-surface-container-2)"
  },
  "order": [
    "profile",
    "loans",
    "opportunities",
    "engagement",
    "trend",
    "campaigns"
  ],
  "sections": {
    "profile": {
      "title": "Relationship",
      "color": "#0b5cab",
      "fields": { "creditScore": false, "email": { "label": "Primary email" } }
    },
    "loans": {
      "show": true,
      "expanded": true,
      "title": "Commercial loans",
      "innerTitle": "Loans"
    },
    "opportunities": {
      "title": "Pipeline",
      "openOnly": true,
      "limit": 8,
      "fields": { "owner": true, "probability": false }
    },
    "campaigns": { "expanded": false },
    "engagement": { "activityDays": 30, "overrides": { "visits": 12 }, "boxColors": { "visits": "#0a7d74" }, "fields": { "viewing": { "label": "Interested in" } } },
    "trend": {
      "title": "Last 24 months",
      "scale": "shared",
      "metrics": [
        {
          "key": "engagement_rate",
          "label": "Engagement",
          "unit": "%",
          "color": "var(--slds-g-color-accent-1)"
        },
        { "key": "nps", "label": "NPS", "show": true }
      ]
    }
  },
  "data": { "sampleWhenEmpty": true }
}
```

### Data behind the new sections

| Section               | Source                                                                                                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opportunities         | `Opportunity` on the member's Account, or where the Contact has an `OpportunityContactRole`. Respects the user's access (`USER_MODE`).                                                                                                                |
| Marketing campaigns   | `CampaignMember` rows for the member's Contact, with the Campaign name, type and status.                                                                                                                                                              |
| Engagement and Trends | `Member_Metric__c` (Contact__c, Metric_Key__c, Period__c, Value__c: one row per metric per month) and `Member_Web_Event__c` (Contact__c, Event_Type__c = Visit or Page View, Page__c, Occurred__c; Element__c is unused now that Last click is gone). |
| Loans                 | The existing `rmLoanList` component (org-only, see below).                                                                                                                                                                                            |

**Sample data.** When the member has no `Member_Metric__c` rows or no `Member_Web_Event__c` rows, Apex generates a deterministic sample from the Contact Id (same member, same chart every time) and the sections show it without any marking. Set `data.sampleWhenEmpty` to `false` to show empty states instead. Load real rows to replace the sample automatically.

**Permissions.** Assign the `FinDemo_Customer360_Data` permission set to users who should see or load engagement data. New custom fields are hidden by field-level security until a permission set grants them.

### RM Loan List dependency

The Loans section embeds `rmLoanList` as `<c-rm-loan-list>`. That component and its Apex (`RMLoanListController`, `RMLoanGateway`, `RMCaseResolver`, `Loan__c`) are **not in this repo**; they exist in the sdo1010 org. The repo therefore deploys only to orgs that already have `rmLoanList`. Retrieve it into this repo first, or into the target org, before deploying elsewhere. Jest uses a stub in `jest-mocks/c/rmLoanList.js`. `rmLoanList` draws its own card and does not read the config colors.

### New metadata

`FinDemoC360Controller` (+ test), `Customer360_Config__mdt` (+ a `Default` record), `Member_Metric__c`, `Member_Web_Event__c`, permission set `FinDemo_Customer360_Data`, and the LWCs `finDemoC360Config` (defaults, merge, validation), `finDemoC360Section`, `finDemoC360Rows` and `finDemoC360Trend` (plain SVG chart, no library).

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

### Guide and video

- [`docs/demo-guide.html`](docs/demo-guide.html): presenter guide with setup checklists, the seven steps (click, what appears, what to say), reset and fixes. Open it in a browser; checklist ticks are saved in that browser only.
- [`docs/findemo-walkthrough.mp4`](docs/findemo-walkthrough.mp4): a 2:15 recording of the walkthrough on Lauren's Contact page, with captions, including a tour of the Customer 360 card's sections (profile, opportunities, campaigns, web and portal engagement, trends).
- [`scripts/record-walkthrough.js`](scripts/record-walkthrough.js): re-records the video with Playwright. Usage is in the file header. It files a real dispute and ticks a real checklist step, so reset afterwards.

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

## Compact layout

- Rows: Cases and Applications share one row, Opportunities and Campaigns the next. Set `width` to `full` or `half` per section in JSON, or use the width property.
- Default columns are trimmed so half width tables fit: Cases (Case, Subject, Status, Opened), Applications (Application, Product, Status, Submitted), Opportunities (Opportunity, Stage, Amount, Close date), Campaigns (Campaign, Type, Response, Started). Turn the others back on with the fields property.
- Trends: engagement rate and CSAT share one two axis line chart (`scale: "dual"`, rate on the left, CSAT on the right) with a slim stat strip above it. The engagement gauge tile is off by default; add `engagementRate` back with the fields property.
- Loans: the org-only `rmLoanList` has a `compact` option (balance, payment, rate and next due per loan, plus anything missing). Member 360 turns it on.
