import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import { refreshApex } from '@salesforce/apex';
import getTransactions from '@salesforce/apex/FinDemoTransactionsController.getTransactions';
import saveNotes from '@salesforce/apex/FinDemoTransactionsController.saveNotes';
import { reduceError, sortRows, DEFAULT_CURRENCY } from 'c/finDemoUtils';

const ROW_ACTIONS = [{ label: 'Open record', name: 'open' }];

export default class FinDemoTransactions extends NavigationMixin(LightningElement) {
    @api recordId;
    @api cardTitle = 'Recent transactions';
    @api source = 'Card';
    @api maxRows = 50;

    rows = [];
    notesEditable = false;
    hasMember = true;
    loaded = false;
    errorMessage = '';
    draftValues = [];
    sortedBy = 'txnDate';
    sortedDirection = 'desc';
    saving = false;
    wiredResult;
    refreshHandlerId;

    connectedCallback() {
        // Lets a RefreshEvent (for example from the dispute launcher) reload this table.
        this.refreshHandlerId = registerRefreshHandler(this, this.refreshHandler.bind(this));
    }

    disconnectedCallback() {
        if (this.refreshHandlerId) {
            unregisterRefreshHandler(this.refreshHandlerId);
        }
    }

    refreshHandler() {
        return this.wiredResult ? refreshApex(this.wiredResult).then(() => true) : Promise.resolve(true);
    }

    @wire(getTransactions, { recordId: '$recordId', source: '$source', maxRows: '$maxRows' })
    wiredTransactions(result) {
        this.wiredResult = result;
        const { data, error } = result;
        if (data) {
            this.rows = sortRows(data.rows, this.sortedBy, this.sortedDirection);
            this.notesEditable = data.notesEditable;
            this.hasMember = data.hasMember;
            this.errorMessage = '';
            this.loaded = true;
        } else if (error) {
            this.rows = [];
            this.errorMessage = reduceError(error);
            this.loaded = true;
        }
    }

    get columns() {
        const cols = [
            { label: 'Date', fieldName: 'txnDate', type: 'date-local', sortable: true, initialWidth: 120, typeAttributes: { month: 'short', day: 'numeric', year: 'numeric' } },
            { label: 'Description', fieldName: 'description', sortable: true, wrapText: true },
            { label: 'Category', fieldName: 'category', sortable: true },
            { label: 'Type', fieldName: 'txnType', sortable: true },
            { label: 'Status', fieldName: 'status', sortable: true },
            { label: 'Amount', fieldName: 'amount', type: 'currency', sortable: true, typeAttributes: { currencyCode: DEFAULT_CURRENCY } },
            { label: 'Account', fieldName: 'accountName', sortable: true }
        ];
        if (this.notesEditable) {
            cols.push({ label: 'Notes', fieldName: 'notes', editable: true, wrapText: true });
        }
        cols.push({ type: 'action', typeAttributes: { rowActions: ROW_ACTIONS, alternativeText: 'Transaction actions' } });
        return cols;
    }

    get isLoading() {
        return !this.loaded || this.saving;
    }

    get showEmpty() {
        return this.loaded && !this.errorMessage && this.rows.length === 0;
    }

    get showTable() {
        return this.loaded && !this.errorMessage && this.rows.length > 0;
    }

    get emptyMessage() {
        return this.hasMember
            ? 'No transactions found for this member.'
            : 'Link a contact to this record to see transactions.';
    }

    get readOnlyNote() {
        return this.showTable && !this.notesEditable && this.source === 'Card'
            ? 'Read only: this org has no safe editable field on card transactions.'
            : '';
    }

    handleSort(event) {
        const { fieldName, sortDirection } = event.detail;
        this.sortedBy = fieldName;
        this.sortedDirection = sortDirection;
        this.rows = sortRows(this.rows, fieldName, sortDirection);
    }

    handleRowAction(event) {
        const { action, row } = event.detail;
        if (action.name === 'open') {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: row.id, objectApiName: row.objectApiName, actionName: 'view' }
            });
        }
    }

    async handleRefresh() {
        this.saving = true;
        try {
            await refreshApex(this.wiredResult);
        } finally {
            this.saving = false;
        }
    }

    async handleSave(event) {
        const drafts = event.detail.draftValues.map((d) => ({ id: d.id, notes: d.notes }));
        this.saving = true;
        try {
            const count = await saveNotes({ draftsJson: JSON.stringify(drafts) });
            this.dispatchEvent(new ShowToastEvent({ title: 'Notes saved', message: `${count} transaction note(s) updated.`, variant: 'success' }));
            this.draftValues = [];
            await refreshApex(this.wiredResult);
            await notifyRecordUpdateAvailable(drafts.map((d) => ({ recordId: d.id })));
        } catch (error) {
            this.dispatchEvent(new ShowToastEvent({ title: 'Notes not saved', message: reduceError(error), variant: 'error' }));
        } finally {
            this.saving = false;
        }
    }

    handleCancel() {
        this.draftValues = [];
    }
}
