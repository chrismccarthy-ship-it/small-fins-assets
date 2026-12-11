/**
 * Data for the configurable Customer 360 sections of finDemoMember360:
 * opportunities, cases, applications, marketing campaigns, web and portal engagement insights and
 * the metric trend series. Only the sections the caller asks for are queried.
 *
 * Engagement data comes from Member_Metric__c (monthly values) and
 * Member_Web_Event__c (visits and page views). When those objects are
 * missing or hold nothing for the member, a deterministic sample is generated
 * from the contact Id so the component still renders in a fresh org. Sample
 * data is flagged (isSample) so the UI can label it.
 */
public with sharing class FinDemoC360Controller {
  public class Request {
    public List<String> sections = new List<String>();
    public Integer opportunityLimit = 5;
    public Boolean openOpportunitiesOnly = false;
    public Integer campaignLimit = 5;
    public Integer caseLimit = 5;
    public Boolean openCasesOnly = false;
    public Integer applicationLimit = 5;
    public Integer months = 24;
    public List<String> metricKeys = new List<String>{ 'engagement_rate', 'csat', 'nps' };
    public Integer activityDays = 30;
    public Boolean sampleWhenEmpty = true;
  }

  public class OpportunityRow {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String name;
    @AuraEnabled
    public String stage;
    @AuraEnabled
    public Decimal amount;
    @AuraEnabled
    public Date closeDate;
    @AuraEnabled
    public Decimal probability;
    @AuraEnabled
    public Boolean isClosed;
    @AuraEnabled
    public Boolean isWon;
    @AuraEnabled
    public String accountName;
    @AuraEnabled
    public Id accountId;
    @AuraEnabled
    public String ownerName;
    @AuraEnabled
    public Id ownerId;
  }

  public class CaseRow {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String caseNumber;
    @AuraEnabled
    public String subject;
    @AuraEnabled
    public String status;
    @AuraEnabled
    public String priority;
    @AuraEnabled
    public String origin;
    @AuraEnabled
    public Datetime createdDate;
    @AuraEnabled
    public Boolean isClosed;
    @AuraEnabled
    public String ownerName;
    @AuraEnabled
    public Id ownerId;
  }

  public class ApplicationRow {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String name;
    @AuraEnabled
    public String title;
    @AuraEnabled
    public String stage;
    @AuraEnabled
    public String applicationStatus;
    @AuraEnabled
    public Date submissionDate;
    @AuraEnabled
    public Date dueDate;
  }

  public class CampaignRow {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String name;
    @AuraEnabled
    public String type;
    @AuraEnabled
    public String campaignStatus;
    @AuraEnabled
    public String memberStatus;
    @AuraEnabled
    public Boolean hasResponded;
    @AuraEnabled
    public Date startDate;
    @AuraEnabled
    public Date respondedDate;
  }

  public class Point {
    @AuraEnabled
    public Date period;
    @AuraEnabled
    public Decimal value;
    public Point(Date period, Decimal value) {
      this.period = period;
      this.value = value;
    }
  }

  public class Series {
    @AuraEnabled
    public String key;
    @AuraEnabled
    public List<Point> points = new List<Point>();
  }

  public class Engagement {
    @AuraEnabled
    public Decimal engagementRate;
    @AuraEnabled
    public Integer visitsLastPeriod = 0;
    @AuraEnabled
    public Integer pageViewsLastPeriod = 0;
    @AuraEnabled
    public List<String> viewing = new List<String>();
    @AuraEnabled
    public Datetime lastVisitAt;
  }

  public class C360Data {
    @AuraEnabled
    public Id contactId;
    @AuraEnabled
    public List<OpportunityRow> opportunities = new List<OpportunityRow>();
    @AuraEnabled
    public Integer opportunityTotal = 0;
    @AuraEnabled
    public List<CaseRow> cases = new List<CaseRow>();
    @AuraEnabled
    public Integer caseTotal = 0;
    @AuraEnabled
    public List<ApplicationRow> applications = new List<ApplicationRow>();
    @AuraEnabled
    public Integer applicationTotal = 0;
    @AuraEnabled
    public List<CampaignRow> campaigns = new List<CampaignRow>();
    @AuraEnabled
    public Integer campaignTotal = 0;
    @AuraEnabled
    public Engagement engagement;
    @AuraEnabled
    public List<Series> series = new List<Series>();
    @AuraEnabled
    public Boolean isSample = false;
  }

  /** Raw JSON of a Customer360_Config__mdt record, or null when the name is blank or unknown. */
  @AuraEnabled(cacheable=true)
  public static String getConfig(String configName) {
    if (String.isBlank(configName)) {
      return null;
    }
    Customer360_Config__mdt c = Customer360_Config__mdt.getInstance(configName);
    return c == null ? null : c.Config_JSON__c;
  }

  @AuraEnabled(cacheable=true)
  public static C360Data getData(Id recordId, String requestJson) {
    try {
      Request req = parse(requestJson);
      FinDemoMemberContext.Member m = FinDemoMemberContext.resolve(recordId);
      C360Data d = new C360Data();
      d.contactId = m.contactId;
      Set<String> wanted = new Set<String>(req.sections);
      if (wanted.contains('opportunities')) {
        loadOpportunities(d, m, req);
      }
      if (wanted.contains('cases')) {
        loadCases(d, m, req);
      }
      if (wanted.contains('applications')) {
        loadApplications(d, m, req);
      }
      if (wanted.contains('campaigns')) {
        loadCampaigns(d, m, req);
      }
      if (wanted.contains('engagement') || wanted.contains('trend')) {
        loadEngagement(d, m, req, wanted.contains('engagement'), wanted.contains('trend'));
      }
      return d;
    } catch (Exception e) {
      throw FinDemoSchema.auraError('Could not load Customer 360 data: ' + e.getMessage());
    }
  }

  @TestVisible
  private static Request parse(String requestJson) {
    Request req = new Request();
    if (String.isNotBlank(requestJson)) {
      req = (Request) JSON.deserialize(requestJson, Request.class);
    }
    req.opportunityLimit = clamp(req.opportunityLimit, 1, 50, 5);
    req.campaignLimit = clamp(req.campaignLimit, 1, 50, 5);
    req.caseLimit = clamp(req.caseLimit, 1, 50, 5);
    req.applicationLimit = clamp(req.applicationLimit, 1, 50, 5);
    if (req.openCasesOnly == null) {
      req.openCasesOnly = false;
    }
    req.months = clamp(req.months, 1, 36, 24);
    req.activityDays = clamp(req.activityDays, 1, 365, 30);
    // JSON.deserialize leaves absent keys null rather than at the field default.
    if (req.sampleWhenEmpty == null) {
      req.sampleWhenEmpty = true;
    }
    if (req.sections == null) {
      req.sections = new List<String>();
    }
    if (req.metricKeys == null || req.metricKeys.isEmpty()) {
      req.metricKeys = new List<String>{ 'engagement_rate', 'csat', 'nps' };
    }
    return req;
  }

  private static Integer clamp(Integer v, Integer lo, Integer hi, Integer dflt) {
    if (v == null) {
      return dflt;
    }
    return Math.max(lo, Math.min(hi, v));
  }

  private static void loadOpportunities(C360Data d, FinDemoMemberContext.Member m, Request req) {
    if (m.accountId == null && m.contactId == null) {
      return;
    }
    // A semi-join cannot sit under OR, so resolve the contact-role opportunities first.
    Set<Id> roleIds = new Set<Id>();
    if (m.contactId != null) {
      for (OpportunityContactRole r : [SELECT OpportunityId FROM OpportunityContactRole WHERE ContactId = :m.contactId WITH USER_MODE LIMIT 2000]) {
        roleIds.add(r.OpportunityId);
      }
    }
    Map<String, Object> binds = new Map<String, Object>{ 'aid' => m.accountId, 'ids' => roleIds, 'lim' => req.opportunityLimit };
    String scope =
      ' FROM Opportunity WHERE (' +
      (m.accountId != null ? 'AccountId = :aid OR ' : '') +
      'Id IN :ids)' +
      (req.openOpportunitiesOnly == true ? ' AND IsClosed = false' : '');
    List<Opportunity> rows = (List<Opportunity>) Database.queryWithBinds(
      'SELECT Id, Name, StageName, Amount, CloseDate, Probability, IsClosed, IsWon, AccountId, Account.Name, OwnerId, Owner.Name' +
        scope +
        ' ORDER BY IsClosed ASC, CloseDate DESC LIMIT :lim',
      binds,
      AccessLevel.USER_MODE
    );
    for (Opportunity o : rows) {
      OpportunityRow r = new OpportunityRow();
      r.id = o.Id;
      r.name = o.Name;
      r.stage = o.StageName;
      r.amount = o.Amount;
      r.closeDate = o.CloseDate;
      r.probability = o.Probability;
      r.isClosed = o.IsClosed;
      r.isWon = o.IsWon;
      r.accountName = o.Account == null ? null : o.Account.Name;
      r.accountId = o.AccountId;
      r.ownerName = o.Owner == null ? null : o.Owner.Name;
      r.ownerId = o.OwnerId;
      d.opportunities.add(r);
    }
    d.opportunityTotal = Database.countQueryWithBinds('SELECT COUNT()' + scope, binds, AccessLevel.USER_MODE);
  }

  private static void loadCases(C360Data d, FinDemoMemberContext.Member m, Request req) {
    if (m.accountId == null && m.contactId == null) {
      return;
    }
    Map<String, Object> binds = new Map<String, Object>{ 'aid' => m.accountId, 'cid' => m.contactId, 'lim' => req.caseLimit };
    String scope =
      ' FROM Case WHERE (' +
      (m.accountId != null ? 'AccountId = :aid' : 'ContactId = :cid') +
      (m.accountId != null && m.contactId != null ? ' OR ContactId = :cid' : '') +
      ')' +
      (req.openCasesOnly == true ? ' AND IsClosed = false' : '');
    List<Case> rows = (List<Case>) Database.queryWithBinds(
      'SELECT Id, CaseNumber, Subject, Status, Priority, Origin, CreatedDate, IsClosed, OwnerId, Owner.Name' +
        scope +
        ' ORDER BY IsClosed ASC, CreatedDate DESC LIMIT :lim',
      binds,
      AccessLevel.USER_MODE
    );
    for (Case c : rows) {
      CaseRow r = new CaseRow();
      r.id = c.Id;
      r.caseNumber = c.CaseNumber;
      r.subject = c.Subject;
      r.status = c.Status;
      r.priority = c.Priority;
      r.origin = c.Origin;
      r.createdDate = c.CreatedDate;
      r.isClosed = c.IsClosed;
      r.ownerId = c.OwnerId;
      r.ownerName = c.Owner == null ? null : c.Owner.Name;
      d.cases.add(r);
    }
    d.caseTotal = Database.countQueryWithBinds('SELECT COUNT()' + scope, binds, AccessLevel.USER_MODE);
  }

  /** Standard ApplicationForm records for the member's account or submitted by the contact. Sample rows when none. */
  private static void loadApplications(C360Data d, FinDemoMemberContext.Member m, Request req) {
    if (FinDemoSchema.hasObject('ApplicationForm') && (m.accountId != null || m.contactId != null)) {
      Map<String, Object> binds = new Map<String, Object>{ 'aid' => m.accountId, 'cid' => m.contactId, 'lim' => req.applicationLimit };
      String scope =
        ' FROM ApplicationForm WHERE (' +
        (m.accountId != null ? 'AccountId = :aid' : 'SubmittedById = :cid') +
        (m.accountId != null && m.contactId != null ? ' OR SubmittedById = :cid' : '') +
        ')';
      List<SObject> rows = Database.queryWithBinds(
        'SELECT Id, Name, Title, Stage, ApplicationStatus, SubmissionDate, DueDate' + scope + ' ORDER BY CreatedDate DESC LIMIT :lim',
        binds,
        AccessLevel.USER_MODE
      );
      for (SObject s : rows) {
        ApplicationRow r = new ApplicationRow();
        r.id = s.Id;
        r.name = (String) s.get('Name');
        r.title = (String) s.get('Title');
        r.stage = (String) s.get('Stage');
        r.applicationStatus = (String) s.get('ApplicationStatus');
        r.submissionDate = (Date) s.get('SubmissionDate');
        r.dueDate = (Date) s.get('DueDate');
        d.applications.add(r);
      }
      d.applicationTotal = Database.countQueryWithBinds('SELECT COUNT()' + scope, binds, AccessLevel.USER_MODE);
    }
    if (d.applications.isEmpty() && req.sampleWhenEmpty == true) {
      d.applications = sampleApplications();
      d.applicationTotal = d.applications.size();
    }
  }

  /** Two illustrative mortgage applications, with no record Ids so nothing links. */
  @TestVisible
  private static List<ApplicationRow> sampleApplications() {
    ApplicationRow a = new ApplicationRow();
    a.name = 'APP-00041';
    a.title = 'Mortgage refinance';
    a.stage = 'Underwriting';
    a.applicationStatus = 'In review';
    a.submissionDate = Date.today().addDays(-6);
    a.dueDate = Date.today().addDays(9);
    ApplicationRow b = new ApplicationRow();
    b.name = 'APP-00037';
    b.title = 'Home equity line';
    b.stage = 'Closed';
    b.applicationStatus = 'Approved';
    b.submissionDate = Date.today().addDays(-48);
    b.dueDate = Date.today().addDays(-30);
    return new List<ApplicationRow>{ a, b };
  }

  private static void loadCampaigns(C360Data d, FinDemoMemberContext.Member m, Request req) {
    if (m.contactId == null || !FinDemoSchema.hasObject('CampaignMember')) {
      return;
    }
    Map<String, Object> binds = new Map<String, Object>{ 'cid' => m.contactId, 'lim' => req.campaignLimit };
    List<SObject> rows = Database.queryWithBinds(
      'SELECT Id, CampaignId, Campaign.Name, Campaign.Type, Campaign.Status, Campaign.StartDate, Status, HasResponded, FirstRespondedDate ' +
        'FROM CampaignMember WHERE ContactId = :cid ORDER BY CreatedDate DESC LIMIT :lim',
      binds,
      AccessLevel.USER_MODE
    );
    for (SObject s : rows) {
      CampaignRow r = new CampaignRow();
      r.id = (Id) s.get('CampaignId');
      SObject c = s.getSObject('Campaign');
      r.name = c == null ? null : (String) c.get('Name');
      r.type = c == null ? null : (String) c.get('Type');
      r.campaignStatus = c == null ? null : (String) c.get('Status');
      r.startDate = c == null ? null : (Date) c.get('StartDate');
      r.memberStatus = (String) s.get('Status');
      r.hasResponded = (Boolean) s.get('HasResponded');
      r.respondedDate = (Date) s.get('FirstRespondedDate');
      d.campaigns.add(r);
    }
    d.campaignTotal = Database.countQueryWithBinds(
      'SELECT COUNT() FROM CampaignMember WHERE ContactId = :cid',
      new Map<String, Object>{ 'cid' => m.contactId },
      AccessLevel.USER_MODE
    );
  }

  private static void loadEngagement(
    C360Data d,
    FinDemoMemberContext.Member m,
    Request req,
    Boolean needInsights,
    Boolean needTrend
  ) {
    if (m.contactId == null) {
      return;
    }
    Date startDate = Date.today().toStartOfMonth().addMonths(-(req.months - 1));
    Engagement eng = new Engagement();
    Boolean haveSeries = false;
    Boolean haveEvents = false;
    List<String> keys = new List<String>(req.metricKeys);
    if (needInsights && !keys.contains('engagement_rate')) {
      keys.add('engagement_rate');
    }

    if (FinDemoSchema.hasObject('Member_Metric__c') && FinDemoSchema.hasField('Member_Metric__c', 'Value__c')) {
      Map<String, Series> byKey = new Map<String, Series>();
      List<SObject> rows = Database.queryWithBinds(
        'SELECT Metric_Key__c, Period__c, Value__c FROM Member_Metric__c ' +
          'WHERE Contact__c = :cid AND Period__c >= :startDate AND Metric_Key__c IN :keys ORDER BY Period__c ASC LIMIT 2000',
        new Map<String, Object>{ 'cid' => m.contactId, 'startDate' => startDate, 'keys' => keys },
        AccessLevel.USER_MODE
      );
      for (SObject s : rows) {
        String k = (String) s.get('Metric_Key__c');
        if (!byKey.containsKey(k)) {
          Series se = new Series();
          se.key = k;
          byKey.put(k, se);
        }
        byKey.get(k).points.add(new Point((Date) s.get('Period__c'), (Decimal) s.get('Value__c')));
      }
      for (String k : keys) {
        if (byKey.containsKey(k)) {
          haveSeries = true;
          Series se = byKey.get(k);
          if (k == 'engagement_rate' && !se.points.isEmpty()) {
            eng.engagementRate = se.points[se.points.size() - 1].value;
          }
          if (needTrend && req.metricKeys.contains(k)) {
            d.series.add(se);
          }
        }
      }
    }

    if (needInsights && FinDemoSchema.hasObject('Member_Web_Event__c') && FinDemoSchema.hasField('Member_Web_Event__c', 'Occurred__c')) {
      haveEvents = loadEvents(eng, m.contactId, req.activityDays);
    }

    if (!haveSeries && req.sampleWhenEmpty == true) {
      List<Series> sample = sampleSeries(m.contactId, keys, req.months);
      for (Series s : sample) {
        if (needTrend && req.metricKeys.contains(s.key)) {
          d.series.add(s);
        }
        if (s.key == 'engagement_rate') {
          eng.engagementRate = s.points[s.points.size() - 1].value;
        }
      }
      d.isSample = true;
    }
    if (needInsights && !haveEvents && req.sampleWhenEmpty == true) {
      sampleEvents(eng, m.contactId);
      d.isSample = true;
    }
    if (needInsights) {
      d.engagement = eng;
    }
  }

  private static Boolean loadEvents(Engagement eng, Id contactId, Integer days) {
    Datetime since = Datetime.now().addDays(-days);
    List<SObject> rows = Database.queryWithBinds(
      'SELECT Event_Type__c, Page__c, Occurred__c FROM Member_Web_Event__c ' +
        'WHERE Contact__c = :cid AND Occurred__c >= :since ORDER BY Occurred__c DESC LIMIT 1000',
      new Map<String, Object>{ 'cid' => contactId, 'since' => since },
      AccessLevel.USER_MODE
    );
    if (rows.isEmpty()) {
      return false;
    }
    Map<String, Integer> pageCounts = new Map<String, Integer>();
    for (SObject s : rows) {
      String rawType = (String) s.get('Event_Type__c');
      String type = rawType == null ? '' : rawType.toLowerCase();
      Datetime at = (Datetime) s.get('Occurred__c');
      String page = (String) s.get('Page__c');
      if (type == 'visit') {
        eng.visitsLastPeriod++;
        if (eng.lastVisitAt == null) {
          eng.lastVisitAt = at;
        }
      } else if (type == 'page view') {
        eng.pageViewsLastPeriod++;
        if (page != null) {
          pageCounts.put(page, (pageCounts.containsKey(page) ? pageCounts.get(page) : 0) + 1);
          if (eng.viewing.isEmpty()) {
            eng.viewing.add(page);
          }
        }
      }
    }
    // Most recent page first, then the most-viewed others, three in total.
    List<String> pages = new List<String>(pageCounts.keySet());
    pages.sort();
    while (eng.viewing.size() < 3) {
      String best;
      for (String p : pages) {
        if (!eng.viewing.contains(p) && (best == null || pageCounts.get(p) > pageCounts.get(best))) {
          best = p;
        }
      }
      if (best == null) {
        break;
      }
      eng.viewing.add(best);
    }
    return true;
  }

  // ---- Deterministic sample data ----

  private static Long seedFor(Id contactId) {
    Long seed = Math.abs(String.valueOf(contactId).hashCode());
    return seed;
  }

  /** Small LCG so the same contact always sees the same shape. Returns 0 to 1. */
  private static Decimal nextRand(List<Long> state) {
    state[0] = Math.mod(state[0] * 1103515245L + 12345L, 2147483648L);
    return Decimal.valueOf(state[0]) / 2147483648L;
  }

  private static Integer randInt(List<Long> state, Integer n) {
    return Math.min(n - 1, (nextRand(state) * n).intValue());
  }

  /** Min, max, start and end value per known metric; unknown keys drift between 35 and 60. */
  private static List<Decimal> shapeFor(String key) {
    if (key == 'engagement_rate') {
      return new List<Decimal>{ 0, 100, 28, 64 };
    }
    if (key == 'csat') {
      return new List<Decimal>{ 1, 5, 3.6, 4.6 };
    }
    if (key == 'nps') {
      return new List<Decimal>{ -100, 100, 8, 52 };
    }
    if (key == 'digital_logins') {
      return new List<Decimal>{ 0, 40, 5, 18 };
    }
    return new List<Decimal>{ 0, 100, 35, 60 };
  }

  @TestVisible
  private static List<Series> sampleSeries(Id contactId, List<String> keys, Integer months) {
    List<Series> out = new List<Series>();
    Date first = Date.today().toStartOfMonth().addMonths(-(months - 1));
    Integer idx = 0;
    for (String key : keys) {
      List<Long> state = new List<Long>{ Math.mod(seedFor(contactId) + 7919L * (idx + 1), 2147483648L) };
      List<Decimal> shape = shapeFor(key);
      Series s = new Series();
      s.key = key;
      for (Integer i = 0; i < months; i++) {
        Decimal t = months == 1 ? 1 : Decimal.valueOf(i) / (months - 1);
        Decimal base = shape[2] + (shape[3] - shape[2]) * t;
        Decimal noise = (nextRand(state) - 0.5) * (shape[1] - shape[0]) * 0.08;
        Decimal v = Math.max(shape[0], Math.min(shape[1], base + noise));
        s.points.add(new Point(first.addMonths(i), v.setScale(key == 'csat' ? 2 : 1)));
      }
      out.add(s);
      idx++;
    }
    return out;
  }

  private static void sampleEvents(Engagement eng, Id contactId) {
    List<Long> state = new List<Long>{ Math.mod(seedFor(contactId) + 104729L, 2147483648L) };
    eng.visitsLastPeriod = 4 + randInt(state, 12);
    eng.pageViewsLastPeriod = eng.visitsLastPeriod * (2 + randInt(state, 3));
    List<String> pages = new List<String>{
      'Mortgage rates',
      'Home equity line of credit',
      'Card benefits',
      'Savings calculator',
      'Wire transfer limits',
      'Open a business account'
    };
    Integer p = randInt(state, pages.size());
    for (Integer i = 0; i < 3; i++) {
      eng.viewing.add(pages[Math.mod(p + i * 2, pages.size())]);
    }
    eng.lastVisitAt = Datetime.now().addHours(-(3 + randInt(state, 60)));
  }
}
