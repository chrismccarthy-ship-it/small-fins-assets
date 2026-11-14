/**
 * Rollups for the Member 360 card. Contact fields are read by the LWC with
 * getRecord; this class resolves the Contact from the page record and adds
 * cross-object numbers (relationship totals, products, open cases, tier).
 */
public with sharing class FinDemoMemberController {
    public class MemberSummary {
        @AuraEnabled public String contactId;
        @AuraEnabled public String tier;
        @AuraEnabled public String tierSource;
        @AuraEnabled public Decimal depositTotal = 0;
        @AuraEnabled public Decimal lendingTotal = 0;
        @AuraEnabled public Integer productCount = 0;
        @AuraEnabled public Integer openCaseCount = 0;
        @AuraEnabled public Datetime lastContact;
    }

    @AuraEnabled(cacheable=true)
    public static MemberSummary getMemberSummary(Id recordId) {
        try {
            FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
            MemberSummary s = new MemberSummary();
            if (m.contactId == null) {
                return s;
            }
            s.contactId = m.contactId;
            FinDemoAccountsController.AccountsResult accounts = FinDemoAccountsController.build(m);
            s.depositTotal = accounts.depositTotal;
            s.lendingTotal = accounts.lendingTotal;
            s.productCount = accounts.rows.size();
            s.openCaseCount = [SELECT COUNT() FROM Case WHERE ContactId = :m.contactId AND IsClosed = false WITH USER_MODE];
            s.lastContact = lastContact(m.contactId);
            applyTier(s, m);
            return s;
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not load the member summary: ' + e.getMessage());
        }
    }

    /** Account.Tier__c when populated, otherwise a demo tier derived from deposits. */
    public static void applyTier(MemberSummary s, FinDemoMemberContext.Member m) {
        if (m.accountId != null && FinDemoSchema.hasField('Account', 'Tier__c')) {
            List<SObject> rows = Database.queryWithBinds(
                'SELECT Tier__c FROM Account WHERE Id = :aid LIMIT 1',
                new Map<String, Object>{ 'aid' => m.accountId },
                AccessLevel.USER_MODE
            );
            String tier = rows.isEmpty() ? null : (String) rows[0].get('Tier__c');
            if (String.isNotBlank(tier)) {
                s.tier = 'Tier ' + tier;
                s.tierSource = 'Account.Tier__c';
                return;
            }
        }
        if (s.productCount == 0) {
            return;
        }
        s.tier = derivedTier(s.depositTotal);
        s.tierSource = 'derived';
    }

    public static String derivedTier(Decimal deposits) {
        Decimal d = deposits == null ? 0 : deposits;
        if (d >= 1000000) {
            return 'Private Client';
        }
        if (d >= 100000) {
            return 'Premier';
        }
        if (d >= 10000) {
            return 'Preferred';
        }
        return 'Standard';
    }

    /** Most recent Case or Task touching the member. */
    private static Datetime lastContact(Id contactId) {
        Datetime latest;
        for (Case c : [SELECT CreatedDate FROM Case WHERE ContactId = :contactId WITH USER_MODE ORDER BY CreatedDate DESC LIMIT 1]) {
            latest = c.CreatedDate;
        }
        for (Task t : [SELECT CreatedDate FROM Task WHERE WhoId = :contactId WITH USER_MODE ORDER BY CreatedDate DESC LIMIT 1]) {
            if (latest == null || t.CreatedDate > latest) {
                latest = t.CreatedDate;
            }
        }
        return latest;
    }
}
