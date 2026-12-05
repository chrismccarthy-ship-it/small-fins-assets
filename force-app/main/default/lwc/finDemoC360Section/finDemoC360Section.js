import { LightningElement, api } from 'lwc';
import { safeColor } from 'c/finDemoC360Config';

/**
 * Section shell for the Customer 360: titled, softly rounded, tinted from its accent color, optionally
 * collapsible, with an optional fixed height (heightPx, whole pixels; blank or 0 is auto) and an
 * optional "view all" link. Fires `toggle` ({ open }) and `linkclick`.
 */
export default class FinDemoC360Section extends LightningElement {
    @api title = '';
    @api collapsible = false;
    @api linkLabel = '';
    _color = '';
    _textColor = '';
    _open = true;
    _heightPx = 0;

    @api
    get color() {
        return this._color;
    }
    set color(v) {
        this._color = safeColor(v);
    }

    @api
    get textColor() {
        return this._textColor;
    }
    set textColor(v) {
        this._textColor = safeColor(v);
    }

    @api
    get expanded() {
        return this._open;
    }
    set expanded(v) {
        this._open = v !== false;
    }

    @api
    get heightPx() {
        return this._heightPx;
    }
    set heightPx(v) {
        const n = Math.floor(Number(v));
        this._heightPx = Number.isFinite(n) && n > 0 ? n : 0;
    }

    get isCollapsed() {
        return this.collapsible && !this._open;
    }

    /** A fixed height only applies while the section is open, so a collapsed section is just its header. */
    get fixedHeight() {
        return this._heightPx > 0 && !this.isCollapsed;
    }

    get sectionStyle() {
        const parts = [];
        if (this._color) {
            parts.push(`--c360-accent: ${this._color}`);
        }
        if (this._textColor) {
            parts.push(`--c360-text: ${this._textColor}`);
        }
        if (this.fixedHeight) {
            parts.push(`height: ${this._heightPx}px`);
        }
        return parts.join('; ');
    }

    get sectionClass() {
        return this.fixedHeight ? 'section section-fixed' : 'section';
    }

    get ariaExpanded() {
        return String(!this.isCollapsed);
    }

    get chevronIcon() {
        return this._open ? 'utility:chevrondown' : 'utility:chevronright';
    }

    get hasLink() {
        return !!this.linkLabel;
    }

    handleToggle() {
        this._open = !this._open;
        this.dispatchEvent(new CustomEvent('toggle', { detail: { open: this._open } }));
    }

    handleLink(event) {
        event.preventDefault();
        this.dispatchEvent(new CustomEvent('linkclick'));
    }
}
