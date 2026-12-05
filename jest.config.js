const { jestConfig } = require('@salesforce/sfdx-lwc-jest/config');

module.exports = {
    ...jestConfig,
    modulePathIgnorePatterns: ['<rootDir>/.localdevserver'],
    moduleNameMapper: {
        ...(jestConfig.moduleNameMapper || {}),
        '^c/rmLoanList$': '<rootDir>/jest-mocks/c/rmLoanList',
        '^lightning/refresh$': '<rootDir>/jest-mocks/lightning/refresh',
        '^lightning/modal$': '<rootDir>/jest-mocks/lightning/modal',
        '^lightning/emptyState$': '<rootDir>/jest-mocks/lightning/emptyState/emptyState'
    }
};
