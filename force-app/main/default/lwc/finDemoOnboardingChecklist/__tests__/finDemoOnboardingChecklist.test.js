import { createElement } from 'lwc';
import FinDemoOnboardingChecklist from 'c/finDemoOnboardingChecklist';
import getChecklist from '@salesforce/apex/FinDemoChecklistController.getChecklist';
import setItemStatus from '@salesforce/apex/FinDemoChecklistController.setItemStatus';

jest.mock(
    '@salesforce/apex/FinDemoChecklistController.getChecklist',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock('@salesforce/apex/FinDemoChecklistController.setItemStatus', () => ({ default: jest.fn() }), { virtual: true });

const CHECKLIST = {
    source: 'Task',
    canEdit: true,
    hasMember: true,
    total: 2,
    completed: 1,
    percent: 50,
    items: [
        { id: '00T000000000001', label: 'Verify identity', done: true, dueDate: '2026-11-20' },
        { id: '00T000000000002', label: 'Fund account', done: false }
    ]
};

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function mount() {
    const el = createElement('c-fin-demo-onboarding-checklist', { is: FinDemoOnboardingChecklist });
    el.recordId = '500000000000001';
    document.body.appendChild(el);
    return el;
}

describe('c-fin-demo-onboarding-checklist', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('shows a spinner until data arrives, then the ring and items', async () => {
        const el = mount();
        expect(el.shadowRoot.querySelector('lightning-spinner')).not.toBeNull();
        getChecklist.emit(CHECKLIST);
        await flush();
        expect(el.shadowRoot.querySelector('lightning-spinner')).toBeNull();
        const ring = el.shadowRoot.querySelector('lightning-progress-ring');
        expect(ring.value).toBe(50);
        expect(ring.variant).toBe('base');
        const boxes = el.shadowRoot.querySelectorAll('lightning-input');
        expect(boxes.length).toBe(2);
        expect(boxes[0].checked).toBe(true);
        expect(el.shadowRoot.textContent).toContain('1 of 2 complete');
    });

    it('shows the empty state when there are no items', async () => {
        const el = mount();
        getChecklist.emit({ ...CHECKLIST, items: [], total: 0, completed: 0, percent: 0 });
        await flush();
        expect(el.shadowRoot.querySelector('lightning-empty-state')).not.toBeNull();
        expect(el.shadowRoot.querySelector('lightning-progress-ring')).toBeNull();
    });

    it('shows an inline error', async () => {
        const el = mount();
        getChecklist.error({ message: 'No access' });
        await flush();
        expect(el.shadowRoot.querySelector('[role="alert"]')).not.toBeNull();
    });

    it('ticks an item off through Apex', async () => {
        setItemStatus.mockResolvedValue();
        const el = mount();
        getChecklist.emit(CHECKLIST);
        await flush();
        const box = el.shadowRoot.querySelectorAll('lightning-input')[1];
        box.checked = true;
        box.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(setItemStatus).toHaveBeenCalledWith({ itemId: '00T000000000002', done: true });
    });

    it('disables items when the user cannot edit', async () => {
        const el = mount();
        getChecklist.emit({ ...CHECKLIST, canEdit: false });
        await flush();
        const boxes = el.shadowRoot.querySelectorAll('lightning-input');
        expect([...boxes].every((b) => b.disabled)).toBe(true);
        expect(el.shadowRoot.textContent).toContain('read only');
    });
});
