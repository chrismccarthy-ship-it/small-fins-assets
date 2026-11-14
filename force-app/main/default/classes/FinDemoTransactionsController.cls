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

    private static final Set<String> CARD_CREDIT_TYPES = new Set<String>{ 'payment', 'refund', 'reward redemption' };
    private static final Set<String> BANK_CREDIT_TYPES = new Set<String>{ 'deposit', 'transfer in', 'ach credit', 'wire in', 'interest' };

    public class TxnRow {
        @AuraEnabled public String id;
        @AuraEnabled public String objectApiName;
        @AuraEnabled public String recordUrl;
        @AuraEnabled public String name;
        @AuraEnabled public String txnDate;
        @AuraEnabled public String description;
        @AuraEnabled public String category;
        @AuraEnabled public String txnType;
        @AuraEnabled public String status;
        @AuraEnabled public Decimal amount;
        @AuraEnabled public String accountName;
        @AuraEnabled public String notes;
        @AuraEnabled public String source;
    }

    public class TxnResult {
        @AuraEnabled public List<TxnRow> rows = new List<TxnRow>();
        @AuraEnabled public Boolean notesEditable = false;
        @AuraEnabled public List<String> sources = new List<String>();
        @AuraEnabled public Boolean hasMember = false;
    }

    public class NoteDraft {
        public String id;
        public String notes;
    }

    @AuraEnabled(cacheable=true)
    public static TxnResult getTransactions(Id recordId, String source, Integer maxRows) {
        try {
            String src = String.isBlank(source) ? 'Card' : source;
            Integer lim = (maxRows == null || maxRows < 1) ? 50 : Math.min(maxRows, 200);
            FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
            TxnResult result = new TxnResult();
            result.hasMember = m.hasMember();
            if (!result.hasMember) {
                return result;
            }
            if (src == 'Card' || src == 'All') {
                result.rows.addAll(cardRows(m, lim));
                if (FinDemoSchema.hasObject(CARD_OBJECT)) {
                    result.sources.add('Card');
                }
            }
            if (src == 'Bank' || src == 'All') {
                result.rows.addAll(bankRows(m, lim));
                result.rows.addAll(coreRows(m, lim));
                if (FinDemoSchema.hasObject(BANK_OBJECT) || FinDemoSchema.hasObject(CORE_OBJECT)) {
                    result.sources.add('Bank');
                }
            }
            result.rows = newestFirst(result.rows, lim);
            result.notesEditable = src == 'Card' && FinDemoSchema.canUpdateField(CARD_OBJECT, NOTES_FIELD);
            return result;
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not load transactions: ' + e.getMessage());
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
            drafts = (List<NoteDraft>) JSON.deserialize(String.isBlank(draftsJson) ? '[]' : draftsJson, List<NoteDraft>.class);
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not read the edited values.');
        }
        Schema.SObjectType cardType = FinDemoSchema.getType(CARD_OBJECT);
        List<SObject> updates = new List<SObject>();
        for (NoteDraft d : drafts) {
            Id rid = Id.valueOf(d.id);
            if (rid.getSObjectType() != cardType) {
                throw FinDemoSchema.auraError('Only card transaction notes can be edited.');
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

    public static List<TxnRow> cardRows(FinDemoMemberContext.Member m, Integer lim) {
        List<TxnRow> rows = new List<TxnRow>();
        if (!FinDemoSchema.hasObject(CARD_OBJECT)) {
            return rows;
        }
        List<String> conds = new List<String>();
        if (m.contactId != null && FinDemoSchema.hasField(CARD_OBJECT, 'Contact__c')) {
            conds.add('Contact__c = :cid');
        }
        Set<Id> faIds = FinDemoAccountsController.customAccountIds(m);
        Boolean hasFa = FinDemoSchema.hasField(CARD_OBJECT, 'Financial_Account__c');
        if (hasFa && !faIds.isEmpty()) {
            conds.add('Financial_Account__c IN :faIds');
        }
        if (conds.isEmpty()) {
            return rows;
        }
        Set<String> fields = new Set<String>{ 'Id' };
        fields.addAll(FinDemoSchema.accessibleFields(CARD_OBJECT, new List<String>{
            'Name', 'Transaction_Date__c', 'Vendor_Name__c', 'Vendor_Category__c', 'Transaction_Type__c',
            'Transaction_Status__c', 'Amount__c', NOTES_FIELD
        }));
        if (hasFa) {
            fields.add('Financial_Account__r.Name');
        }
        String orderBy = FinDemoSchema.hasField(CARD_OBJECT, 'Transaction_Date__c') ? 'Transaction_Date__c DESC NULLS LAST' : 'CreatedDate DESC';
        String soql = 'SELECT ' + String.join(new List<String>(fields), ', ') + ' FROM ' + CARD_OBJECT +
            ' WHERE ' + String.join(conds, ' OR ') + ' ORDER BY ' + orderBy + ' LIMIT :lim';
        for (SObject s : Database.queryWithBinds(soql, new Map<String, Object>{ 'cid' => m.contactId, 'faIds' => faIds, 'lim' => lim }, AccessLevel.USER_MODE)) {
            TxnRow r = baseRow(s, CARD_OBJECT, 'Card');
            r.txnDate = toDateString(get(s, 'Transaction_Date__c'));
            r.description = (String) get(s, 'Vendor_Name__c');
            r.category = (String) get(s, 'Vendor_Category__c');
            r.txnType = (String) get(s, 'Transaction_Type__c');
            r.status = (String) get(s, 'Transaction_Status__c');
            r.amount = signed((Decimal) get(s, 'Amount__c'), CARD_CREDIT_TYPES.contains(lower(r.txnType)));
            r.notes = (String) get(s, NOTES_FIELD);
            r.accountName = relatedName(s, 'Financial_Account__r');
            rows.add(r);
        }
        return rows;
    }

    private static List<TxnRow> bankRows(FinDemoMemberContext.Member m, Integer lim) {
        List<TxnRow> rows = new List<TxnRow>();
        if (!FinDemoSchema.hasObject(BANK_OBJECT) || !FinDemoSchema.hasField(BANK_OBJECT, 'Financial_Account__c')) {
            return rows;
        }
        Set<Id> faIds = FinDemoAccountsController.customAccountIds(m);
        if (faIds.isEmpty()) {
            return rows;
        }
        Set<String> fields = new Set<String>{ 'Id', 'Financial_Account__r.Name' };
        fields.addAll(FinDemoSchema.accessibleFields(BANK_OBJECT, new List<String>{
            'Name', 'Transaction_Date__c', 'Description__c', 'Counterparty__c', 'Type__c', 'Status__c', 'Amount__c', 'Channel__c'
        }));
        String orderBy = FinDemoSchema.hasField(BANK_OBJECT, 'Transaction_Date__c') ? 'Transaction_Date__c DESC NULLS LAST' : 'CreatedDate DESC';
        String soql = 'SELECT ' + String.join(new List<String>(fields), ', ') + ' FROM ' + BANK_OBJECT +
            ' WHERE Financial_Account__c IN :faIds ORDER BY ' + orderBy + ' LIMIT :lim';
        for (SObject s : Database.queryWithBinds(soql, new Map<String, Object>{ 'faIds' => faIds, 'lim' => lim }, AccessLevel.USER_MODE)) {
            TxnRow r = baseRow(s, BANK_OBJECT, 'Bank');
            r.txnDate = toDateString(get(s, 'Transaction_Date__c'));
            String descText = (String) get(s, 'Description__c');
            r.description = String.isBlank(descText) ? (String) get(s, 'Counterparty__c') : descText;
            r.category = (String) get(s, 'Channel__c');
            r.txnType = (String) get(s, 'Type__c');
            r.status = (String) get(s, 'Status__c');
            r.amount = signed((Decimal) get(s, 'Amount__c'), BANK_CREDIT_TYPES.contains(lower(r.txnType)));
            r.accountName = relatedName(s, 'Financial_Account__r');
            rows.add(r);
        }
        return rows;
    }

    private static List<TxnRow> coreRows(FinDemoMemberContext.Member m, Integer lim) {
        List<TxnRow> rows = new List<TxnRow>();
        if (!FinDemoSchema.hasObject(CORE_OBJECT)) {
            return rows;
        }
        Set<Id> ids = FinDemoAccountsController.coreAccountIds(m);
        if (ids.isEmpty()) {
            return rows;
        }
        Set<String> fields = new Set<String>{ 'Id', 'FinancialAccount.Name' };
        fields.addAll(FinDemoSchema.accessibleFields(CORE_OBJECT, new List<String>{
            'Name', 'TransactionDate', 'Description', 'Type', 'Status', 'Amount', 'DebitCreditIndicator'
        }));
        String soql = 'SELECT ' + String.join(new List<String>(fields), ', ') + ' FROM ' + CORE_OBJECT +
            ' WHERE FinancialAccountId IN :ids ORDER BY TransactionDate DESC NULLS LAST LIMIT :lim';
        for (SObject s : Database.queryWithBinds(soql, new Map<String, Object>{ 'ids' => ids, 'lim' => lim }, AccessLevel.USER_MODE)) {
            TxnRow r = baseRow(s, CORE_OBJECT, 'Bank');
            r.txnDate = toDateString(get(s, 'TransactionDate'));
            r.description = (String) get(s, 'Description');
            r.txnType = (String) get(s, 'Type');
            r.status = (String) get(s, 'Status');
            r.amount = signed((Decimal) get(s, 'Amount'), lower((String) get(s, 'DebitCreditIndicator')) == 'credit');
            r.accountName = relatedName(s, 'FinancialAccount');
            rows.add(r);
        }
        return rows;
    }

    private static TxnRow baseRow(SObject s, String objectApiName, String source) {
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
