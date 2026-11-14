// Jest mock: lightning/refresh has no stub in sfdx-lwc-jest 7.1.2.
export const registerRefreshHandler = jest.fn(() => 1);
export const unregisterRefreshHandler = jest.fn();
export const registerRefreshContainer = jest.fn(() => 1);
export const unregisterRefreshContainer = jest.fn();
export const REFRESH_ERROR = 0;
export const REFRESH_COMPLETE = 1;
export const REFRESH_COMPLETE_WITH_ERRORS = 2;
export class RefreshEvent extends CustomEvent {
    constructor() {
        super('lightning__refreshevent', { bubbles: true, composed: true, cancelable: true });
    }
}
