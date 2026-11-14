/**
 * Financial accounts held by the member. Reads the custom Financial_Account__c
 * object and, when the org has it, core FSC FinancialAccount via
 * FinancialAccountParty (balances from FinancialAccountBalance).
 */
public with sharing class FinDemoAccountsController {
    public static final String CUSTOM_OBJECT = 'Financial_Account__c';
    public static final String SOURCE_CUSTOM = 'Financial Account (custom)';
    public static final String SOURCE_CORE = 'Financial Account (FSC)';

    private static final Set<String> DEPOSIT_TYPES = new Set<String>{
        'checking', 'savings', 'money market', 'certificate of deposit', 'debit',
        'investment', 'investment account', 'brokerage', 'retirement'
    };
    private static final Set<String> LENDING_TYPES = new Set<String>{
        'credit card', 'home equity line of credit', 'personal loan', 'mortgage',
        'auto loan', 'automotive loan', 'automotive lease', 'loan'
    };

    public class AccountRow {
        @AuraEnabled public String id;
        @AuraEnabled public String name;
        @AuraEnabled public String recordUrl;
        @AuraEnabled public String accountType;
        @AuraEnabled public String status;
        @AuraEnabled public Decimal currentBalance;
        @AuraEnabled public Decimal availableBalance;
        @AuraEnabled public String last4;
        @AuraEnabled public String source;
        @AuraEnabled public String category;
    }

    public class AccountsResult {
        @AuraEnabled public List<AccountRow> rows = new List<AccountRow>();
        @AuraEnabled public Decimal depositTotal = 0;
        @AuraEnabled public Decimal lendingTotal = 0;
        @AuraEnabled public List<String> sources = new List<String>();
        @AuraEnabled public Boolean hasMember = false;
    }

    @AuraEnabled(cacheable=true)
    public static AccountsResult getFinancialAccounts(Id recordId) {
        try {
            return build(FinDemoMemberContext.resolve(recordId));
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not load financial accounts: ' + e.getMessage());
        }
    }

    public static AccountsResult build(FinDemoMemberContext.Member m) {
        AccountsResult result = new AccountsResult();
        result.hasMember = m.hasMember();
        if (!result.hasMember) {
            return result;
        }
        List<AccountRow> custom = customAccounts(m);
        List<AccountRow> core = coreAccounts(m);
        if (FinDemoSchema.hasObject(CUSTOM_OBJECT)) {
            result.sources.add(SOURCE_CUSTOM);
        }
        if (FinDemoSchema.hasObject('FinancialAccount')) {
            result.sources.add(SOURCE_CORE);
        }
        result.rows.addAll(custom);
        result.rows.addAll(core);
        for (AccountRow r : result.rows) {
            Decimal bal = r.currentBalance == null ? 0 : r.currentBalance;
            if (r.category == 'Deposit') {
                result.depositTotal += bal;
            } else if (r.category == 'Lending') {
                result.lendingTotal += bal;
            }
        }
        return result;
    }

    public static String categoryFor(String accountType) {
        String t = accountType == null ? '' : accountType.toLowerCase();
        if (DEPOSIT_TYPES.contains(t)) {
            return 'Deposit';
        }
        if (LENDING_TYPES.contains(t)) {
            return 'Lending';
        }
        return 'Other';
    }

    /** WHERE clause tying Financial_Account__c rows to the member. */
    private static List<String> customMemberConditions(FinDemoMemberContext.Member m) {
        List<String> conds = new List<String>();
        if (m.contactId != null && FinDemoSchema.hasField(CUSTOM_OBJECT, 'Contact__c')) {
            conds.add('Contact__c = :cid');
        }
        if (m.contactId != null && FinDemoSchema.isLookupTo(CUSTOM_OBJECT, 'Account_Holder__c', 'Contact')) {
            conds.add('Account_Holder__c = :cid');
        }
        if (m.isPersonAccount && m.accountId != null && FinDemoSchema.hasField(CUSTOM_OBJECT, 'Account__c')) {
            conds.add('Account__c = :aid');
        }
        return conds;
    }

    public static List<SObject> queryCustomAccounts(FinDemoMemberContext.Member m, List<String> fields) {
        if (!FinDemoSchema.hasObject(CUSTOM_OBJECT)) {
            return new List<SObject>();
        }
        List<String> conds = customMemberConditions(m);
        if (conds.isEmpty()) {
            return new List<SObject>();
        }
        Set<String> selectFields = new Set<String>{ 'Id' };
        selectFields.addAll(FinDemoSchema.accessibleFields(CUSTOM_OBJECT, fields));
        String soql = 'SELECT ' + String.join(new List<String>(selectFields), ', ') + ' FROM ' + CUSTOM_OBJECT +
            ' WHERE ' + String.join(conds, ' OR ') + ' ORDER BY CreatedDate ASC LIMIT 200';
        return Database.queryWithBinds(soql, new Map<String, Object>{ 'cid' => m.contactId, 'aid' => m.accountId }, AccessLevel.USER_MODE);
    }

    public static Set<Id> customAccountIds(FinDemoMemberContext.Member m) {
        Set<Id> ids = new Set<Id>();
        for (SObject s : queryCustomAccounts(m, new List<String>())) {
            ids.add(s.Id);
        }
        return ids;
    }

    private static List<AccountRow> customAccounts(FinDemoMemberContext.Member m) {
        List<AccountRow> rows = new List<AccountRow>();
        List<String> fields = new List<String>{
            'Name', 'Account_Type__c', 'Status__c', 'Current_Balance__c', 'Available_Balance__c',
            'Last_4_Digits__c', 'Account_Nickname__c'
        };
        for (SObject s : queryCustomAccounts(m, fields)) {
            AccountRow r = new AccountRow();
            r.id = s.Id;
            r.recordUrl = '/' + s.Id;
            r.name = (String) safeGet(s, 'Account_Nickname__c');
            if (String.isBlank(r.name)) {
                r.name = (String) safeGet(s, 'Name');
            }
            r.accountType = (String) safeGet(s, 'Account_Type__c');
            r.status = (String) safeGet(s, 'Status__c');
            r.currentBalance = (Decimal) safeGet(s, 'Current_Balance__c');
            r.availableBalance = (Decimal) safeGet(s, 'Available_Balance__c');
            r.last4 = (String) safeGet(s, 'Last_4_Digits__c');
            r.source = SOURCE_CUSTOM;
            r.category = categoryFor(r.accountType);
            rows.add(r);
        }
        return rows;
    }

    /** Core FSC FinancialAccount Ids linked to the member through FinancialAccountParty. */
    public static Set<Id> coreAccountIds(FinDemoMemberContext.Member m) {
        Set<Id> ids = new Set<Id>();
        if (!FinDemoSchema.hasObject('FinancialAccount') || !FinDemoSchema.hasObject('FinancialAccountParty')) {
            return ids;
        }
        List<String> conds = new List<String>();
        if (m.contactId != null && FinDemoSchema.hasField('FinancialAccountParty', 'ContactId')) {
            conds.add('ContactId = :cid');
        }
        if (m.isPersonAccount && m.accountId != null && FinDemoSchema.hasField('FinancialAccountParty', 'AccountId')) {
            conds.add('AccountId = :aid');
        }
        if (conds.isEmpty()) {
            return ids;
        }
        String soql = 'SELECT FinancialAccountId FROM FinancialAccountParty WHERE ' + String.join(conds, ' OR ') + ' LIMIT 200';
        for (SObject s : Database.queryWithBinds(soql, new Map<String, Object>{ 'cid' => m.contactId, 'aid' => m.accountId }, AccessLevel.USER_MODE)) {
            Id faId = (Id) s.get('FinancialAccountId');
            if (faId != null) {
                ids.add(faId);
            }
        }
        return ids;
    }

    private static List<AccountRow> coreAccounts(FinDemoMemberContext.Member m) {
        List<AccountRow> rows = new List<AccountRow>();
        Set<Id> ids = coreAccountIds(m);
        if (ids.isEmpty()) {
            return rows;
        }
        Set<String> selectFields = new Set<String>{ 'Id' };
        selectFields.addAll(FinDemoSchema.accessibleFields('FinancialAccount', new List<String>{ 'Name', 'Type', 'Status', 'FinancialAccountNumber' }));
        String soql = 'SELECT ' + String.join(new List<String>(selectFields), ', ') + ' FROM FinancialAccount WHERE Id IN :ids ORDER BY CreatedDate ASC';
        List<SObject> accounts = Database.queryWithBinds(soql, new Map<String, Object>{ 'ids' => ids }, AccessLevel.USER_MODE);
        Map<Id, Map<String, Decimal>> balances = coreBalances(ids);
        for (SObject s : accounts) {
            AccountRow r = new AccountRow();
            r.id = s.Id;
            r.recordUrl = '/' + s.Id;
            r.name = (String) safeGet(s, 'Name');
            r.accountType = (String) safeGet(s, 'Type');
            r.status = (String) safeGet(s, 'Status');
            String num = (String) safeGet(s, 'FinancialAccountNumber');
            r.last4 = String.isBlank(num) ? null : num.right(4);
            Map<String, Decimal> b = balances.get(s.Id);
            if (b != null) {
                r.currentBalance = firstNonNull(b, new List<String>{ 'Current Posted Balance', 'Total Balance', 'Principal Balance', 'Lease Balance', 'Cash Balance' });
                r.availableBalance = firstNonNull(b, new List<String>{ 'Available Balance', 'Available Credit' });
            }
            r.source = SOURCE_CORE;
            r.category = categoryFor(r.accountType);
            rows.add(r);
        }
        return rows;
    }

    /** Latest balance per (account, balance type). */
    private static Map<Id, Map<String, Decimal>> coreBalances(Set<Id> ids) {
        Map<Id, Map<String, Decimal>> result = new Map<Id, Map<String, Decimal>>();
        String obj = 'FinancialAccountBalance';
        if (!FinDemoSchema.hasObject(obj) || !FinDemoSchema.hasField(obj, 'Amount') || !FinDemoSchema.hasField(obj, 'Type')) {
            return result;
        }
        String orderBy = FinDemoSchema.hasField(obj, 'BalanceAsOfDate') ? 'BalanceAsOfDate DESC NULLS LAST' : 'CreatedDate DESC';
        String soql = 'SELECT FinancialAccountId, Type, Amount FROM ' + obj + ' WHERE FinancialAccountId IN :ids ORDER BY ' + orderBy + ' LIMIT 1000';
        for (SObject s : Database.queryWithBinds(soql, new Map<String, Object>{ 'ids' => ids }, AccessLevel.USER_MODE)) {
            Id faId = (Id) s.get('FinancialAccountId');
            String t = (String) s.get('Type');
            if (!result.containsKey(faId)) {
                result.put(faId, new Map<String, Decimal>());
            }
            if (t != null && !result.get(faId).containsKey(t)) {
                result.get(faId).put(t, (Decimal) s.get('Amount'));
            }
        }
        return result;
    }

    private static Decimal firstNonNull(Map<String, Decimal> values, List<String> keys) {
        for (String k : keys) {
            if (values.get(k) != null) {
                return values.get(k);
            }
        }
        return null;
    }

    /** Reads a field only if it was queried; avoids SObjectException on missing fields. */
    public static Object safeGet(SObject s, String fieldName) {
        Map<String, Object> populated = s.getPopulatedFieldsAsMap();
        return populated.containsKey(fieldName) ? populated.get(fieldName) : null;
    }
}
