/**
 * Tests for the FinDemo controllers. Test data is built through FinDemoSchema
 * so the same class runs in orgs with different FinServ data models.
 */
@IsTest
private class FinDemoControllersTest {
  private static SObject newRecord(
    String objectName,
    Map<String, Object> values
  ) {
    Schema.SObjectType t = FinDemoSchema.getType(objectName);
    if (t == null) {
      return null;
    }
    SObject s = t.newSObject();
    for (String f : values.keySet()) {
      Schema.DescribeFieldResult d = FinDemoSchema.describeField(objectName, f);
      if (d != null && d.isCreateable()) {
        s.put(f, values.get(f));
      }
    }
    return s;
  }

  @TestSetup
  static void setup() {
    Account a = new Account(Name = 'FinDemo Test Household');
    insert a;
    Contact c = new Contact(
      FirstName = 'Test',
      LastName = 'FinDemoMember',
      Email = 'member@example.com',
      AccountId = a.Id
    );
    insert c;
    // SDO orgs: Case-create subflows (Einstein article recommendations and case
    // classification) query an active SDO_Service_Einstein_Agent_Helper__c and pass it
    // to Apex as helperConfig. Org data is invisible to tests, so seed one helper that
    // matches nothing; otherwise every Case insert fails with "Missing required input
    // parameter: helperConfig". Skipped in orgs without the object.
    if (FinDemoSchema.hasObject('SDO_Service_Einstein_Agent_Helper__c')) {
      SObject helper = newRecord(
        'SDO_Service_Einstein_Agent_Helper__c',
        new Map<String, Object>{
          'Active__c' => true,
          'Field__c' => 'Subject',
          'Comparator__c' => 'EQ',
          'Value__c' => 'findemo-no-match'
        }
      );
      insert helper;
    }
    insert new Case(
      Subject = 'FinDemo test case',
      ContactId = c.Id,
      AccountId = a.Id,
      Status = 'New',
      Origin = 'Phone'
    );

    if (FinDemoSchema.hasObject('Financial_Account__c')) {
      SObject checking = newRecord(
        'Financial_Account__c',
        new Map<String, Object>{
          'Name' => 'Test Checking',
          'Contact__c' => c.Id,
          'Account_Type__c' => 'Checking',
          'Status__c' => 'Active',
          'Current_Balance__c' => 15000,
          'Available_Balance__c' => 15000
        }
      );
      SObject card = newRecord(
        'Financial_Account__c',
        new Map<String, Object>{
          'Name' => 'Test Card',
          'Contact__c' => c.Id,
          'Account_Type__c' => 'Credit Card',
          'Status__c' => 'Active',
          'Current_Balance__c' => 1200,
          'Available_Balance__c' => 3800,
          'Last_4_Digits__c' => '4242'
        }
      );
      insert new List<SObject>{ checking, card };

      List<SObject> txns = new List<SObject>();
      if (FinDemoSchema.hasObject('Bank_Transaction__c')) {
        txns.add(
          newRecord(
            'Bank_Transaction__c',
            new Map<String, Object>{
              'Financial_Account__c' => checking.Id,
              'Amount__c' => 2500,
              'Transaction_Date__c' => Datetime.now().addDays(-2),
              'Type__c' => 'Deposit',
              'Status__c' => 'Posted',
              'Description__c' => 'Payroll'
            }
          )
        );
        txns.add(
          newRecord(
            'Bank_Transaction__c',
            new Map<String, Object>{
              'Financial_Account__c' => checking.Id,
              'Amount__c' => 80,
              'Transaction_Date__c' => Datetime.now().addDays(-1),
              'Type__c' => 'Withdrawal',
              'Status__c' => 'Posted',
              'Counterparty__c' => 'ATM'
            }
          )
        );
      }
      if (FinDemoSchema.hasObject('Credit_Card_Transaction__c')) {
        for (Integer i = 0; i < 2; i++) {
          txns.add(
            newRecord(
              'Credit_Card_Transaction__c',
              new Map<String, Object>{
                'Financial_Account__c' => card.Id,
                'Contact__c' => c.Id,
                'Amount__c' => 45 + i,
                'Transaction_Date__c' => Datetime.now().addDays(-i),
                'Vendor_Name__c' => 'Test Coffee ' + i,
                'Transaction_Status__c' => 'Posted',
                'Transaction_Type__c' => 'Purchase'
              }
            )
          );
        }
      }
      if (!txns.isEmpty()) {
        insert txns;
      }
    }

    List<Task> tasks = new List<Task>();
    for (
      String subject : new List<String>{
        'Onboarding: Verify identity',
        'Onboarding: Fund account',
        'Onboarding: Fund account'
      }
    ) {
      Task t = new Task(
        Subject = subject,
        WhoId = c.Id,
        Status = 'Not Started',
        ActivityDate = Date.today().addDays(3)
      );
      tasks.add(t);
    }
    tasks[0].Status = 'Completed';
    if (FinDemoSchema.canCreateField('Task', 'TaskSubtype')) {
      for (Task t : tasks) {
        t.put('TaskSubtype', 'Task');
      }
    }
    insert tasks;
  }

  private static Contact member() {
    return [
      SELECT Id, AccountId
      FROM Contact
      WHERE LastName = 'FinDemoMember'
      LIMIT 1
    ];
  }

  private static Case memberCase() {
    return [SELECT Id FROM Case WHERE Subject = 'FinDemo test case' LIMIT 1];
  }

  private static Boolean hasCustomModel() {
    return FinDemoSchema.hasObject('Financial_Account__c');
  }

  @IsTest
  static void resolvesMemberFromEachRecordType() {
    Contact c = member();
    Test.startTest();
    FinDemoMemberContext.Member fromCase = FinDemoMemberContext.resolve(
      memberCase().Id
    );
    FinDemoMemberContext.Member fromContact = FinDemoMemberContext.resolve(
      c.Id
    );
    FinDemoMemberContext.Member fromAccount = FinDemoMemberContext.resolve(
      c.AccountId
    );
    FinDemoMemberContext.Member none = FinDemoMemberContext.resolve(null);
    Test.stopTest();
    Assert.areEqual(c.Id, fromCase.contactId, 'Case resolves to its Contact');
    Assert.isNotNull(fromCase.caseId, 'Case id kept');
    Assert.areEqual(c.Id, fromContact.contactId, 'Contact resolves to itself');
    Assert.areEqual(c.AccountId, fromAccount.accountId, 'Account kept');
    Assert.isFalse(none.hasMember(), 'Null record has no member');
  }

  @IsTest
  static void resolvesMemberFromConversationLookups() {
    Contact c = member();
    Case cs = memberCase();
    Id callId = cs.Id; // stands in for a VoiceCall or MessagingSession Id
    Test.startTest();
    FinDemoMemberContext.Ids viaContact = new FinDemoMemberContext.Ids();
    viaContact.add(null);
    viaContact.add(c.Id);
    viaContact.add(cs.Id);
    FinDemoMemberContext.Member fromContact = FinDemoMemberContext.fromIds(
      callId,
      viaContact
    );
    FinDemoMemberContext.Ids viaCase = new FinDemoMemberContext.Ids();
    viaCase.add(cs.Id);
    FinDemoMemberContext.Member fromCase = FinDemoMemberContext.fromIds(
      callId,
      viaCase
    );
    FinDemoMemberContext.Ids viaAccount = new FinDemoMemberContext.Ids();
    viaAccount.add(c.AccountId);
    viaAccount.add(c.AccountId);
    FinDemoMemberContext.Member fromAccount = FinDemoMemberContext.fromIds(
      callId,
      viaAccount
    );
    FinDemoMemberContext.Member none = FinDemoMemberContext.fromIds(
      callId,
      new FinDemoMemberContext.Ids()
    );
    Test.stopTest();
    Assert.areEqual(c.Id, fromContact.contactId, 'Contact lookup wins');
    Assert.areEqual(cs.Id, fromContact.caseId, 'Linked Case kept for disputes');
    Assert.areEqual(callId, fromContact.recordId, 'Page record kept');
    Assert.areEqual(
      c.Id,
      fromCase.contactId,
      'Case-only conversation resolves through the Case'
    );
    Assert.areEqual(c.AccountId, fromAccount.accountId, 'Account lookup kept');
    Assert.isFalse(none.hasMember(), 'No lookups, no member');
    Assert.isTrue(
      FinDemoMemberContext.CONVERSATION_FIELDS.containsKey('VoiceCall') &&
      FinDemoMemberContext.CONVERSATION_FIELDS.containsKey('MessagingSession'),
      'Both conversation objects mapped'
    );
  }

  /** Runs the real query path when the org has conversation records the test can see. */
  @IsTest
  static void resolvesConversationRecordTypes() {
    for (
      String objectName : FinDemoMemberContext.CONVERSATION_FIELDS.keySet()
    ) {
      if (!FinDemoSchema.hasObject(objectName)) {
        continue;
      }
      Schema.SObjectType t = FinDemoSchema.getType(objectName);
      // A well-formed Id that matches no row exercises the dynamic query and the empty result.
      Id missing = Id.valueOf(t.getDescribe().getKeyPrefix() + '000000000000');
      FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(missing);
      Assert.isFalse(m.hasMember(), objectName + ' with no row has no member');
      Assert.areEqual(missing, m.recordId, 'Record id kept');
    }
  }

  @IsTest
  static void loadsFinancialAccounts() {
    Test.startTest();
    FinDemoAccountsController.AccountsResult r = FinDemoAccountsController.getFinancialAccounts(
      memberCase().Id
    );
    FinDemoAccountsController.AccountsResult empty = FinDemoAccountsController.getFinancialAccounts(
      null
    );
    Test.stopTest();
    Assert.isTrue(r.hasMember, 'Member found');
    Assert.isFalse(empty.hasMember, 'No member for null');
    if (hasCustomModel()) {
      Assert.areEqual(2, r.rows.size(), 'Both custom accounts returned');
      Assert.isTrue(
        r.depositTotal == 15000,
        'Checking counted as deposit: ' + r.depositTotal
      );
      Assert.isTrue(
        r.lendingTotal == 1200,
        'Card counted as lending: ' + r.lendingTotal
      );
    }
    Assert.areEqual(
      'Deposit',
      FinDemoAccountsController.categoryFor('Savings'),
      'Savings is a deposit'
    );
    Assert.areEqual(
      'Lending',
      FinDemoAccountsController.categoryFor('Mortgage'),
      'Mortgage is lending'
    );
    Assert.areEqual(
      'Other',
      FinDemoAccountsController.categoryFor(null),
      'Unknown type'
    );
  }

  @IsTest
  static void loadsTransactionsForEachSource() {
    Id caseId = memberCase().Id;
    Test.startTest();
    FinDemoTransactionsController.TxnResult card = FinDemoTransactionsController.getTransactions(
      caseId,
      'Card',
      10,
      null
    );
    FinDemoTransactionsController.TxnResult bank = FinDemoTransactionsController.getTransactions(
      caseId,
      'Bank',
      10,
      null
    );
    FinDemoTransactionsController.TxnResult all = FinDemoTransactionsController.getTransactions(
      caseId,
      null,
      null,
      null
    );
    FinDemoTransactionsController.TxnResult everything = FinDemoTransactionsController.getTransactions(
      caseId,
      'All',
      10,
      null
    );
    FinDemoTransactionsController.TxnResult none = FinDemoTransactionsController.getTransactions(
      null,
      'All',
      10,
      null
    );
    Test.stopTest();
    Assert.isFalse(none.hasMember, 'No member for null');
    if (
      FinDemoSchema.hasObject('Credit_Card_Transaction__c') && hasCustomModel()
    ) {
      Assert.areEqual(2, card.rows.size(), 'Card rows');
      Assert.isTrue(card.rows[0].amount < 0, 'Purchases are money out');
      Assert.areEqual(2, all.rows.size(), 'Default source is Card');
    }
    if (FinDemoSchema.hasObject('Bank_Transaction__c') && hasCustomModel()) {
      Assert.areEqual(2, bank.rows.size(), 'Bank rows');
      Assert.isTrue(everything.rows.size() >= 4, 'All combines sources');
      Assert.isFalse(
        everything.notesEditable,
        'Notes only editable for card source'
      );
    }
  }

  @IsTest
  static void filtersTransactionsByType() {
    Id caseId = memberCase().Id;
    Test.startTest();
    FinDemoTransactionsController.TxnResult deposits = FinDemoTransactionsController.getTransactions(
      caseId,
      'Bank',
      10,
      ' deposit ,, '
    );
    FinDemoTransactionsController.TxnResult refunds = FinDemoTransactionsController.getTransactions(
      caseId,
      'Card',
      10,
      'Refund'
    );
    FinDemoTransactionsController.TxnResult purchases = FinDemoTransactionsController.getTransactions(
      caseId,
      'Card',
      1,
      'Purchase'
    );
    Test.stopTest();
    Assert.areEqual(
      2,
      FinDemoTransactionsController.parseTypes(' a, ,b ').size(),
      'Blanks dropped, values trimmed'
    );
    Assert.isTrue(
      FinDemoTransactionsController.parseTypes(null).isEmpty(),
      'Blank means no filter'
    );
    if (FinDemoSchema.hasObject('Bank_Transaction__c') && hasCustomModel()) {
      Assert.areEqual(
        1,
        deposits.rows.size(),
        'Only the deposit, matched case-insensitively'
      );
      Assert.areEqual('Deposit', deposits.rows[0].txnType, 'Deposit row');
      Assert.isTrue(
        deposits.availableTypes.contains('Deposit') &&
        deposits.availableTypes.contains('Withdrawal'),
        'Type list ignores the filter so the rep can switch: ' +
        deposits.availableTypes
      );
    }
    if (
      FinDemoSchema.hasObject('Credit_Card_Transaction__c') && hasCustomModel()
    ) {
      Assert.areEqual(0, refunds.rows.size(), 'No refunds seeded');
      Assert.areEqual(
        1,
        purchases.rows.size(),
        'Row limit applies after the type filter'
      );
      Assert.areEqual(
        new List<String>{ 'Purchase' },
        purchases.availableTypes,
        'Card types'
      );
    }
  }

  @IsTest
  static void savesNotesOnlyWhereSupported() {
    Id caseId = memberCase().Id;
    FinDemoTransactionsController.TxnResult card = FinDemoTransactionsController.getTransactions(
      caseId,
      'Card',
      10,
      null
    );
    Test.startTest();
    if (card.notesEditable && !card.rows.isEmpty()) {
      String payload = JSON.serialize(
        new List<Map<String, String>>{
          new Map<String, String>{
            'id' => card.rows[0].id,
            'notes' => 'Customer called'
          }
        }
      );
      Assert.areEqual(
        1,
        FinDemoTransactionsController.saveNotes(payload),
        'One row saved'
      );
      try {
        FinDemoTransactionsController.saveNotes(
          JSON.serialize(
            new List<Map<String, String>>{
              new Map<String, String>{ 'id' => member().Id, 'notes' => 'x' }
            }
          )
        );
        Assert.fail('Non-card ids must be rejected');
      } catch (AuraHandledException e) {
        Assert.isTrue(e.getMessage().contains('card'), e.getMessage());
      }
    } else {
      try {
        FinDemoTransactionsController.saveNotes('[]');
        Assert.fail('Expected an error when notes are not editable');
      } catch (AuraHandledException e) {
        Assert.isTrue(e.getMessage().contains('not editable'), e.getMessage());
      }
    }
    Test.stopTest();
  }

  @IsTest
  static void filesDisputeInTheOrgSupportedMode() {
    Id caseId = memberCase().Id;
    FinDemoDisputeController.DisputeSetup setup = FinDemoDisputeController.getDisputeSetup(
      caseId
    );
    FinDemoDisputeController.DisputeSetup noMember = FinDemoDisputeController.getDisputeSetup(
      null
    );
    Assert.areEqual(
      FinDemoDisputeController.MODE_NONE,
      noMember.mode,
      'No member, no disputes'
    );
    Test.startTest();
    if (
      setup.mode != FinDemoDisputeController.MODE_NONE &&
      !setup.transactions.isEmpty()
    ) {
      Assert.isFalse(setup.reasons.isEmpty(), 'Reasons offered');
      FinDemoDisputeController.DisputeResult r = FinDemoDisputeController.fileDispute(
        caseId,
        (Id) setup.transactions[0].id,
        setup.reasons[0].value,
        'Customer does not recognise this'
      );
      Assert.areEqual(setup.mode, r.mode, 'Result mode matches setup');
      Assert.isNotNull(r.recordId, 'A record was written');
      if (r.mode == FinDemoDisputeController.MODE_CASE) {
        Case created = [
          SELECT ParentId, Subject
          FROM Case
          WHERE Id = :r.recordId
        ];
        Assert.areEqual(
          caseId,
          created.ParentId,
          'Dispute case is a child of the page case'
        );
      } else {
        SObject t = Database.query(
          'SELECT Transaction_Status__c FROM Credit_Card_Transaction__c WHERE Id = \'' +
            String.escapeSingleQuotes(r.transactionId) +
            '\''
        );
        Assert.areEqual(
          FinDemoDisputeController.DISPUTED_STATUS,
          t.get('Transaction_Status__c'),
          'Transaction disputed'
        );
      }
    }
    try {
      FinDemoDisputeController.fileDispute(caseId, null, null, null);
      Assert.fail('Missing input must be rejected');
    } catch (AuraHandledException e) {
      Assert.isTrue(e.getMessage().contains('Choose'), e.getMessage());
    }
    if (setup.mode != FinDemoDisputeController.MODE_NONE) {
      try {
        FinDemoDisputeController.fileDispute(
          caseId,
          member().Id,
          'Duplicate charge',
          null
        );
        Assert.fail('Foreign transaction must be rejected');
      } catch (AuraHandledException e) {
        Assert.isTrue(
          e.getMessage().contains('does not belong'),
          e.getMessage()
        );
      }
    }
    Test.stopTest();
  }

  @IsTest
  static void checklistFromTasksAndTickOff() {
    Contact c = member();
    Test.startTest();
    FinDemoChecklistController.Checklist list1 = FinDemoChecklistController.getChecklist(
      c.Id,
      'Onboarding',
      10
    );
    Assert.areEqual(
      FinDemoChecklistController.SOURCE_TASK,
      list1.source,
      'No checklist items, so tasks'
    );
    Assert.areEqual(2, list1.total, 'Duplicate subjects collapse to one item');
    Assert.areEqual(1, list1.completed, 'One task completed');
    Assert.areEqual(50, list1.percent, 'Half done');
    FinDemoChecklistController.Item open;
    for (FinDemoChecklistController.Item i : list1.items) {
      if (!i.done) {
        open = i;
      }
    }
    FinDemoChecklistController.setItemStatus((Id) open.id, true);
    Task t = [SELECT IsClosed FROM Task WHERE Id = :open.id];
    Assert.isTrue(t.IsClosed, 'Task closed');
    FinDemoChecklistController.setItemStatus((Id) open.id, false);
    Test.stopTest();
    Assert.isFalse(
      [SELECT IsClosed FROM Task WHERE Id = :open.id].IsClosed,
      'Task reopened'
    );
    Assert.isFalse(
      FinDemoChecklistController.getChecklist(null, null, null).hasMember,
      'No member for null'
    );
    try {
      FinDemoChecklistController.setItemStatus(c.Id, true);
      Assert.fail('Contacts are not checklist items');
    } catch (AuraHandledException e) {
      Assert.isTrue(e.getMessage().contains('Unsupported'), e.getMessage());
    }
  }

  @IsTest
  static void sortsChecklistByDueDate() {
    FinDemoChecklistController.Item late = new FinDemoChecklistController.Item();
    late.dueDate = Date.today().addDays(5);
    FinDemoChecklistController.Item soon = new FinDemoChecklistController.Item();
    soon.dueDate = Date.today();
    FinDemoChecklistController.Item undated = new FinDemoChecklistController.Item();
    List<FinDemoChecklistController.Item> sorted = FinDemoChecklistController.sortByDueDate(
      new List<FinDemoChecklistController.Item>{ undated, late, soon }
    );
    Assert.areEqual(soon, sorted[0], 'Earliest first');
    Assert.areEqual(undated, sorted[2], 'Undated last');
    Assert.isNotNull(
      FinDemoChecklistController.closedTaskStatus(),
      'Closed status'
    );
    Assert.isNotNull(
      FinDemoChecklistController.openTaskStatus(),
      'Open status'
    );
  }

  @IsTest
  static void summarisesMember() {
    Test.startTest();
    FinDemoMemberController.MemberSummary s = FinDemoMemberController.getMemberSummary(
      memberCase().Id
    );
    FinDemoMemberController.MemberSummary none = FinDemoMemberController.getMemberSummary(
      null
    );
    Test.stopTest();
    Assert.areEqual(member().Id, s.contactId, 'Contact resolved');
    Assert.isNull(none.contactId, 'No member for null');
    Assert.isTrue(s.openCaseCount >= 1, 'Open case counted');
    Assert.isNotNull(s.lastContact, 'Last contact found');
    if (hasCustomModel()) {
      Assert.areEqual(2, s.productCount, 'Products counted');
      Assert.areEqual('Preferred', s.tier, 'Tier derived from 15k deposits');
    }
    Assert.areEqual(
      'Private Client',
      FinDemoMemberController.derivedTier(2000000),
      'Top tier'
    );
    Assert.areEqual(
      'Premier',
      FinDemoMemberController.derivedTier(150000),
      'Premier'
    );
    Assert.areEqual(
      'Standard',
      FinDemoMemberController.derivedTier(null),
      'Default tier'
    );
  }

  /** Core FSC path (FinancialAccount via FinancialAccountParty). Skipped in orgs without core FSC. */
  @IsTest
  static void coreFscPathWhenAvailable() {
    if (
      !FinDemoSchema.hasObject('FinancialAccount') ||
      !FinDemoSchema.hasObject('FinancialAccountParty')
    ) {
      Assert.isTrue(
        FinDemoAccountsController.coreAccountIds(
            new FinDemoMemberContext.Member()
          )
          .isEmpty(),
        'No core FSC objects'
      );
      return;
    }
    Contact c = member();
    try {
      SObject fa = newRecord(
        'FinancialAccount',
        new Map<String, Object>{
          'Name' => 'Core Checking',
          'Type' => 'Checking',
          'Status' => 'Active',
          'FinancialAccountNumber' => '000123456789'
        }
      );
      insert fa;
      insert newRecord(
        'FinancialAccountParty',
        new Map<String, Object>{
          'FinancialAccountId' => fa.Id,
          'ContactId' => c.Id,
          'Role' => 'Owner'
        }
      );
      if (FinDemoSchema.hasObject('FinancialAccountBalance')) {
        insert newRecord(
          'FinancialAccountBalance',
          new Map<String, Object>{
            'FinancialAccountId' => fa.Id,
            'Type' => 'Current Posted Balance',
            'Amount' => 500,
            'BalanceAsOfDate' => Datetime.now()
          }
        );
      }
      if (FinDemoSchema.hasObject('FinancialAccountTransaction')) {
        insert newRecord(
          'FinancialAccountTransaction',
          new Map<String, Object>{
            'FinancialAccountId' => fa.Id,
            'Amount' => 25,
            'TransactionDate' => Datetime.now(),
            'DebitCreditIndicator' => 'Credit',
            'Description' => 'Core deposit'
          }
        );
      }
    } catch (DmlException e) {
      // Optional data model: some orgs need extra required fields or licenses. Coverage only, not a product failure.
      System.debug(
        LoggingLevel.WARN,
        'Core FSC test data not insertable: ' + e.getMessage()
      );
      return;
    }
    Test.startTest();
    FinDemoAccountsController.AccountsResult accounts = FinDemoAccountsController.getFinancialAccounts(
      c.Id
    );
    FinDemoTransactionsController.TxnResult bank = FinDemoTransactionsController.getTransactions(
      c.Id,
      'Bank',
      20,
      null
    );
    Test.stopTest();
    Boolean foundCore = false;
    for (FinDemoAccountsController.AccountRow r : accounts.rows) {
      if (r.source == FinDemoAccountsController.SOURCE_CORE) {
        foundCore = true;
        Assert.areEqual('6789', r.last4, 'Last 4 from account number');
      }
    }
    Assert.isTrue(foundCore, 'Core FSC account returned');
    Assert.isFalse(
      bank.rows.isEmpty(),
      'Bank source includes core transactions'
    );
  }

  @IsTest
  static void schemaHelpers() {
    Assert.isFalse(
      FinDemoSchema.hasObject('No_Such_Object__c'),
      'Missing object'
    );
    Assert.isNull(FinDemoSchema.getType(null), 'Blank name');
    Assert.isFalse(
      FinDemoSchema.hasField('Contact', 'No_Such_Field__c'),
      'Missing field'
    );
    Assert.isTrue(
      FinDemoSchema.isLookupTo('Case', 'ContactId', 'Contact'),
      'Case.ContactId is a Contact lookup'
    );
    Assert.isFalse(
      FinDemoSchema.isLookupTo('Case', 'Subject', 'Contact'),
      'Subject is not a lookup'
    );
    Assert.isFalse(
      FinDemoSchema.picklistOptions('Case', 'Origin').isEmpty(),
      'Origin has values'
    );
    Assert.isTrue(
      FinDemoSchema.picklistOptions('Case', 'No_Such_Field__c').isEmpty(),
      'No values for missing field'
    );
    Assert.isNull(
      FinDemoSchema.defaultPicklistValue('Case', 'No_Such_Field__c'),
      'No default for missing field'
    );
    Case c = new Case();
    Assert.isTrue(
      FinDemoSchema.putIfWritable(c, 'Subject', 'x', true),
      'Subject writable on insert'
    );
    Assert.areEqual(
      '2026-01-02',
      FinDemoTransactionsController.toDateString(Date.newInstance(2026, 1, 2)),
      'Date string'
    );
    Assert.isNull(
      FinDemoTransactionsController.toDateString(null),
      'Null date'
    );
    Assert.isTrue(
      FinDemoTransactionsController.signed(-5, true) == 5,
      'Credit positive'
    );
    Assert.isNull(
      FinDemoTransactionsController.signed(null, true),
      'Null amount'
    );
  }
}
