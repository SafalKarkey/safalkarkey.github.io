export const STORAGE_KEY = "portfolio-resume";
const VERSION = 1;
const MAX_TEXT = 20000;
const MAX_ITEMS = 100;

export const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

// `query` is the Google Fonts family parameter. Merriweather is already linked from resume.html.
export const FONTS = {
    Merriweather: { fallback: "Georgia, serif" },
    Lora: { query: "Lora:wght@400..700", fallback: "Georgia, serif" },
    "Source Serif 4": { query: "Source+Serif+4:wght@300..700", fallback: "Georgia, serif" },
    "Source Sans 3": { query: "Source+Sans+3:wght@300..700", fallback: "Arial, sans-serif" },
    Inter: { query: "Inter:wght@300..700", fallback: "Arial, sans-serif" },
    Roboto: { query: "Roboto:wght@300..700", fallback: "Arial, sans-serif" },
};

export const PAPERS = {
    letter: { label: "Letter", width: 816, height: 1056, css: "8.5in 11in" },
    a4: { label: "A4", width: 794, height: 1123, css: "210mm 297mm" },
};

export const SIZE = { min: 7, max: 13, step: 0.5 };
export const LEADING = [1.2, 1.3, 1.4, 1.5, 1.6, 1.8];
export const SPACING = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** Defaults reproduce the layout of the original CV. */
export const DEFAULT_STYLE = {
    font: "Merriweather",
    size: 9,
    leading: 1.5,
    spacing: 1,
    paper: "letter",
    color: "#2e3d50",
    dividers: true,
};

const CONTACT = ["name", "jobTitle", "email", "phone", "linkedin", "website", "country", "state"];

const ITEM_FIELDS = {
    experience: ["role", "company", "start", "end", "location", "bullets"],
    projects: ["name", "organisation", "bullets"],
    education: ["degree", "school", "location", "year", "minor", "gpa", "notes"],
};

let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter += 1)}-${Math.random().toString(36).slice(2, 7)}`;

export function blankItem(section) {
    const item = { id: newId() };
    for (const field of ITEM_FIELDS[section]) item[field] = "";
    if (section === "experience") item.present = false;
    return item;
}

export const copyItem = (item) => ({ ...item, id: newId() });

export function itemHasContent(section, item) {
    return ITEM_FIELDS[section].some((f) => item[f].replace(/^-$/, "").trim() !== "");
}

export function blankResume() {
    return {
        version: VERSION,
        contact: { ...Object.fromEntries(CONTACT.map((f) => [f, ""])), showCountry: true, showState: true },
        summary: "",
        experience: { sort: true, items: [blankItem("experience")] },
        projects: { sort: false, items: [blankItem("projects")] },
        education: { sort: true, items: [blankItem("education")] },
        skills: "",
        style: { ...DEFAULT_STYLE },
    };
}

export function hasContent(resume) {
    return (
        CONTACT.some((f) => resume.contact[f].trim()) ||
        Boolean(resume.summary.trim() || resume.skills.trim()) ||
        Object.keys(ITEM_FIELDS).some((s) => resume[s].items.some((i) => itemHasContent(s, i)))
    );
}

/* Reading saved and imported data. Nothing from a file is trusted: every field is
   copied by name and coerced, so unknown or malformed values fall back to blank. */

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v) => (typeof v === "string" ? v.slice(0, MAX_TEXT) : typeof v === "number" ? String(v) : "");
const flag = (v, fallback) => (typeof v === "boolean" ? v : fallback);
const oneOf = (v, options, fallback) => (options.includes(v) ? v : fallback);
const monthYear = (v) => (/^\d{0,4}-(0[1-9]|1[0-2])?$/.test(v) ? v : "");

function readSection(section, raw, sort) {
    const source = isObject(raw) ? raw : {};
    const items = Array.isArray(source.items) ? source.items : [];
    return {
        sort: flag(source.sort, sort),
        items: items.filter(isObject).slice(0, MAX_ITEMS).map((entry) => {
            const item = blankItem(section);
            for (const field of ITEM_FIELDS[section]) item[field] = text(entry[field]);
            if (section === "experience") {
                item.start = monthYear(item.start);
                item.end = monthYear(item.end);
                item.present = flag(entry.present, false);
            }
            return item;
        }),
    };
}

function readStyle(raw) {
    const s = isObject(raw) ? raw : {};
    const d = DEFAULT_STYLE;
    return {
        font: oneOf(s.font, Object.keys(FONTS), d.font),
        size: typeof s.size === "number" && s.size >= SIZE.min && s.size <= SIZE.max ? s.size : d.size,
        leading: oneOf(s.leading, LEADING, d.leading),
        spacing: oneOf(s.spacing, SPACING, d.spacing),
        paper: oneOf(s.paper, Object.keys(PAPERS), d.paper),
        color: typeof s.color === "string" && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : d.color,
        dividers: flag(s.dividers, d.dividers),
    };
}

/** Parse a saved or exported resume. Throws if the text is not one. */
export function parseResume(json) {
    const raw = JSON.parse(json);
    if (!isObject(raw) || !isObject(raw.contact) || typeof raw.version !== "number") {
        throw new Error("Not a resume file");
    }
    return {
        version: VERSION,
        contact: {
            ...Object.fromEntries(CONTACT.map((f) => [f, text(raw.contact[f])])),
            showCountry: flag(raw.contact.showCountry, true),
            showState: flag(raw.contact.showState, true),
        },
        summary: text(raw.summary),
        experience: readSection("experience", raw.experience, true),
        projects: readSection("projects", raw.projects, false),
        education: readSection("education", raw.education, true),
        skills: text(raw.skills),
        style: readStyle(raw.style),
    };
}

export function loadResume() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) return parseResume(saved);
    } catch {
        // Blocked storage or an unreadable copy: start blank.
    }
    return blankResume();
}

/* Dates are "YYYY-MM", where either side may still be empty while someone types. */

export function splitDate(value) {
    const [year = "", month = ""] = value.split("-");
    return { year, month };
}

export const joinDate = (year, month) => (year || month ? `${year}-${month}` : "");

export function formatDate(value) {
    const { year, month } = splitDate(value);
    if (!year) return "";
    return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

export function formatRange(item) {
    const start = formatDate(item.start);
    const end = item.present ? "Present" : formatDate(item.end);
    return [start, end].filter(Boolean).join(" - ");
}

const dateKey = (value) => {
    const { year, month } = splitDate(value);
    return year ? Number(year) * 100 + Number(month || 0) : 0;
};

const SORT_KEYS = {
    experience: (i) => [i.present ? Infinity : dateKey(i.end) || dateKey(i.start), dateKey(i.start)],
    education: (i) => [Number(i.year.match(/\d{4}(?!.*\d{4})/)?.[0] ?? 0), 0],
};

/** Items in display order: newest first when the section sorts by date, undated last. */
export function orderedItems(section, { sort, items }) {
    const key = SORT_KEYS[section];
    if (!sort || !key) return items;
    return items
        .map((item) => ({ item, key: key(item) }))
        .sort((a, b) => (a.key[0] === b.key[0] ? b.key[1] - a.key[1] : b.key[0] > a.key[0] ? 1 : -1))
        .map((entry) => entry.item);
}

/** One entry per non-empty line, without any bullet the writer typed or pasted. */
export function lines(value) {
    return value
        .split("\n")
        .map((line) => line.trim().replace(/^(?:[•·▪◦‣]\s*|[-*]\s+)/, ""))
        .filter(Boolean);
}

/* Links */

export function webLink(value) {
    const typed = value.trim();
    if (!typed) return null;
    const label = typed.replace(/^https?:\/\//i, "");
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
        if (url.protocol === "https:" || url.protocol === "http:") return { label, href: url.href };
    } catch {
        // Not a URL: show the text without a link.
    }
    return { label: typed };
}

/** Accepts a handle or a pasted profile address, and keeps only the handle. */
export const linkedinHandle = (value) =>
    value.trim().replace(/^(?:https?:\/\/)?(?:[a-z]+\.)?linkedin\.com\/in\//i, "").replace(/[/?#].*$/, "");

export const fileName = (resume) => {
    const name = resume.contact.name.trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
    return name ? `${name}_Resume` : "Resume";
};
