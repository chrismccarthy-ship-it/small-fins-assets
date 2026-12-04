/**
 * Resolves the member (Contact and Account) from the record the page is on,
 * so the same component works on Case, Contact, Account (including Person
 * Account), VoiceCall and MessagingSession pages. VoiceCall and
 * MessagingSession are read with dynamic SOQL so orgs without Service Cloud
 * Voice or Messaging still compile. Type detection uses Id.getSObjectType(),
 * not key prefixes.
 */
public with sharing class FinDemoMemberContext {
  public class Member {
    public Id recordId;
    public Id contactId;
    public Id accountId;
    public Id caseId;
    public Boolean isPersonAccount = false;
    public Boolean hasMember() {
      return contactId != null || (accountId != null && isPersonAccount);
    }
  }

  public static Member resolve(Id recordId) {
    Member m = new Member();
    m.recordId = recordId;
    if (recordId == null) {
      return m;
    }
    Schema.SObjectType t = recordId.getSObjectType();
    String objectName = t.getDescribe().getName();
    if (CONVERSATION_FIELDS.containsKey(objectName)) {
      return resolveConversation(recordId, objectName);
    }
    if (t == Case.SObjectType) {
      List<Case> rows = [
        SELECT Id, ContactId, AccountId
        FROM Case
        WHERE Id = :recordId
        WITH USER_MODE
        LIMIT 1
      ];
      if (!rows.isEmpty()) {
        m.caseId = rows[0].Id;
        m.contactId = rows[0].ContactId;
        m.accountId = rows[0].AccountId;
      }
    } else if (t == Contact.SObjectType) {
      List<Contact> rows = [
        SELECT Id, AccountId
        FROM Contact
        WHERE Id = :recordId
        WITH USER_MODE
        LIMIT 1
      ];
      if (!rows.isEmpty()) {
        m.contactId = rows[0].Id;
        m.accountId = rows[0].AccountId;
      }
    } else if (t == Account.SObjectType) {
      m.accountId = recordId;
      if (FinDemoSchema.hasField('Account', 'PersonContactId')) {
        List<SObject> rows = Database.queryWithBinds(
          'SELECT PersonContactId FROM Account WHERE Id = :rid LIMIT 1',
          new Map<String, Object>{ 'rid' => recordId },
          AccessLevel.USER_MODE
        );
        if (!rows.isEmpty()) {
          m.contactId = (Id) rows[0].get('PersonContactId');
        }
      }
    }
    if (
      m.accountId != null &&
      FinDemoSchema.hasField('Account', 'IsPersonAccount')
    ) {
      List<SObject> rows = Database.queryWithBinds(
        'SELECT IsPersonAccount FROM Account WHERE Id = :aid LIMIT 1',
        new Map<String, Object>{ 'aid' => m.accountId },
        AccessLevel.USER_MODE
      );
      if (!rows.isEmpty()) {
        m.isPersonAccount = (Boolean) rows[0].get('IsPersonAccount');
      }
    }
    return m;
  }

  /**
   * Lookup fields checked on conversation records, in priority order. Only the
   * fields the org has (and the user can read) are queried. Custom Contact__c
   * and Case__c are common SDO additions; RelatedRecordId is polymorphic.
   */
  @TestVisible
  private static final Map<String, List<String>> CONVERSATION_FIELDS = new Map<String, List<String>>{
    'VoiceCall' => new List<String>{
      'Contact__c',
      'RelatedRecordId',
      'Case__c',
      'EndUserId'
    },
    'MessagingSession' => new List<String>{
      'EndUserContactId',
      'Contact__c',
      'EndUserAccountId',
      'CaseId',
      'MessagingEndUserId'
    }
  };

  private static Member resolveConversation(Id recordId, String objectName) {
    Member empty = new Member();
    empty.recordId = recordId;
    List<String> fields = new List<String>();
    for (String f : CONVERSATION_FIELDS.get(objectName)) {
      if (FinDemoSchema.hasField(objectName, f)) {
        fields.add(f);
      }
    }
    if (fields.isEmpty()) {
      return empty;
    }
    List<SObject> rows = Database.queryWithBinds(
      'SELECT ' +
        String.join(fields, ', ') +
        ' FROM ' +
        objectName +
        ' WHERE Id = :rid LIMIT 1',
      new Map<String, Object>{ 'rid' => recordId },
      AccessLevel.USER_MODE
    );
    if (rows.isEmpty()) {
      return empty;
    }
    Ids found = new Ids();
    for (String f : fields) {
      found.add((Id) rows[0].get(f));
    }
    if (found.contactId == null && found.endUserId != null) {
      addEndUser(found);
    }
    return fromIds(recordId, found);
  }

  /** Contact first, then Account, then the linked Case's member. The Case is kept for disputes. */
  @TestVisible
  private static Member fromIds(Id recordId, Ids found) {
    Id start = found.contactId != null
      ? found.contactId
      : (found.accountId != null ? found.accountId : found.caseId);
    if (start == null) {
      Member empty = new Member();
      empty.recordId = recordId;
      return empty;
    }
    Member m = resolve(start);
    m.recordId = recordId;
    if (found.caseId != null) {
      m.caseId = found.caseId;
    }
    return m;
  }

  /** Messaging end users carry the Contact and Account once the rep links them. */
  private static void addEndUser(Ids found) {
    List<String> fields = new List<String>();
    for (String f : new List<String>{ 'ContactId', 'AccountId' }) {
      if (FinDemoSchema.hasField('MessagingEndUser', f)) {
        fields.add(f);
      }
    }
    if (fields.isEmpty()) {
      return;
    }
    List<SObject> rows = Database.queryWithBinds(
      'SELECT ' +
        String.join(fields, ', ') +
        ' FROM MessagingEndUser WHERE Id = :eid LIMIT 1',
      new Map<String, Object>{ 'eid' => found.endUserId },
      AccessLevel.USER_MODE
    );
    if (!rows.isEmpty()) {
      for (String f : fields) {
        found.add((Id) rows[0].get(f));
      }
    }
  }

  /** First non-null Id of each type wins, so field order sets priority. */
  @TestVisible
  private class Ids {
    public Id contactId;
    public Id accountId;
    public Id caseId;
    public Id endUserId;
    public void add(Id v) {
      if (v == null) {
        return;
      }
      Schema.SObjectType vt = v.getSObjectType();
      if (vt == Contact.SObjectType) {
        contactId = contactId == null ? v : contactId;
      } else if (vt == Account.SObjectType) {
        accountId = accountId == null ? v : accountId;
      } else if (vt == Case.SObjectType) {
        caseId = caseId == null ? v : caseId;
      } else if (vt.getDescribe().getName() == 'MessagingEndUser') {
        endUserId = endUserId == null ? v : endUserId;
      }
    }
  }
}
