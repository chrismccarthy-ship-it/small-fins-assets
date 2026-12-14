// Configuration model for the finDemoMember360 Customer 360. Pure functions, unit tested.
// Resolution order, lowest to highest priority: DEFAULT_CONFIG, Customer360_Config__mdt JSON, inline JSON property.

const BLOCKED_KEYS = ['__proto__', 'constructor', 'prototype'];

export const SECTION_IDS = ['profile', 'loans', 'cases', 'applications', 'opportunities', 'campaigns', 'metrics', 'engagement', 'trend'];

export const METRIC_SLOTS = 6; // App Builder offers this many custom metric pills
export const METRIC_TYPES = ['number', 'percent', 'text'];

export const DEFAULT_RATE_CHANGE = 14; // engagement rate, percent up from the prior month
export const DEFAULT_VISITS_CHANGE = -8; // visits, percent down from the prior month
export const DEFAULT_TOPICS = ['Mortgage refinance', 'Home equity loan', 'Escrow and payments', 'Mortgage rates'];
// Real Rocket Mortgage Learn pages. Change them in App Builder (Article 1 to 3 title and link).
export const DEFAULT_ARTICLES = [
    { title: 'Refinancing a mortgage: How it works', url: 'https://www.rocketmortgage.com/learn/how-does-refinancing-work' },
    { title: 'What is escrow? How escrow accounts work', url: 'https://www.rocketmortgage.com/learn/what-is-escrow' },
    { title: 'What is a home equity loan?', url: 'https://www.rocketmortgage.com/learn/home-equity-loan' }
];

export const DEFAULT_CONFIG = {
    header: {
        show: true,
        imageMode: 'photo', // photo | logo | none
        logoUrl: '', // image URL, /resource path or static resource name
        photoUrl: '', // replaces the member photo when imageMode is photo
        logoAlt: '',
        showName: true,
        nameLink: true,
        showSubtitle: true,
        showTier: true,
        showRisk: true,
        color: '',
        background: ''
    },
    card: { show: true, title: '', iconName: 'standard:person_account' }, // show false hides the card title and icon
    order: SECTION_IDS,
    data: { sampleWhenEmpty: true, showSampleBadge: false },
    sections: {
        profile: {
            show: true,
            title: 'Profile',
            collapsible: false,
            expanded: true,
            color: '#0b5cab',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: null,
            columns: 4,
            fields: {
                phone: { show: true, label: 'Phone' },
                email: { show: true, label: 'Email' },
                creditScore: { show: true, label: 'Credit score' },
                lastContact: { show: true, label: 'Last contact' },
                deposits: { show: true, label: 'Deposits' },
                lending: { show: true, label: 'Lending' },
                products: { show: true, label: 'Products held' },
                openCases: { show: true, label: 'Open cases' }
            }
        },
        loans: {
            show: false,
            title: 'Loans',
            collapsible: true,
            expanded: false,
            color: '#0a7d74',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: null,
            innerTitle: 'Loans'
        },
        cases: {
            show: true,
            title: 'Cases',
            width: 'half', // full | half. Neighbouring half sections share a row, 50/50
            collapsible: true,
            expanded: true,
            color: '#b4233a',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: { show: true, label: 'View all', objectApiName: 'Case' },
            limit: 5,
            openOnly: false,
            recordLinks: true,
            linkFields: ['caseNumber'], // fields that open their record: caseNumber, subject, owner
            fields: {
                caseNumber: { show: true, label: 'Case' },
                subject: { show: true, label: 'Subject' },
                status: { show: true, label: 'Status' },
                priority: { show: false, label: 'Priority' },
                createdDate: { show: true, label: 'Opened' },
                origin: { show: false, label: 'Origin' },
                owner: { show: false, label: 'Owner' }
            }
        },
        applications: {
            show: true,
            title: 'Applications',
            width: 'half', // full | half. Neighbouring half sections share a row, 50/50
            collapsible: true,
            expanded: true,
            color: '#6d4c41',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: { show: true, label: 'View all', objectApiName: 'ApplicationForm' },
            limit: 5,
            recordLinks: true,
            linkFields: ['name'], // fields that open their record: name, title
            fields: {
                name: { show: true, label: 'Application' },
                title: { show: true, label: 'Product' },
                stage: { show: false, label: 'Stage' },
                status: { show: true, label: 'Status' },
                submissionDate: { show: true, label: 'Submitted' },
                dueDate: { show: false, label: 'Due' }
            }
        },
        opportunities: {
            show: true,
            title: 'Opportunities',
            width: 'half', // full | half. Neighbouring half sections share a row, 50/50
            collapsible: true,
            expanded: true,
            color: '#5b4fcf',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: { show: true, label: 'View all', objectApiName: 'Opportunity' },
            limit: 5,
            openOnly: false,
            recordLinks: true,
            linkFields: ['name'], // fields that open their record: name, account, owner
            fields: {
                name: { show: true, label: 'Opportunity' },
                stage: { show: true, label: 'Stage' },
                amount: { show: true, label: 'Amount' },
                closeDate: { show: true, label: 'Close date' },
                probability: { show: false, label: 'Probability' },
                owner: { show: false, label: 'Owner' },
                account: { show: false, label: 'Account' }
            }
        },
        campaigns: {
            show: true,
            title: 'Marketing campaigns',
            width: 'half', // full | half. Neighbouring half sections share a row, 50/50
            collapsible: true,
            expanded: true,
            color: '#c25a00',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: { show: true, label: 'View all', objectApiName: 'Campaign' },
            limit: 5,
            recordLinks: true,
            linkFields: ['name'], // fields that open their record: name
            fields: {
                name: { show: true, label: 'Campaign' },
                type: { show: true, label: 'Type' },
                campaignStatus: { show: false, label: 'Campaign status' },
                memberStatus: { show: false, label: 'Member status' },
                responded: { show: true, label: 'Response' },
                startDate: { show: true, label: 'Started' }
            }
        },
        // Custom metric pills under Marketing campaigns. Each item: { label, value, type: number|percent|text|hidden, color, textColor }.
        // color tints the pill and its value; textColor (optional) sets the text color. Edit in App Builder (Metric 1 to 6) or JSON.
        metrics: {
            show: true,
            title: 'Key metrics',
            width: 'full',
            collapsible: false,
            expanded: true,
            color: '#0e7490',
            textColor: '',
            heightPx: 0,
            link: null,
            items: [
                { label: 'Outreach count', value: '12', type: 'number', color: '#0b5cab', textColor: '' },
                { label: 'Open rate', value: '38', type: 'percent', color: '#1b7f4b', textColor: '' },
                { label: 'Completion rate', value: '64', type: 'percent', color: '#8a3ffc', textColor: '' },
                { label: 'Bounce rate', value: '2.1', type: 'percent', color: '#ba0517', textColor: '' },
                { label: 'Preferred channel', value: 'Email', type: 'text', color: '#c25a00', textColor: '' }
            ]
        },
        engagement: {
            show: true,
            title: 'Web and portal engagement',
            collapsible: true,
            expanded: true,
            color: '#1b7f4b',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: null,
            activityDays: 30,
            // Values shown instead of live data. null means use the default or the data.
            // rateChange and visitsChange are month over month percent (negative is down).
            // topics is an array of names or a comma-separated string. articles is [{ title, url }].
            overrides: {
                engagementRate: null,
                rateChange: DEFAULT_RATE_CHANGE,
                visits: null,
                visitsChange: DEFAULT_VISITS_CHANGE,
                topics: DEFAULT_TOPICS,
                articles: DEFAULT_ARTICLES
            },
            // Three boxes, each with its own color (any hex, rgb(), name or SLDS hook).
            boxColors: { engagementRate: '#0b5cab', visits: '#c25a00', viewing: '#5b4fcf' },
            topicsLabel: 'Topics of interest',
            articlesLabel: 'Articles viewed',
            fields: {
                engagementRate: { show: false, label: 'Engagement rate' }, // the rate now lives in the trend chart; turn on for the gauge
                visits: { show: true, label: 'Visits this month' },
                viewing: { show: true, label: 'Viewing' }
            }
        },
        trend: {
            show: true,
            title: 'Trends, last 24 months',
            collapsible: true,
            expanded: true,
            color: '#8a3ffc',
            textColor: '', // blank keeps the theme text color
            heightPx: 0, // whole pixels; 0 or blank is auto
            link: null,
            months: 24,
            scale: 'dual', // dual | normalized | shared. dual: first metric on the left axis, second on the right
            metrics: [
                { key: 'engagement_rate', label: 'Engagement rate', unit: '%', decimals: 0, color: 'var(--slds-g-color-accent-1, #0b5cab)', show: true },
                { key: 'csat', label: 'CSAT', unit: '/5', decimals: 1, color: 'var(--slds-g-color-success-1, #2e844a)', show: true },
                { key: 'nps', label: 'NPS', unit: '', decimals: 0, color: 'var(--slds-g-color-warning-1, #dd7a01)', show: true },
                { key: 'digital_logins', label: 'Digital logins', unit: '', decimals: 0, color: 'var(--slds-g-color-error-1, #ba0517)', show: false }
            ]
        }
    }
};

/**
 * Layout presets, applied under the App Builder properties. "glance" shows the key metrics, profile, Cases and
 * Applications first and puts the rest behind tabs (a section's "tab" is the tab it lives in).
 */
export const LAYOUT_PRESETS = {
    glance: {
        order: ['metrics', 'profile', 'cases', 'applications', 'loans', 'opportunities', 'campaigns', 'engagement', 'trend'],
        sections: {
            opportunities: { tab: 'More' },
            campaigns: { tab: 'More' },
            engagement: { tab: 'Engagement' },
            trend: { tab: 'Trends' }
        }
    },
    // For a second instance in the side column next to the Case Summary: only Cases and Applications, no member card.
    work: {
        header: { show: false },
        sections: {
            profile: { show: false },
            loans: { show: false },
            opportunities: { show: false },
            campaigns: { show: false },
            metrics: { show: false },
            engagement: { show: false },
            trend: { show: false },
            cases: { width: 'full' },
            applications: { width: 'full' }
        }
    }
};

function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Deep merge. Objects merge, arrays and scalars replace. A boolean over an object with a `show` key means show. */
export function mergeConfig(base, override) {
    if (!isPlainObject(override)) {
        return base;
    }
    const out = { ...base };
    Object.keys(override).forEach((key) => {
        if (BLOCKED_KEYS.includes(key)) {
            return;
        }
        const next = override[key];
        const prev = base ? base[key] : undefined;
        if (isPlainObject(prev) && isPlainObject(next)) {
            out[key] = mergeConfig(prev, next);
        } else if (isPlainObject(prev) && typeof next === 'boolean' && 'show' in prev) {
            out[key] = { ...prev, show: next };
        } else if (next !== undefined) {
            out[key] = next;
        }
    });
    return out;
}

/** Parses JSON text. Returns { value, error }; blank text is not an error. */
export function parseConfigJson(source) {
    if (source === undefined || source === null || String(source).trim() === '') {
        return { value: null, error: '' };
    }
    try {
        const v = JSON.parse(source);
        if (!isPlainObject(v)) {
            return { value: null, error: 'Config JSON must be an object.' };
        }
        return { value: v, error: '' };
    } catch (e) {
        return { value: null, error: 'Config JSON is not valid: ' + e.message };
    }
}

function cap(id) {
    return id.charAt(0).toUpperCase() + id.slice(1);
}

function trimmed(v) {
    return typeof v === 'string' && v.trim() ? v.trim() : '';
}

function positiveInt(v) {
    const n = Number(v);
    return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
}

function signedOrNull(v) {
    const n = Number(v);
    return v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? n : null;
}

function numberOrNull(v) {
    const n = Number(v);
    return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}

function normalizeKey(v) {
    return typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
}

// App Builder "<Section>: open state" values. Default (or blank) leaves the configured default alone.
const OPEN_MODES = {
    expanded: { collapsible: true, expanded: true },
    collapsed: { collapsible: true, expanded: false },
    alwaysopen: { collapsible: false, expanded: true }
};

/**
 * "name, stage=Phase, Close date" becomes the fields to show, in that order. A name may be a field key or its
 * default label, in any case; "=Label" renames it. Unknown names are ignored. Returns null when nothing valid is listed,
 * so the default fields stand.
 */
function parseFieldList(id, text) {
    const known = DEFAULT_CONFIG.sections[id] && DEFAULT_CONFIG.sections[id].fields;
    if (!known || !trimmed(text)) {
        return null;
    }
    const lookup = {};
    Object.keys(known).forEach((k) => {
        lookup[normalizeKey(k)] = k;
        lookup[normalizeKey(known[k].label)] = k;
    });
    const picked = {};
    const order = [];
    trimmed(text)
        .split(/[,;\n]/)
        .forEach((token) => {
            const [rawName, ...rest] = token.split('=');
            const key = lookup[normalizeKey(rawName)];
            if (key && !order.includes(key)) {
                order.push(key);
                const label = trimmed(rest.join('='));
                picked[key] = label ? { show: true, label } : { show: true };
            }
        });
    if (!order.length) {
        return null;
    }
    Object.keys(known).forEach((k) => {
        if (!picked[k]) {
            picked[k] = { show: false };
        }
    });
    return { fields: picked, order };
}

const LINKABLE = { opportunities: ['name', 'account', 'owner'], campaigns: ['name'], cases: ['caseNumber', 'subject', 'owner'], applications: ['name', 'title'] };

/** "name, account" becomes the fields that open their record. "none" turns all links off. Null leaves the default. */
function parseLinkList(id, text) {
    const known = DEFAULT_CONFIG.sections[id] && DEFAULT_CONFIG.sections[id].linkFields;
    const t = trimmed(text);
    if (!known || !t) {
        return null;
    }
    if (normalizeKey(t) === 'none') {
        return [];
    }
    const allowed = LINKABLE[id] || known;
    const labels = {};
    Object.keys(DEFAULT_CONFIG.sections[id].fields || {}).forEach((k) => {
        labels[normalizeKey(DEFAULT_CONFIG.sections[id].fields[k].label)] = k;
    });
    const out = [];
    t.split(/[,;\n]/).forEach((token) => {
        const word = normalizeKey(token);
        const byLabel = labels[word]; // a field's default label, such as Case or Product
        const key = allowed.find((a) => a === byLabel || normalizeKey(a) === word);
        if (key && !out.includes(key)) {
            out.push(key);
        }
    });
    return out.length ? out : null;
}

/**
 * Turns the Lightning App Builder properties of finDemoMember360 into a partial config.
 * A property that is undefined, blank or invalid is left out so the default (or a lower layer) stands.
 * Names: show<Section>, <section>Title, <section>Color, <section>HeightPx, opportunitiesLimit, campaignsLimit, trendMonths,
 * engagementRateValue, engagementRateBoxColor, visitsBoxColor, viewingBoxColor, engagementRateChange, visitsValue, visitsChange, topicsOfInterest, article1Title..article3Url, <section>TextColor, trendEngagementRate, trendCsat, trendNps, imageUrl, imageType.
 */
export function propertiesToConfig(p) {
    const props = p || {};
    const out = { sections: {}, header: {}, card: {} };
    if (typeof props.showCardTitle === 'boolean') {
        out.card.show = props.showCardTitle;
    }
    if (typeof props.showMemberCard === 'boolean') {
        out.header.show = props.showMemberCard;
    }
    SECTION_IDS.forEach((id) => {
        const s = {};
        if (typeof props['show' + cap(id)] === 'boolean') {
            s.show = props['show' + cap(id)];
        }
        if (trimmed(props[id + 'Title'])) {
            s.title = trimmed(props[id + 'Title']);
        }
        if (trimmed(props[id + 'Color'])) {
            s.color = trimmed(props[id + 'Color']);
        }
        if (trimmed(props[id + 'TextColor'])) {
            s.textColor = trimmed(props[id + 'TextColor']);
        }
        if (trimmed(props[id + 'Tab'])) {
            s.tab = trimmed(props[id + 'Tab']);
        }
        const width = normalizeKey(props[id + 'Width']);
        if (width === 'full' || width === 'half') {
            s.width = width;
        }
        if (positiveInt(props[id + 'HeightPx']) !== null) {
            s.heightPx = positiveInt(props[id + 'HeightPx']);
        } else if (props[id + 'HeightPx'] === 0 || props[id + 'HeightPx'] === '0') {
            s.heightPx = 0; // an explicit 0 means automatic height, even where the default is a fixed height
        }
        const open = OPEN_MODES[normalizeKey(props[id + 'Open'])];
        if (open) {
            Object.assign(s, open);
        }
        const picked = parseFieldList(id, props[id + 'Fields']);
        if (picked) {
            s.fields = picked.fields;
            s.fieldOrder = picked.order;
        }
        const links = parseLinkList(id, props[id + 'Links']);
        if (links) {
            s.linkFields = links;
        }
        if (Object.keys(s).length) {
            out.sections[id] = s;
        }
    });
    const limits = [
        ['opportunities', 'limit', props.opportunitiesLimit],
        ['cases', 'limit', props.casesLimit],
        ['applications', 'limit', props.applicationsLimit],
        ['campaigns', 'limit', props.campaignsLimit],
        ['trend', 'months', props.trendMonths]
    ];
    limits.forEach(([id, key, v]) => {
        if (positiveInt(v) !== null) {
            out.sections[id] = { ...out.sections[id], [key]: positiveInt(v) };
        }
    });
    const base = DEFAULT_CONFIG.sections.metrics.items;
    const slots = [];
    let touched = false;
    for (let n = 1; n <= METRIC_SLOTS; n++) {
        const patch = {};
        const label = trimmed(props['metric' + n + 'Label']);
        const value = props['metric' + n + 'Value'];
        const type = normalizeKey(props['metric' + n + 'Type']);
        const color = trimmed(props['metric' + n + 'Color']);
        const textColor = trimmed(props['metric' + n + 'TextColor']);
        if (label) {
            patch.label = label;
        }
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            patch.value = String(value).trim();
        }
        if (METRIC_TYPES.includes(type) || type === 'hidden') {
            patch.type = type;
        }
        if (color) {
            patch.color = color;
        }
        if (textColor) {
            patch.textColor = textColor;
        }
        if (Object.keys(patch).length) {
            touched = true;
        }
        slots.push({ ...(base[n - 1] || {}), ...patch });
    }
    if (touched) {
        out.sections.metrics = { ...out.sections.metrics, items: slots };
    }
    if (typeof props.casesOpenOnly === 'boolean') {
        out.sections.cases = { ...out.sections.cases, openOnly: props.casesOpenOnly };
    }
    const overrides = {};
    if (numberOrNull(props.engagementRateValue) !== null) {
        overrides.engagementRate = Math.min(100, numberOrNull(props.engagementRateValue));
    }
    if (numberOrNull(props.visitsValue) !== null) {
        overrides.visits = Math.floor(numberOrNull(props.visitsValue));
    }
    if (signedOrNull(props.engagementRateChange) !== null) {
        overrides.rateChange = signedOrNull(props.engagementRateChange);
    }
    if (signedOrNull(props.visitsChange) !== null) {
        overrides.visitsChange = signedOrNull(props.visitsChange);
    }
    if (trimmed(props.topicsOfInterest)) {
        overrides.topics = trimmed(props.topicsOfInterest);
    }
    const typed = [1, 2, 3].map((n) => ({ title: trimmed(props['article' + n + 'Title']), url: safeLinkUrl(props['article' + n + 'Url']) }));
    if (typed.some((a) => a.title || a.url)) {
        overrides.articles = DEFAULT_ARTICLES.map((d, i) => ({ title: typed[i].title || d.title, url: typed[i].url || d.url }));
    }
    if (Object.keys(overrides).length) {
        out.sections.engagement = { ...out.sections.engagement, overrides };
    }
    const boxColors = {};
    [
        ['engagementRate', props.engagementRateBoxColor],
        ['visits', props.visitsBoxColor],
        ['viewing', props.viewingBoxColor]
    ].forEach(([key, v]) => {
        if (trimmed(v)) {
            boxColors[key] = trimmed(v);
        }
    });
    if (Object.keys(boxColors).length) {
        out.sections.engagement = { ...out.sections.engagement, boxColors };
    }
    const flags = { engagement_rate: props.trendEngagementRate, csat: props.trendCsat, nps: props.trendNps };
    if (Object.values(flags).some((v) => typeof v === 'boolean')) {
        const metrics = DEFAULT_CONFIG.sections.trend.metrics.map((m) =>
            (typeof flags[m.key] === "boolean" ? { ...m, show: flags[m.key] } : m)
        );
        out.sections.trend = { ...out.sections.trend, metrics };
    }
    if (trimmed(props.imageUrl)) {
        const photo = props.imageType === 'Photo';
        out.header.imageMode = photo ? 'photo' : 'logo';
        out.header[photo ? 'photoUrl' : 'logoUrl'] = trimmed(props.imageUrl);
    }
    return out;
}

/**
 * Merges, lowest to highest priority: defaults, App Builder properties, the named config record,
 * the inline JSON. Returns { config, errors }.
 */
export function resolveConfig(namedJson, inlineJson, props) {
    const errors = [];
    const preset = props && LAYOUT_PRESETS[normalizeKey(props.layoutPreset).replace(/(with)?tabs$|column$/, '')];
    let cfg = props ? mergeConfig(preset ? mergeConfig(DEFAULT_CONFIG, preset) : DEFAULT_CONFIG, propertiesToConfig(props)) : DEFAULT_CONFIG;
    [
        ['Named config', namedJson],
        ['Inline config', inlineJson]
    ].forEach(([label, json]) => {
        const r = parseConfigJson(json);
        if (r.error) {
            errors.push(label + ': ' + r.error + ' Defaults are used for that part.');
        } else if (r.value) {
            cfg = mergeConfig(cfg, r.value);
        }
    });
    if (props) {
        // A Config JSON or named config sits above the App Builder toggles. Say so when it undoes a toggle.
        SECTION_IDS.forEach((id) => {
            const want = props['show' + cap(id)];
            const sec = cfg.sections[id];
            if (typeof want === 'boolean' && sec && (sec.show !== false) !== want) {
                errors.push('Show ' + id + ' is ' + (want ? 'on' : 'off') + ' in App Builder, but the Config JSON or config record sets it ' + (want ? 'off' : 'on') + '. Remove its show setting there so the checkbox applies.');
            }
        });
    }
    return { config: cfg, errors };
}

const COLOR_RE =
    /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9.,%\s/a-z]+\)|var\(--[a-z0-9-]+(\s*,\s*[#a-z0-9.,%\s()-]+)?\)|[a-z]{3,24})$/i;

/** Returns the color when it is a hex, rgb/hsl, SLDS hook (var(--...)) or color name; otherwise ''. */
export function safeColor(value) {
    if (typeof value !== 'string') {
        return '';
    }
    const v = value.trim();
    return v && v.length <= 120 && COLOR_RE.test(v) ? v : '';
}

/** https, root-relative and image data URLs, or a bare static resource name (becomes /resource/name). */
export function safeImageUrl(value) {
    if (typeof value !== 'string') {
        return '';
    }
    const v = value.trim();
    if (/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(v)) {
        return `/resource/${v}`;
    }
    if (
        /^https:\/\/\S+$/i.test(v) ||
        /^\/(?!\/)\S*$/.test(v) ||
        /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(v)
    ) {
        return v;
    }
    return '';
}

/** A link a person may click: https or http, or a root-relative path. Anything else becomes ''. */
export function safeLinkUrl(value) {
    if (typeof value !== 'string') {
        return '';
    }
    const v = value.trim();
    return /^https?:\/\/\S+$/i.test(v) || /^\/(?!\/)\S*$/.test(v) ? v : '';
}

/**
 * Turns a saved Arrange layout ({ order, sections: { id: { width, tab, show } } }) into a partial config.
 * The layout comes from browser storage, so everything is checked: unknown ids, widths and long or odd tab names are dropped.
 */
export function layoutToConfig(layout) {
    const out = {};
    if (!layout || typeof layout !== 'object') {
        return out;
    }
    if (Array.isArray(layout.order)) {
        const order = layout.order.filter((id, i) => SECTION_IDS.includes(id) && layout.order.indexOf(id) === i);
        if (order.length) {
            out.order = order;
        }
    }
    const sections = {};
    SECTION_IDS.forEach((id) => {
        const src = layout.sections && layout.sections[id];
        if (!src || typeof src !== 'object') {
            return;
        }
        const s = {};
        if (src.width === 'half' || src.width === 'full') {
            s.width = src.width;
        }
        if (typeof src.show === 'boolean') {
            s.show = src.show;
        }
        if (typeof src.tab === 'string') {
            s.tab = src.tab.replace(/[^\w .&/-]/g, '').trim().slice(0, 30);
        }
        if (Object.keys(s).length) {
            sections[id] = s;
        }
    });
    if (Object.keys(sections).length) {
        out.sections = sections;
    }
    return out;
}

/** Section ids in display order: the configured order first, then any left out. Unknown ids are dropped. */
export function orderedSectionIds(config) {
    const wanted = Array.isArray(config.order) ? config.order.filter((id) => SECTION_IDS.includes(id)) : [];
    SECTION_IDS.forEach((id) => {
        if (!wanted.includes(id)) {
            wanted.push(id);
        }
    });
    return Array.from(new Set(wanted));
}

/** Visible fields of a section as [{ key, label }], in the order they are declared in the defaults. */
export function visibleFields(section) {
    const fields = (section && section.fields) || {};
    const declared = Object.keys(fields);
    const order = Array.isArray(section && section.fieldOrder) ? section.fieldOrder.filter((k) => declared.includes(k)) : [];
    return order
        .concat(declared.filter((k) => !order.includes(k)))
        .filter((k) => fields[k] && fields[k].show !== false)
        .map((k) => ({ key: k, label: fields[k].label || '' }));
}

/** Request sent to Apex: only sections that need server data, and only when shown. */
export function buildRequest(config) {
    const s = config.sections;
    const sections = ['opportunities', 'cases', 'applications', 'campaigns', 'engagement', 'trend'].filter((id) => s[id] && s[id].show !== false);
    const metrics = ((s.trend && s.trend.metrics) || []).filter((m) => m && m.key && m.show !== false);
    return {
        sections,
        opportunityLimit: Number(s.opportunities.limit) || 5,
        openOpportunitiesOnly: s.opportunities.openOnly === true,
        campaignLimit: Number(s.campaigns.limit) || 5,
        caseLimit: Number(s.cases && s.cases.limit) || 5,
        openCasesOnly: !!(s.cases && s.cases.openOnly === true),
        applicationLimit: Number(s.applications && s.applications.limit) || 5,
        months: Number(s.trend.months) || 24,
        metricKeys: metrics.map((m) => m.key),
        activityDays: Number(s.engagement.activityDays) || 30,
        sampleWhenEmpty: config.data.sampleWhenEmpty !== false
    };
}
