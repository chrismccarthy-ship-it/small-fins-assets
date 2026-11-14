import { LightningElement, api, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import getChecklist from '@salesforce/apex/FinDemoChecklistController.getChecklist';
import setItemStatus from '@salesforce/apex/FinDemoChecklistController.setItemStatus';
import { reduceError, percentComplete } from 'c/finDemoUtils';

export default class FinDemoOnboardingChecklist extends LightningElement {
    @api recordId;
    @api cardTitle = 'Onboarding checklist';
    @api subjectFilter = '';
    @api maxItems = 10;

    checklist;
    wiredResult;
    errorMessage = '';
    loaded = false;
    savingId;

    @wire(getChecklist, { recordId: '$recordId', subjectFilter: '$subjectFilter', maxItems: '$maxItems' })
    wiredChecklist(result) {
        this.wiredResult = result;
        if (result.data) {
            this.checklist = result.data;
            this.errorMessage = '';
            this.loaded = true;
        } else if (result.error) {
            this.checklist = undefined;
            this.errorMessage = reduceError(result.error);
            this.loaded = true;
        }
    }

    get isLoading() {
        return !this.loaded || !!this.savingId;
    }

    get items() {
        if (!this.checklist) {
            return [];
        }
        const readOnly = !this.checklist.canEdit;
        return this.checklist.items.map((i) => ({ ...i, disabled: readOnly || this.savingId === i.id }));
    }

    get hasItems() {
        return this.loaded && !this.errorMessage && this.items.length > 0;
    }

    get showEmpty() {
        return this.loaded && !this.errorMessage && this.items.length === 0;
    }

    get emptyMessage() {
        if (this.checklist && !this.checklist.hasMember) {
            return 'Link a contact to this record to see the checklist.';
        }
        return this.subjectFilter
            ? `No open or completed tasks start with "${this.subjectFilter}".`
            : 'No checklist items or tasks for this member yet.';
    }

    get completed() {
        return this.checklist ? this.checklist.completed : 0;
    }

    get total() {
        return this.checklist ? this.checklist.total : 0;
    }

    get percent() {
        return percentComplete(this.completed, this.total);
    }

    get ringVariant() {
        return this.percent === 100 ? 'base-autocomplete' : 'base';
    }

    get ringLabel() {
        return `${this.completed} of ${this.total} complete`;
    }

    get sourceLabel() {
        if (!this.checklist) {
            return '';
        }
        const base = this.checklist.source === 'DocumentChecklistItem' ? 'Document checklist items' : 'Tasks';
        return this.checklist.canEdit ? base : `${base} (read only)`;
    }

    async handleToggle(event) {
        // Read everything from the event before the first await: event.target is not reliable afterwards.
        const input = event.target;
        const itemId = input.dataset.id;
        const done = input.checked;
        const label = input.label;
        this.savingId = itemId;
        try {
            await setItemStatus({ itemId, done });
            this.dispatchEvent(new ShowToastEvent({ title: done ? 'Marked complete' : 'Marked not started', message: label, variant: 'success' }));
            await refreshApex(this.wiredResult);
        } catch (error) {
            input.checked = !done;
            this.dispatchEvent(new ShowToastEvent({ title: 'Not updated', message: reduceError(error), variant: 'error' }));
        } finally {
            this.savingId = undefined;
        }
    }
}
