import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import getMemberSummary from '@salesforce/apex/FinDemoMemberController.getMemberSummary';
import getNamedConfig from '@salesforce/apex/FinDemoC360Controller.getConfig';
import getC360Data from '@salesforce/apex/FinDemoC360Controller.getData';
import NAME_FIELD from '@salesforce/schema/Contact.Name';
import TITLE_FIELD from '@salesforce/schema/Contact.Title';
import EMAIL_FIELD from '@salesforce/schema/Contact.Email';
import PHONE_FIELD from '@salesforce/schema/Contact.Phone';
import MOBILE_FIELD from '@salesforce/schema/Contact.MobilePhone';
import CITY_FIELD from '@salesforce/schema/Contact.MailingCity';
import STATE_FIELD from '@salesforce/schema/Contact.MailingState';
import LAST_ACTIVITY_FIELD from '@salesforce/schema/Contact.LastActivityDate';
import CREDIT_SCORE_FIELD from '@salesforce/schema/Contact.Credit_Score__c';
import CHURN_FIELD from '@salesforce/schema/Contact.SDO_Cust360_ChurnRisk__c';
import PICTURE_FIELD from '@salesforce/schema/Contact.ContactCardPicture__c';
import PICTURE_ALT_FIELD from '@salesforce/schema/Contact.SDO_Cust360_Contact_Picture_URL__c';
import ACCOUNT_NAME_FIELD from '@salesforce/schema/Contact.Account.Name';
import { reduceError, riskFor, initialsFor, toTimestamp, DEFAULT_CURRENCY } from 'c/finDemoUtils';
import { DEFAULT_CONFIG, resolveConfig, buildRequest, orderedSectionIds, visibleFields, safeColor, safeImageUrl, safeLinkUrl } from 'c/finDemoC360Config';

const OPTIONAL_FIELDS = [
    TITLE_FIELD,
    EMAIL_FIELD,
    PHONE_FIELD,
    MOBILE_FIELD,
    CITY_FIELD,
    STATE_FIELD,
    LAST_ACTIVITY_FIELD,
    CREDIT_SCORE_FIELD,
    CHURN_FIELD,
    PICTURE_FIELD,
    PICTURE_ALT_FIELD,
    ACCOUNT_NAME_FIELD
];

const SERVER_SECTIONS = ['opportunities', 'cases', 'applications', 'campaigns', 'engagement', 'trend'];

export default class FinDemoMember360 extends NavigationMixin(LightningElement) {
    @api recordId;
    @api objectApiName;
    @api cardTitle = 'Member 360';
    @api memberLabel = 'Member';
    /** Inline JSON config, highest priority. See the README for the schema. */
    @api config;
    /** DeveloperName of a Customer360_Config__mdt record, merged under the inline config. */
    @api configName;

    // Lightning App Builder properties. Undefined means "not set", so the default applies.
    // Layered under the named and inline config, see propertiesToConfig.
    @api showProfile;
    @api showLoans;
    @api showCases;
    @api showApplications;
    @api showOpportunities;
    @api showCampaigns;
    @api showEngagement;
    @api showTrend;
    @api profileTitle;
    @api loansTitle;
    @api casesTitle;
    @api applicationsTitle;
    @api opportunitiesTitle;
    @api campaignsTitle;
    @api engagementTitle;
    @api trendTitle;
    @api profileColor;
    @api loansColor;
    @api casesColor;
    @api applicationsColor;
    @api opportunitiesColor;
    @api campaignsColor;
    @api engagementColor;
    @api trendColor;
    @api profileTextColor;
    @api loansTextColor;
    @api casesTextColor;
    @api applicationsTextColor;
    @api opportunitiesTextColor;
    @api campaignsTextColor;
    @api engagementTextColor;
    @api trendTextColor;
    @api profileWidth;
    @api loansWidth;
    @api casesWidth;
    @api applicationsWidth;
    @api opportunitiesWidth;
    @api campaignsWidth;
    @api engagementWidth;
    @api trendWidth;
    @api profileOpen;
    @api loansOpen;
    @api casesOpen;
    @api applicationsOpen;
    @api opportunitiesOpen;
    @api campaignsOpen;
    @api engagementOpen;
    @api trendOpen;
    @api profileFields;
    @api casesFields;
    @api applicationsFields;
    @api opportunitiesFields;
    @api campaignsFields;
    @api engagementFields;
    @api casesLinks;
    @api applicationsLinks;
    @api opportunitiesLinks;
    @api campaignsLinks;
    @api profileHeightPx;
    @api loansHeightPx;
    @api casesHeightPx;
    @api applicationsHeightPx;
    @api opportunitiesHeightPx;
    @api campaignsHeightPx;
    @api engagementHeightPx;
    @api trendHeightPx;
    @api casesLimit;
    @api applicationsLimit;
    @api casesOpenOnly;
    @api opportunitiesLimit;
    @api campaignsLimit;
    @api trendMonths;
    @api engagementRateValue;
    @api engagementRateChange;
    @api engagementRateBoxColor;
    @api visitsBoxColor;
    @api viewingBoxColor;
    /** Retired: Salesforce does not allow removing a property from a component that is on a page. Unused. */
    @api viewingValue;
    @api visitsValue;
    @api visitsChange;
    @api topicsOfInterest;
    @api article1Title;
    @api article1Url;
    @api article2Title;
    @api article2Url;
    @api article3Title;
    @api article3Url;
    @api trendEngagementRate;
    @api trendCsat;
    @api trendNps;
    @api imageUrl;
    @api imageType;

    summary;
    summaryError;
    summaryLoaded = false;
    contact;
    contactError;
    currencyCode = DEFAULT_CURRENCY;

    namedJson;
    namedLoaded = false;
    c360;
    c360Error;
    c360Loaded = false;
    openState = {};
    logoFailed = false;
    _resolved;
    _resolvedKey;

    // ---- Config ----

    get namedConfigParam() {
        const n = this.configName ? String(this.configName).trim() : '';
        return n || undefined;
    }

    @wire(getNamedConfig, { configName: '$namedConfigParam' })
    wiredNamed({ data, error }) {
        if (data !== undefined || error) {
            this.namedJson = data || undefined;
            this.namedLoaded = true;
        }
    }

    get configReady() {
        return !this.namedConfigParam || this.namedLoaded;
    }

    get resolved() {
        const props = this.builderProps();
        const key = `${this.namedJson}|${this.config}|${JSON.stringify(props)}`;
        if (this._resolvedKey !== key) {
            this._resolved = resolveConfig(this.namedJson, this.config, props);
            this._resolvedKey = key;
        }
        return this._resolved;
    }

    builderProps() {
        const names = [
            'showProfile', 'showLoans', 'showCases', 'showApplications', 'showOpportunities', 'showCampaigns', 'showEngagement', 'showTrend',
            'profileTitle', 'loansTitle', 'casesTitle', 'applicationsTitle', 'opportunitiesTitle', 'campaignsTitle', 'engagementTitle', 'trendTitle',
            'profileColor', 'loansColor', 'casesColor', 'applicationsColor', 'opportunitiesColor', 'campaignsColor', 'engagementColor', 'trendColor',
            'profileTextColor', 'loansTextColor', 'casesTextColor', 'applicationsTextColor', 'opportunitiesTextColor', 'campaignsTextColor', 'engagementTextColor', 'trendTextColor',
            'profileWidth', 'loansWidth', 'casesWidth', 'applicationsWidth', 'opportunitiesWidth', 'campaignsWidth', 'engagementWidth', 'trendWidth',
            'profileOpen', 'loansOpen', 'casesOpen', 'applicationsOpen', 'opportunitiesOpen', 'campaignsOpen', 'engagementOpen', 'trendOpen',
            'profileFields', 'casesFields', 'applicationsFields', 'opportunitiesFields', 'campaignsFields', 'engagementFields', 'casesLinks', 'applicationsLinks', 'opportunitiesLinks', 'campaignsLinks',
            'profileHeightPx', 'loansHeightPx', 'casesHeightPx', 'applicationsHeightPx', 'opportunitiesHeightPx', 'campaignsHeightPx', 'engagementHeightPx', 'trendHeightPx',
            'opportunitiesLimit', 'campaignsLimit', 'casesLimit', 'applicationsLimit', 'casesOpenOnly', 'trendMonths',
            'engagementRateValue', 'engagementRateChange', 'engagementRateBoxColor', 'visitsBoxColor', 'viewingBoxColor', 'visitsValue', 'visitsChange', 'topicsOfInterest',
            'article1Title', 'article1Url', 'article2Title', 'article2Url', 'article3Title', 'article3Url',
            'trendEngagementRate', 'trendCsat', 'trendNps', 'imageUrl', 'imageType'
        ];
        const out = {};
        names.forEach((n) => {
            out[n] = this[n];
        });
        return out;
    }

    get cfg() {
        return this.resolved.config;
    }

    get configErrors() {
        return this.resolved.errors;
    }

    get hasConfigErrors() {
        return this.configErrors.length > 0;
    }

    // ---- Wires ----

    @wire(getMemberSummary, { recordId: '$recordId' })
    wiredSummary({ data, error }) {
        if (data) {
            this.summary = data;
            this.summaryError = undefined;
            this.summaryLoaded = true;
        } else if (error) {
            this.summary = undefined;
            this.summaryError = error;
            this.summaryLoaded = true;
        }
    }

    // undefined until the summary resolves, which keeps the getRecord wire idle
    get contactId() {
        return this.summary && this.summary.contactId ? this.summary.contactId : undefined;
    }

    @wire(getRecord, { recordId: '$contactId', fields: [NAME_FIELD], optionalFields: OPTIONAL_FIELDS })
    wiredContact({ data, error }) {
        if (data) {
            this.contact = data;
            this.contactError = undefined;
        } else if (error) {
            this.contact = undefined;
            this.contactError = error;
        }
    }

    get requestJson() {
        if (!this.configReady || !this.contactId) {
            return undefined;
        }
        const req = buildRequest(this.cfg);
        return req.sections.length ? JSON.stringify(req) : undefined;
    }

    @wire(getC360Data, { recordId: '$recordId', requestJson: '$requestJson' })
    wiredC360({ data, error }) {
        if (data) {
            this.c360 = data;
            this.c360Error = undefined;
            this.c360Loaded = true;
        } else if (error) {
            this.c360 = undefined;
            this.c360Error = error;
            this.c360Loaded = true;
        }
    }

    get c360Pending() {
        return !!this.requestJson && !this.c360Loaded;
    }

    get c360ErrorMessage() {
        return this.c360Error ? reduceError(this.c360Error) : '';
    }

    field(f) {
        return this.contact ? getFieldValue(this.contact, f) : undefined;
    }

    // ---- Card state ----

    get isLoading() {
        return !this.configReady || !this.summaryLoaded || (this.contactId && !this.contact && !this.contactError);
    }

    get errorMessage() {
        const e = this.summaryError || this.contactError;
        return e ? reduceError(e) : '';
    }

    get showEmpty() {
        return this.summaryLoaded && !this.summaryError && !this.contactId;
    }

    get hasContact() {
        return !!this.contact;
    }

    get emptyTitle() {
        return `No ${this.memberLabel.toLowerCase()} linked`;
    }

    get resolvedCardTitle() {
        return (this.cfg.card && this.cfg.card.title) || this.cardTitle;
    }

    get cardIcon() {
        return (this.cfg.card && this.cfg.card.iconName) || 'standard:person_account';
    }

    // ---- Header ----

    get header() {
        return this.cfg.header;
    }

    get showHeader() {
        return this.header.show !== false;
    }

    get name() {
        return this.field(NAME_FIELD);
    }

    get showName() {
        return this.header.showName !== false;
    }

    get nameIsLink() {
        return this.header.nameLink !== false;
    }

    get initials() {
        return initialsFor(this.name);
    }

    get pictureUrl() {
        return (
            safeImageUrl(this.header.photoUrl) || this.field(PICTURE_FIELD) || this.field(PICTURE_ALT_FIELD) || undefined
        );
    }

    get logoUrl() {
        return safeImageUrl(this.header.logoUrl);
    }

    get showLogo() {
        return this.header.imageMode === 'logo' && !!this.logoUrl && !this.logoFailed;
    }

    get showPhoto() {
        return this.header.imageMode !== 'none' && !this.showLogo;
    }

    get logoAlt() {
        return this.header.logoAlt || this.name || 'Logo';
    }

    handleLogoError() {
        this.logoFailed = true;
    }

    get headerStyle() {
        const bg = safeColor(this.header.background);
        const fg = safeColor(this.header.color);
        return [bg ? `--c360-header-bg: ${bg}` : '', fg ? `--c360-header-fg: ${fg}` : ''].filter(Boolean).join('; ');
    }

    get subtitle() {
        const city = this.field(CITY_FIELD);
        const state = this.field(STATE_FIELD);
        const place = [city, state].filter(Boolean).join(', ');
        return [this.field(TITLE_FIELD), this.field(ACCOUNT_NAME_FIELD), place].filter(Boolean).join(' · ');
    }

    get showSubtitle() {
        return this.header.showSubtitle !== false && !!this.subtitle;
    }

    get risk() {
        return this.header.showRisk === false ? null : riskFor(this.creditScore, this.field(CHURN_FIELD));
    }

    get riskClass() {
        return this.risk ? this.risk.className : '';
    }

    get tierLabel() {
        return this.header.showTier !== false && this.summary && this.summary.tier ? this.summary.tier : null;
    }

    get tierHelp() {
        if (!this.summary || !this.summary.tier) {
            return '';
        }
        return this.summary.tierSource === 'derived'
            ? 'Demo tier derived from total deposit balances.'
            : 'Tier from the account record.';
    }

    // ---- Values ----

    get phone() {
        return this.field(PHONE_FIELD) || this.field(MOBILE_FIELD);
    }

    get email() {
        return this.field(EMAIL_FIELD);
    }

    get creditScore() {
        return this.field(CREDIT_SCORE_FIELD);
    }

    get hasCreditScore() {
        return typeof this.creditScore === 'number';
    }

    get lastContactValue() {
        const fromSummary = this.summary ? toTimestamp(this.summary.lastContact) : null;
        return fromSummary || toTimestamp(this.field(LAST_ACTIVITY_FIELD));
    }

    get depositTotal() {
        return this.summary ? this.summary.depositTotal : 0;
    }

    get lendingTotal() {
        return this.summary ? this.summary.lendingTotal : 0;
    }

    get productCount() {
        return this.summary ? this.summary.productCount : 0;
    }

    get openCaseCount() {
        return this.summary ? this.summary.openCaseCount : 0;
    }

    // ---- Sections ----

    get sections() {
        const cfg = this.cfg;
        return orderedSectionIds(cfg)
            .filter((id) => cfg.sections[id] && cfg.sections[id].show !== false)
            .map((id) => this.buildSection(id, cfg.sections[id]));
    }

    buildSection(id, sec) {
        const link = sec.link && sec.link.show !== false ? sec.link : null;
        const collapsible = sec.collapsible === true;
        const expanded = Object.prototype.hasOwnProperty.call(this.openState, id) ? this.openState[id] : sec.expanded !== false;
        const base = {
            id,
            title: sec.title || id,
            color: sec.color || '',
            textColor: sec.textColor || '',
            heightPx: Math.floor(Number(sec.heightPx)) > 0 ? Math.floor(Number(sec.heightPx)) : 0,
            collapsible,
            expanded: collapsible ? expanded : true,
            hostClass: sec.width === 'half' ? 'half' : 'full',
            linkLabel: link ? link.label || 'View all' : '',
            isProfile: id === 'profile',
            isLoans: id === 'loans',
            isCases: id === 'cases',
            isApplications: id === 'applications',
            isOpportunities: id === 'opportunities',
            isCampaigns: id === 'campaigns',
            isEngagement: id === 'engagement',
            isTrend: id === 'trend',
            pending: false,
            errorText: ''
        };
        if (SERVER_SECTIONS.includes(id)) {
            base.pending = this.c360Pending;
            base.errorText = this.c360ErrorMessage;
        }
        switch (id) {
            case 'profile':
                return { ...base, facts: this.profileFacts(sec) };
            case 'loans':
                return { ...base, innerTitle: sec.innerTitle || 'Loans', loansOpen: base.expanded };
            case 'cases':
                return { ...base, ...this.caseTable(sec) };
            case 'applications':
                return { ...base, ...this.applicationTable(sec) };
            case 'opportunities':
                return { ...base, ...this.opportunityTable(sec) };
            case 'campaigns':
                return { ...base, ...this.campaignTable(sec) };
            case 'engagement':
                return { ...base, ...this.engagementView(sec) };
            default:
                return { ...base, ...this.trendView(sec) };
        }
    }

    get hasSections() {
        return this.sections.length > 0;
    }

    profileFacts(sec) {
        const cols = Math.min(6, Math.max(1, Math.round(Number(sec.columns) || 4)));
        const size = String(Math.max(1, Math.round(12 / cols)));
        const defs = {
            phone: { type: 'phone', value: this.phone, empty: 'Not on file' },
            email: { type: 'email', value: this.email, empty: 'Not on file' },
            creditScore: { type: 'number', value: this.hasCreditScore ? this.creditScore : null, empty: 'Not scored' },
            lastContact: { type: 'reltime', value: this.lastContactValue, empty: 'No activity yet' },
            deposits: { type: 'currency', value: this.depositTotal },
            lending: { type: 'currency', value: this.lendingTotal },
            products: { type: 'number', value: this.productCount },
            openCases: { type: 'number', value: this.openCaseCount }
        };
        return visibleFields(sec)
            .filter((f) => defs[f.key])
            .map((f) => {
                const d = defs[f.key];
                const has = d.value !== undefined && d.value !== null && d.value !== '';
                return {
                    key: f.key,
                    label: f.label,
                    size,
                    value: d.value,
                    hasValue: has,
                    emptyText: d.empty || '-',
                    isPhone: d.type === 'phone',
                    isEmail: d.type === 'email',
                    isNumber: d.type === 'number',
                    isReltime: d.type === 'reltime',
                    isCurrency: d.type === 'currency'
                };
            });
    }

    /** Fields of a table section that open their record. recordLinks false turns every link off. */
    static linkSet(sec) {
        if (sec.recordLinks === false) {
            return new Set();
        }
        return new Set(Array.isArray(sec.linkFields) ? sec.linkFields : ['name']);
    }

    static cell(key, label, type, value, extra) {
        const has = value !== undefined && value !== null && value !== '';
        return {
            key,
            label,
            value,
            hasValue: has,
            // a link needs a record to open; without an Id the value stays plain text
            isLink: type === 'link' && has && !!(extra && extra.recordId),
            isCurrency: type === 'currency' && has,
            isDate: type === 'date' && has,
            isDateTime: type === 'datetime' && has,
            isPercent: type === 'percent' && has,
            isBadge: type === 'badge' && has,
            isText: !has || type === 'text',
            url: extra && extra.recordId ? `/lightning/r/${extra.objectApiName}/${extra.recordId}/view` : undefined,
            ...extra
        };
    }

    opportunityTable(sec) {
        const items = (this.c360 && this.c360.opportunities) || [];
        const fields = visibleFields(sec).filter((f) => ['name', 'stage', 'amount', 'closeDate', 'probability', 'owner', 'account'].includes(f.key));
        const linked = FinDemoMember360.linkSet(sec);
        const L = (key) => (linked.has(key) ? 'link' : 'text');
        const C = FinDemoMember360.cell;
        const rows = items.map((o) => ({
            id: o.id,
            cells: fields.map((f) => {
                switch (f.key) {
                    case 'name':
                        return C(f.key, f.label, L('name'), o.name, { recordId: o.id, objectApiName: 'Opportunity' });
                    case 'stage':
                        return C(f.key, f.label, 'text', o.stage);
                    case 'amount':
                        return C(f.key, f.label, 'currency', o.amount);
                    case 'closeDate':
                        return C(f.key, f.label, 'date', o.closeDate);
                    case 'probability':
                        return C(f.key, f.label, 'percent', o.probability);
                    case 'owner':
                        return C(f.key, f.label, L('owner'), o.ownerName, { recordId: o.ownerId, objectApiName: 'User' });
                    default:
                        return C(f.key, f.label, L('account'), o.accountName, { recordId: o.accountId, objectApiName: 'Account' });
                }
            })
        }));
        const total = this.c360 ? this.c360.opportunityTotal : 0;
        return {
            columns: fields,
            rows,
            hasRows: rows.length > 0,
            emptyText: sec.openOnly ? 'No open opportunities.' : 'No opportunities.',
            moreText: total > rows.length ? `Showing ${rows.length} of ${total}` : ''
        };
    }

    caseTable(sec) {
        const items = (this.c360 && this.c360.cases) || [];
        const fields = visibleFields(sec).filter((f) => ['caseNumber', 'subject', 'status', 'priority', 'origin', 'createdDate', 'owner'].includes(f.key));
        const linked = FinDemoMember360.linkSet(sec);
        const L = (key) => (linked.has(key) ? 'link' : 'text');
        const C = FinDemoMember360.cell;
        const rows = items.map((c) => ({
            id: c.id,
            cells: fields.map((f) => {
                switch (f.key) {
                    case 'caseNumber':
                        return C(f.key, f.label, L('caseNumber'), c.caseNumber, { recordId: c.id, objectApiName: 'Case' });
                    case 'subject':
                        return C(f.key, f.label, L('subject'), c.subject, { recordId: c.id, objectApiName: 'Case' });
                    case 'status':
                        return C(f.key, f.label, 'text', c.status);
                    case 'priority':
                        return C(f.key, f.label, 'text', c.priority);
                    case 'origin':
                        return C(f.key, f.label, 'text', c.origin);
                    case 'createdDate':
                        return C(f.key, f.label, 'datetime', c.createdDate);
                    default:
                        return C(f.key, f.label, L('owner'), c.ownerName, { recordId: c.ownerId, objectApiName: 'User' });
                }
            })
        }));
        const total = this.c360 ? this.c360.caseTotal : 0;
        return {
            columns: fields,
            rows,
            hasRows: rows.length > 0,
            emptyText: sec.openOnly ? 'No open cases.' : 'No cases.',
            moreText: total > rows.length ? `Showing ${rows.length} of ${total}` : ''
        };
    }

    applicationTable(sec) {
        const items = (this.c360 && this.c360.applications) || [];
        const fields = visibleFields(sec).filter((f) => ['name', 'title', 'stage', 'status', 'submissionDate', 'dueDate'].includes(f.key));
        const linked = FinDemoMember360.linkSet(sec);
        const L = (key) => (linked.has(key) ? 'link' : 'text');
        const C = FinDemoMember360.cell;
        const rows = items.map((a, i) => ({
            id: a.id || `app-${i}`,
            cells: fields.map((f) => {
                switch (f.key) {
                    case 'name':
                        return C(f.key, f.label, L('name'), a.name, { recordId: a.id, objectApiName: 'ApplicationForm' });
                    case 'title':
                        return C(f.key, f.label, L('title'), a.title, { recordId: a.id, objectApiName: 'ApplicationForm' });
                    case 'stage':
                        return C(f.key, f.label, 'text', a.stage);
                    case 'status':
                        return C(f.key, f.label, 'text', a.applicationStatus);
                    case 'submissionDate':
                        return C(f.key, f.label, 'date', a.submissionDate);
                    default:
                        return C(f.key, f.label, 'date', a.dueDate);
                }
            })
        }));
        const total = this.c360 ? this.c360.applicationTotal : 0;
        return {
            columns: fields,
            rows,
            hasRows: rows.length > 0,
            emptyText: 'No applications.',
            moreText: total > rows.length ? `Showing ${rows.length} of ${total}` : ''
        };
    }

    campaignTable(sec) {
        const items = (this.c360 && this.c360.campaigns) || [];
        const fields = visibleFields(sec).filter((f) => ['name', 'type', 'campaignStatus', 'memberStatus', 'responded', 'startDate'].includes(f.key));
        const linked = FinDemoMember360.linkSet(sec);
        const C = FinDemoMember360.cell;
        const rows = items.map((c, i) => ({
            id: `${c.id}-${i}`,
            cells: fields.map((f) => {
                switch (f.key) {
                    case 'name':
                        return C(f.key, f.label, linked.has('name') ? 'link' : 'text', c.name, { recordId: c.id, objectApiName: 'Campaign' });
                    case 'type':
                        return C(f.key, f.label, 'text', c.type);
                    case 'campaignStatus':
                        return C(f.key, f.label, 'text', c.campaignStatus);
                    case 'memberStatus':
                        return C(f.key, f.label, 'text', c.memberStatus);
                    case 'responded':
                        return C(f.key, f.label, 'badge', c.hasResponded ? 'Responded' : 'No response', {
                            badgeClass: c.hasResponded ? 'slds-badge slds-theme_success' : 'slds-badge'
                        });
                    default:
                        return C(f.key, f.label, 'date', c.startDate);
                }
            })
        }));
        const total = this.c360 ? this.c360.campaignTotal : 0;
        return {
            columns: fields,
            rows,
            hasRows: rows.length > 0,
            emptyText: 'No campaign history.',
            moreText: total > rows.length ? `Showing ${rows.length} of ${total}` : ''
        };
    }

    engagementView(sec) {
        const e = (this.c360 && this.c360.engagement) || null;
        const ov = sec.overrides || {};
        const num = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
        const list = (v) => {
            const items = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]/) : [];
            return items.map((t) => String(t).trim()).filter(Boolean);
        };
        const rate = num(ov.engagementRate) !== null ? num(ov.engagementRate) : e ? e.engagementRate : null;
        const visits = num(ov.visits) !== null ? num(ov.visits) : e ? e.visitsLastPeriod : 0;
        const topics = list(ov.topics).map((label, i) => ({ key: `${i}-${label}`, label }));
        const articles = (Array.isArray(ov.articles) ? ov.articles : [])
            .map((art) => {
                const url = safeLinkUrl(art && art.url);
                const title = art && typeof art.title === 'string' ? art.title.trim() : '';
                return { title: title || url, url };
            })
            .filter((art) => art.title)
            .map((art, i) => ({ key: `${i}-${art.title}`, ...art }));
        const defaults = { engagementRate: 'Engagement rate', visits: 'Visits this month', viewing: 'Viewing' };
        const boxDefaults = (DEFAULT_CONFIG.sections.engagement && DEFAULT_CONFIG.sections.engagement.boxColors) || {};
        const boxColors = { ...boxDefaults, ...(sec.boxColors || {}) };
        const gauge = FinDemoMember360.gaugeView(rate);
        const fields = visibleFields(sec).filter((f) => defaults[f.key]);
        const tiles = fields.map((f) => ({
            key: f.key,
            label: f.label || defaults[f.key],
            boxStyle: `--c360-box: ${safeColor(boxColors[f.key]) || boxDefaults[f.key]}`,
            isRate: f.key === 'engagementRate',
            isVisits: f.key === 'visits',
            isViewing: f.key === 'viewing',
            rate,
            hasRate: typeof rate === 'number',
            ...gauge,
            priorText: FinDemoMember360.priorText(f.key, rate, visits, f.key === 'engagementRate' ? num(ov.rateChange) : num(ov.visitsChange)),
            visits,
            topicsLabel: sec.topicsLabel || 'Topics of interest',
            articlesLabel: sec.articlesLabel || 'Articles viewed',
            topics,
            hasTopics: topics.length > 0,
            articles,
            hasArticles: articles.length > 0,
            ...FinDemoMember360.changeView(f.key === 'engagementRate' ? num(ov.rateChange) : f.key === 'visits' ? num(ov.visitsChange) : null)
        }));
        return {
            tiles,
            hasTiles: tiles.length > 0,
            hasEngagement: tiles.length > 0,
            emptyText: 'No web or portal activity yet.'
        };
    }

    /** "Last month 54%" from this month and the percent change, or '' when it cannot be worked out. */
    static priorText(key, rate, visits, pct) {
        if (pct === null || pct <= -100) {
            return '';
        }
        if (key === 'engagementRate' && typeof rate === 'number') {
            return `Last month ${Math.round(rate / (1 + pct / 100))}%`;
        }
        if (key === 'visits' && typeof visits === 'number') {
            return `Last month ${Math.round(visits / (1 + pct / 100))} visits`;
        }
        return '';
    }

    /** Half-circle gauge geometry for a 0 to 100 value. The arc is 40 units of radius, so its length is 40 * pi. */
    static gaugeView(rate) {
        const has = typeof rate === 'number' && Number.isFinite(rate);
        const v = has ? Math.min(100, Math.max(0, rate)) : 0;
        const length = Math.PI * 40;
        return {
            gaugeDash: `${((length * v) / 100).toFixed(2)} ${length.toFixed(2)}`,
            gaugeText: has ? `${Math.round(v)}%` : 'n/a',
            gaugeAlt: has ? `Engagement rate ${Math.round(v)} percent` : 'Engagement rate not measured'
        };
    }

    /** Month over month change: arrow, color and words for a percent (negative is down, null is no indicator). */
    static changeView(pct) {
        if (pct === null) {
            return { hasChange: false };
        }
        const abs = Math.abs(Math.round(pct * 10) / 10);
        const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
        return {
            hasChange: true,
            changeIcon: { up: 'utility:arrowup', down: 'utility:arrowdown', flat: 'utility:dash' }[dir],
            changeVariant: { up: 'success', down: 'error', flat: '' }[dir],
            changeClass: `change change-${dir}`,
            changeText: dir === 'flat' ? 'No change' : `${dir === 'up' ? 'Up' : 'Down'} ${abs}%`,
            changeAlt: dir === 'flat' ? 'No change versus last month' : `${dir === 'up' ? 'Up' : 'Down'} ${abs} percent versus last month`
        };
    }

    trendView(sec) {
        const byKey = new Map(((this.c360 && this.c360.series) || []).map((s) => [s.key, s]));
        const series = (sec.metrics || [])
            .filter((m) => m && m.key && m.show !== false && byKey.has(m.key))
            .map((m) => ({
                key: m.key,
                label: m.label || m.key,
                unit: m.unit || '',
                decimals: m.decimals,
                color: m.color,
                points: byKey.get(m.key).points.map((p) => ({ period: p.period, value: p.value }))
            }));
        return { series: this.alignRateSeries(series), scale: ['shared', 'dual'].includes(sec.scale) ? sec.scale : 'normalized' };
    }

    /** With generated data, end the engagement rate line at the gauge value, one month change below it. */
    alignRateSeries(series) {
        const eng = this.cfg.sections.engagement || {};
        const ov = eng.overrides || {};
        const e = (this.c360 && this.c360.engagement) || null;
        const rate = Number.isFinite(Number(ov.engagementRate)) && ov.engagementRate !== null ? Number(ov.engagementRate) : e ? e.engagementRate : null;
        const pct = ov.rateChange !== null && ov.rateChange !== undefined && Number.isFinite(Number(ov.rateChange)) ? Number(ov.rateChange) : null;
        const typedRate = ov.engagementRate !== null && ov.engagementRate !== undefined;
        if (!((this.c360 && this.c360.isSample) || typedRate) || typeof rate !== 'number' || pct === null || pct <= -100) {
            return series;
        }
        return series.map((s) => {
            if (s.key !== 'engagement_rate' || s.points.length < 2) {
                return s;
            }
            const points = s.points.slice();
            const n = points.length;
            points[n - 1] = { ...points[n - 1], value: Math.min(100, rate) };
            points[n - 2] = { ...points[n - 2], value: Math.round((rate / (1 + pct / 100)) * 10) / 10 };
            return { ...s, points };
        });
    }

    // ---- Events ----

    handleToggle(event) {
        const id = event.currentTarget.dataset.id;
        this.openState = { ...this.openState, [id]: event.detail.open };
    }

    handleSectionLink(event) {
        const sec = this.cfg.sections[event.currentTarget.dataset.id];
        const link = sec && sec.link;
        if (!link) {
            return;
        }
        if (link.url) {
            this[NavigationMixin.Navigate]({ type: 'standard__webPage', attributes: { url: link.url } });
        } else if (link.target === 'contact' && this.contactId) {
            this.navigateToRecord(this.contactId, 'Contact');
        } else if (link.objectApiName) {
            this[NavigationMixin.Navigate]({
                type: 'standard__objectPage',
                attributes: { objectApiName: link.objectApiName, actionName: 'list' },
                state: { filterName: link.filterName || 'Recent' }
            });
        }
    }

    handleRecordLink(event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
            return; // let the browser open the href in a new tab
        }
        event.preventDefault();
        const { recordId, objectApiName } = event.currentTarget.dataset;
        this.navigateToRecord(recordId, objectApiName);
    }

    handleRowLink(event) {
        this.navigateToRecord(event.detail.recordId, event.detail.objectApiName);
    }

    navigateToRecord(recordId, objectApiName) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId, objectApiName, actionName: 'view' }
        });
    }

    get contactUrl() {
        return this.contactId ? `/lightning/r/Contact/${this.contactId}/view` : '#';
    }
}
