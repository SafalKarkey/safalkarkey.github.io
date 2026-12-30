import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FONTS, PAPERS, formatRange, itemHasContent, lines, linkedinHandle, orderedItems, webLink } from "./model.js";

const ICONS = {
    place: "M12 1.1C7.6 1.1 4.1 4.6 4.1 9c0 5.4 7.1 13.3 7.4 13.7.3.3.8.3 1.1 0C12.9 22.400 20 14.400 20 9 19.900 4.600 16.400 1.100 12 1.100ZM12 13c-2.200 0-4-1.800-4-4s1.800-4 4-4 4 1.800 4 4-1.800 4-4 4Z",
    mail: "M20 8V6l-8 5-8-5v2l8 5 8-5ZM20 4c1.100 0 2 .9 2 2v12c0 1.100-.9 2-2 2H4c-1.100 0-2-.9-2-2V6c0-1.100.9-2 2-2h16Z",
    phone: "M19.500 0h-15C3.670 0 3 .670 3 1.500v21c0 .830.670 1.500 1.500 1.500h15c.830 0 1.500-.670 1.500-1.500v-21C21 .670 20.330 0 19.500 0ZM18 18H6V3h12v15Z",
    linkedin: "M20.500 2h-17C2.670 2 2 2.670 2 3.500v17c0 .830.670 1.500 1.500 1.500h17c.830 0 1.500-.670 1.500-1.500v-17c0-.830-.670-1.500-1.500-1.500ZM8 19H5V9.500h3V19ZM6.500 8.200a1.750 1.750 0 1 1 0-3.500 1.750 1.750 0 0 1 0 3.500ZM19 19h-3v-4.700c0-1.400-.5-2.200-1.600-2.200-1.200 0-1.900.8-1.900 2.200V19h-3V9.500h2.900v1.300c.5-.9 1.500-1.600 2.900-1.600 2.400 0 3.700 1.500 3.700 4.200V19Z",
    web: "M24 15.411c0-1.924-1.328-3.537-3.117-3.972C20.807 8.423 18.341 6 15.308 6c-1.776 0-3.358.832-4.379 2.127a3.150 3.150 0 0 0-2.478-1.218c-1.730 0-3.132 1.403-3.132 3.134 0 .151.011.299.032.444a4.600 4.600 0 0 0-.810-.074C2.033 10.413 0 12.447 0 14.956c0 2.509 2.033 4.543 4.541 4.543h15.381C22.175 19.495 24 17.666 24 15.410Z",
};

function Contact({ contact }) {
    const place = [contact.showState && contact.state, contact.showCountry && contact.country]
        .map((s) => s && s.trim()).filter(Boolean).join(", ");
    const email = contact.email.trim();
    const phone = contact.phone.trim();
    const handle = linkedinHandle(contact.linkedin);
    const site = webLink(contact.website);
    const entries = [
        place && { icon: "place", label: place },
        email && { icon: "mail", label: email, href: `mailto:${encodeURIComponent(email).replace("%40", "@")}` },
        phone && { icon: "phone", label: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` },
        handle && { icon: "linkedin", label: `linkedin.com/in/${handle}`, href: `https://www.linkedin.com/in/${encodeURIComponent(handle)}` },
        site && { icon: "web", ...site },
    ].filter(Boolean);
    if (!entries.length) return null;
    return (
        <p className="p-contact">
            {entries.map((e) => (
                <span key={e.icon}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d={ICONS[e.icon]} /></svg>
                    {e.href ? <a href={e.href} target="_blank" rel="noopener noreferrer">{e.label}</a> : e.label}
                </span>
            ))}
        </p>
    );
}

/** Parts of a line joined by spaced dots, as in "Institute of Engineering • 2025". */
function Dotted({ parts }) {
    return parts.map((part, i) => (
        <span key={i}>{i > 0 && <span className="p-dot"> • </span>}{part}</span>
    ));
}

const bullets = (value, key) =>
    lines(value).map((line, i) => ({ key: `${key}-b${i}`, node: <p className="p-bullet"><span>•</span>{line}</p> }));

function entry(item, first, title, sub, body) {
    const rest = bullets(body, item.id);
    return [
        {
            key: item.id,
            keep: rest.length > 0,
            node: (
                <div className={`p-entry${first ? " first" : ""}`}>
                    {title && <h3>{title}</h3>}
                    {sub}
                </div>
            ),
        },
        ...rest,
    ];
}

/** The resume as a flat list of blocks. `keep` ties a block to the one after it. */
function toBlocks(resume) {
    const { contact } = resume;
    const blocks = [];
    const section = (title, content) => {
        if (!content.length) return;
        blocks.push({ key: title, keep: true, node: <div className="p-section"><div className="p-divider" /><h2>{title}</h2></div> });
        blocks.push(...content);
    };
    const items = (name) => orderedItems(name, resume[name]).filter((i) => itemHasContent(name, i) || i.present);

    blocks.push({
        key: "header",
        node: (
            <header className="p-header">
                {contact.name.trim() && <h1>{contact.name.trim()}</h1>}
                {contact.jobTitle.trim() && <p className="p-job">{contact.jobTitle.trim()}</p>}
                <Contact contact={contact} />
            </header>
        ),
    });

    section("Summary", resume.summary.split("\n").map((s) => s.trim()).filter(Boolean)
        .map((line, i) => ({ key: `summary-${i}`, node: <p>{line}</p> })));

    section("Experience", items("experience").flatMap((item, i) => {
        const when = [formatRange(item), item.location.trim()].filter(Boolean).join(", ");
        const company = item.company.trim();
        return entry(item, i === 0, item.role.trim(), (company || when) && (
            <p className="p-company"><span>{company}</span><span>{when}</span></p>
        ), item.bullets);
    }));

    section("Project", items("projects").flatMap((item, i) =>
        entry(item, i === 0, item.name.trim(), item.organisation.trim() && <p className="p-sub">{item.organisation.trim()}</p>, item.bullets)));

    section("Education", items("education").flatMap((item, i) => {
        const minor = item.minor.trim() && `Minor in ${item.minor.trim()}`;
        const gpa = item.gpa.trim() && (/gpa/i.test(item.gpa) ? item.gpa.trim() : `${item.gpa.trim()} GPA`);
        const parts = [item.school.trim(), item.location.trim(), item.year.trim(), minor, gpa].filter(Boolean);
        return entry(item, i === 0, item.degree.trim(), parts.length > 0 && <p className="p-sub"><Dotted parts={parts} /></p>, item.notes);
    }));

    section("Skills", lines(resume.skills)
        .map((line, i) => ({ key: `skill-${i}`, node: <p className={i ? "p-skill" : undefined}>{line}</p> })));

    // The closing line. It is dropped rather than starting a page of its own.
    if (blocks.length > 1) blocks.push({ key: "end", optional: true, node: <div className="p-end"><div className="p-divider" /></div> });
    return blocks;
}

/** Fill pages in order, moving a kept block to the next page along with what it belongs to. */
function paginate(blocks, heights, room) {
    const pages = [[]];
    let used = 0;
    for (let i = 0; i < blocks.length;) {
        let end = i;
        while (blocks[end].keep && end < blocks.length - 1) end += 1;
        let height = 0;
        for (let j = i; j <= end; j += 1) height += heights[j];
        if (used + height > room && used > 0) {
            if (blocks[i].optional) break;
            pages.push([]);
            used = 0;
        }
        for (let j = i; j <= end; j += 1) pages.at(-1).push(blocks[j].key);
        used += height;
        i = end + 1;
    }
    return pages;
}

const MARGIN_Y = 49;
// Printing can round line heights a hair differently from the screen.
const SLACK = 2;

export default function Paper({ resume, shown }) {
    const { style } = resume;
    const paper = PAPERS[style.paper];
    const font = FONTS[style.font];
    const blocks = toBlocks(resume);
    const measure = useRef(null);
    const stage = useRef(null);
    const [pages, setPages] = useState([]);
    const [fontsLoaded, setFontsLoaded] = useState(0);
    const [zoom, setZoom] = useState(1);

    useEffect(() => {
        if (!font.query || document.querySelector(`link[data-font="${style.font}"]`)) return;
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.dataset.font = style.font;
        link.href = `https://fonts.googleapis.com/css2?family=${font.query}&display=swap`;
        document.head.append(link);
    }, [font, style.font]);

    // A web font arriving changes every line break, so measure again.
    useEffect(() => {
        const onLoad = () => setFontsLoaded((n) => n + 1);
        document.fonts.addEventListener("loadingdone", onLoad);
        return () => document.fonts.removeEventListener("loadingdone", onLoad);
    }, []);

    useLayoutEffect(() => {
        const heights = [...measure.current.children].map((el) => el.getBoundingClientRect().height);
        const next = paginate(toBlocks(resume), heights, paper.height - MARGIN_Y * 2 - SLACK);
        setPages((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    }, [resume, paper, fontsLoaded]);

    // Shrink the sheet to fit narrow screens. Print ignores this.
    useLayoutEffect(() => {
        const watcher = new ResizeObserver(([e]) => {
            if (e.contentRect.width) setZoom(Math.min(1.25, e.contentRect.width / paper.width));
        });
        watcher.observe(stage.current);
        return () => watcher.disconnect();
    }, [paper]);

    const vars = {
        "--s": `${style.size}px`,
        "--leading": style.leading,
        "--spacing": style.spacing,
        "--text": style.color,
        "--sheet-w": `${paper.width}px`,
        "--sheet-h": `${paper.height}px`,
        "--margin-y": `${MARGIN_Y}px`,
        "--family": `"${style.font}", ${font.fallback}`,
    };
    const byKey = new Map(blocks.map((b) => [b.key, b]));
    const className = `paper${style.dividers ? "" : " no-dividers"}`;

    return (
        <>
            <style>{`@page { size: ${paper.css}; margin: 0; }`}</style>
            <div className={`${className} measure`} style={vars} aria-hidden="true" inert ref={measure}>
                {blocks.map((b) => <div key={b.key} className="p-block">{b.node}</div>)}
            </div>
            <div className={`stage${shown ? "" : " print-only"}`} ref={stage}>
                <div className="sheets" style={{ zoom }}>
                    {pages.map((keys, i) => (
                        <section key={i} className={`${className} sheet`} style={vars} aria-label={`Page ${i + 1} of ${pages.length}`}>
                            {keys.map((k) => byKey.has(k) && <div key={k} className="p-block">{byKey.get(k).node}</div>)}
                        </section>
                    ))}
                </div>
            </div>
        </>
    );
}
