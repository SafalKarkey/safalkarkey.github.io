/* Turns positioned PDF text into resume fields. A PDF records where text sits, not what
   it means, so this goes by headings, dates, type size and indents. Text that fits no
   field is returned as `leftovers` rather than dropped. */

const HEADINGS = {
    summary: ["summary", "professional summary", "career summary", "executive summary", "profile", "professional profile", "about", "about me", "objective", "career objective", "personal statement"],
    experience: ["experience", "work experience", "professional experience", "relevant experience", "employment", "employment history", "work history", "career history", "internships", "internship experience"],
    projects: ["project", "projects", "personal projects", "academic projects", "selected projects", "key projects", "side projects", "project experience"],
    education: ["education", "academic background", "academic history", "education and training", "academic qualifications", "qualifications"],
    skills: ["skills", "technical skills", "key skills", "core skills", "professional skills", "skills and tools", "skills and technologies", "skills summary", "core competencies", "competencies", "technologies", "areas of expertise", "expertise"],
    contact: ["contact", "contact me", "contact information", "contact details", "personal details", "personal information"],
    other: ["certifications", "certification", "certificates", "licenses and certifications", "awards", "honors", "honors and awards", "awards and honors", "achievements", "accomplishments", "publications", "languages", "interests", "hobbies", "hobbies and interests", "references", "volunteering", "volunteer experience", "volunteer work", "activities", "extracurricular activities", "leadership", "courses", "relevant coursework", "coursework", "training", "links", "additional information"],
};
const HEADING_OF = new Map(Object.entries(HEADINGS).flatMap(([kind, names]) => names.map((n) => [n, kind])));

const BULLET = /^\s*(?:[•·●○■□▪▫◦‣⁃∙➢➤►✓✔]\s*|[-–—*]\s+|o\s+(?=[A-Z]))/;
const DOTS = /\s*[•·|∙⋅]\s*/;

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR = "(?:19|20)\\d{2}";
const POINT = `(?:${MONTH}\\.?,?\\s*${YEAR}|(?:0?[1-9]|1[0-2])\\s*[/.]\\s*${YEAR}|${YEAR}-(?:0[1-9]|1[0-2])(?!\\d)|${YEAR})`;
const NOW = "(?:present|current|now|ongoing|today|till date|to date)";
const RANGE = new RegExp(`\\(?\\b(${MONTH}(?=\\.?\\s*[-–—])|${POINT})\\s*(?:-|–|—|−|\\bto\\b|\\buntil\\b)\\s*(${POINT}|${NOW})\\b\\)?`, "i");
const SINGLE = new RegExp(`\\(?\\b(?:(?:expected|graduated|graduating|graduation|class of)[:\\s]*)?(${POINT})\\b\\)?`, "i");

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /(?:\+|\(|\d)[\d\s().-]{6,}\d/;
const LINKEDIN = /(?:https?:\/\/)?(?:[a-z]+\.)?linkedin\.com\/in\/[^\s|,/?#]+\/?/i;
const URL_TEXT = /(?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,}(?:\/[^\s|,]*)?/i;

const ROLE = /\b(engineer|developer|manager|intern|analyst|designer|director|lead|consultant|administrator|admin|specialist|officer|assistant|associate|architect|scientist|researcher|teacher|tutor|instructor|lecturer|professor|fellow|trainee|coordinator|executive|head|founder|programmer|technician|accountant|nurse|writer|editor|representative|supervisor|president|volunteer|freelancer?|apprentice|cto|ceo|cfo)\b/i;
const SCHOOL = /\b(university|college|school|campus|institute|academy|polytechnic|universit\w+)\b/i;
const DEGREE = /\b(bachelor|master|doctor|ph\.?d|b\.?sc|m\.?sc|b\.?a|m\.?a|b\.?e|b\.?tech|m\.?tech|mba|diploma|degree|certificate|examination|high school|\+2|slc|see|a-levels?|associate)\b/i;

let countries;
function isCountry(text) {
    if (!countries) {
        countries = new Set(["usa", "us", "uk", "uae", "england", "scotland", "wales"]);
        try {
            const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
            for (let a = 65; a < 91; a += 1) {
                for (let b = 65; b < 91; b += 1) {
                    const name = names.of(String.fromCharCode(a, b));
                    if (name) countries.add(name.toLowerCase());
                }
            }
        } catch {
            // Without region names, only places with a comma are recognised.
        }
    }
    return countries.has(text.trim().toLowerCase());
}

/** "Kathmandu, Nepal", "Austin, TX", "Remote", "Nepal". */
function isPlace(text) {
    const t = text.trim();
    if (/^(remote|hybrid|on-?site)$/i.test(t) || isCountry(t)) return true;
    const parts = t.replace(/\s*\((?:remote|hybrid|on-?site)\)$/i, "").split(/\s*,\s*/);
    if (parts.length < 2 || parts.length > 4 || t.length > 60 || /\d{5,}|\b(inc|ltd|llc|corp|pvt)\b/i.test(t) || ROLE.test(t)) return false;
    // "College Station, TX" is a place, "Trinity College, Kandy" is not.
    if (SCHOOL.test(t) && !/^[^,]+,\s*[A-Z]{2}$/.test(t)) return false;
    return /^[A-Z]{2}(?:\s+\d{4,5})?$/.test(parts.at(-1)) || isCountry(parts.at(-1));
}

/* Lines */

const round = (n) => Math.round(n * 2) / 2;

/** Group items sharing a baseline into lines, split into segments where a wide gap separates them. */
function toLines(items, page) {
    const rows = [];
    for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
        const row = rows.findLast((r) => Math.abs(r.y - item.y) < Math.min(r.size, item.size) * 0.4);
        if (row) row.items.push(item);
        else rows.push({ y: item.y, size: item.size, items: [item] });
    }
    return rows.map(({ y, items: row }) => {
        row.sort((a, b) => a.x - b.x);
        const segments = [];
        let end = -Infinity;
        for (const i of row) {
            const gap = i.x - end;
            const last = segments.at(-1);
            // A bullet can sit well clear of its text, so it never closes a segment.
            const afterBullet = last && segments.length === 1 && BULLET.test(`${last.text} `) && last.text.trim().length === 1;
            if (last && (gap < i.size * 1.4 || afterBullet)) {
                const spaced = /\s$/.test(last.text) || /^\s/.test(i.text) || gap < i.size * 0.12;
                last.text += (spaced ? "" : " ") + i.text;
            } else {
                segments.push({ text: i.text, x: i.x });
            }
            end = Math.max(end, i.x + i.width);
        }
        for (const s of segments) s.text = s.text.replace(/\s+/g, " ").trim();
        const chars = row.reduce((n, i) => n + i.text.length, 0);
        return {
            y,
            page,
            x: row[0].x,
            end,
            size: round(Math.max(...row.map((i) => i.size))),
            // The first words carry the emphasis; a date beside them may not.
            bold: row.find((i) => /[\p{L}\p{N}]/u.test(i.text))?.bold ?? false,
            chars,
            segments,
            text: segments.map((s) => s.text).join(" "),
        };
    });
}

function headingKind(text) {
    let t = text.trim();
    if (/^(?:\S\s+){3,}\S$/.test(t)) t = t.replace(/\s+/g, ""); // S K I L L S
    t = t.toLowerCase().replace(/&/g, " and ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
    return HEADING_OF.get(t);
}

/** Read order: the header, then each column from top to bottom across every page. */
function readingOrder(pages) {
    const header = [];
    const left = [];
    const right = [];
    let split = null;
    pages.forEach((page, n) => {
        const whole = toLines(page.items, n);
        const heads = whole.flatMap((l) => l.segments.filter((s) => headingKind(s.text)).map((s) => ({ x: s.x, y: l.y })));
        const first = Math.min(...heads.map((h) => h.x));
        const second = heads.filter((h) => h.x > first + page.width * 0.2);
        // Centred headings start at many places; a second column starts at one.
        const aligned = second.length > 0 && second.every((h) => Math.abs(h.x - second[0].x) < 12)
            && heads.filter((h) => Math.abs(h.x - first) < 12).length + second.length === heads.length;
        if (aligned) split = Math.min(...second.map((h) => h.x)) - 6;
        else if (heads.length) split = null;
        const crossed = split !== null && !aligned
            && page.items.some((i) => i.x < split - 6 && i.x + i.width > split + 12);
        if (split === null || crossed) {
            left.push(...whole);
            return;
        }
        const top = aligned && n === 0 ? Math.min(...heads.map((h) => h.y)) - 1 : -Infinity;
        header.push(...toLines(page.items.filter((i) => i.y < top), n));
        const below = page.items.filter((i) => i.y >= top);
        left.push(...toLines(below.filter((i) => i.x < split), n));
        right.push(...toLines(below.filter((i) => i.x >= split), n));
    });
    return [...header, ...left, null, ...right]; // null: a column ends here
}

/** Join wrapped text. A trailing hyphen is kept, as in "over-" + "disclosure". */
const join = (a, b) => (!a ? b : /[\p{L}]-$/u.test(a) ? a + b : `${a} ${b}`);

function groupSections(lines) {
    const known = lines.filter((l) => l && l.segments.length === 1 && headingKind(l.text));
    const capitals = known.length > 1 && known.every((l) => l.text === l.text.toUpperCase());
    const size = known.length ? known[0].size : 0;
    const sections = [{ kind: "header", title: "", lines: [] }];
    for (const line of lines) {
        if (!line) continue;
        if (/^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(line.text) && line.text.length < 14 && !/^(?:19|20)\d{2}$/.test(line.text)) continue;
        let kind = line.segments.length === 1 ? headingKind(line.text) : undefined;
        // An unfamiliar heading set exactly like the familiar ones still ends the section before it.
        if (!kind && capitals && sections.length > 1 && line.size === size && line.bold === known[0].bold && line.segments.length === 1
            && line.text === line.text.toUpperCase() && /^[A-Z][A-Z &/]{3,40}$/.test(line.text)
            && Math.abs(line.x - known[0].x) < 2 && line.text.length > 5) kind = "other";
        if (kind) sections.push({ kind, title: line.text, lines: [] });
        else sections.at(-1).lines.push(line);
    }
    return sections;
}

/* Contact */

function readContact(lines, links, leftovers) {
    const contact = { name: "", jobTitle: "", email: "", phone: "", linkedin: "", website: "", country: "", state: "" };
    const biggest = Math.max(0, ...lines.map((l) => l.size));
    const nameLine = lines.find((l) => l.size === biggest && !EMAIL.test(l.text) && !/\d{3}/.test(l.text));
    const rest = [];
    for (const line of lines) {
        if (line === nameLine) {
            const [name, ...more] = line.segments.flatMap((s) => s.text.split(DOTS)).filter(Boolean);
            contact.name = name ?? "";
            rest.push(...more);
            continue;
        }
        rest.push(...line.segments.flatMap((s) => s.text.split(DOTS)));
    }
    const take = (text, key, pattern) => {
        const found = !contact[key] && text.match(pattern);
        if (!found) return text;
        contact[key] = found[0].trim();
        return text.replace(found[0], " ");
    };
    for (const part of rest) {
        let text = take(part, "email", EMAIL);
        text = take(text, "linkedin", LINKEDIN);
        text = take(text, "website", URL_TEXT);
        if (!/\b(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}\b/.test(text)) text = take(text, "phone", PHONE);
        text = text.replace(/\b(e-?mail|phone|mobile|tel|cell|linkedin|website|portfolio|github|address|location)\b\s*:?/gi, " ")
            .replace(/^[\s,;:()/-]+|[\s,;:(/-]+$/g, "").replace(/\s+/g, " ");
        if (!text) continue;
        if (!contact.country && !contact.state && (isPlace(text) || (/^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(text) && !ROLE.test(text)))) {
            const parts = text.split(/\s*,\s*/);
            if (isCountry(parts.at(-1))) contact.country = parts.pop();
            contact.state = parts.join(", ");
        } else if (!contact.jobTitle && text.length < 80 && /\p{L}{2}/u.test(text)) {
            contact.jobTitle = text;
        } else {
            leftovers.push(text);
        }
    }
    // Words such as "LinkedIn" often hide the address in a link.
    for (const url of links) {
        if (!contact.linkedin && LINKEDIN.test(url)) contact.linkedin = url;
        if (!contact.email && /^mailto:/i.test(url)) contact.email = url.slice(7).split("?")[0];
    }
    if (!contact.website) contact.website = links.find((u) => /^https?:/i.test(u) && !/linkedin\.com/i.test(u)) ?? "";
    contact.linkedin = contact.linkedin.replace(/^.*linkedin\.com\/in\//i, "").replace(/[/?#].*$/, "");
    return contact;
}

/* Entries */

/** Split a section into entries: heading lines, then body text with wrapped lines rejoined. */
function toEntries(lines, body) {
    const entries = [];
    const right = Math.max(...lines.map((l) => l.end));
    const left = Math.min(...lines.map((l) => l.x));
    const full = (l) => l && l.end > right - (right - left) * 0.14;
    const titled = (l) => l.size > body.size * 1.06 || (l.bold && !body.bold);
    const dated = (l) => RANGE.test(l.text) || SINGLE.test(l.text);
    let entry = null;
    let bullet = null;
    let previous = null;
    const start = () => {
        entry = { head: [], body: [] };
        bullet = null;
        entries.push(entry);
    };
    for (const line of lines) {
        const mark = line.text.match(BULLET);
        const near = previous && previous.page === line.page && line.y - previous.y < line.size * 2.2;
        if (mark) {
            if (!entry) start();
            bullet = line;
            entry.body.push(line.text.slice(mark[0].length));
        } else if (entry && bullet && !titled(line)
            && (line.x > bullet.x + line.size * 0.3 || (full(previous) && /^[\p{Ll}\d(]/u.test(line.text)))) {
            entry.body[entry.body.length - 1] = join(entry.body.at(-1), line.text);
        } else {
            const isTitle = titled(line);
            const isDated = dated(line);
            // Many PDFs draw bullets as shapes, leaving only the indent to show a list.
            const indented = entry && !bullet && !isTitle && line.segments.length === 1 && !RANGE.test(line.text)
                && entry.head.length > 0 && line.x > entry.head[0].x + line.size * 0.8;
            if (indented) {
                if (entry.indented === previous && full(previous)) entry.body[entry.body.length - 1] = join(entry.body.at(-1), line.text);
                else entry.body.push(line.text);
                entry.indented = line;
                previous = line;
                continue;
            }
            // Unmarked prose under a heading: a description, not another heading.
            const prose = entry && !bullet && !isTitle && line.segments.length === 1 && entry.head.length > 0
                && ((entry.prose && near && !RANGE.test(line.text)) || (!isDated && line.text.length > 70));
            if (prose) {
                if (entry.prose && full(previous)) entry.body[entry.body.length - 1] = join(entry.body.at(-1), line.text);
                else entry.body.push(line.text);
                entry.prose = true;
                previous = line;
                continue;
            }
            const seenDate = entry?.head.some(dated);
            const plain = entry?.head.some((l) => !titled(l));
            if (!entry || entry.body.length || (isTitle && plain)) {
                start();
            } else if (seenDate && isDated) {
                // No styling to go by: whether dates open or close an entry is set by the first one.
                const datesFirst = dated(entries[0].head[0]);
                const at = entry.head.findLastIndex(dated) + 1;
                const moved = datesFirst ? [] : entry.head.splice(at);
                start();
                entry.head.push(...moved);
            } else if (seenDate && !near && previous) {
                start();
            }
            const last = entry.head.at(-1);
            if (last && isTitle && titled(last) && last.size === line.size && last.bold === line.bold && last.segments.length === 1 && full(last) && near) {
                entry.head[entry.head.length - 1] = {
                    ...last, y: line.y, end: line.end, text: join(last.text, line.text), segments: [{ ...last.segments[0], text: join(last.text, line.text) }],
                };
            } else {
                entry.head.push(line);
            }
        }
        previous = line;
    }
    return entries;
}

const tidy = (s) => s.replace(/\(\s*\)/g, "").replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, "").replace(/\s+/g, " ");

/** Pull dates and places out of an entry's heading lines, leaving the plain texts in order. */
function readHead(head, { single = false } = {}) {
    const found = { start: "", end: "", when: "", place: "", texts: [] };
    for (const line of head) {
        for (const segment of line.segments) {
            for (const piece of segment.text.split(DOTS)) {
                let text = piece;
                const range = !found.when && text.match(RANGE);
                const one = !found.when && !range && text.match(SINGLE);
                const date = range || (one && (single || tidy(text.replace(one[0], " ")).length < 60) ? one : null);
                let after = "";
                if (date) {
                    found.when = date[0].replace(/^\(|\)$/g, "");
                    found.start = date[1];
                    found.end = range ? range[2] : "";
                    after = tidy(text.slice(date.index + date[0].length));
                    text = text.slice(0, date.index);
                    if (after && !tidy(text) && !found.place) {
                        // "June 2025 - Present, Kathmandu"
                        found.place = after;
                        after = "";
                    }
                }
                for (const t of [tidy(text), after]) {
                    if (!t) continue;
                    if (!found.place && isPlace(t) && found.texts.length) found.place = t;
                    else found.texts.push(t);
                }
            }
        }
    }
    return found;
}

/** "Sept 2025" or "09/2025" as "2025-09". A lone month borrows the year of the range's end. */
function toDate(text, other = "") {
    if (!text || new RegExp(`^${NOW}$`, "i").test(text)) return "";
    const year = (text.match(new RegExp(YEAR)) ?? other.match(new RegExp(YEAR)))?.[0] ?? "";
    const name = text.match(new RegExp(`^${MONTH}`, "i"))?.[0].slice(0, 3).toLowerCase();
    const named = name ? ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(name) + 1 : 0;
    const month = named || Number(text.match(/^(\d{1,2})\s*[/.]/)?.[1] ?? text.match(/^\d{4}-(\d{2})/)?.[1] ?? 0);
    return year ? `${year}-${month ? String(month).padStart(2, "0") : ""}` : "";
}

/** One line holding both names: "Engineer at Acme", "Engineer - Acme". */
function splitPair(texts) {
    if (texts.length !== 1) return texts;
    const parts = texts[0].split(/\s+(?:at|@|[-–—])\s+/);
    return parts.length === 2 ? parts : texts;
}

function readExperience(entry) {
    const head = readHead(entry.head);
    let [role = "", company = "", ...extra] = splitPair(head.texts);
    if (company && ROLE.test(company) && !ROLE.test(role)) [role, company] = [company, role];
    return {
        role,
        company,
        start: toDate(head.start, head.end),
        end: toDate(head.end),
        present: new RegExp(`^${NOW}$`, "i").test(head.end),
        location: head.place,
        bullets: [...extra, ...entry.body].join("\n"),
    };
}

function readProject(entry) {
    const { texts, when, place } = readHead(entry.head);
    const [name = "", organisation = "", ...extra] = texts;
    return { name, organisation: [organisation, place, when].filter(Boolean).join(", "), bullets: [...extra, ...entry.body].join("\n") };
}

const GPA = /(?:c?gpa|grade|percentage)\s*[:-]?\s*(\d+(?:\.\d+)?\s*(?:\/\s*\d+(?:\.\d+)?|%)?)|(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*c?gpa/i;

function readEducation(entry) {
    const { texts, when, place } = readHead(entry.head, { single: true });
    let gpa = "";
    let minor = "";
    const pick = (list) => list.map((raw) => {
        let t = raw;
        const g = !gpa && t.match(GPA);
        if (g) {
            gpa = (g[1] ?? g[2]).trim();
            t = tidy(t.replace(g[0], " "));
        }
        const m = !minor && t.match(/\bminor(?:ed)?\s*(?:in|:)\s*([^,;|]+)/i);
        if (m) {
            minor = m[1].trim();
            t = tidy(t.replace(m[0], " "));
        }
        return t;
    }).filter(Boolean);
    const notes = pick(entry.body);
    let [degree = "", school = "", ...extra] = pick(texts);
    if (school && !DEGREE.test(degree) && SCHOOL.test(degree) && (DEGREE.test(school) || !SCHOOL.test(school))) [degree, school] = [school, degree];
    else if (!school && SCHOOL.test(degree) && !DEGREE.test(degree)) [degree, school] = ["", degree];
    return { degree, school, location: place, year: when, minor, gpa, notes: [...extra, ...notes].join("\n") };
}

/* Text sections */

function readParagraphs(lines) {
    const right = Math.max(...lines.map((l) => l.end));
    const width = right - Math.min(...lines.map((l) => l.x));
    const out = [];
    lines.forEach((line, i) => {
        const before = lines[i - 1];
        const mark = line.text.match(BULLET);
        const text = mark ? line.text.slice(mark[0].length) : line.text;
        if (i > 0 && !mark && before.end > right - width * 0.25) out.push(join(out.pop(), text));
        else out.push(text);
    });
    return out;
}

function readSkills(lines) {
    const label = /^[^:,]{2,45}:(?:\s|$)/;
    const right = Math.max(...lines.map((l) => l.end));
    const width = right - Math.min(...lines.map((l) => l.x));
    const labelled = lines.filter((l) => label.test(l.text.replace(BULLET, ""))).length > 1;
    const out = [];
    lines.forEach((line, i) => {
        const mark = BULLET.test(line.text);
        const text = line.segments.map((s) => s.text.replace(BULLET, "")).filter(Boolean)
            .reduce((a, b) => (/[:,]$/.test(a) ? `${a} ${b}` : `${a}, ${b}`));
        const wraps = i > 0 && !mark && !label.test(text)
            && (labelled || /,$/.test(out.at(-1)) || (lines[i - 1].end > right - width * 0.2 && width > 150));
        if (wraps) out.push(join(out.pop(), text));
        else out.push(text);
    });
    return out;
}

/** Returns null if no resume heading is found.
    pages: [{ width, height, items: [{ text, x, y, width, size, bold }], links }] */
export function parseLines(pages) {
    const lines = readingOrder(pages);
    const real = lines.filter(Boolean);
    const weight = new Map();
    for (const l of real) weight.set(l.size, (weight.get(l.size) ?? 0) + l.chars);
    const size = [...weight].sort((a, b) => b[1] - a[1])[0][0];
    const chars = (keep) => real.filter((l) => l.size === size && keep(l)).reduce((n, l) => n + l.chars, 0);
    const body = { size, bold: chars((l) => l.bold) > chars((l) => !l.bold) };

    const leftovers = [];
    const sections = groupSections(lines);
    if (sections.length === 1) return null;
    const of = (kind) => sections.filter((s) => s.kind === kind && s.lines.length);
    const entries = (kind, read) => of(kind).flatMap((s) => toEntries(s.lines, body).map(read));

    const data = {
        version: 1,
        contact: readContact([...sections[0].lines, ...of("contact").flatMap((s) => s.lines)], pages.flatMap((p) => p.links), leftovers),
        summary: of("summary").flatMap((s) => readParagraphs(s.lines)).join("\n"),
        // The PDF's own order is kept, whatever the dates say.
        experience: { sort: false, items: entries("experience", readExperience) },
        projects: { sort: false, items: entries("projects", readProject) },
        education: { sort: false, items: entries("education", readEducation) },
        skills: of("skills").flatMap((s) => readSkills(s.lines)).join("\n"),
    };
    for (const s of of("other")) leftovers.push([s.title, ...readParagraphs(s.lines)].join("\n"));
    return { data, leftovers };
}
