import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import getMemberSummary from '@salesforce/apex/FinDemoMemberController.getMemberSummary';
import NAME_FIELD from '@salesforce/schema/Contact.Name';
import TITLE_FIELD from '@salesforce/schema/Contact.Title';
import EMAIL_FIELD from '@salesforce/schema/Contact.Email';
import PHONE_FIELD from '@salesforce/schema/Contact.Phone';
import MOBILE_FIELD from '@salesforce/schema/Contact.MobilePhone';
import CITY_FIELD from '@salesforce/schema/Contact.MailingCity';
import STATE_FIELD from '@salesforce/schema/Contact.MailingState';
import LAST_ACTIVITY_FIELD from '@salesforce/schema/Contact.LastActivityDate';
import CREDIT_SCORE_FIELD from '@salesforce/schema/Contact.Credit_Score__c';
import CHURN_FIELD from '@salesforce/schema/Contact.SDO_Cust360_ChurnRisk__c';
import PICTURE_FIELD from '@salesforce/schema/Contact.ContactCardPicture__c';
import PICTURE_ALT_FIELD from '@salesforce/schema/Contact.SDO_Cust360_Contact_Picture_URL__c';
import ACCOUNT_NAME_FIELD from '@salesforce/schema/Contact.Account.Name';
import { reduceError, riskFor, initialsFor, toTimestamp, DEFAULT_CURRENCY } from 'c/finDemoUtils';

const OPTIONAL_FIELDS = [
    TITLE_FIELD,
    EMAIL_FIELD,
    PHONE_FIELD,
    MOBILE_FIELD,
    CITY_FIELD,
    STATE_FIELD,
    LAST_ACTIVITY_FIELD,
    CREDIT_SCORE_FIELD,
    CHURN_FIELD,
    PICTURE_FIELD,
    PICTURE_ALT_FIELD,
    ACCOUNT_NAME_FIELD
];

export default class FinDemoMember360 extends LightningElement {
    @api recordId;
    @api objectApiName;
    @api cardTitle = 'Member 360';
    @api memberLabel = 'Member';

    summary;
    summaryError;
    summaryLoaded = false;
    contact;
    contactError;
    currencyCode = DEFAULT_CURRENCY;

    @wire(getMemberSummary, { recordId: '$recordId' })
    wiredSummary({ data, error }) {
        if (data) {
            this.summary = data;
            this.summaryError = undefined;
            this.summaryLoaded = true;
        } else if (error) {
            this.summary = undefined;
            this.summaryError = error;
            this.summaryLoaded = true;
        }
    }

    // undefined until the summary resolves, which keeps the getRecord wire idle
    get contactId() {
        return this.summary && this.summary.contactId ? this.summary.contactId : undefined;
    }

    @wire(getRecord, { recordId: '$contactId', fields: [NAME_FIELD], optionalFields: OPTIONAL_FIELDS })
    wiredContact({ data, error }) {
        if (data) {
            this.contact = data;
            this.contactError = undefined;
        } else if (error) {
            this.contact = undefined;
            this.contactError = error;
        }
    }

    field(f) {
        return this.contact ? getFieldValue(this.contact, f) : undefined;
    }

    get isLoading() {
        return !this.summaryLoaded || (this.contactId && !this.contact && !this.contactError);
    }

    get errorMessage() {
        const e = this.summaryError || this.contactError;
        return e ? reduceError(e) : '';
    }

    get showEmpty() {
        return this.summaryLoaded && !this.summaryError && !this.contactId;
    }

    get hasContact() {
        return !!this.contact;
    }

    get emptyTitle() {
        return `No ${this.memberLabel.toLowerCase()} linked`;
    }

    get name() {
        return this.field(NAME_FIELD);
    }

    get initials() {
        return initialsFor(this.name);
    }

    get pictureUrl() {
        return this.field(PICTURE_FIELD) || this.field(PICTURE_ALT_FIELD) || undefined;
    }

    get subtitle() {
        const city = this.field(CITY_FIELD);
        const state = this.field(STATE_FIELD);
        const place = [city, state].filter(Boolean).join(', ');
        return [this.field(TITLE_FIELD), this.field(ACCOUNT_NAME_FIELD), place].filter(Boolean).join(' · ');
    }

    get phone() {
        return this.field(PHONE_FIELD) || this.field(MOBILE_FIELD);
    }

    get email() {
        return this.field(EMAIL_FIELD);
    }

    get creditScore() {
        return this.field(CREDIT_SCORE_FIELD);
    }

    get hasCreditScore() {
        return typeof this.creditScore === 'number';
    }

    get risk() {
        return riskFor(this.creditScore, this.field(CHURN_FIELD));
    }

    get riskClass() {
        return this.risk ? this.risk.className : '';
    }

    get tierLabel() {
        return this.summary && this.summary.tier ? this.summary.tier : null;
    }

    get tierHelp() {
        if (!this.summary || !this.summary.tier) {
            return '';
        }
        return this.summary.tierSource === 'derived'
            ? 'Demo tier derived from total deposit balances.'
            : 'Tier from the account record.';
    }

    get lastContactValue() {
        const fromSummary = this.summary ? toTimestamp(this.summary.lastContact) : null;
        return fromSummary || toTimestamp(this.field(LAST_ACTIVITY_FIELD));
    }

    get depositTotal() {
        return this.summary ? this.summary.depositTotal : 0;
    }

    get lendingTotal() {
        return this.summary ? this.summary.lendingTotal : 0;
    }

    get productCount() {
        return this.summary ? this.summary.productCount : 0;
    }

    get openCaseCount() {
        return this.summary ? this.summary.openCaseCount : 0;
    }
}
