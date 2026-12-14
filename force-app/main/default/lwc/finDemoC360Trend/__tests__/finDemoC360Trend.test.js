import { createElement } from 'lwc';
import FinDemoC360Trend from 'c/finDemoC360Trend';

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function months(n, fn) {
    return Array.from({ length: n }, (_, i) => {
        const d = new Date(Date.UTC(2025, i, 1));
        return { period: d.toISOString().slice(0, 10), value: fn(i) };
    });
}

const SERIES = [
    { key: 'engagement_rate', label: 'Engagement rate', unit: '%', decimals: 0, color: '#0b5cab', points: months(24, (i) => 30 + i) },
    { key: 'nps', label: 'NPS', unit: '', decimals: 0, color: 'var(--slds-g-color-warning-1)', points: months(24, (i) => -10 + i * 2) }
];

function mount(props) {
    const el = createElement('c-fin-demo-c360-trend', { is: FinDemoC360Trend });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

describe('c-fin-demo-c360-trend', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('draws one polyline per series with a point per month', async () => {
        const el = mount({ series: SERIES });
        await flush();
        const lines = el.shadowRoot.querySelectorAll('polyline');
        expect(lines).toHaveLength(2);
        expect(lines[0].getAttribute('points').split(' ')).toHaveLength(24);
        expect(el.shadowRoot.querySelectorAll('circle')).toHaveLength(48);
        expect(el.shadowRoot.querySelector('svg').getAttribute('aria-label')).toContain('NPS');
    });

    it('draws unsafe colors with the default accent instead', async () => {
        const el = mount({ series: [{ ...SERIES[0], color: 'red; fill: url(x)' }] });
        await flush();
        expect(el.shadowRoot.querySelector('polyline').getAttribute('style')).toContain('var(--slds-g-color-accent-1');
    });

    it('toggles a series from its chip', async () => {
        const el = mount({ series: SERIES });
        await flush();
        const chip = el.shadowRoot.querySelector('button[data-key="nps"]');
        expect(chip.getAttribute('aria-pressed')).toBe('true');
        chip.click();
        await flush();
        expect(el.shadowRoot.querySelectorAll('polyline')).toHaveLength(1);
        expect(el.shadowRoot.querySelector('button[data-key="nps"]').getAttribute('aria-pressed')).toBe('false');
    });

    it('shows latest value and change on each chip', async () => {
        const el = mount({ series: SERIES });
        await flush();
        const text = el.shadowRoot.querySelector('button[data-key="engagement_rate"]').textContent;
        expect(text).toContain('53%');
        expect(text).toContain('Up 1.9%');
        expect(text).toContain('vs last month');
        expect(text).toContain('Last month 52%');
        expect(text).not.toContain('over range');
        const icon = el.shadowRoot.querySelector('button[data-key="engagement_rate"] lightning-icon');
        expect([icon.iconName, icon.variant]).toEqual(['utility:arrowup', 'success']);
    });

    it('shows a decline in red with a down arrow', async () => {
        const el = mount({ series: [{ ...SERIES[0], points: months(24, (i) => 80 - i) }] });
        await flush();
        const card = el.shadowRoot.querySelector('button[data-key="engagement_rate"]');
        expect(card.textContent).toContain('Down 1.7%');
        expect(card.querySelector('lightning-icon').iconName).toBe('utility:arrowdown');
        expect(card.querySelector('.mom').className).toContain('mom-down');
    });

    it('draws two series on their own left and right axes with a filled area under each line', async () => {
        const el = mount({ series: SERIES, scale: 'dual' });
        await flush();
        const ticks = [...el.shadowRoot.querySelectorAll('text.tick')].filter((t) => t.getAttribute('text-anchor') !== 'middle');
        const left = ticks.filter((t) => t.getAttribute('text-anchor') === 'start');
        const right = ticks.filter((t) => t.getAttribute('text-anchor') === 'end');
        expect(left).toHaveLength(4);
        expect(right).toHaveLength(4);
        expect(left[0].getAttribute('style')).not.toBe(right[0].getAttribute('style'));
        expect(el.shadowRoot.querySelectorAll('polygon.area')).toHaveLength(SERIES.length);
        expect(el.shadowRoot.querySelectorAll('polyline')).toHaveLength(SERIES.length);
        expect(el.shadowRoot.querySelector('polyline').getAttribute('points')).not.toContain('NaN');
        expect(el.shadowRoot.querySelector('.note').textContent).toBe('');
    });

    it('adds y axis labels only on a shared scale', async () => {
        const el = mount({ series: SERIES, scale: 'shared' });
        await flush();
        expect(el.shadowRoot.querySelectorAll('text.tick').length).toBeGreaterThan(6);
        expect(el.shadowRoot.querySelector('.note').textContent).toBe('');
    });

    it('survives a flat series and says so when empty', async () => {
        const el = mount({ series: [{ key: 'a', label: 'A', points: months(3, () => 5) }] });
        await flush();
        expect(el.shadowRoot.querySelector('polyline').getAttribute('points')).not.toContain('NaN');
        const empty = mount({ series: [] });
        await flush();
        expect(empty.shadowRoot.textContent).toContain('No trend data');
    });
});

describe('chart width', () => {
    it('fills the width the container gives it', async () => {
        const original = global.ResizeObserver;
        let callback;
        global.ResizeObserver = class {
            constructor(cb) {
                callback = cb;
            }
            observe() {}
            disconnect() {}
        };
        const Trend = require('c/finDemoC360Trend').default;
        const el = createElement('c-fin-demo-c360-trend', { is: Trend });
        el.series = [{ key: 'a', label: 'A', unit: '', decimals: 0, color: '#0b5cab', points: [{ period: '2026-01-01', value: 1 }, { period: '2026-02-01', value: 2 }] }];
        document.body.appendChild(el);
        el.getBoundingClientRect = () => ({ width: 1500 });
        callback();
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('svg').getAttribute('viewBox')).toMatch(/^0 0 1500 /);
        document.body.removeChild(el);
        global.ResizeObserver = original;
    });
});
