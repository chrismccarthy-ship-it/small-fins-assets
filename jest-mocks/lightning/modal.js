// Jest mock: lightning/modal has no stub in sfdx-lwc-jest 7.1.2.
import { LightningElement, api } from 'lwc';
export default class LightningModal extends LightningElement {
    @api disableClose = false;
    static open = jest.fn(() => Promise.resolve());
    close = jest.fn();
}
