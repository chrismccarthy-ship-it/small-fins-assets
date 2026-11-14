import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import getFinancialAccounts from '@salesforce/apex/FinDemoAccountsController.getFinancialAccounts';
import { reduceError, sortRows, DEFAULT_CURRENCY } from 'c/finDemoUtils';

const ROW_ACTIONS = [{ label: 'Open account', name: 'open' }];

export default class FinDemoFinancialAccounts extends NavigationMixin(LightningElement) {
    @api recordId;
    @api cardTitle = 'Financial accounts';
    @api showSource = false;

    rows = [];
    depositTotal = 0;
    lendingTotal = 0;
    hasMember = true;
    loaded = false;
    errorMessage = '';
    sortedBy = 'category';
    sortedDirection = 'asc';
    currencyCode = DEFAULT_CURRENCY;

    @wire(getFinancialAccounts, { recordId: '$recordId' })
    wiredAccounts({ data, error }) {
        if (data) {
            this.rows = sortRows(data.rows, this.sortedBy, this.sortedDirection);
            this.depositTotal = data.depositTotal;
            this.lendingTotal = data.lendingTotal;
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
            { label: 'Account', fieldName: 'name', sortable: true, wrapText: true },
            { label: 'Type', fieldName: 'accountType', sortable: true },
            { label: 'Status', fieldName: 'status', sortable: true },
            { label: 'Balance', fieldName: 'currentBalance', type: 'currency', sortable: true, typeAttributes: { currencyCode: DEFAULT_CURRENCY } },
            { label: 'Available', fieldName: 'availableBalance', type: 'currency', sortable: true, typeAttributes: { currencyCode: DEFAULT_CURRENCY } },
            { label: 'Last 4', fieldName: 'last4', initialWidth: 90 }
        ];
        if (this.showSource) {
            cols.push({ label: 'Source', fieldName: 'source', sortable: true });
        }
        cols.push({ type: 'action', typeAttributes: { rowActions: ROW_ACTIONS, alternativeText: 'Account actions' } });
        return cols;
    }

    get isLoading() {
        return !this.loaded;
    }

    get showTable() {
        return this.loaded && !this.errorMessage && this.rows.length > 0;
    }

    get showEmpty() {
        return this.loaded && !this.errorMessage && this.rows.length === 0;
    }

    get accountCount() {
        return this.rows.length;
    }

    get emptyMessage() {
        return this.hasMember
            ? 'This member holds no financial accounts yet.'
            : 'Link a contact to this record to see financial accounts.';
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
                attributes: { recordId: row.id, actionName: 'view' }
            });
        }
    }
}
