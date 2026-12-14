import {
    DEFAULT_CONFIG,
    DEFAULT_ARTICLES,
    safeLinkUrl,
    mergeConfig,
    resolveConfig,
    parseConfigJson,
    safeColor,
    safeImageUrl,
    orderedSectionIds,
    visibleFields,
    buildRequest,
    propertiesToConfig,
    layoutToConfig
} from 'c/finDemoC360Config';

describe('finDemoC360Config', () => {
    it('has working defaults with no config', () => {
        const { config, errors } = resolveConfig(undefined, undefined);
        expect(errors).toEqual([]);
        expect(config).toBe(DEFAULT_CONFIG);
        expect(config.sections.loans.show).toBe(false);
    });

    it('deep merges objects and replaces arrays without mutating defaults', () => {
        const merged = mergeConfig(DEFAULT_CONFIG, {
            sections: { trend: { metrics: [{ key: 'nps' }] }, profile: { title: 'Snapshot' } }
        });
        expect(merged.sections.profile.title).toBe('Snapshot');
        expect(merged.sections.profile.fields.phone.label).toBe('Phone');
        expect(merged.sections.trend.metrics).toEqual([{ key: 'nps' }]);
        expect(DEFAULT_CONFIG.sections.profile.title).toBe('Profile');
    });

    it('treats a boolean over a show-able object as show', () => {
        const merged = mergeConfig(DEFAULT_CONFIG, { sections: { campaigns: false, profile: { fields: { email: false } } } });
        expect(merged.sections.campaigns.show).toBe(false);
        expect(merged.sections.campaigns.title).toBe('Marketing campaigns');
        expect(merged.sections.profile.fields.email.show).toBe(false);
    });

    it('ignores prototype-polluting keys', () => {
        const parsed = JSON.parse('{"__proto__":{"polluted":true},"sections":{"profile":{"__proto__":{"x":1}}}}');
        mergeConfig(DEFAULT_CONFIG, parsed);
        expect({}.polluted).toBeUndefined();
        expect({}.x).toBeUndefined();
    });

    it('layers named then inline config and reports bad JSON', () => {
        const r = resolveConfig('{"header":{"imageMode":"none"},"card":{"title":"A"}}', '{"card":{"title":"B"}}');
        expect(r.config.header.imageMode).toBe('none');
        expect(r.config.card.title).toBe('B');
        const bad = resolveConfig('{oops', '[]');
        expect(bad.errors).toHaveLength(2);
        expect(bad.config).toBe(DEFAULT_CONFIG);
        expect(parseConfigJson('  ').error).toBe('');
    });

    it('accepts safe colors and rejects anything that could escape a style value', () => {
        ['#abc', '#aabbcc', 'rgb(1, 2, 3)', 'hsla(10 20% 30% / 0.5)', 'rebeccapurple', 'var(--slds-g-color-accent-1)', 'var(--x, #fff)'].forEach((c) =>
            expect(safeColor(c)).toBe(c)
        );
        ['red; background: url(x)', 'url(http://x)', 'expression(1)', '', null, 5, 'var(--x); color: red'].forEach((c) => expect(safeColor(c)).toBe(''));
    });

    it('accepts https, root-relative and image data URLs only', () => {
        expect(safeImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
        expect(safeImageUrl('/resource/acme_logo')).toBe('/resource/acme_logo');
        expect(safeImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
        ['http://example.com/a.png', ['java', 'script:alert(1)'].join(''), '//evil.example/a.png', 'data:text/html;base64,AAAA', '', undefined].forEach((u) =>
            expect(safeImageUrl(u)).toBe('')
        );
    });

    it('orders sections: configured first, the rest after, unknown dropped', () => {
        expect(orderedSectionIds({ order: ['trend', 'nope', 'profile'] })).toEqual(['trend', 'profile', 'loans', 'cases', 'applications', 'opportunities', 'campaigns', 'metrics', 'engagement']);
        expect(orderedSectionIds({})).toEqual(['profile', 'loans', 'cases', 'applications', 'opportunities', 'campaigns', 'metrics', 'engagement', 'trend']);
    });

    it('lists visible fields with labels', () => {
        const merged = mergeConfig(DEFAULT_CONFIG, { sections: { opportunities: { fields: { owner: true, amount: false } } } });
        const keys = visibleFields(merged.sections.opportunities).map((f) => f.key);
        expect(keys).toEqual(['name', 'stage', 'closeDate', 'owner']);
    });

    it('builds the Apex request from shown sections and metrics', () => {
        const req = buildRequest(DEFAULT_CONFIG);
        expect(req.sections).toEqual(['opportunities', 'cases', 'applications', 'campaigns', 'engagement', 'trend']);
        expect(req.metricKeys).toEqual(['engagement_rate', 'csat', 'nps']);
        expect(req.months).toBe(24);
        const slim = buildRequest(mergeConfig(DEFAULT_CONFIG, { sections: { trend: false, campaigns: false, opportunities: { limit: 10, openOnly: true } } }));
        expect(slim.sections).toEqual(['opportunities', 'cases', 'applications', 'engagement']);
        expect(slim.opportunityLimit).toBe(10);
        expect(slim.openOpportunitiesOnly).toBe(true);
    });

    it('converts App Builder properties and skips unset, blank or invalid ones', () => {
        expect(propertiesToConfig({})).toEqual({ sections: {}, header: {}, card: {} });
        const cfg = propertiesToConfig({
            showLoans: true,
            showTrend: false,
            profileTitle: ' Snapshot ',
            campaignsTitle: '  ',
            trendColor: '#123456',
            opportunitiesLimit: 0,
            campaignsLimit: '7',
            trendMonths: 12,
            engagementRateValue: 140,
            visitsValue: 3.7,
            engagementRateChange: '-3.5',
            visitsChange: 12,
            topicsOfInterest: 'A, B',
            article2Title: ' Escrow 101 ',
            article2Url: 'https://example.com/escrow',
            article3Url: ['java', 'script:alert(1)'].join(''),
            loansTextColor: '#222222',
            visitsBoxColor: ' teal ',
            trendNps: false,
            imageUrl: 'acme_logo',
            imageType: 'Logo'
        });
        expect(cfg.sections.trend.show).toBe(false);
        expect(cfg.sections.trend.months).toBe(12);
        expect(cfg.sections.trend.metrics.find((m) => m.key === 'nps').show).toBe(false);
        expect(cfg.sections.trend.metrics.find((m) => m.key === 'csat').show).toBe(true);
        expect(cfg.sections.profile.title).toBe('Snapshot');
        expect(cfg.sections.campaigns).toEqual({ limit: 7 });
        expect(cfg.sections.opportunities).toBeUndefined();
        expect(cfg.sections.engagement.overrides).toEqual({
            engagementRate: 100,
            visits: 3,
            rateChange: -3.5,
            visitsChange: 12,
            topics: 'A, B',
            articles: [
                DEFAULT_ARTICLES[0],
                { title: 'Escrow 101', url: 'https://example.com/escrow' },
                DEFAULT_ARTICLES[2]
            ]
        });
        expect(cfg.sections.loans).toEqual({ show: true, textColor: '#222222' });
        expect(cfg.sections.engagement.boxColors).toEqual({ visits: 'teal' });
        expect(cfg.header).toEqual({ imageMode: 'logo', logoUrl: 'acme_logo' });
    });

    it('layers defaults, properties, named config, then inline config', () => {
        const props = { profileTitle: 'P', opportunitiesTitle: 'P', campaignsTitle: 'P' };
        const named = JSON.stringify({ sections: { opportunities: { title: 'N' }, campaigns: { title: 'N' } } });
        const inline = JSON.stringify({ sections: { campaigns: { title: 'I' } } });
        const r = resolveConfig(named, inline, props);
        expect(r.config.sections.profile.title).toBe('P');
        expect(r.config.sections.opportunities.title).toBe('N');
        expect(r.config.sections.campaigns.title).toBe('I');
    });

    it('turns a bare static resource name into a /resource path', () => {
        expect(safeImageUrl('acme_logo')).toBe('/resource/acme_logo');
        expect(safeImageUrl('bad name')).toBe('');
    });

    it('reads per-section heights from properties and defaults them to auto', () => {
        const cfg = propertiesToConfig({ profileHeightPx: '240', trendHeightPx: 0, campaignsHeightPx: -3, loansHeightPx: 99.9 });
        expect(cfg.sections.profile.heightPx).toBe(240);
        expect(cfg.sections.trend).toEqual({ heightPx: 0 }); // an explicit 0 means auto
        expect(cfg.sections.campaigns).toBeUndefined();
        expect(cfg.sections.loans.heightPx).toBe(99);
        ['profile', 'loans', 'opportunities', 'campaigns', 'engagement', 'trend'].forEach((id) => expect(DEFAULT_CONFIG.sections[id].heightPx).toBe(0));
    });

    it('only allows http, https and root-relative links', () => {
        expect(safeLinkUrl(' https://example.com/a ')).toBe('https://example.com/a');
        expect(safeLinkUrl('/lightning/r/Case/500/view')).toBe('/lightning/r/Case/500/view');
        expect(safeLinkUrl(['java', 'script:alert(1)'].join(''))).toBe('');
        expect(safeLinkUrl('//evil.example.com')).toBe('');
        expect(safeLinkUrl('data:text/html;base64,AAAA')).toBe('');
        expect(safeLinkUrl(undefined)).toBe('');
    });

    it('turns open state properties into collapsible and expanded settings', () => {
        const cfg = propertiesToConfig({ opportunitiesOpen: 'Collapsed', campaignsOpen: 'expanded', profileOpen: 'Always open', trendOpen: 'Default' });
        expect(cfg.sections.opportunities).toEqual({ collapsible: true, expanded: false });
        expect(cfg.sections.campaigns).toEqual({ collapsible: true, expanded: true });
        expect(cfg.sections.profile).toEqual({ collapsible: false, expanded: true });
        expect(cfg.sections.trend).toBeUndefined();
    });

    it('picks and orders fields from a text list, accepting keys or labels and renames', () => {
        const cfg = propertiesToConfig({ opportunitiesFields: 'Close date, name=Deal, Account, bogus, Amount' });
        const merged = mergeConfig(DEFAULT_CONFIG, cfg);
        expect(visibleFields(merged.sections.opportunities)).toEqual([
            { key: 'closeDate', label: 'Close date' },
            { key: 'name', label: 'Deal' },
            { key: 'account', label: 'Account' },
            { key: 'amount', label: 'Amount' }
        ]);
    });

    it('keeps the default fields when the list names nothing valid', () => {
        expect(propertiesToConfig({ campaignsFields: 'nothing, here' }).sections.campaigns).toBeUndefined();
    });

    it('turns link lists into linkFields, with none meaning no links', () => {
        expect(propertiesToConfig({ opportunitiesLinks: 'Opportunity, Account, owner, bogus' }).sections.opportunities.linkFields).toEqual(['name', 'account', 'owner']);
        expect(propertiesToConfig({ opportunitiesLinks: 'none' }).sections.opportunities.linkFields).toEqual([]);
        expect(propertiesToConfig({ campaignsLinks: 'owner' }).sections.campaigns).toBeUndefined();
    });

    it('adds cases and applications with their own colors, fields and limits', () => {
        const { cases, applications } = DEFAULT_CONFIG.sections;
        expect(cases.title).toBe('Cases');
        expect(applications.title).toBe('Applications');
        expect(new Set(Object.values(DEFAULT_CONFIG.sections).map((s) => s.color)).size).toBe(9);
        expect(visibleFields(cases).map((f) => f.key)).toEqual(['caseNumber', 'subject', 'status', 'createdDate']);
        expect(visibleFields(applications).map((f) => f.key)).toEqual(['name', 'title', 'status', 'submissionDate']);
        const req = buildRequest(mergeConfig(DEFAULT_CONFIG, propertiesToConfig({ casesLimit: 9, casesOpenOnly: true, applicationsLimit: 3 })));
        expect([req.caseLimit, req.openCasesOnly, req.applicationLimit]).toEqual([9, true, 3]);
        expect(buildRequest(mergeConfig(DEFAULT_CONFIG, { sections: { cases: false, applications: false } })).sections).not.toContain('cases');
    });

    it('lets App Builder pick case fields, links and open state', () => {
        const cfg = mergeConfig(DEFAULT_CONFIG, propertiesToConfig({ casesFields: 'Subject, Case, Owner', casesLinks: 'Case, Owner', casesOpen: 'Collapsed', applicationsLinks: 'Product' }));
        expect(visibleFields(cfg.sections.cases).map((f) => f.key)).toEqual(['subject', 'caseNumber', 'owner']);
        expect(cfg.sections.cases.linkFields).toEqual(['caseNumber', 'owner']);
        expect(cfg.sections.cases.expanded).toBe(false);
        expect(cfg.sections.applications.linkFields).toEqual(['title']);
    });

    it('pairs cases with applications and opportunities with campaigns in half width rows', () => {
        const half = Object.keys(DEFAULT_CONFIG.sections).filter((id) => DEFAULT_CONFIG.sections[id].width === 'half');
        expect(half).toEqual(['cases', 'applications', 'opportunities', 'campaigns']);
        const order = orderedSectionIds(DEFAULT_CONFIG);
        expect(order.indexOf('applications')).toBe(order.indexOf('cases') + 1);
        expect(order.indexOf('campaigns')).toBe(order.indexOf('opportunities') + 1);
    });

    it('lets App Builder set a section width and ignores anything else', () => {
        const cfg = propertiesToConfig({ casesWidth: 'Full', trendWidth: 'half', profileWidth: 'Default', loansWidth: 'wide' });
        expect(cfg.sections.cases.width).toBe('full');
        expect(cfg.sections.trend.width).toBe('half');
        expect(cfg.sections.profile).toBeUndefined();
        expect(cfg.sections.loans).toBeUndefined();
    });

    it('draws the trend on two axes by default and hides the engagement gauge tile', () => {
        expect(DEFAULT_CONFIG.sections.trend.scale).toBe('dual');
        expect(DEFAULT_CONFIG.sections.engagement.fields.engagementRate.show).toBe(false);
        expect(visibleFields(DEFAULT_CONFIG.sections.engagement).map((f) => f.key)).toEqual(['visits', 'viewing']);
    });

    it('lets App Builder show or hide the card title and the member card', () => {
        const cfg = propertiesToConfig({ showCardTitle: false, showMemberCard: false });
        expect(cfg.card.show).toBe(false);
        expect(cfg.header.show).toBe(false);
        expect(propertiesToConfig({}).card).toEqual({});
        expect(DEFAULT_CONFIG.card.show).toBe(true);
    });

    it('has no Last click field', () => {
        expect(DEFAULT_CONFIG.sections.engagement.fields.lastClick).toBeUndefined();
    });
});

describe('custom metric pills', () => {
    it('ships starter pills and leaves them alone when no metric property is set', () => {
        expect(propertiesToConfig({}).sections.metrics).toBeUndefined();
        expect(DEFAULT_CONFIG.sections.metrics.items.length).toBeGreaterThan(2);
    });

    it('renames, retypes and recolors one slot while keeping the others', () => {
        const items = propertiesToConfig({ metric2Label: 'Click rate', metric2Value: '41', metric2Type: 'Percent', metric2Color: '#ff0066', metric2TextColor: '#000000' }).sections.metrics.items;
        expect(items[1]).toMatchObject({ label: 'Click rate', value: '41', type: 'percent', color: '#ff0066', textColor: '#000000' });
        expect(items[0].label).toBe('Outreach count');
    });

    it('fills a new slot and hides a default one; Default type keeps the built in type', () => {
        const items = propertiesToConfig({ metric6Label: 'Tier', metric6Value: 'Gold', metric6Type: 'Text', metric1Type: 'Hidden', metric3Type: 'Default', metric3Label: 'Done' }).sections.metrics.items;
        expect(items[5]).toMatchObject({ label: 'Tier', value: 'Gold', type: 'text' });
        expect(items[0].type).toBe('hidden');
        expect(items[2]).toMatchObject({ label: 'Done', type: 'percent' });
    });

    it('lets inline JSON replace the whole list', () => {
        const cfg = mergeConfig(DEFAULT_CONFIG, { sections: { metrics: { items: [{ label: 'One', value: '1', type: 'number' }] } } });
        expect(cfg.sections.metrics.items).toHaveLength(1);
    });
});

describe('toggle conflicts', () => {
    it('says so when a config record undoes an App Builder show toggle', () => {
        const r = resolveConfig(JSON.stringify({ sections: { cases: { show: false } } }), '', { showCases: true });
        expect(r.config.sections.cases.show).toBe(false);
        expect(r.errors.join(' ')).toMatch(/Show cases is on in App Builder/);
        expect(resolveConfig('', '', { showCases: false }).errors).toEqual([]);
    });
});

describe('layoutToConfig', () => {
    it('keeps valid order, width, show and tab, and drops anything else', () => {
        const cfg = layoutToConfig({
            order: ['trend', 'nope', 'trend', 'profile'],
            sections: { cases: { width: 'half', tab: 'Work<script>', show: false }, bogus: { width: 'half' }, trend: { width: 'huge' } }
        });
        expect(cfg.order).toEqual(['trend', 'profile']);
        expect(cfg.sections.cases).toEqual({ width: 'half', tab: 'Workscript', show: false });
        expect(cfg.sections.bogus).toBeUndefined();
        expect(cfg.sections.trend).toBeUndefined();
        expect(layoutToConfig('x')).toEqual({});
    });
});
