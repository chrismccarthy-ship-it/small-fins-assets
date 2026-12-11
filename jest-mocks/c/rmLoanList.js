import { LightningElement, api } from 'lwc';

// Stand-in for the org-only rmLoanList component, so Member 360 can be tested without it.
export default class RmLoanList extends LightningElement {
    @api recordId;
    @api cardTitle;
    @api compact;
}
