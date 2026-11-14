/**
 * Recent transactions for the member across the transaction objects the org has:
 * Credit_Card_Transaction__c (card), Bank_Transaction__c and core FSC
 * FinancialAccountTransaction (bank). Only Notes__c on card transactions is
 * editable, and only where the field exists.
 */
public with sharing class FinDemoTransactionsController {
  public static final String CARD_OBJECT = 'Credit_Card_Transaction__c';
  public static final String BANK_OBJECT = 'Bank_Transaction__c';
  public static final String CORE_OBJECT = 'FinancialAccountTransaction';
  public static final String NOTES_FIELD = 'Notes__c';

  private static final Set<String> CARD_CREDIT_TYPES = new Set<String>{
    'payment',
    'refund',
    'reward redemption'
  };
  private static final Set<String> BANK_CREDIT_TYPES = new Set<String>{
    'deposit',
    'transfer in',
    'ach credit',
    'wire in',
    'interest'
  };

  public class TxnRow {
    @AuraEnabled
    public String id;
    @AuraEnabled
    public String objectApiName;
    @AuraEnabled
    public String recordUrl;
    @AuraEnabled
    public String name;
    @AuraEnabled
    public String txnDate;
    @AuraEnabled
    public String description;
    @AuraEnabled
    public String category;
    @AuraEnabled
    public String txnType;
    @AuraEnabled
    public String status;
    @AuraEnabled
    public Decimal amount;
    @AuraEnabled
    public String accountName;
    @AuraEnabled
    public String notes;
    @AuraEnabled
    public String source;
  }

  public class TxnResult {
    @AuraEnabled
    public List<TxnRow> rows = new List<TxnRow>();
    @AuraEnabled
    public Boolean notesEditable = false;
    @AuraEnabled
    public List<String> sources = new List<String>();
    @AuraEnabled
    public Boolean hasMember = false;
    /** Distinct transaction types the member has in the chosen source, before the type filter. */
    @AuraEnabled
    public List<String> availableTypes = new List<String>();
  }

  public class NoteDraft {
    public String id;
    public String notes;
  }

  /**
   * @param types optional comma-separated transaction types (Transaction_Type__c, Type__c or Type).
   *              The filter runs in SOQL before the row limit, so "10 Purchases" really returns up
   *              to 10 purchases. Blank means all types.
   */
  @AuraEnabled(cacheable=true)
  public static TxnResult getTransactions(
    Id recordId,
    String source,
    Integer maxRows,
    String types
  ) {
    try {
      String src = String.isBlank(source) ? 'Card' : source;
      Integer lim = (maxRows == null ||
        maxRows < 1)
        ? 50
        : Math.min(maxRows, 200);
      Set<String> typeSet = parseTypes(types);
      FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
      TxnResult result = new TxnResult();
      result.hasMember = m.hasMember();
      if (!result.hasMember) {
        return result;
      }
      Set<String> available = new Set<String>();
      if (src == 'Card' || src == 'All') {
        result.rows.addAll(cardRows(m, lim, typeSet));
        available.addAll(cardTypes(m));
        if (FinDemoSchema.hasObject(CARD_OBJECT)) {
          result.sources.add('Card');
        }
      }
      if (src == 'Bank' || src == 'All') {
        result.rows.addAll(bankRows(m, lim, typeSet));
        result.rows.addAll(coreRows(m, lim, typeSet));
        available.addAll(bankTypes(m));
        if (
          FinDemoSchema.hasObject(BANK_OBJECT) ||
          FinDemoSchema.hasObject(CORE_OBJECT)
        ) {
          result.sources.add('Bank');
        }
      }
      result.rows = newestFirst(result.rows, lim);
      result.availableTypes = sortedTypes(available);
      result.notesEditable =
        src == 'Card' && FinDemoSchema.canUpdateField(CARD_OBJECT, NOTES_FIELD);
      return result;
    } catch (Exception e) {
      throw FinDemoSchema.auraError(
        'Could not load transactions: ' + e.getMessage()
      );
    }
  }

  /** Saves inline-edited notes. Only Credit_Card_Transaction__c.Notes__c is accepted. */
  @AuraEnabled
  public static Integer saveNotes(String draftsJson) {
    if (!FinDemoSchema.canUpdateField(CARD_OBJECT, NOTES_FIELD)) {
      throw FinDemoSchema.auraError('Notes are not editable in this org.');
    }
    List<NoteDraft> drafts;
    try {
      drafts = (List<NoteDraft>) JSON.deserialize(
        String.isBlank(draftsJson) ? '[]' : draftsJson,
        List<NoteDraft>.class
      );
    } catch (Exception e) {
      throw FinDemoSchema.auraError('Could not read the edited values.');
    }
    Schema.SObjectType cardType = FinDemoSchema.getType(CARD_OBJECT);
    List<SObject> updates = new List<SObject>();
    for (NoteDraft d : drafts) {
      Id rid = Id.valueOf(d.id);
      if (rid.getSObjectType() != cardType) {
        throw FinDemoSchema.auraError(
          'Only card transaction notes can be edited.'
        );
      }
      SObject s = cardType.newSObject(rid);
      s.put(NOTES_FIELD, d.notes);
      updates.add(s);
    }
    if (!updates.isEmpty()) {
      Database.update(updates, true, AccessLevel.USER_MODE);
    }
    return updates.size();
  }

  public static List<TxnRow> cardRows(
    FinDemoMemberContext.Member m,
    Integer lim
  ) {
    return cardRows(m, lim, new Set<String>());
  }

  public static List<TxnRow> cardRows(
    FinDemoMemberContext.Member m,
    Integer lim,
    Set<String> typeSet
  ) {
    List<TxnRow> rows = new List<TxnRow>();
    if (!FinDemoSchema.hasObject(CARD_OBJECT)) {
      return rows;
    }
    String memberWhere = cardMemberWhere(m);
    if (memberWhere == null) {
      return rows;
    }
    Set<Id> faIds = FinDemoAccountsController.customAccountIds(m);
    Boolean hasFa = FinDemoSchema.hasField(CARD_OBJECT, 'Financial_Account__c');
    Set<String> fields = new Set<String>{ 'Id' };
    fields.addAll(
      FinDemoSchema.accessibleFields(
        CARD_OBJECT,
        new List<String>{
          'Name',
          'Transaction_Date__c',
          'Vendor_Name__c',
          'Vendor_Category__c',
          'Transaction_Type__c',
          'Transaction_Status__c',
          'Amount__c',
          NOTES_FIELD
        }
      )
    );
    if (hasFa) {
      fields.add('Financial_Account__r.Name');
    }
    String orderBy = FinDemoSchema.hasField(CARD_OBJECT, 'Transaction_Date__c')
      ? 'Transaction_Date__c DESC NULLS LAST'
      : 'CreatedDate DESC';
    String soql =
      'SELECT ' +
      String.join(new List<String>(fields), ', ') +
      ' FROM ' +
      CARD_OBJECT +
      ' WHERE (' +
      memberWhere +
      ')' +
      typeWhere(CARD_OBJECT, 'Transaction_Type__c', typeSet) +
      ' ORDER BY ' +
      orderBy +
      ' LIMIT :lim';
    Map<String, Object> binds = new Map<String, Object>{
      'cid' => m.contactId,
      'faIds' => faIds,
      'lim' => lim,
      'types' => typeSet
    };
    for (
      SObject s : Database.queryWithBinds(soql, binds, AccessLevel.USER_MODE)
    ) {
      TxnRow r = baseRow(s, CARD_OBJECT, 'Card');
      r.txnDate = toDateString(get(s, 'Transaction_Date__c'));
      r.description = (String) get(s, 'Vendor_Name__c');
      r.category = (String) get(s, 'Vendor_Category__c');
      r.txnType = (String) get(s, 'Transaction_Type__c');
      r.status = (String) get(s, 'Transaction_Status__c');
      r.amount = signed(
        (Decimal) get(s, 'Amount__c'),
        CARD_CREDIT_TYPES.contains(lower(r.txnType))
      );
      r.notes = (String) get(s, NOTES_FIELD);
      r.accountName = relatedName(s, 'Financial_Account__r');
      rows.add(r);
    }
    return rows;
  }

  private static List<TxnRow> bankRows(
    FinDemoMemberContext.Member m,
    Integer lim,
    Set<String> typeSet
  ) {
    List<TxnRow> rows = new List<TxnRow>();
    if (
      !FinDemoSchema.hasObject(BANK_OBJECT) ||
      !FinDemoSchema.hasField(BANK_OBJECT, 'Financial_Account__c')
    ) {
      return rows;
    }
    Set<Id> faIds = FinDemoAccountsController.customAccountIds(m);
    if (faIds.isEmpty()) {
      return rows;
    }
    Set<String> fields = new Set<String>{ 'Id', 'Financial_Account__r.Name' };
    fields.addAll(
      FinDemoSchema.accessibleFields(
        BANK_OBJECT,
        new List<String>{
          'Name',
          'Transaction_Date__c',
          'Description__c',
          'Counterparty__c',
          'Type__c',
          'Status__c',
          'Amount__c',
          'Channel__c'
        }
      )
    );
    String orderBy = FinDemoSchema.hasField(BANK_OBJECT, 'Transaction_Date__c')
      ? 'Transaction_Date__c DESC NULLS LAST'
      : 'CreatedDate DESC';
    String soql =
      'SELECT ' +
      String.join(new List<String>(fields), ', ') +
      ' FROM ' +
      BANK_OBJECT +
      ' WHERE Financial_Account__c IN :faIds' +
      typeWhere(BANK_OBJECT, 'Type__c', typeSet) +
      ' ORDER BY ' +
      orderBy +
      ' LIMIT :lim';
    for (
      SObject s : Database.queryWithBinds(
        soql,
        new Map<String, Object>{
          'faIds' => faIds,
          'lim' => lim,
          'types' => typeSet
        },
        AccessLevel.USER_MODE
      )
    ) {
      TxnRow r = baseRow(s, BANK_OBJECT, 'Bank');
      r.txnDate = toDateString(get(s, 'Transaction_Date__c'));
      String descText = (String) get(s, 'Description__c');
      r.description = String.isBlank(descText)
        ? (String) get(s, 'Counterparty__c')
        : descText;
      r.category = (String) get(s, 'Channel__c');
      r.txnType = (String) get(s, 'Type__c');
      r.status = (String) get(s, 'Status__c');
      r.amount = signed(
        (Decimal) get(s, 'Amount__c'),
        BANK_CREDIT_TYPES.contains(lower(r.txnType))
      );
      r.accountName = relatedName(s, 'Financial_Account__r');
      rows.add(r);
    }
    return rows;
  }

  private static List<TxnRow> coreRows(
    FinDemoMemberContext.Member m,
    Integer lim,
    Set<String> typeSet
  ) {
    List<TxnRow> rows = new List<TxnRow>();
    if (!FinDemoSchema.hasObject(CORE_OBJECT)) {
      return rows;
    }
    Set<Id> ids = FinDemoAccountsController.coreAccountIds(m);
    if (ids.isEmpty()) {
      return rows;
    }
    Set<String> fields = new Set<String>{ 'Id', 'FinancialAccount.Name' };
    fields.addAll(
      FinDemoSchema.accessibleFields(
        CORE_OBJECT,
        new List<String>{
          'Name',
          'TransactionDate',
          'Description',
          'Type',
          'Status',
          'Amount',
          'DebitCreditIndicator'
        }
      )
    );
    String soql =
      'SELECT ' +
      String.join(new List<String>(fields), ', ') +
      ' FROM ' +
      CORE_OBJECT +
      ' WHERE FinancialAccountId IN :ids' +
      typeWhere(CORE_OBJECT, 'Type', typeSet) +
      ' ORDER BY TransactionDate DESC NULLS LAST LIMIT :lim';
    for (
      SObject s : Database.queryWithBinds(
        soql,
        new Map<String, Object>{
          'ids' => ids,
          'lim' => lim,
          'types' => typeSet
        },
        AccessLevel.USER_MODE
      )
    ) {
      TxnRow r = baseRow(s, CORE_OBJECT, 'Bank');
      r.txnDate = toDateString(get(s, 'TransactionDate'));
      r.description = (String) get(s, 'Description');
      r.txnType = (String) get(s, 'Type');
      r.status = (String) get(s, 'Status');
      r.amount = signed(
        (Decimal) get(s, 'Amount'),
        lower((String) get(s, 'DebitCreditIndicator')) == 'credit'
      );
      r.accountName = relatedName(s, 'FinancialAccount');
      rows.add(r);
    }
    return rows;
  }

  /** Member condition for card transactions, or null when the org cannot link them to the member. */
  private static String cardMemberWhere(FinDemoMemberContext.Member m) {
    List<String> conds = new List<String>();
    if (
      m.contactId != null && FinDemoSchema.hasField(CARD_OBJECT, 'Contact__c')
    ) {
      conds.add('Contact__c = :cid');
    }
    if (
      FinDemoSchema.hasField(CARD_OBJECT, 'Financial_Account__c') &&
      !FinDemoAccountsController.customAccountIds(m).isEmpty()
    ) {
      conds.add('Financial_Account__c IN :faIds');
    }
    return conds.isEmpty() ? null : String.join(conds, ' OR ');
  }

  /** ' AND <field> IN :types' when a type filter is set and the field is readable; otherwise ''. */
  private static String typeWhere(
    String objectName,
    String fieldName,
    Set<String> typeSet
  ) {
    if (
      typeSet == null ||
      typeSet.isEmpty() ||
      FinDemoSchema.accessibleFields(objectName, new List<String>{ fieldName })
        .isEmpty()
    ) {
      return '';
    }
    return ' AND ' + fieldName + ' IN :types';
  }

  /** Comma-separated input to a trimmed set; blanks dropped. SOQL IN on text and picklists ignores case. */
  public static Set<String> parseTypes(String types) {
    Set<String> result = new Set<String>();
    if (String.isBlank(types)) {
      return result;
    }
    for (String t : types.split(',')) {
      if (String.isNotBlank(t)) {
        result.add(t.trim());
      }
    }
    return result;
  }

  private static Set<String> cardTypes(FinDemoMemberContext.Member m) {
    String memberWhere = FinDemoSchema.hasObject(CARD_OBJECT)
      ? cardMemberWhere(m)
      : null;
    if (memberWhere == null) {
      return new Set<String>();
    }
    return distinctValues(
      CARD_OBJECT,
      'Transaction_Type__c',
      memberWhere,
      new Map<String, Object>{
        'cid' => m.contactId,
        'faIds' => FinDemoAccountsController.customAccountIds(m)
      }
    );
  }

  private static Set<String> bankTypes(FinDemoMemberContext.Member m) {
    Set<String> result = new Set<String>();
    if (
      FinDemoSchema.hasObject(BANK_OBJECT) &&
      FinDemoSchema.hasField(BANK_OBJECT, 'Financial_Account__c')
    ) {
      Set<Id> faIds = FinDemoAccountsController.customAccountIds(m);
      if (!faIds.isEmpty()) {
        result.addAll(
          distinctValues(
            BANK_OBJECT,
            'Type__c',
            'Financial_Account__c IN :faIds',
            new Map<String, Object>{ 'faIds' => faIds }
          )
        );
      }
    }
    if (FinDemoSchema.hasObject(CORE_OBJECT)) {
      Set<Id> ids = FinDemoAccountsController.coreAccountIds(m);
      if (!ids.isEmpty()) {
        result.addAll(
          distinctValues(
            CORE_OBJECT,
            'Type',
            'FinancialAccountId IN :ids',
            new Map<String, Object>{ 'ids' => ids }
          )
        );
      }
    }
    return result;
  }

  /** Distinct non-blank values of a field for the member's rows (GROUP BY keeps it cheap). */
  private static Set<String> distinctValues(
    String objectName,
    String fieldName,
    String whereClause,
    Map<String, Object> binds
  ) {
    Set<String> result = new Set<String>();
    if (
      FinDemoSchema.accessibleFields(objectName, new List<String>{ fieldName })
        .isEmpty()
    ) {
      return result;
    }
    String soql =
      'SELECT ' +
      fieldName +
      ' v FROM ' +
      objectName +
      ' WHERE (' +
      whereClause +
      ') AND ' +
      fieldName +
      ' != null GROUP BY ' +
      fieldName +
      ' LIMIT 50';
    try {
      for (
        AggregateResult ar : (List<AggregateResult>) Database.queryWithBinds(
          soql,
          binds,
          AccessLevel.USER_MODE
        )
      ) {
        result.add(String.valueOf(ar.get('v')));
      }
    } catch (QueryException e) {
      // Field not groupable in this org: no type list, rather than failing the whole card.
      System.debug(
        LoggingLevel.FINE,
        'Type list unavailable for ' +
          objectName +
          '.' +
          fieldName +
          ': ' +
          e.getMessage()
      );
    }
    return result;
  }

  private static List<String> sortedTypes(Set<String> values) {
    Map<String, String> byLower = new Map<String, String>();
    for (String v : values) {
      if (!byLower.containsKey(v.toLowerCase())) {
        byLower.put(v.toLowerCase(), v);
      }
    }
    List<String> keys = new List<String>(byLower.keySet());
    keys.sort();
    List<String> result = new List<String>();
    for (String k : keys) {
      result.add(byLower.get(k));
    }
    return result;
  }

  private static TxnRow baseRow(
    SObject s,
    String objectApiName,
    String source
  ) {
    TxnRow r = new TxnRow();
    r.id = s.Id;
    r.objectApiName = objectApiName;
    r.recordUrl = '/' + s.Id;
    r.name = (String) get(s, 'Name');
    r.source = source;
    return r;
  }

  /** Sort by date descending (ISO strings sort lexically) and trim. */
  public static List<TxnRow> newestFirst(List<TxnRow> rows, Integer lim) {
    Map<String, List<TxnRow>> byKey = new Map<String, List<TxnRow>>();
    for (TxnRow r : rows) {
      String k = (r.txnDate == null ? '0000-00-00' : r.txnDate);
      if (!byKey.containsKey(k)) {
        byKey.put(k, new List<TxnRow>());
      }
      byKey.get(k).add(r);
    }
    List<String> keys = new List<String>(byKey.keySet());
    keys.sort();
    List<TxnRow> result = new List<TxnRow>();
    for (Integer i = keys.size() - 1; i >= 0 && result.size() < lim; i--) {
      for (TxnRow r : byKey.get(keys[i])) {
        if (result.size() < lim) {
          result.add(r);
        }
      }
    }
    return result;
  }

  /** Date or Datetime to a local 'YYYY-MM-DD' (datatable date-local type). */
  public static String toDateString(Object value) {
    if (value == null) {
      return null;
    }
    // Check Date FIRST: a Date held in an Object passes both `instanceof Date` and
    // `instanceof Datetime` (verified in org 2026-11-13), while a Datetime fails
    // `instanceof Date`. Casting a Date to Datetime treats it as midnight GMT, and
    // .date() then shifts it to the previous day for users west of GMT.
    if (value instanceof Date) {
      return String.valueOf((Date) value);
    }
    if (value instanceof Datetime) {
      return String.valueOf(((Datetime) value).date());
    }
    return String.valueOf(value);
  }

  public static Decimal signed(Decimal amount, Boolean isCredit) {
    if (amount == null) {
      return null;
    }
    return isCredit ? amount.abs() : -amount.abs();
  }

  private static String lower(String s) {
    return s == null ? '' : s.toLowerCase();
  }

  private static Object get(SObject s, String fieldName) {
    return FinDemoAccountsController.safeGet(s, fieldName);
  }

  private static String relatedName(SObject s, String relationship) {
    Object rel = FinDemoAccountsController.safeGet(s, relationship);
    if (rel == null) {
      return null;
    }
    return (String) ((SObject) rel).get('Name');
  }
}
