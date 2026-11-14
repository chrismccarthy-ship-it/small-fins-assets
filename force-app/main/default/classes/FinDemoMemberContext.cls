/**
 * Resolves the member (Contact and Account) from the record the page is on,
 * so the same component works on Case, Contact and Person Account pages.
 * Type detection uses Id.getSObjectType(), not key prefixes.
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
        if (t == Case.SObjectType) {
            List<Case> rows = [SELECT Id, ContactId, AccountId FROM Case WHERE Id = :recordId WITH USER_MODE LIMIT 1];
            if (!rows.isEmpty()) {
                m.caseId = rows[0].Id;
                m.contactId = rows[0].ContactId;
                m.accountId = rows[0].AccountId;
            }
        } else if (t == Contact.SObjectType) {
            List<Contact> rows = [SELECT Id, AccountId FROM Contact WHERE Id = :recordId WITH USER_MODE LIMIT 1];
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
        if (m.accountId != null && FinDemoSchema.hasField('Account', 'IsPersonAccount')) {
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
}
