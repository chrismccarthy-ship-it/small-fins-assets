import { createElement } from 'lwc';
import FinDemoMember360 from 'c/finDemoMember360';
import getMemberSummary from '@salesforce/apex/FinDemoMemberController.getMemberSummary';
import getData from '@salesforce/apex/FinDemoC360Controller.getData';
import getConfig from '@salesforce/apex/FinDemoC360Controller.getConfig';
import { getRecord } from 'lightning/uiRecordApi';

jest.mock(
    '@salesforce/apex/FinDemoMemberController.getMemberSummary',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinDemoC360Controller.getData',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinDemoC360Controller.getConfig',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const CONTACT = {
    apiName: 'Contact',
    id: '003000000000001',
    fields: {
        Name: { value: 'Lauren Bailey' },
        Email: { value: 'member@example.com' },
        Phone: { value: '5555550100' },
        Credit_Score__c: { value: 815 }
    }
};
const SUMMARY = { contactId: '003000000000001', depositTotal: 1000, lendingTotal: 0, productCount: 1, openCaseCount: 0 };
const DATA = {
    isSample: true,
    opportunityTotal: 7,
    opportunities: [
        { id: '006000000000001', name: 'HELOC refinance', stage: 'Proposal', amount: 50000, closeDate: '2026-12-31', probability: 60, ownerName: 'Sam' }
    ],
    campaignTotal: 1,
    campaigns: [{ id: '701000000000001', name: 'Spring rates', type: 'Email', memberStatus: 'Sent', hasResponded: true, startDate: '2026-03-01' }],
    engagement: {
        engagementRate: 62,
        visitsLastPeriod: 9,
        pageViewsLastPeriod: 21,
        viewing: ['Mortgage rates', 'Card benefits']
    },
    series: [
        { key: 'engagement_rate', points: [{ period: '2025-01-01', value: 30 }, { period: '2026-11-01', value: 62 }] },
        { key: 'csat', points: [{ period: '2025-01-01', value: 3.6 }, { period: '2026-11-01', value: 4.5 }] }
    ]
};

const topicLabels = (el) => [...el.shadowRoot.querySelectorAll('ul.topics li.topic')].map((li) => li.textContent);

async function mount(props = {}, { data = DATA } = {}) {
    const el = createElement('c-fin-demo-member-360', { is: FinDemoMember360 });
    Object.assign(el, { recordId: '500000000000001', objectApiName: 'Case' }, props);
    document.body.appendChild(el);
    getMemberSummary.emit(SUMMARY);
    await flush();
    getRecord.emit(CONTACT);
    await flush();
    if (data) {
        getData.emit(data);
        await flush();
    }
    return el;
}

// the engagement rate gauge tile is off by default (the rate lives in the trend chart); these tests turn it on
const GAUGE = { config: JSON.stringify({ sections: { engagement: { fields: { engagementRate: true } } } }) };

const titles = (el) => [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.title);

describe('c-fin-demo-member-360 customer 360 config', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('renders every default section except loans when no config is set', async () => {
        const el = await mount();
        expect(titles(el)).toEqual(['Profile', 'Cases', 'Applications', 'Opportunities', 'Marketing campaigns', 'Key metrics', 'Web and portal engagement', 'Trends, last 24 months']);
        expect(el.shadowRoot.querySelector('c-rm-loan-list')).toBeNull();
    });

    it('hides sections and fields, retitles and reorders from inline config', async () => {
        const el = await mount({
            config: JSON.stringify({
                order: ['trend', 'profile'],
                sections: {
                    campaigns: false,
                    cases: false,
                    applications: false,
                    engagement: { show: false },
                    opportunities: { title: 'Pipeline' },
                    profile: { fields: { phone: false, email: { label: 'E-mail' } } }
                }
            })
        });
        expect(titles(el)).toEqual(['Trends, last 24 months', 'Profile', 'Pipeline', 'Key metrics']);
        const text = el.shadowRoot.textContent;
        expect(text).not.toContain('Phone');
        expect(text).toContain('E-mail');
    });

    it('asks Apex only for the sections that are shown', async () => {
        const el = await mount({ config: JSON.stringify({ sections: { campaigns: false, trend: false, engagement: false, cases: false, applications: false } }) });
        expect(el).toBeTruthy();
        expect(getData.getLastConfig()).toBeDefined();
        const req = JSON.parse(getData.getLastConfig().requestJson);
        expect(req.sections).toEqual(['opportunities']);
    });

    it('passes the section color to the section shell and drops unsafe colors', async () => {
        const el = await mount({
            config: JSON.stringify({ sections: { opportunities: { color: '#ff0066' }, campaigns: { color: 'red; background:url(x)' } } })
        });
        const sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
        expect(sections.find((s) => s.title === 'Opportunities').color).toBe('#ff0066');
        expect(sections.find((s) => s.title === 'Marketing campaigns').color).toBe('');
    });

    it('embeds the RM Loan List only once the loans section is expanded', async () => {
        const el = await mount({ config: JSON.stringify({ sections: { loans: { show: true, innerTitle: 'Mortgages' } } }) });
        const loans = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].find((s) => s.title === 'Loans');
        expect(loans.collapsible).toBe(true);
        expect(loans.expanded).toBe(false);
        expect(el.shadowRoot.querySelector('c-rm-loan-list')).toBeNull();
        loans.dispatchEvent(new CustomEvent('toggle', { detail: { open: true } }));
        await flush();
        const rm = el.shadowRoot.querySelector('c-rm-loan-list');
        expect(rm).not.toBeNull();
        expect(rm.recordId).toBe('500000000000001');
        expect(rm.cardTitle).toBe('Mortgages');
    });

    it('can start a section collapsed', async () => {
        const el = await mount({ config: JSON.stringify({ sections: { opportunities: { expanded: false } } }) });
        const opp = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].find((s) => s.title === 'Opportunities');
        expect(opp.expanded).toBe(false);
    });

    it('lets App Builder open a section collapsed and choose its fields', async () => {
        const el = await mount({ opportunitiesOpen: 'Collapsed', opportunitiesFields: 'Amount, Stage=Phase', campaignsOpen: 'Expanded' });
        const sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
        const opp = sections.find((s) => s.title === 'Opportunities');
        expect([opp.collapsible, opp.expanded]).toEqual([true, false]);
        expect(sections.find((s) => s.title === 'Marketing campaigns').expanded).toBe(true);
        const rows = el.shadowRoot.querySelector('c-fin-demo-c360-section[data-id="opportunities"] c-fin-demo-c360-rows');
        expect(rows.columns.map((c) => [c.key, c.label])).toEqual([['amount', 'Amount'], ['stage', 'Phase']]);
    });

    it('links account and owner to their records when asked, and leaves a missing Id as text', async () => {
        const data = {
            ...DATA,
            opportunities: [{ ...DATA.opportunities[0], accountId: '001000000000001', accountName: 'Acme', ownerId: '005000000000001', ownerName: 'Sam' }, { id: '006000000000002', name: 'Second', ownerName: 'No Id' }]
        };
        const el = await mount({ opportunitiesFields: 'Opportunity, Account, Owner', opportunitiesLinks: 'Opportunity, Account, Owner' }, { data });
        const rows = el.shadowRoot.querySelector('c-fin-demo-c360-section[data-id="opportunities"] c-fin-demo-c360-rows').rows;
        const cells = (i) => rows[i].cells.map((c) => [c.key, c.isLink, c.url]);
        expect(cells(0)).toEqual([
            ['name', true, '/lightning/r/Opportunity/006000000000001/view'],
            ['account', true, '/lightning/r/Account/001000000000001/view'],
            ['owner', true, '/lightning/r/User/005000000000001/view']
        ]);
        expect(rows[1].cells.find((c) => c.key === 'owner').isLink).toBe(false);
    });

    it('turns every record link off with none', async () => {
        const el = await mount({ opportunitiesLinks: 'none', campaignsLinks: 'none' });
        const links = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-rows')].flatMap((r) => r.rows.flatMap((x) => x.cells.filter((c) => c.isLink)));
        expect(links).toEqual([]);
    });

    it('shows cases and applications as linked tables, with sample applications that carry no links', async () => {
        const data = {
            ...DATA,
            caseTotal: 3,
            cases: [{ id: '500000000000009', caseNumber: '00001234', subject: 'Escrow question', status: 'New', priority: 'High', createdDate: '2026-12-01T10:00:00.000Z', ownerId: '005000000000001', ownerName: 'Sam' }],
            applicationTotal: 2,
            applications: [{ name: 'APP-00041', title: 'Mortgage refinance', stage: 'Underwriting', applicationStatus: 'In review', submissionDate: '2026-12-01' }]
        };
        const el = await mount({ casesFields: 'Case, Subject, Opened, Owner', casesLinks: 'Case, Owner' }, { data });
        const tables = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-rows')];
        const cases = tables[0];
        expect(cases.columns.map((c) => c.label)).toEqual(['Case', 'Subject', 'Opened', 'Owner']);
        expect(cases.rows[0].cells.map((c) => [c.key, c.isLink, c.isDateTime])).toEqual([
            ['caseNumber', true, false],
            ['subject', false, false],
            ['createdDate', false, true],
            ['owner', true, false]
        ]);
        expect(cases.rows[0].cells[0].url).toBe('/lightning/r/Case/500000000000009/view');
        expect(cases.moreText).toBe('Showing 1 of 3');
        const apps = tables[1];
        expect(apps.columns.map((c) => c.label)).toEqual(['Application', 'Product', 'Status', 'Submitted']);
        expect(apps.rows[0].cells.some((c) => c.isLink)).toBe(false);
        expect(apps.rows[0].cells[0].value).toBe('APP-00041');
    });

    it('asks Apex for cases and applications with their limits and the open-only flag', async () => {
        await mount({ casesLimit: 7, casesOpenOnly: true, applicationsLimit: 4 });
        const req = JSON.parse(getData.getLastConfig().requestJson);
        expect(req.sections).toEqual(expect.arrayContaining(['cases', 'applications']));
        expect([req.caseLimit, req.openCasesOnly, req.applicationLimit]).toEqual([7, true, 4]);
    });

    it('lays sections out in two half width rows and keeps the rest full width', async () => {
        const el = await mount({ showLoans: true });
        const grid = el.shadowRoot.querySelector('.sections');
        expect(grid).not.toBeNull();
        const classOf = (id) => grid.querySelector('c-fin-demo-c360-section[data-id="' + id + '"]').className;
        ['cases', 'applications', 'opportunities', 'campaigns'].forEach((id) => expect(classOf(id)).toBe('half'));
        ['profile', 'loans', 'engagement', 'trend'].forEach((id) => expect(classOf(id)).toBe('full'));
        const ids = [...grid.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.dataset.id);
        expect(ids.slice(ids.indexOf('cases'), ids.indexOf('cases') + 2)).toEqual(['cases', 'applications']);
        expect(ids.slice(ids.indexOf('opportunities'), ids.indexOf('opportunities') + 2)).toEqual(['opportunities', 'campaigns']);
    });

    it('lets App Builder make a half section full width, and shows the loan list compact', async () => {
        const el = await mount({ showLoans: true, casesWidth: 'Full', loansOpen: 'Expanded' });
        expect(el.shadowRoot.querySelector('c-fin-demo-c360-section[data-id="cases"]').className).toBe('full');
        expect(el.shadowRoot.querySelector('c-rm-loan-list').compact).toBe(true);
    });

    it('draws engagement rate and CSAT as one two axis chart, with the gauge tile off by default', async () => {
        const el = await mount();
        const trend = el.shadowRoot.querySelector('c-fin-demo-c360-trend');
        expect(trend.scale).toBe('dual');
        expect(trend.series.map((s) => s.key)).toEqual(['engagement_rate', 'csat']);
        expect(el.shadowRoot.querySelector('svg.gauge')).toBeNull();
        expect([...el.shadowRoot.querySelectorAll('.box .box-label')].map((n) => n.textContent)).toEqual(['Visits this month', 'Viewing']);
    });

    it('renames the card, and hides its title and icon when blank, a single space or switched off', async () => {
        const card = (el) => el.shadowRoot.querySelector('lightning-card');
        let el = await mount({ cardTitle: 'Customer360' });
        expect([card(el).title, card(el).iconName]).toEqual(['Customer360', 'standard:person_account']);
        document.body.removeChild(el);
        el = await mount({ cardTitle: ' ' });
        expect([card(el).title, card(el).iconName]).toEqual(['', undefined]);
        document.body.removeChild(el);
        el = await mount({ cardTitle: '', showCardTitle: true });
        expect(card(el).title).toBe('');
        document.body.removeChild(el);
        el = await mount({ cardTitle: 'Hidden', showCardTitle: false });
        expect([card(el).title, card(el).iconName]).toEqual(['', undefined]);
    });

    it('shows or hides the member card at the top', async () => {
        let el = await mount();
        expect(el.shadowRoot.querySelector('.header')).not.toBeNull();
        document.body.removeChild(el);
        el = await mount({ showMemberCard: false });
        expect(el.shadowRoot.querySelector('.header')).toBeNull();
        expect(titles(el)).toContain('Profile');
    });

    it('shows a logo instead of the photo when imageMode is logo', async () => {
        const el = await mount({ config: JSON.stringify({ header: { imageMode: 'logo', logoUrl: 'https://example.com/logo.png', logoAlt: 'Acme' } }) });
        const img = el.shadowRoot.querySelector('img.logo');
        expect(img.src).toBe('https://example.com/logo.png');
        expect(img.alt).toBe('Acme');
        expect(el.shadowRoot.querySelector('lightning-avatar')).toBeNull();
    });

    it('falls back to the photo when the logo URL is unsafe, and hides the image when none', async () => {
        let el = await mount({ config: JSON.stringify({ header: { imageMode: 'logo', logoUrl: ['java', 'script:alert(1)'].join('') } }) });
        expect(el.shadowRoot.querySelector('img.logo')).toBeNull();
        expect(el.shadowRoot.querySelector('lightning-avatar')).not.toBeNull();
        document.body.removeChild(el);
        el = await mount({ config: JSON.stringify({ header: { imageMode: 'none' } }) });
        expect(el.shadowRoot.querySelector('lightning-avatar')).toBeNull();
    });

    it('renders opportunities, campaigns, engagement and trend data', async () => {
        const el = await mount();
        const rows = ['opportunities', 'campaigns'].map((id) => el.shadowRoot.querySelector('c-fin-demo-c360-section[data-id="' + id + '"] c-fin-demo-c360-rows'));
        expect(rows).toHaveLength(2);
        expect(rows[0].columns.map((c) => c.key)).toEqual(['name', 'stage', 'amount', 'closeDate']);
        expect(rows[0].rows[0].cells[0].url).toBe('/lightning/r/Opportunity/006000000000001/view');
        expect(rows[0].moreText).toBe('Showing 1 of 7');
        expect(rows[1].rows[0].cells.find((c) => c.key === 'responded').value).toBe('Responded');
        expect(el.shadowRoot.textContent).toContain('Visits this month');
        expect(el.shadowRoot.textContent).not.toContain('Last click');
        const trend = el.shadowRoot.querySelector('c-fin-demo-c360-trend');
        expect(trend.series.map((s) => s.key)).toEqual(['engagement_rate', 'csat']);
        expect(trend.series[1].label).toBe('CSAT');
    });

    it('lets config choose trend metrics', async () => {
        const el = await mount({
            config: JSON.stringify({ sections: { trend: { metrics: [{ key: 'csat', label: 'Satisfaction', show: true }, { key: 'nps', show: false }] } } })
        });
        const req = JSON.parse(getData.getLastConfig().requestJson);
        expect(req.metricKeys).toEqual(['csat']);
        expect(el.shadowRoot.querySelector('c-fin-demo-c360-trend').series.map((s) => s.label)).toEqual(['Satisfaction']);
    });

    it('never marks anything as sample data, even when the data is sample', async () => {
        const el = await mount();
        expect(el.shadowRoot.textContent.toLowerCase()).not.toContain('sample');
    });

    it('shows engagement as month over month trends, topics of interest and three real linked articles', async () => {
        const el = await mount(GAUGE);
        const text = el.shadowRoot.textContent;
        expect(text).toContain('Up 14%');
        expect(text).toContain('Down 8%');
        expect(text).toContain('Topics of interest');
        expect(topicLabels(el)).toEqual(['Mortgage refinance', 'Home equity loan', 'Escrow and payments', 'Mortgage rates']);
        expect(text).toContain('Articles viewed');
        const links = [...el.shadowRoot.querySelectorAll('ul.articles a')];
        expect(links.map((a) => a.getAttribute('href'))).toEqual([
            'https://www.rocketmortgage.com/learn/how-does-refinancing-work',
            'https://www.rocketmortgage.com/learn/what-is-escrow',
            'https://www.rocketmortgage.com/learn/home-equity-loan'
        ]);
        expect(links.every((a) => a.getAttribute('rel') === 'noopener noreferrer')).toBe(true);
        const icons = [...el.shadowRoot.querySelectorAll('.box p.change lightning-icon')];
        expect(icons.map((i) => [i.iconName, i.variant])).toEqual([
            ['utility:arrowup', 'success'],
            ['utility:arrowdown', 'error']
        ]);
    });

    it('shows engagement rate as a gauge, in three separate boxes with their own colors', async () => {
        const el = await mount(GAUGE);
        const boxes = [...el.shadowRoot.querySelectorAll('.box')];
        expect(boxes.map((b) => b.querySelector('.box-label').textContent)).toEqual(['Engagement rate', 'Visits this month', 'Viewing']);
        const colors = boxes.map((b) => b.getAttribute('style'));
        expect(new Set(colors).size).toBe(3);
        expect(colors[0]).toBe('--c360-box: #0b5cab');
        const gauge = boxes[0].querySelector('svg.gauge');
        expect(gauge.getAttribute('aria-label')).toBe('Engagement rate 62 percent');
        expect(gauge.querySelector('.gauge-text').textContent).toBe('62%');
        const [filled, total] = gauge.querySelector('.gauge-value').getAttribute('stroke-dasharray').split(' ').map(Number);
        expect(filled / total).toBeCloseTo(0.62, 2);
        expect(el.shadowRoot.querySelector('lightning-progress-bar')).toBeNull();
        expect(boxes[2].textContent).toContain('Topics of interest');
        expect(boxes[2].textContent).toContain('Articles viewed');
    });

    it('tells one story: the rate line ends at the gauge value, one month change below it, with last month shown', async () => {
        const el = await mount(GAUGE);
        const text = el.shadowRoot.textContent;
        expect(text).toContain('Last month 54%');
        expect(text).toContain('Last month 10 visits');
        const pts = el.shadowRoot.querySelector('c-fin-demo-c360-trend').series.find((s) => s.key === 'engagement_rate').points;
        expect(pts[pts.length - 1].value).toBe(62);
        expect(pts[pts.length - 2].value).toBe(54.4);
        const csat = el.shadowRoot.querySelector('c-fin-demo-c360-trend').series.find((s) => s.key === 'csat').points;
        expect(csat[csat.length - 1].value).toBe(4.5);
    });

    it('lets App Builder change each box color, and ignores an unsafe one', async () => {
        const el = await mount({ ...GAUGE, engagementRateBoxColor: '#112233', visitsBoxColor: 'teal', viewingBoxColor: 'red; background: url(x)' });
        const styles = [...el.shadowRoot.querySelectorAll('.box')].map((b) => b.getAttribute('style'));
        expect(styles).toEqual(['--c360-box: #112233', '--c360-box: teal', '--c360-box: #5b4fcf']);
    });

    it('clamps the gauge and shows n/a when the rate is not measured', async () => {
        let el = await mount({ ...GAUGE, engagementRateValue: 140 });
        expect(el.shadowRoot.querySelector('.gauge-text').textContent).toBe('100%');
        document.body.removeChild(el);
        el = await mount({ ...GAUGE }, { data: { ...DATA, engagement: { ...DATA.engagement, engagementRate: null } } });
        expect(el.shadowRoot.querySelector('.gauge-text').textContent).toBe('n/a');
    });

    it('lets App Builder change the trend percents, topics and article titles and links', async () => {
        const el = await mount({
            ...GAUGE,
            engagementRateChange: '-2.5',
            visitsChange: 21,
            topicsOfInterest: 'Jumbo loans; VA loans',
            article1Title: 'My article',
            article1Url: 'https://example.com/mine',
            article2Url: ['java', 'script:alert(1)'].join('')
        });
        const text = el.shadowRoot.textContent;
        expect(text).toContain('Down 2.5%');
        expect(text).toContain('Up 21%');
        expect(topicLabels(el)).toEqual(['Jumbo loans', 'VA loans']);
        const links = [...el.shadowRoot.querySelectorAll('ul.articles a')];
        expect(links[0].textContent).toBe('My article');
        expect(links[0].getAttribute('href')).toBe('https://example.com/mine');
        expect(links[1].getAttribute('href')).toBe('https://www.rocketmortgage.com/learn/what-is-escrow');
    });

    it('gives each section its own color, lets each color and text color be changed, and leaves Loans on automatic height', async () => {
        let el = await mount({ showLoans: true });
        let sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
        const colors = sections.map((s) => s.color);
        expect(new Set(colors).size).toBe(sections.length);
        expect(sections.find((s) => s.title === 'Loans').heightPx).toBe(0);
        document.body.removeChild(el);
        el = await mount({ showLoans: true, loansColor: '#112233', loansTextColor: '#445566', loansHeightPx: 240, campaignsTextColor: 'red' });
        sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
        const loans = sections.find((s) => s.title === 'Loans');
        expect([loans.color, loans.textColor]).toEqual(['#112233', '#445566']);
        expect(loans.heightPx).toBe(240);
        expect(sections.find((s) => s.title === 'Marketing campaigns').textColor).toBe('red');
    });

    it('merges a named config under the inline config', async () => {
        const el = createElement('c-fin-demo-member-360', { is: FinDemoMember360 });
        el.recordId = '500000000000001';
        el.configName = 'Wealth';
        el.config = JSON.stringify({ sections: { opportunities: { title: 'Deals' } } });
        document.body.appendChild(el);
        getMemberSummary.emit(SUMMARY);
        getConfig.emit(JSON.stringify({ sections: { opportunities: { title: 'Ignored' }, campaigns: { show: false }, cases: { show: false }, applications: { show: false } } }));
        await flush();
        getRecord.emit(CONTACT);
        await flush();
        expect(titles(el)).toEqual(['Profile', 'Deals', 'Key metrics', 'Web and portal engagement', 'Trends, last 24 months']);
    });

    it('warns about invalid JSON and still renders defaults', async () => {
        const el = await mount({ config: '{not json' });
        expect(el.shadowRoot.querySelector('.config-warning').textContent).toContain('Inline config');
        expect(titles(el)).toContain('Profile');
    });

    describe('App Builder properties', () => {
        it('keeps today behavior when no property is set', async () => {
            const el = await mount();
            expect(titles(el)).toEqual(['Profile', 'Cases', 'Applications', 'Opportunities', 'Marketing campaigns', 'Key metrics', 'Web and portal engagement', 'Trends, last 24 months']);
        });

        it('shows, hides, renames and recolors sections', async () => {
            const el = await mount({
                showLoans: true,
                showCampaigns: false,
                opportunitiesTitle: 'Pipeline',
                opportunitiesColor: '#ff0066',
                profileColor: 'red; x:y'
            });
            expect(titles(el)).toEqual(['Profile', 'Loans', 'Cases', 'Applications', 'Pipeline', 'Key metrics', 'Web and portal engagement', 'Trends, last 24 months']);
            const sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
            expect(sections.find((s) => s.title === 'Pipeline').color).toBe('#ff0066');
            expect(sections.find((s) => s.title === 'Profile').color).toBe('');
        });

        it('hides the trend section and picks series with checkboxes', async () => {
            let el = await mount({ trendCsat: false, trendNps: false });
            const req = JSON.parse(getData.getLastConfig().requestJson);
            expect(req.metricKeys).toEqual(['engagement_rate']);
            expect(el.shadowRoot.querySelector('c-fin-demo-c360-trend').series.map((s) => s.key)).toEqual(['engagement_rate']);
            document.body.removeChild(el);
            el = await mount({ showTrend: false });
            expect(el.shadowRoot.querySelector('c-fin-demo-c360-trend')).toBeNull();
        });

        it('sends record limits and months to Apex', async () => {
            await mount({ opportunitiesLimit: 12, campaignsLimit: 3, trendMonths: 12 });
            const req = JSON.parse(getData.getLastConfig().requestJson);
            expect([req.opportunityLimit, req.campaignLimit, req.months]).toEqual([12, 3, 12]);
        });

        it('shows typed engagement values instead of data and has no Last click', async () => {
            const el = await mount({ ...GAUGE, engagementRateValue: 81, visitsValue: 14, topicsOfInterest: 'Wire limits, Open an account' });
            expect(el.shadowRoot.querySelector('.gauge-text').textContent).toBe('81%');
            const text = el.shadowRoot.textContent;
            expect(text).toContain('14');
            expect(topicLabels(el)).toEqual(['Wire limits', 'Open an account']);
            expect(text).not.toContain('Last click');
            expect(text).not.toContain('page views');
        });

        it('changes the header image from a URL or a static resource name, or keeps the photo', async () => {
            let el = await mount({ imageUrl: 'https://example.com/a.png' });
            expect(el.shadowRoot.querySelector('img.logo').src).toBe('https://example.com/a.png');
            document.body.removeChild(el);
            el = await mount({ imageUrl: 'acme_logo' });
            expect(el.shadowRoot.querySelector('img.logo').getAttribute('src')).toBe('/resource/acme_logo');
            document.body.removeChild(el);
            el = await mount({ imageUrl: 'https://example.com/p.png', imageType: 'Photo' });
            expect(el.shadowRoot.querySelector('img.logo')).toBeNull();
            expect(el.shadowRoot.querySelector('lightning-avatar').src).toBe('https://example.com/p.png');
            document.body.removeChild(el);
            el = await mount({ imageUrl: '' });
            expect(el.shadowRoot.querySelector('img.logo')).toBeNull();
            expect(el.shadowRoot.querySelector('lightning-avatar')).not.toBeNull();
        });

        it('passes a per-section height to the section, from a property or from JSON', async () => {
            let el = await mount({ opportunitiesHeightPx: 220, trendHeightPx: 0 });
            let sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
            expect(sections.find((s) => s.title === 'Opportunities').heightPx).toBe(220);
            expect(sections.find((s) => s.title === 'Profile').heightPx).toBe(0);
            expect(sections.find((s) => s.title.startsWith('Trends')).heightPx).toBe(0);
            document.body.removeChild(el);
            el = await mount({ config: JSON.stringify({ sections: { profile: { heightPx: 150 } } }) });
            sections = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')];
            expect(sections.find((s) => s.title === 'Profile').heightPx).toBe(150);
        });

        it('keeps rename, show or hide and engagement values editable together', async () => {
            const el = await mount({ showCampaigns: false, showCases: false, showApplications: false, engagementTitle: 'Digital', visitsValue: 5, trendHeightPx: 300 });
            expect(titles(el)).toEqual(['Profile', 'Opportunities', 'Key metrics', 'Digital', 'Trends, last 24 months']);
            expect(el.shadowRoot.textContent).toContain('5');
        });

        it('lets inline JSON override a property', async () => {
            const el = await mount({ showCampaigns: false, config: JSON.stringify({ sections: { campaigns: { show: true } } }) });
            expect(titles(el)).toContain('Marketing campaigns');
        });
    });
});

describe('c-fin-demo-member-360 custom metric pills', () => {
    const pills = (el) => [...el.shadowRoot.querySelectorAll('.pill')].map((p) => ({ text: p.textContent.replace(/\s+/g, ' ').trim(), style: p.getAttribute('style') }));

    it('shows the starter pills under Marketing campaigns', async () => {
        const el = await mount();
        const ids = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.dataset.id);
        expect(ids.indexOf('metrics')).toBe(ids.indexOf('campaigns') + 1);
        expect(pills(el).length).toBe(5);
    });

    it('formats number, percent and text, and gives each pill its own color', async () => {
        const el = await mount({
            metric1Label: 'Calls', metric1Value: '12500', metric1Type: 'Number', metric1Color: '#ff0066',
            metric2Label: 'Open rate', metric2Value: '38%', metric2Type: 'Percent', metric2TextColor: '#111111',
            metric3Label: 'Tier', metric3Value: 'Gold', metric3Type: 'Text',
            metric4Type: 'Hidden', metric5Type: 'Hidden'
        });
        const p = pills(el);
        expect(p.map((x) => x.text)).toEqual([expect.stringContaining('Calls'), 'Open rate38%', 'TierGold']);
        expect(p[0].text).toMatch(/12,500|12\.500|12 500/);
        expect(p[0].style).toContain('--c360-pill: #ff0066');
        expect(p[1].style).toContain('--c360-pill-text: #111111');
    });

    it('drops unsafe colors and can hide the section', async () => {
        const el = await mount({ metric1Color: 'red; background:url(x)', showMetrics: false });
        expect(el.shadowRoot.querySelector('.pills')).toBeNull();
        const el2 = await mount({ metric1Color: 'red; background:url(x)' });
        expect(pills(el2)[0].style).not.toContain('url(');
    });
});

describe('c-fin-demo-member-360 glance layout', () => {
    const order = (el) => [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.dataset.id);
    const visible = (el) => [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].filter((s) => !s.classList.contains('is-hidden')).map((s) => s.dataset.id);

    it('puts metrics first and the rest behind tabs with the preset', async () => {
        const el = await mount({ layoutPreset: 'Glance with tabs' });
        expect(order(el).slice(0, 4)).toEqual(['metrics', 'profile', 'cases', 'applications']);
        expect(visible(el)).toEqual(['metrics', 'profile', 'cases', 'applications', 'opportunities', 'campaigns']);
        const tabs = [...el.shadowRoot.querySelectorAll('.tabbar .tab')].map((t) => t.textContent);
        expect(tabs).toEqual(['More', 'Engagement', 'Trends']);
    });

    it('switches tab on click', async () => {
        const el = await mount({ layoutPreset: 'Glance with tabs' });
        el.shadowRoot.querySelectorAll('.tabbar .tab')[2].click();
        await Promise.resolve();
        expect(visible(el)).toEqual(['metrics', 'profile', 'cases', 'applications', 'trend']);
    });

    it('lets a section choose its own tab and shows no tab bar without one', async () => {
        const el = await mount({ casesTab: 'Work' });
        expect(visible(el)).toContain('cases');
        expect(el.shadowRoot.querySelectorAll('.tabbar .tab').length).toBe(1);
        const plain = await mount();
        expect(plain.shadowRoot.querySelector('.tabbar')).toBeNull();
    });
});

describe('c-fin-demo-member-360 work column preset', () => {
    it('shows only Cases and Applications and no member card', async () => {
        const el = await mount({ layoutPreset: 'Work column' });
        expect([...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((x) => x.dataset.id)).toEqual(['cases', 'applications']);
        expect(el.shadowRoot.querySelector('.header')).toBeNull();
    });
});

describe('c-fin-demo-member-360 arrange', () => {
    const ids = (el) => [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.dataset.id);
    beforeEach(() => window.localStorage.clear());

    it('moves a section, hides one and keeps the layout for the next load', async () => {
        const el = await mount();
        el.shadowRoot.querySelector('lightning-button[slot="actions"]').click();
        await Promise.resolve();
        const down = el.shadowRoot.querySelector('lightning-button-icon[data-id="profile"][data-dir="down"]');
        down.click();
        await Promise.resolve();
        el.shadowRoot.querySelector('lightning-button-icon[data-id="profile"][data-dir="down"]').click();
        await Promise.resolve();
        expect(ids(el).slice(0, 2)).toEqual(['cases', 'profile']);
        const box = el.shadowRoot.querySelector('input[type="checkbox"][data-id="trend"]');
        box.checked = false;
        box.dispatchEvent(new CustomEvent('change'));
        await Promise.resolve();
        expect(ids(el)).not.toContain('trend');
        const again = await mount();
        expect(ids(again).slice(0, 2)).toEqual(['cases', 'profile']);
        expect(ids(again)).not.toContain('trend');
    });

    it('resets to the page settings and can be turned off', async () => {
        window.localStorage.setItem('finDemoC360Layout:default', JSON.stringify({ order: ['trend', 'profile'] }));
        const el = await mount();
        expect(ids(el)[0]).toBe('trend');
        el.shadowRoot.querySelector('lightning-button[slot="actions"]').click();
        await Promise.resolve();
        [...el.shadowRoot.querySelectorAll('lightning-button')].find((b) => b.label === 'Reset to page settings').click();
        await Promise.resolve();
        expect(ids(el)[0]).toBe('profile');
        const off = await mount({ allowArrange: false });
        expect(off.shadowRoot.querySelector('lightning-button[slot="actions"]')).toBeNull();
    });
});
