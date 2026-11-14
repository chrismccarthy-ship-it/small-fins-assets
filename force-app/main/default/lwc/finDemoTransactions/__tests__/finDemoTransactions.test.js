import { createElement } from 'lwc';
import FinDemoTransactions from 'c/finDemoTransactions';
import getTransactions from '@salesforce/apex/FinDemoTransactionsController.getTransactions';
import saveNotes from '@salesforce/apex/FinDemoTransactionsController.saveNotes';

jest.mock(
    '@salesforce/apex/FinDemoTransactionsController.getTransactions',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock('@salesforce/apex/FinDemoTransactionsController.saveNotes', () => ({ default: jest.fn() }), { virtual: true });

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const ROWS = [
    { id: 'a01000000000001', txnDate: '2026-11-01', description: 'Coffee', amount: -4.5, status: 'Posted' },
    { id: 'a01000000000002', txnDate: '2026-11-05', description: 'Payroll', amount: 2500, status: 'Posted' }
];

function mount() {
    const el = createElement('c-fin-demo-transactions', { is: FinDemoTransactions });
    el.recordId = '500000000000001';
    document.body.appendChild(el);
    return el;
}

describe('c-fin-demo-transactions', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('sorts newest first and adds the Notes column only when editable', async () => {
        const el = mount();
        getTransactions.emit({ rows: ROWS, notesEditable: true, hasMember: true, sources: ['Card'] });
        await flush();
        const table = el.shadowRoot.querySelector('lightning-datatable');
        expect(table.data[0].description).toBe('Payroll');
        expect(table.columns.some((c) => c.fieldName === 'notes' && c.editable)).toBe(true);
    });

    it('is read only with a note when the org has no safe field', async () => {
        const el = mount();
        getTransactions.emit({ rows: ROWS, notesEditable: false, hasMember: true, sources: ['Card'] });
        await flush();
        const table = el.shadowRoot.querySelector('lightning-datatable');
        expect(table.columns.some((c) => c.editable)).toBe(false);
        expect(el.shadowRoot.textContent).toContain('Read only');
    });

    it('re-sorts on the sort event', async () => {
        const el = mount();
        getTransactions.emit({ rows: ROWS, notesEditable: false, hasMember: true, sources: ['Card'] });
        await flush();
        const table = el.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('sort', { detail: { fieldName: 'amount', sortDirection: 'asc' } }));
        await flush();
        expect(el.shadowRoot.querySelector('lightning-datatable').data[0].description).toBe('Coffee');
    });

    it('saves drafts through Apex', async () => {
        saveNotes.mockResolvedValue(1);
        const el = mount();
        getTransactions.emit({ rows: ROWS, notesEditable: true, hasMember: true, sources: ['Card'] });
        await flush();
        const table = el.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('save', { detail: { draftValues: [{ id: 'a01000000000001', notes: 'Called' }] } }));
        await flush();
        expect(saveNotes).toHaveBeenCalledWith({ draftsJson: JSON.stringify([{ id: 'a01000000000001', notes: 'Called' }]) });
    });

    it('shows the empty state with no rows', async () => {
        const el = mount();
        getTransactions.emit({ rows: [], notesEditable: false, hasMember: false, sources: [] });
        await flush();
        expect(el.shadowRoot.querySelector('lightning-empty-state')).not.toBeNull();
    });
});
