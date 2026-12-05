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

const titles = (el) => [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-section')].map((s) => s.title);

describe('c-fin-demo-member-360 customer 360 config', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('renders every default section except loans when no config is set', async () => {
        const el = await mount();
        expect(titles(el)).toEqual(['Profile', 'Opportunities', 'Marketing campaigns', 'Web and portal engagement', 'Trends, last 24 months']);
        expect(el.shadowRoot.querySelector('c-rm-loan-list')).toBeNull();
    });

    it('hides sections and fields, retitles and reorders from inline config', async () => {
        const el = await mount({
            config: JSON.stringify({
                order: ['trend', 'profile'],
                sections: {
                    campaigns: false,
                    engagement: { show: false },
                    opportunities: { title: 'Pipeline' },
                    profile: { fields: { phone: false, email: { label: 'E-mail' } } }
                }
            })
        });
        expect(titles(el)).toEqual(['Trends, last 24 months', 'Profile', 'Pipeline']);
        const text = el.shadowRoot.textContent;
        expect(text).not.toContain('Phone');
        expect(text).toContain('E-mail');
    });

    it('asks Apex only for the sections that are shown', async () => {
        const el = await mount({ config: JSON.stringify({ sections: { campaigns: false, trend: false, engagement: false } }) });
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
        const rows = [...el.shadowRoot.querySelectorAll('c-fin-demo-c360-rows')];
        expect(rows).toHaveLength(2);
        expect(rows[0].columns.map((c) => c.key)).toEqual(['name', 'stage', 'amount', 'closeDate', 'probability']);
        expect(rows[0].rows[0].cells[0].url).toBe('/lightning/r/Opportunity/006000000000001/view');
        expect(rows[0].moreText).toBe('Showing 1 of 7');
        expect(rows[1].rows[0].cells.find((c) => c.key === 'responded').value).toBe('Responded');
        expect(el.shadowRoot.textContent).toContain('Visits, last 30 days');
        expect(el.shadowRoot.textContent).not.toContain('Last click');
        const trend = el.shadowRoot.querySelector('c-fin-demo-c360-trend');
        expect(trend.series.map((s) => s.key)).toEqual(['engagement_rate', 'csat']);
        expect(trend.series[1].label).toBe('CSAT');
        const badges = [...el.shadowRoot.querySelectorAll('lightning-badge')].map((b) => b.label);
        expect(badges.filter((l) => l === 'Sample data')).toHaveLength(2);
    });

    it('lets config choose trend metrics', async () => {
        const el = await mount({
            config: JSON.stringify({ sections: { trend: { metrics: [{ key: 'csat', label: 'Satisfaction', show: true }, { key: 'nps', show: false }] } } })
        });
        const req = JSON.parse(getData.getLastConfig().requestJson);
        expect(req.metricKeys).toEqual(['csat']);
        expect(el.shadowRoot.querySelector('c-fin-demo-c360-trend').series.map((s) => s.label)).toEqual(['Satisfaction']);
    });

    it('hides the sample badge when configured', async () => {
        const el = await mount({ config: JSON.stringify({ data: { showSampleBadge: false } }) });
        const badges = [...el.shadowRoot.querySelectorAll('lightning-badge')].map((b) => b.label);
        expect(badges).not.toContain('Sample data');
    });

    it('merges a named config under the inline config', async () => {
        const el = createElement('c-fin-demo-member-360', { is: FinDemoMember360 });
        el.recordId = '500000000000001';
        el.configName = 'Wealth';
        el.config = JSON.stringify({ sections: { opportunities: { title: 'Deals' } } });
        document.body.appendChild(el);
        getMemberSummary.emit(SUMMARY);
        getConfig.emit(JSON.stringify({ sections: { opportunities: { title: 'Ignored' }, campaigns: { show: false } } }));
        await flush();
        getRecord.emit(CONTACT);
        await flush();
        expect(titles(el)).toEqual(['Profile', 'Deals', 'Web and portal engagement', 'Trends, last 24 months']);
    });

    it('warns about invalid JSON and still renders defaults', async () => {
        const el = await mount({ config: '{not json' });
        expect(el.shadowRoot.querySelector('.config-warning').textContent).toContain('Inline config');
        expect(titles(el)).toContain('Profile');
    });

    describe('App Builder properties', () => {
        it('keeps today behavior when no property is set', async () => {
            const el = await mount();
            expect(titles(el)).toEqual(['Profile', 'Opportunities', 'Marketing campaigns', 'Web and portal engagement', 'Trends, last 24 months']);
        });

        it('shows, hides, renames and recolors sections', async () => {
            const el = await mount({
                showLoans: true,
                showCampaigns: false,
                opportunitiesTitle: 'Pipeline',
                opportunitiesColor: '#ff0066',
                profileColor: 'red; x:y'
            });
            expect(titles(el)).toEqual(['Profile', 'Loans', 'Pipeline', 'Web and portal engagement', 'Trends, last 24 months']);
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
            const el = await mount({ engagementRateValue: 81, visitsValue: 14, viewingValue: 'Wire limits, Open an account' });
            const numbers = [...el.shadowRoot.querySelectorAll('lightning-formatted-number')];
            expect(numbers.some((n) => n.value === 81)).toBe(true);
            const text = el.shadowRoot.textContent;
            expect(text).toContain('14');
            expect(text).toContain('Wire limits');
            expect(text).toContain('Open an account');
            expect(text).not.toContain('Mortgage rates');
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
            const el = await mount({ showCampaigns: false, engagementTitle: 'Digital', visitsValue: 5, trendHeightPx: 300 });
            expect(titles(el)).toEqual(['Profile', 'Opportunities', 'Digital', 'Trends, last 24 months']);
            expect(el.shadowRoot.textContent).toContain('5');
        });

        it('lets inline JSON override a property', async () => {
            const el = await mount({ showCampaigns: false, config: JSON.stringify({ sections: { campaigns: { show: true } } }) });
            expect(titles(el)).toContain('Marketing campaigns');
        });
    });
});
