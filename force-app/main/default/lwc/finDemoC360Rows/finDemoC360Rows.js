import { LightningElement, api } from 'lwc';

/**
 * Compact table for Customer 360 record lists. Columns and row cells arrive prepared by
 * finDemoMember360 (so field visibility is decided in one place). Fires `recordlink`
 * ({ recordId, objectApiName }) when a record name is clicked.
 */
export default class FinDemoC360Rows extends LightningElement {
    @api columns = [];
    @api rows = [];
    @api pending = false;
    @api errorText = '';
    @api emptyText = 'Nothing to show.';
    @api moreText = '';
    @api currencyCode = 'USD';

    get hasRows() {
        return Array.isArray(this.rows) && this.rows.length > 0;
    }

    get hasColumns() {
        return Array.isArray(this.columns) && this.columns.length > 0;
    }

    handleLink(event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
            return; // let the browser open the href in a new tab
        }
        event.preventDefault();
        const { recordId, objectApiName } = event.currentTarget.dataset;
        this.dispatchEvent(new CustomEvent('recordlink', { detail: { recordId, objectApiName } }));
    }
}
