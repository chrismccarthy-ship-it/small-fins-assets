import { createElement } from 'lwc';
import FinDemoC360Section from 'c/finDemoC360Section';

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function mount(props = {}) {
    const el = createElement('c-fin-demo-c360-section', { is: FinDemoC360Section });
    Object.assign(el, { title: 'Pipeline' }, props);
    document.body.appendChild(el);
    return el;
}

const section = (el) => el.shadowRoot.querySelector('section');

describe('c-fin-demo-c360-section', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('is auto height with no inline style by default', async () => {
        const el = mount();
        await flush();
        expect(section(el).getAttribute('style') || '').toBe('');
        expect(section(el).className).toBe('section');
    });

    it('passes a valid color as the accent hook and drops an unsafe one', async () => {
        let el = mount({ color: '#ff0066' });
        await flush();
        expect(section(el).getAttribute('style')).toBe('--c360-accent: #ff0066');
        document.body.removeChild(el);
        el = mount({ color: 'red; background: url(x)' });
        await flush();
        expect(section(el).getAttribute('style') || '').toBe('');
    });

    it('passes a valid text color as a hook and drops an unsafe one', async () => {
        let el = mount({ color: '#ff0066', textColor: '#102030' });
        await flush();
        expect(section(el).getAttribute('style')).toBe('--c360-accent: #ff0066; --c360-text: #102030');
        document.body.removeChild(el);
        el = mount({ textColor: 'red; background: url(x)' });
        await flush();
        expect(section(el).getAttribute('style') || '').toBe('');
    });

    it('applies heightPx exactly and marks the section as scrolling', async () => {
        const el = mount({ heightPx: 240 });
        await flush();
        expect(section(el).getAttribute('style')).toBe('height: 240px');
        expect(section(el).classList.contains('section-fixed')).toBe(true);
    });

    it('treats empty, 0, negative and junk heights as auto and floors decimals', async () => {
        const els = [undefined, null, '', 0, -5, 'abc'].map((v) => mount({ heightPx: v }));
        await flush();
        els.forEach((e) => expect(section(e).getAttribute('style') || '').toBe(''));
        const el = mount({ heightPx: 200.9 });
        await flush();
        expect(section(el).getAttribute('style')).toBe('height: 200px');
    });

    it('combines color and height, and drops the height while collapsed', async () => {
        const el = mount({ color: '#0b5cab', heightPx: 180, collapsible: true, expanded: true });
        await flush();
        expect(section(el).getAttribute('style')).toBe('--c360-accent: #0b5cab; height: 180px');
        el.shadowRoot.querySelector('button.toggle').click();
        await flush();
        expect(section(el).getAttribute('style')).toBe('--c360-accent: #0b5cab');
        expect(section(el).classList.contains('section-fixed')).toBe(false);
        expect(el.shadowRoot.querySelector('.body').hidden).toBe(true);
    });

    it('fires toggle and linkclick', async () => {
        const el = mount({ collapsible: true, linkLabel: 'View all' });
        const toggle = jest.fn();
        const link = jest.fn();
        el.addEventListener('toggle', toggle);
        el.addEventListener('linkclick', link);
        await flush();
        el.shadowRoot.querySelector('button.toggle').click();
        el.shadowRoot.querySelector('a.link').click();
        expect(toggle.mock.calls[0][0].detail).toEqual({ open: false });
        expect(link).toHaveBeenCalledTimes(1);
    });
});
