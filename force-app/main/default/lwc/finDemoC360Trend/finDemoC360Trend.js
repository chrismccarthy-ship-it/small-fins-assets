import { LightningElement, api } from 'lwc';
import { safeColor } from 'c/finDemoC360Config';

const DEFAULT_W = 960;
const MIN_W = 240;
const PAD_T = 12;
const PAD_B = 28;
const PAD_R = 12;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthLabel(period) {
    const [y, m] = String(period).split('-');
    return `${MONTHS[Number(m) - 1] || ''} ${String(y).slice(2)}`;
}

function fmt(value, decimals) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        return '';
    }
    return value.toFixed(decimals);
}

/**
 * Multi-series line chart in plain SVG (no chart library, so it runs under Lightning Web Security).
 * `series` is [{ key, label, unit, decimals, color, points: [{ period: 'YYYY-MM-DD', value }] }].
 * scale 'normalized' draws each metric against its own min and max, so CSAT (1 to 5) and NPS
 * (-100 to 100) can share one chart; 'shared' uses one y axis for all visible series; 'dual' puts the first
 * visible series on the left axis and the second on the right (engagement rate % beside CSAT), any others unlabelled.
 */
export default class FinDemoC360Trend extends LightningElement {
    @api series = [];
    @api scale = 'normalized';
    hiddenKeys = [];
    width = DEFAULT_W; // measured from the container, so the chart always fills the width the page gives it
    _observer;

    renderedCallback() {
        if (this._observer || typeof ResizeObserver === 'undefined') {
            return;
        }
        this._observer = new ResizeObserver(() => this.measure());
        this._observer.observe(this.template.host);
        this.measure();
    }

    disconnectedCallback() {
        if (this._observer) {
            this._observer.disconnect();
            this._observer = undefined;
        }
    }

    measure() {
        const w = Math.round(this.template.host.getBoundingClientRect().width);
        if (w >= MIN_W && w !== this.width) {
            this.width = w;
        }
    }

    get W() {
        return this.width;
    }

    // a little taller on a wide page, never taller than 220
    get H() {
        return Math.round(Math.min(220, Math.max(140, this.width * 0.15)));
    }

    get shared() {
        return this.scale === 'shared';
    }

    get dual() {
        return this.scale === 'dual';
    }

    get padL() {
        return this.shared || this.dual ? 40 : 12;
    }

    get padR() {
        return this.dual ? 40 : PAD_R;
    }

    get viewBox() {
        return `0 0 ${this.W} ${this.H}`;
    }

    get cleaned() {
        return (this.series || [])
            .filter((s) => s && Array.isArray(s.points))
            .map((s) => ({
                ...s,
                color: safeColor(s.color) || 'var(--slds-g-color-accent-1, #0b5cab)',
                decimals: Number.isInteger(s.decimals) ? s.decimals : 0,
                points: s.points.filter((p) => typeof p.value === 'number')
            }))
            .filter((s) => s.points.length);
    }

    get hasData() {
        return this.cleaned.length > 0;
    }

    get chart() {
        const all = this.cleaned;
        const visible = all.filter((s) => !this.hiddenKeys.includes(s.key));
        const periods = Array.from(new Set(all.flatMap((s) => s.points.map((p) => String(p.period))))).sort();
        const n = periods.length;
        const W = this.W;
        const H = this.H;
        const plotW = W - this.padL - this.padR;
        const plotH = H - PAD_T - PAD_B;
        const xAt = (i) => this.padL + (n <= 1 ? plotW / 2 : (i * plotW) / (n - 1));
        const index = new Map(periods.map((p, i) => [p, i]));

        let sharedMin = Infinity;
        let sharedMax = -Infinity;
        visible.forEach((s) =>
            s.points.forEach((p) => {
                sharedMin = Math.min(sharedMin, p.value);
                sharedMax = Math.max(sharedMax, p.value);
            })
        );
        const range = (lo, hi) => (lo === hi ? [lo - 1, hi + 1] : [lo, hi]);
        // dual: pad the axis a little so a line never sits on the frame
        const padded = (s) => {
            const values = s.points.map((p) => p.value);
            const [lo, hi] = range(Math.min(...values), Math.max(...values));
            const pad = (hi - lo) * 0.15;
            return [lo - pad, hi + pad];
        };
        const baseY = PAD_T + plotH;

        const lines = visible.map((s) => {
            const values = s.points.map((p) => p.value);
            let [lo, hi] = this.shared ? range(sharedMin, sharedMax) : range(Math.min(...values), Math.max(...values));
            if (this.dual) {
                [lo, hi] = padded(s);
            }
            const yAt = (v) => PAD_T + (1 - (v - lo) / (hi - lo)) * plotH;
            const pts = s.points.map((p) => ({ x: xAt(index.get(String(p.period))), y: yAt(p.value), p }));
            return {
                key: s.key,
                lineStyle: `stroke: ${s.color}`,
                dotStyle: `fill: ${s.color}`,
                polyline: pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' '),
                area: `${pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')} ${pts[pts.length - 1].x.toFixed(1)},${baseY} ${pts[0].x.toFixed(1)},${baseY}`,
                areaStyle: `fill: ${s.color}`,
                dots: pts.map((q, i) => ({
                    key: `${s.key}-${i}`,
                    cx: q.x.toFixed(1),
                    cy: q.y.toFixed(1),
                    r: i === pts.length - 1 ? 2.5 : 1.5,
                    title: `${s.label || s.key}, ${monthLabel(q.p.period)}: ${fmt(q.p.value, s.decimals)}${s.unit || ''}`
                }))
            };
        });

        const step = Math.max(1, Math.round(n / 6));
        const xLabels = periods
            .map((p, i) => ({ key: p, x: xAt(i).toFixed(1), label: monthLabel(p), i }))
            .filter((l) => l.i % step === 0);

        let yTicks = [];
        if (this.shared && visible.length && Number.isFinite(sharedMin)) {
            const [lo, hi] = range(sharedMin, sharedMax);
            yTicks = [0, 1, 2, 3].map((t) => {
                const frac = t / 3;
                return { key: `y${t}`, x: 4, anchor: 'start', style: '', y: (PAD_T + (1 - frac) * plotH).toFixed(1), label: fmt(lo + frac * (hi - lo), 0) };
            });
        }
        if (this.dual) {
            yTicks = [];
            visible.slice(0, 2).forEach((s, side) => {
                const [lo, hi] = padded(s);
                [0, 1, 2, 3].forEach((t) => {
                    const frac = t / 3;
                    yTicks.push({
                        key: `y${side}-${t}`,
                        x: side === 0 ? 4 : W - 4,
                        anchor: side === 0 ? 'start' : 'end',
                        style: `fill: ${s.color}`,
                        y: (PAD_T + (1 - frac) * plotH).toFixed(1),
                        label: `${fmt(lo + frac * (hi - lo), s.decimals)}${side === 0 ? s.unit || '' : ''}`
                    });
                });
            });
        }
        const grid = [0, 1, 2, 3].map((t) => ({ key: `g${t}`, y: (PAD_T + (t / 3) * plotH).toFixed(1) }));
        return { lines, xLabels, yTicks, grid, left: this.padL, right: W - this.padR, labelY: H - 8 };
    }

    get chips() {
        return this.cleaned.map((s) => {
            const last = s.points[s.points.length - 1].value;
            const prev = s.points.length > 1 ? s.points[s.points.length - 2].value : null;
            const off = this.hiddenKeys.includes(s.key);
            const pct = prev !== null && prev !== 0 ? ((last - prev) / Math.abs(prev)) * 100 : null;
            const dir = pct === null ? 'none' : Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down';
            const mom = {
                none: { text: 'No prior month', icon: 'utility:dash', variant: '' },
                flat: { text: 'No change', icon: 'utility:dash', variant: '' },
                up: { text: `Up ${fmt(Math.abs(pct), 1)}%`, icon: 'utility:arrowup', variant: 'success' },
                down: { text: `Down ${fmt(Math.abs(pct), 1)}%`, icon: 'utility:arrowdown', variant: 'error' }
            }[dir];
            return {
                key: s.key,
                label: s.label || s.key,
                latest: `${fmt(last, s.decimals)}${s.unit || ''}`,
                momText: mom.text,
                momIcon: mom.icon,
                momVariant: mom.variant,
                momClass: `mom mom-${dir}`,
                momAlt: dir === 'up' || dir === 'down' ? `${mom.text.replace('%', ' percent')} versus last month` : mom.text,
                prevText: prev !== null ? `Last month ${fmt(prev, s.decimals)}${s.unit || ''}` : '',
                pressed: String(!off),
                chipClass: off ? 'chip chip-off' : 'chip',
                swatchStyle: `background: ${s.color}`,
                cardStyle: `--stat-color: ${s.color}`,
                tip: `${s.label || s.key} ${fmt(last, s.decimals)}${s.unit || ''}, ${mom.text} vs last month${prev !== null ? `, last month ${fmt(prev, s.decimals)}${s.unit || ''}` : ''}`
            };
        });
    }

    get tableRows() {
        return this.cleaned.map((s) => {
            const values = s.points.map((p) => p.value);
            return {
                key: s.key,
                label: s.label || s.key,
                first: fmt(values[0], s.decimals),
                last: fmt(values[values.length - 1], s.decimals),
                min: fmt(Math.min(...values), s.decimals),
                max: fmt(Math.max(...values), s.decimals)
            };
        });
    }

    get ariaLabel() {
        return `Trend chart of ${this.cleaned.map((s) => s.label || s.key).join(', ')}`;
    }

    get scaleNote() {
        if (this.dual) {
            return '';
        }
        return this.shared ? '' : 'Each metric is drawn against its own range.';
    }

    handleChip(event) {
        const key = event.currentTarget.dataset.key;
        this.hiddenKeys = this.hiddenKeys.includes(key) ? this.hiddenKeys.filter((k) => k !== key) : [...this.hiddenKeys, key];
    }
}
