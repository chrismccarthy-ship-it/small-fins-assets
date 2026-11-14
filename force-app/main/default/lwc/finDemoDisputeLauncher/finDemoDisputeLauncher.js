import { LightningElement, api } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { RefreshEvent } from 'lightning/refresh';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import FinDemoDisputeModal from 'c/finDemoDisputeModal';

export default class FinDemoDisputeLauncher extends NavigationMixin(LightningElement) {
    @api recordId;
    @api cardTitle = 'Card disputes';
    @api buttonLabel = 'Dispute a charge';

    lastMessage = '';

    async handleOpen() {
        const result = await FinDemoDisputeModal.open({
            size: 'small',
            label: 'Dispute a charge',
            description: 'Dispute a charge: choose the card transaction and capture the reason',
            recordId: this.recordId
        });
        if (!result || !result.recordId) {
            return; // closed without filing
        }
        this.lastMessage = result.message;
        const url = await this[NavigationMixin.GenerateUrl]({
            type: 'standard__recordPage',
            attributes: { recordId: result.recordId, actionName: 'view' }
        });
        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Dispute filed',
                message: `${result.message} {0}`,
                messageData: [{ url, label: result.caseNumber ? `Open case ${result.caseNumber}` : 'Open transaction' }],
                variant: 'success'
            })
        );
        const ids = [this.recordId, result.transactionId].filter(Boolean).map((recordId) => ({ recordId }));
        await notifyRecordUpdateAvailable(ids);
        this.dispatchEvent(new RefreshEvent());
    }
}
