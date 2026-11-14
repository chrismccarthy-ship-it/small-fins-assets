// Jest mock: lightning-empty-state has no stub in sfdx-lwc-jest 7.1.2.
import { LightningElement, api } from 'lwc';
export default class EmptyState extends LightningElement {
    @api title;
    @api illustrationName;
    @api size;
    @api alternativeText;
    @api headingLevel;
}
