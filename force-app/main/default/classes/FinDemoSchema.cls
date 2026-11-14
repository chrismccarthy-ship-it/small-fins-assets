/**
 * Runtime schema checks so one source tree runs in orgs with different
 * FinServ data models (custom Financial_Account__c vs core FSC objects).
 * Every check also respects the running user's object and field access.
 */
public with sharing class FinDemoSchema {
    private static Map<String, Schema.SObjectType> globalDescribe;
    private static Map<String, Map<String, Schema.SObjectField>> fieldCache = new Map<String, Map<String, Schema.SObjectField>>();

    public class Option {
        @AuraEnabled
        public String label;
        @AuraEnabled
        public String value;
        public Option(String label, String value) {
            this.label = label;
            this.value = value;
        }
    }

    public static Schema.SObjectType getType(String objectName) {
        if (String.isBlank(objectName)) {
            return null;
        }
        if (globalDescribe == null) {
            globalDescribe = Schema.getGlobalDescribe();
        }
        return globalDescribe.get(objectName.toLowerCase());
    }

    public static Boolean hasObject(String objectName) {
        Schema.SObjectType t = getType(objectName);
        return t != null && t.getDescribe().isAccessible();
    }

    public static Boolean canCreateObject(String objectName) {
        Schema.SObjectType t = getType(objectName);
        return t != null && t.getDescribe().isCreateable();
    }

    public static Schema.DescribeFieldResult describeField(String objectName, String fieldName) {
        Schema.SObjectType t = getType(objectName);
        if (t == null || String.isBlank(fieldName)) {
            return null;
        }
        String key = objectName.toLowerCase();
        if (!fieldCache.containsKey(key)) {
            fieldCache.put(key, t.getDescribe().fields.getMap());
        }
        Schema.SObjectField f = fieldCache.get(key).get(fieldName.toLowerCase());
        return f == null ? null : f.getDescribe();
    }

    public static Boolean hasField(String objectName, String fieldName) {
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        return d != null && d.isAccessible();
    }

    public static Boolean canUpdateField(String objectName, String fieldName) {
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        return d != null && d.isAccessible() && d.isUpdateable();
    }

    public static Boolean canCreateField(String objectName, String fieldName) {
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        return d != null && d.isCreateable();
    }

    /** True when the field is a lookup that can point at the given object. */
    public static Boolean isLookupTo(String objectName, String fieldName, String targetObject) {
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        if (d == null || !d.isAccessible() || d.getType() != Schema.DisplayType.REFERENCE) {
            return false;
        }
        for (Schema.SObjectType t : d.getReferenceTo()) {
            if (t.getDescribe().getName().equalsIgnoreCase(targetObject)) {
                return true;
            }
        }
        return false;
    }

    /** Subset of candidate fields that exist and are readable. */
    public static List<String> accessibleFields(String objectName, List<String> candidates) {
        List<String> result = new List<String>();
        for (String f : candidates) {
            if (hasField(objectName, f)) {
                result.add(f);
            }
        }
        return result;
    }

    public static List<Option> picklistOptions(String objectName, String fieldName) {
        List<Option> result = new List<Option>();
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        if (d == null) {
            return result;
        }
        for (Schema.PicklistEntry p : d.getPicklistValues()) {
            if (p.isActive()) {
                result.add(new Option(p.getLabel(), p.getValue()));
            }
        }
        return result;
    }

    public static Set<String> picklistValues(String objectName, String fieldName) {
        Set<String> result = new Set<String>();
        for (Option o : picklistOptions(objectName, fieldName)) {
            result.add(o.value);
        }
        return result;
    }

    public static String defaultPicklistValue(String objectName, String fieldName) {
        Schema.DescribeFieldResult d = describeField(objectName, fieldName);
        if (d == null) {
            return null;
        }
        for (Schema.PicklistEntry p : d.getPicklistValues()) {
            if (p.isActive() && p.isDefaultValue()) {
                return p.getValue();
            }
        }
        return null;
    }

    /** Puts a value only when the field exists and the user may write it. */
    public static Boolean putIfWritable(SObject record, String fieldName, Object value, Boolean isInsert) {
        String objectName = record.getSObjectType().getDescribe().getName();
        Boolean ok = isInsert ? canCreateField(objectName, fieldName) : canUpdateField(objectName, fieldName);
        if (ok) {
            record.put(fieldName, value);
        }
        return ok;
    }

    public static AuraHandledException auraError(String message) {
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }
}
