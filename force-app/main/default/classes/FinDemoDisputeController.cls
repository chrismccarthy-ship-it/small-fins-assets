/**
 * Card dispute capture. The org decides the write target at runtime:
 *  - transaction mode: Credit_Card_Transaction__c has dispute fields and a
 *    'Disputed' status, so the transaction itself is updated.
 *  - case mode: no dispute fields, so a Case records the dispute (child of the
 *    page Case when launched from one). The transaction is not changed.
 *  - none: no card transaction object or no create/update access.
 */
public with sharing class FinDemoDisputeController {
    public static final String MODE_TRANSACTION = 'transaction';
    public static final String MODE_CASE = 'case';
    public static final String MODE_NONE = 'none';
    public static final String DISPUTED_STATUS = 'Disputed';

    private static final String CARD = FinDemoTransactionsController.CARD_OBJECT;
    private static final Set<String> NOT_ELIGIBLE = new Set<String>{
        'disputed', 'dispute under review', 'dispute resolved - credited', 'dispute resolved - denied',
        'declined', 'reversed', 'refunded', 'failed', 'cancelled'
    };
    private static final List<String> CASE_MODE_REASONS = new List<String>{
        'Unauthorized or fraudulent charge', 'Duplicate charge', 'Incorrect amount',
        'Goods or services not received', 'Not as described', 'Canceled recurring charge'
    };

    public class DisputeSetup {
        @AuraEnabled public String mode;
        @AuraEnabled public List<FinDemoSchema.Option> reasons = new List<FinDemoSchema.Option>();
        @AuraEnabled public List<FinDemoTransactionsController.TxnRow> transactions = new List<FinDemoTransactionsController.TxnRow>();
        @AuraEnabled public String message;
    }

    public class DisputeResult {
        @AuraEnabled public String mode;
        @AuraEnabled public String recordId;
        @AuraEnabled public String transactionId;
        @AuraEnabled public String caseNumber;
        @AuraEnabled public String message;
    }

    public static String resolveMode() {
        if (!FinDemoSchema.hasObject(CARD)) {
            return MODE_NONE;
        }
        if (FinDemoSchema.canUpdateField(CARD, 'Dispute_Reason__c') &&
            FinDemoSchema.canUpdateField(CARD, 'Transaction_Status__c') &&
            FinDemoSchema.picklistValues(CARD, 'Transaction_Status__c').contains(DISPUTED_STATUS)) {
            return MODE_TRANSACTION;
        }
        if (FinDemoSchema.canCreateObject('Case')) {
            return MODE_CASE;
        }
        return MODE_NONE;
    }

    @AuraEnabled(cacheable=true)
    public static DisputeSetup getDisputeSetup(Id recordId) {
        try {
            DisputeSetup setup = new DisputeSetup();
            setup.mode = resolveMode();
            FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
            if (setup.mode == MODE_NONE) {
                setup.message = 'Disputes are not available in this org.';
                return setup;
            }
            if (!m.hasMember()) {
                setup.mode = MODE_NONE;
                setup.message = 'No member is linked to this record.';
                return setup;
            }
            if (setup.mode == MODE_TRANSACTION) {
                setup.reasons = FinDemoSchema.picklistOptions(CARD, 'Dispute_Reason__c');
            } else {
                for (String r : CASE_MODE_REASONS) {
                    setup.reasons.add(new FinDemoSchema.Option(r, r));
                }
            }
            for (FinDemoTransactionsController.TxnRow r : FinDemoTransactionsController.cardRows(m, 50)) {
                if (!NOT_ELIGIBLE.contains(r.status == null ? '' : r.status.toLowerCase()) && setup.transactions.size() < 25) {
                    setup.transactions.add(r);
                }
            }
            if (setup.transactions.isEmpty()) {
                setup.message = 'No recent card transactions are eligible for a dispute.';
            }
            return setup;
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not load dispute options: ' + e.getMessage());
        }
    }

    @AuraEnabled
    public static DisputeResult fileDispute(Id recordId, Id transactionId, String reason, String details) {
        if (transactionId == null || String.isBlank(reason)) {
            throw FinDemoSchema.auraError('Choose a transaction and a reason.');
        }
        String mode = resolveMode();
        if (mode == MODE_NONE) {
            throw FinDemoSchema.auraError('Disputes are not available in this org.');
        }
        FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
        FinDemoTransactionsController.TxnRow txn = findMemberTransaction(m, transactionId);
        if (txn == null) {
            throw FinDemoSchema.auraError('That transaction does not belong to this member.');
        }
        try {
            return mode == MODE_TRANSACTION ? disputeTransaction(m, txn, reason, details) : disputeAsCase(m, txn, reason, details);
        } catch (Exception e) {
            throw FinDemoSchema.auraError('The dispute was not saved: ' + e.getMessage());
        }
    }

    private static FinDemoTransactionsController.TxnRow findMemberTransaction(FinDemoMemberContext.Member m, Id transactionId) {
        if (!m.hasMember()) {
            return null;
        }
        for (FinDemoTransactionsController.TxnRow r : FinDemoTransactionsController.cardRows(m, 200)) {
            if (r.id == String.valueOf(transactionId)) {
                return r;
            }
        }
        return null;
    }

    private static DisputeResult disputeTransaction(FinDemoMemberContext.Member m, FinDemoTransactionsController.TxnRow txn, String reason, String details) {
        if (!FinDemoSchema.picklistValues(CARD, 'Dispute_Reason__c').contains(reason)) {
            throw FinDemoSchema.auraError('Unknown dispute reason: ' + reason);
        }
        SObject s = FinDemoSchema.getType(CARD).newSObject((Id) txn.id);
        s.put('Transaction_Status__c', DISPUTED_STATUS);
        s.put('Dispute_Reason__c', reason);
        FinDemoSchema.putIfWritable(s, 'Dispute_Filed_Date__c', Date.today(), false);
        if (String.isNotBlank(details)) {
            String existing = String.isBlank(txn.notes) ? '' : txn.notes + '\n';
            FinDemoSchema.putIfWritable(s, FinDemoTransactionsController.NOTES_FIELD, (existing + 'Dispute: ' + details).left(32000), false);
        }
        if (m.caseId != null) {
            FinDemoSchema.putIfWritable(s, 'Related_Case__c', m.caseId, false);
        }
        Database.update(new List<SObject>{ s }, true, AccessLevel.USER_MODE);
        DisputeResult r = new DisputeResult();
        r.mode = MODE_TRANSACTION;
        r.recordId = txn.id;
        r.transactionId = txn.id;
        r.message = 'Dispute filed on ' + (String.isBlank(txn.description) ? 'the transaction' : txn.description) + '.';
        return r;
    }

    private static DisputeResult disputeAsCase(FinDemoMemberContext.Member m, FinDemoTransactionsController.TxnRow txn, String reason, String details) {
        Case c = new Case();
        c.ContactId = m.contactId;
        c.AccountId = m.accountId;
        String merchant = String.isBlank(txn.description) ? 'card transaction' : txn.description;
        String amount = txn.amount == null ? '' : ' ' + txn.amount.abs().setScale(2).format();
        c.Subject = ('Card dispute: ' + merchant + amount).left(255);
        c.Description = ('Reason: ' + reason +
            '\nTransaction: ' + (txn.name == null ? '' : txn.name) + ' (' + txn.id + ') on ' + txn.txnDate +
            (String.isBlank(details) ? '' : '\nDetails: ' + details)).left(32000);
        if (m.caseId != null) {
            c.ParentId = m.caseId;
        }
        if (FinDemoSchema.picklistValues('Case', 'Origin').contains('Phone')) {
            c.Origin = 'Phone';
        }
        if (FinDemoSchema.picklistValues('Case', 'Priority').contains('High')) {
            c.Priority = 'High';
        }
        Database.insert(new List<Case>{ c }, true, AccessLevel.USER_MODE);
        List<Case> saved = [SELECT Id, CaseNumber FROM Case WHERE Id = :c.Id WITH USER_MODE LIMIT 1];
        DisputeResult r = new DisputeResult();
        r.mode = MODE_CASE;
        r.recordId = c.Id;
        r.transactionId = txn.id;
        r.caseNumber = saved.isEmpty() ? null : saved[0].CaseNumber;
        r.message = 'Dispute case ' + (r.caseNumber == null ? '' : r.caseNumber + ' ') + 'opened for ' + merchant + '.';
        return r;
    }
}
