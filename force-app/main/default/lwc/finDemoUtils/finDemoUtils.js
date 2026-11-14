// Shared helpers for the FinServ demo components. Pure functions, unit tested in __tests__.

export const DEFAULT_CURRENCY = 'USD';

/** Turns a wire/imperative error into one readable line. */
export function reduceError(error) {
    if (!error) {
        return '';
    }
    if (Array.isArray(error)) {
        return error.map(reduceError).filter(Boolean).join(', ');
    }
    if (error.body) {
        if (Array.isArray(error.body)) {
            return error.body.map((e) => e.message).join(', ');
        }
        if (typeof error.body.message === 'string') {
            return error.body.message;
        }
    }
    if (typeof error.message === 'string') {
        return error.message;
    }
    return 'Unknown error';
}

/**
 * Risk badge from credit score (preferred) or a 0 to 100 churn risk.
 * Returns null when the member is not scored, so the card hides the badge.
 */
export function riskFor(creditScore, churnRisk) {
    if (typeof creditScore === 'number') {
        if (creditScore >= 740) {
            return { label: 'Low risk', className: 'slds-theme_success' };
        }
        if (creditScore >= 670) {
            return { label: 'Moderate risk', className: 'slds-theme_warning' };
        }
        return { label: 'Elevated risk', className: 'slds-theme_error' };
    }
    if (typeof churnRisk === 'number') {
        if (churnRisk >= 70) {
            return { label: 'High churn risk', className: 'slds-theme_error' };
        }
        if (churnRisk >= 40) {
            return { label: 'Churn watch', className: 'slds-theme_warning' };
        }
        return { label: 'Low churn risk', className: 'slds-theme_success' };
    }
    return null;
}

export function initialsFor(name) {
    if (!name) {
        return '?';
    }
    const parts = String(name).trim().split(/\s+/);
    const first = parts[0] ? parts[0][0] : '';
    const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (first + last).toUpperCase() || '?';
}

/** Client-side sort for demo-sized tables. Nulls always sort last. */
export function sortRows(rows, fieldName, direction) {
    const factor = direction === 'desc' ? -1 : 1;
    return [...(rows || [])].sort((a, b) => {
        const x = a[fieldName];
        const y = b[fieldName];
        const xEmpty = x === null || x === undefined || x === '';
        const yEmpty = y === null || y === undefined || y === '';
        if (xEmpty && yEmpty) {
            return 0;
        }
        if (xEmpty) {
            return 1;
        }
        if (yEmpty) {
            return -1;
        }
        if (typeof x === 'number' && typeof y === 'number') {
            return (x - y) * factor;
        }
        return String(x).localeCompare(String(y)) * factor;
    });
}

export function formatCurrency(value, currencyCode = DEFAULT_CURRENCY) {
    if (typeof value !== 'number') {
        return '';
    }
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currencyCode }).format(value);
}

/** 'YYYY-MM-DD' to a short local date without a time zone shift. */
export function formatLocalDate(isoDate) {
    if (!isoDate) {
        return '';
    }
    const [y, m, d] = String(isoDate).split('-').map(Number);
    if (!y || !m || !d) {
        return String(isoDate);
    }
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(y, m - 1, d));
}

/** Combobox label for a disputable transaction: "Nov 3, 2026 · Merchant · $45.00". */
export function transactionOptionLabel(row) {
    const parts = [formatLocalDate(row.txnDate), row.description || row.name || 'Transaction', formatCurrency(typeof row.amount === 'number' ? Math.abs(row.amount) : null)];
    return parts.filter(Boolean).join(' · ');
}

export function percentComplete(completed, total) {
    if (!total) {
        return 0;
    }
    return Math.floor((completed * 100) / total);
}

/** Converts a Date field value ('YYYY-MM-DD') or ISO datetime to epoch millis for relative-date-time. */
export function toTimestamp(value) {
    if (!value) {
        return null;
    }
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : t;
}
