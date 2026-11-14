import { api, wire } from 'lwc';
import LightningModal from 'lightning/modal';
import { refreshApex } from '@salesforce/apex';
import getDisputeSetup from '@salesforce/apex/FinDemoDisputeController.getDisputeSetup';
import fileDispute from '@salesforce/apex/FinDemoDisputeController.fileDispute';
import { reduceError, transactionOptionLabel } from 'c/finDemoUtils';

export default class FinDemoDisputeModal extends LightningModal {
    @api recordId;

    setup;
    wiredSetup;
    loadError = '';
    saveError = '';
    saving = false;
    transactionId;
    reason;
    details = '';

    @wire(getDisputeSetup, { recordId: '$recordId' })
    wiredDisputeSetup(result) {
        this.wiredSetup = result;
        if (result.data) {
            this.setup = result.data;
            this.loadError = '';
        } else if (result.error) {
            this.setup = undefined;
            this.loadError = reduceError(result.error);
        }
    }

    get isLoading() {
        return (!this.setup && !this.loadError) || this.saving;
    }

    get isAvailable() {
        return this.setup && this.setup.mode !== 'none' && this.setup.transactions.length > 0;
    }

    get unavailableMessage() {
        if (this.loadError) {
            return this.loadError;
        }
        return this.setup && !this.isAvailable ? this.setup.message : '';
    }

    get modeNote() {
        if (!this.setup) {
            return '';
        }
        return this.setup.mode === 'case'
            ? 'A dispute case will be opened for this member.'
            : 'The transaction will be marked as disputed.';
    }

    get transactionOptions() {
        return this.isAvailable ? this.setup.transactions.map((t) => ({ label: transactionOptionLabel(t), value: t.id })) : [];
    }

    get reasonOptions() {
        return this.setup ? this.setup.reasons : [];
    }

    get submitDisabled() {
        return !this.isAvailable || this.saving;
    }

    handleTransactionChange(event) {
        this.transactionId = event.detail.value;
    }

    handleReasonChange(event) {
        this.reason = event.detail.value;
    }

    handleDetailsChange(event) {
        this.details = event.detail.value;
    }

    handleCancel() {
        this.close();
    }

    async handleSubmit() {
        const inputs = [...this.template.querySelectorAll('lightning-combobox, lightning-textarea')];
        const valid = inputs.reduce((ok, input) => input.reportValidity() && ok, true);
        if (!valid) {
            return;
        }
        this.saving = true;
        this.saveError = '';
        this.disableClose = true;
        try {
            const result = await fileDispute({
                recordId: this.recordId,
                transactionId: this.transactionId,
                reason: this.reason,
                details: this.details
            });
            await refreshApex(this.wiredSetup);
            this.disableClose = false;
            this.close(result);
        } catch (error) {
            this.saveError = reduceError(error);
            this.disableClose = false;
        } finally {
            this.saving = false;
        }
    }
}
