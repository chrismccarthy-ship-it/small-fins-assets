@IsTest
private class FinDemoC360ControllerTest {
  /** A standard user holding the data permission set: new custom fields are hidden by FLS without it. */
  private static User dataUser() {
    Profile p = [SELECT Id FROM Profile WHERE Name = 'Standard User' LIMIT 1];
    User u = new User(
      Alias = 'c360u',
      Email = 'c360u@example.com',
      Username = 'c360u' + Datetime.now().getTime() + '@example.com',
      LastName = 'C360',
      ProfileId = p.Id,
      TimeZoneSidKey = 'America/New_York',
      LocaleSidKey = 'en_US',
      EmailEncodingKey = 'UTF-8',
      LanguageLocaleKey = 'en_US'
    );
    insert u;
    PermissionSet ps = [SELECT Id FROM PermissionSet WHERE Name = 'FinDemo_Customer360_Data' LIMIT 1];
    insert new PermissionSetAssignment(AssigneeId = u.Id, PermissionSetId = ps.Id);
    return u;
  }

  private static Contact seed() {
    Account a = new Account(Name = 'C360 Test Household');
    insert a;
    Contact c = new Contact(FirstName = 'Test', LastName = 'C360Member', AccountId = a.Id);
    insert c;
    insert new Opportunity(Name = 'C360 Open', AccountId = a.Id, StageName = 'Prospecting', CloseDate = Date.today().addDays(30), Amount = 1000);
    insert new Opportunity(Name = 'C360 Won', AccountId = a.Id, StageName = 'Closed Won', CloseDate = Date.today().addDays(-10), Amount = 500);
    return c;
  }

  private static String req(List<String> sections, Boolean openOnly) {
    return JSON.serialize(new Map<String, Object>{ 'sections' => sections, 'openOpportunitiesOnly' => openOnly });
  }

  @IsTest
  static void parseClampsAndDefaults() {
    FinDemoC360Controller.Request r = FinDemoC360Controller.parse('{"months":500,"opportunityLimit":0}');
    System.assertEquals(36, r.months);
    System.assertEquals(1, r.opportunityLimit);
    System.assertEquals(3, r.metricKeys.size());
    System.assertEquals(24, FinDemoC360Controller.parse(null).months);
  }

  @IsTest
  static void opportunitiesRespectOpenOnly() {
    Contact c = seed();
    FinDemoC360Controller.C360Data all = FinDemoC360Controller.getData(c.Id, req(new List<String>{ 'opportunities' }, false));
    System.assertEquals(2, all.opportunities.size());
    System.assertEquals(2, all.opportunityTotal);
    FinDemoC360Controller.C360Data open = FinDemoC360Controller.getData(c.Id, req(new List<String>{ 'opportunities' }, true));
    System.assertEquals(1, open.opportunities.size());
    System.assertEquals('C360 Open', open.opportunities[0].name);
  }

  @IsTest
  static void campaignsDoNotFailWithoutMembers() {
    Contact c = seed();
    FinDemoC360Controller.C360Data d = FinDemoC360Controller.getData(c.Id, req(new List<String>{ 'campaigns' }, false));
    System.assertEquals(0, d.campaigns.size());
  }

  @IsTest
  static void sampleDataIsDeterministicAndFlagged() {
    Contact c = seed();
    String json = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'engagement', 'trend' }, 'metricKeys' => new List<String>{ 'csat', 'nps' } });
    FinDemoC360Controller.C360Data a = FinDemoC360Controller.getData(c.Id, json);
    FinDemoC360Controller.C360Data b = FinDemoC360Controller.getData(c.Id, json);
    System.assert(a.isSample);
    System.assertEquals(2, a.series.size());
    System.assertEquals(24, a.series[0].points.size());
    System.assertEquals(a.series[1].points[5].value, b.series[1].points[5].value);
    System.assertNotEquals(null, a.engagement.engagementRate);
    System.assertEquals(3, a.engagement.viewing.size());
    for (FinDemoC360Controller.Point p : a.series[0].points) {
      System.assert(p.value >= 1 && p.value <= 5, 'csat stays on its scale');
    }
  }

  @IsTest
  static void sampleCanBeSwitchedOff() {
    Contact c = seed();
    String json = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'engagement', 'trend' }, 'sampleWhenEmpty' => false });
    FinDemoC360Controller.C360Data d = FinDemoC360Controller.getData(c.Id, json);
    System.assert(!d.isSample);
    System.assertEquals(0, d.series.size());
  }

  @IsTest
  static void realMetricsAndEventsWinOverSample() {
    User u = dataUser();
    System.runAs(u) {
      realMetricsAndEventsBody();
    }
  }

  private static void realMetricsAndEventsBody() {
    Contact c = seed();
    Date m0 = Date.today().toStartOfMonth();
    insert new List<Member_Metric__c>{
      new Member_Metric__c(Contact__c = c.Id, Metric_Key__c = 'engagement_rate', Period__c = m0.addMonths(-1), Value__c = 40),
      new Member_Metric__c(Contact__c = c.Id, Metric_Key__c = 'engagement_rate', Period__c = m0, Value__c = 55)
    };
    insert new List<Member_Web_Event__c>{
      new Member_Web_Event__c(Contact__c = c.Id, Event_Type__c = 'Visit', Occurred__c = Datetime.now().addDays(-1)),
      new Member_Web_Event__c(Contact__c = c.Id, Event_Type__c = 'Page View', Page__c = 'Mortgage rates', Occurred__c = Datetime.now().addHours(-2))    };
    String json = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'engagement', 'trend' }, 'metricKeys' => new List<String>{ 'engagement_rate' } });
    FinDemoC360Controller.C360Data d = FinDemoC360Controller.getData(c.Id, json);
    System.assert(!d.isSample);
    System.assertEquals(55, d.engagement.engagementRate);
    System.assertEquals(1, d.engagement.visitsLastPeriod);
    System.assertEquals('Mortgage rates', d.engagement.viewing[0]);
    System.assertEquals(2, d.series[0].points.size());
  }

  @IsTest
  static void getConfigHandlesBlankAndUnknown() {
    System.assertEquals(null, FinDemoC360Controller.getConfig(null));
    System.assertEquals(null, FinDemoC360Controller.getConfig('No_Such_Config'));
  }

  /**
   * Cases are not inserted here: some SDO orgs run an on-create Case flow that needs inputs a unit test cannot supply.
   * This checks the request limits and that a member with no cases returns an empty, error-free section.
   */
  @IsTest
  static void casesAreEmptyWithoutRecordsAndLimitsClamp() {
    Contact c = seed();
    String all = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'cases' }, 'openCasesOnly' => true, 'caseLimit' => 500 });
    FinDemoC360Controller.C360Data d = FinDemoC360Controller.getData(c.Id, all);
    System.assertEquals(0, d.cases.size());
    System.assertEquals(0, d.caseTotal);
    System.assertEquals(50, FinDemoC360Controller.parse(all).caseLimit);
    System.assertEquals(5, FinDemoC360Controller.parse(null).applicationLimit);
  }

  @IsTest
  static void applicationsFallBackToSampleWithoutIds() {
    Contact c = seed();
    String withSample = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'applications' } });
    FinDemoC360Controller.C360Data d = FinDemoC360Controller.getData(c.Id, withSample);
    System.assertEquals(2, d.applications.size());
    System.assertEquals(null, d.applications[0].id, 'sample rows carry no record Id');
    String noSample = JSON.serialize(new Map<String, Object>{ 'sections' => new List<String>{ 'applications' }, 'sampleWhenEmpty' => false });
    System.assertEquals(0, FinDemoC360Controller.getData(c.Id, noSample).applications.size());
  }
}
