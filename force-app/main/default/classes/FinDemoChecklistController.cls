/**
 * Onboarding / document checklist. Uses DocumentChecklistItem when the member
 * has items, otherwise the member's Tasks (TaskSubtype = Task, optional subject
 * prefix filter, one item per subject so repeated demo runs do not duplicate).
 */
public with sharing class FinDemoChecklistController {
    public static final String SOURCE_DCI = 'DocumentChecklistItem';
    public static final String SOURCE_TASK = 'Task';

    public class Item {
        @AuraEnabled public String id;
        @AuraEnabled public String label;
        @AuraEnabled public String detail;
        @AuraEnabled public Date dueDate;
        @AuraEnabled public Boolean done = false;
        @AuraEnabled public Boolean required = false;
    }

    public class Checklist {
        @AuraEnabled public String source;
        @AuraEnabled public List<Item> items = new List<Item>();
        @AuraEnabled public Integer total = 0;
        @AuraEnabled public Integer completed = 0;
        @AuraEnabled public Integer percent = 0;
        @AuraEnabled public Boolean canEdit = false;
        @AuraEnabled public Boolean hasMember = false;
    }

    @AuraEnabled(cacheable=true)
    public static Checklist getChecklist(Id recordId, String subjectFilter, Integer maxItems) {
        try {
            Integer lim = (maxItems == null || maxItems < 1) ? 10 : Math.min(maxItems, 50);
            FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
            Checklist c = new Checklist();
            c.hasMember = m.hasMember();
            if (!c.hasMember) {
                return c;
            }
            List<Item> items = documentItems(m, subjectFilter, lim);
            if (!items.isEmpty()) {
                c.source = SOURCE_DCI;
                c.canEdit = FinDemoSchema.canUpdateField(SOURCE_DCI, 'Status');
            } else {
                items = taskItems(m, subjectFilter, lim);
                c.source = SOURCE_TASK;
                c.canEdit = FinDemoSchema.canUpdateField(SOURCE_TASK, 'Status');
            }
            c.items = items;
            c.total = items.size();
            for (Item i : items) {
                if (i.done) {
                    c.completed++;
                }
            }
            c.percent = c.total == 0 ? 0 : (Integer) Math.floor((c.completed * 100.0) / c.total);
            return c;
        } catch (Exception e) {
            throw FinDemoSchema.auraError('Could not load the checklist: ' + e.getMessage());
        }
    }

    @AuraEnabled
    public static void setItemStatus(Id itemId, Boolean done) {
        if (itemId == null) {
            throw FinDemoSchema.auraError('Missing checklist item.');
        }
        Boolean isDone = done == true;
        Schema.SObjectType t = itemId.getSObjectType();
        String objectName = t.getDescribe().getName();
        String status;
        if (objectName == SOURCE_TASK) {
            status = isDone ? closedTaskStatus() : openTaskStatus();
        } else if (objectName == SOURCE_DCI) {
            status = isDone ? 'Accepted' : 'New';
        } else {
            throw FinDemoSchema.auraError('Unsupported checklist item.');
        }
        if (!FinDemoSchema.canUpdateField(objectName, 'Status')) {
            throw FinDemoSchema.auraError('You do not have permission to update this item.');
        }
        SObject s = t.newSObject(itemId);
        s.put('Status', status);
        try {
            Database.update(new List<SObject>{ s }, true, AccessLevel.USER_MODE);
        } catch (Exception e) {
            throw FinDemoSchema.auraError('The item was not updated: ' + e.getMessage());
        }
    }

    public static String closedTaskStatus() {
        Set<String> values = FinDemoSchema.picklistValues(SOURCE_TASK, 'Status');
        if (values.contains('Completed')) {
            return 'Completed';
        }
        List<TaskStatus> closed = [SELECT MasterLabel FROM TaskStatus WHERE IsClosed = true ORDER BY SortOrder LIMIT 1];
        return closed.isEmpty() ? 'Completed' : closed[0].MasterLabel;
    }

    public static String openTaskStatus() {
        String d = FinDemoSchema.defaultPicklistValue(SOURCE_TASK, 'Status');
        if (d != null) {
            return d;
        }
        return FinDemoSchema.picklistValues(SOURCE_TASK, 'Status').contains('Not Started') ? 'Not Started' : 'Open';
    }

    private static List<Item> documentItems(FinDemoMemberContext.Member m, String subjectFilter, Integer lim) {
        List<Item> items = new List<Item>();
        if (!FinDemoSchema.hasObject(SOURCE_DCI) || !FinDemoSchema.hasField(SOURCE_DCI, 'Status')) {
            return items;
        }
        Set<Id> parents = new Set<Id>();
        for (Id i : new List<Id>{ m.contactId, m.accountId, m.caseId }) {
            if (i != null) {
                parents.add(i);
            }
        }
        List<String> conds = new List<String>();
        if (FinDemoSchema.hasField(SOURCE_DCI, 'ParentRecordId') && !parents.isEmpty()) {
            conds.add('ParentRecordId IN :parents');
        }
        if (m.contactId != null && FinDemoSchema.hasField(SOURCE_DCI, 'WhoId')) {
            conds.add('WhoId = :cid');
        }
        if (conds.isEmpty()) {
            return items;
        }
        Set<String> fields = new Set<String>{ 'Id', 'Name', 'Status' };
        fields.addAll(FinDemoSchema.accessibleFields(SOURCE_DCI, new List<String>{ 'Instruction', 'IsRequired' }));
        String soql = 'SELECT ' + String.join(new List<String>(fields), ', ') + ' FROM ' + SOURCE_DCI +
            ' WHERE (' + String.join(conds, ' OR ') + ')' +
            (String.isBlank(subjectFilter) ? '' : ' AND Name LIKE :filter') +
            ' ORDER BY CreatedDate ASC LIMIT :lim';
        Map<String, Object> binds = new Map<String, Object>{
            'parents' => parents, 'cid' => m.contactId, 'filter' => likePrefix(subjectFilter), 'lim' => lim
        };
        for (SObject s : Database.queryWithBinds(soql, binds, AccessLevel.USER_MODE)) {
            Item i = new Item();
            i.id = s.Id;
            i.label = (String) s.get('Name');
            i.detail = (String) FinDemoAccountsController.safeGet(s, 'Instruction');
            i.done = (String) s.get('Status') == 'Accepted';
            i.required = FinDemoAccountsController.safeGet(s, 'IsRequired') == true;
            items.add(i);
        }
        return items;
    }

    private static List<Item> taskItems(FinDemoMemberContext.Member m, String subjectFilter, Integer lim) {
        List<Item> items = new List<Item>();
        List<String> conds = new List<String>();
        Set<Id> whatIds = new Set<Id>();
        if (m.contactId != null) {
            conds.add('WhoId = :cid');
        }
        if (m.caseId != null) {
            whatIds.add(m.caseId);
        }
        if (m.accountId != null && m.isPersonAccount) {
            whatIds.add(m.accountId);
        }
        if (!whatIds.isEmpty()) {
            conds.add('WhatId IN :whatIds');
        }
        if (conds.isEmpty()) {
            return items;
        }
        String soql = 'SELECT Id, Subject, Description, ActivityDate, IsClosed FROM Task WHERE (' + String.join(conds, ' OR ') + ')';
        if (FinDemoSchema.hasField(SOURCE_TASK, 'TaskSubtype')) {
            soql += ' AND TaskSubtype = \'Task\'';
        }
        if (String.isNotBlank(subjectFilter)) {
            soql += ' AND Subject LIKE :filter';
        }
        soql += ' ORDER BY CreatedDate DESC LIMIT 500';
        Map<String, Object> binds = new Map<String, Object>{
            'cid' => m.contactId, 'whatIds' => whatIds, 'filter' => likePrefix(subjectFilter)
        };
        Set<String> seen = new Set<String>();
        List<Item> unique = new List<Item>();
        for (SObject s : Database.queryWithBinds(soql, binds, AccessLevel.USER_MODE)) {
            String subject = (String) s.get('Subject');
            String key = subject == null ? String.valueOf(s.Id) : subject.trim().toLowerCase();
            if (seen.contains(key)) {
                continue;
            }
            seen.add(key);
            Item i = new Item();
            i.id = s.Id;
            i.label = String.isBlank(subject) ? 'Untitled task' : subject;
            i.detail = (String) s.get('Description');
            i.dueDate = (Date) s.get('ActivityDate');
            i.done = (Boolean) s.get('IsClosed');
            unique.add(i);
        }
        unique = sortByDueDate(unique);
        for (Item i : unique) {
            if (items.size() < lim) {
                items.add(i);
            }
        }
        return items;
    }

    /** Earliest due first; items without a due date last. */
    public static List<Item> sortByDueDate(List<Item> items) {
        List<Item> dated = new List<Item>();
        List<Item> undated = new List<Item>();
        for (Item i : items) {
            if (i.dueDate == null) {
                undated.add(i);
            } else {
                dated.add(i);
            }
        }
        // insertion sort, lists are small (<= 500)
        for (Integer a = 1; a < dated.size(); a++) {
            Item cur = dated[a];
            Integer b = a - 1;
            while (b >= 0 && dated[b].dueDate > cur.dueDate) {
                dated[b + 1] = dated[b];
                b--;
            }
            dated[b + 1] = cur;
        }
        dated.addAll(undated);
        return dated;
    }

    private static String likePrefix(String filter) {
        return String.isBlank(filter) ? '%' : filter.trim() + '%';
    }
}
