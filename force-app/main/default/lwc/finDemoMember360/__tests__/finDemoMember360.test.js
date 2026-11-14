import { createElement } from 'lwc';
import FinDemoMember360 from 'c/finDemoMember360';
import getMemberSummary from '@salesforce/apex/FinDemoMemberController.getMemberSummary';
import { getRecord } from 'lightning/uiRecordApi';

jest.mock(
    '@salesforce/apex/FinDemoMemberController.getMemberSummary',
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
        Title: { value: 'Owner' },
        Email: { value: 'member@example.com' },
        Phone: { value: '5555550100' },
        Credit_Score__c: { value: 815 },
        LastActivityDate: { value: '2026-04-19' }
    }
};

function mount() {
    const el = createElement('c-fin-demo-member-360', { is: FinDemoMember360 });
    el.recordId = '500000000000001';
    el.objectApiName = 'Case';
    document.body.appendChild(el);
    return el;
}

describe('c-fin-demo-member-360', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('shows an empty state when the Case has no Contact', async () => {
        const el = mount();
        getMemberSummary.emit({ contactId: null });
        await flush();
        const empty = el.shadowRoot.querySelector('lightning-empty-state');
        expect(empty).not.toBeNull();
        expect(empty.title).toBe('No member linked');
    });

    it('renders the member with tier and risk badges', async () => {
        const el = mount();
        getMemberSummary.emit({
            contactId: '003000000000001',
            tier: 'Premier',
            tierSource: 'derived',
            depositTotal: 150000,
            lendingTotal: 1200,
            productCount: 3,
            openCaseCount: 2,
            lastContact: '2026-11-10T10:00:00.000Z'
        });
        await flush();
        getRecord.emit(CONTACT);
        await flush();
        expect(el.shadowRoot.textContent).toContain('Lauren Bailey');
        const badges = [...el.shadowRoot.querySelectorAll('lightning-badge')].map((b) => b.label);
        expect(badges).toEqual(['Premier', 'Low risk']);
        expect(el.shadowRoot.querySelector('lightning-avatar').initials).toBe('LB');
        expect(el.shadowRoot.querySelector('lightning-relative-date-time').value).toBe(Date.parse('2026-11-10T10:00:00.000Z'));
    });

    it('shows an inline error from Apex', async () => {
        const el = mount();
        getMemberSummary.error({ message: 'Boom' });
        await flush();
        expect(el.shadowRoot.querySelector('[role="alert"]')).not.toBeNull();
    });
});
