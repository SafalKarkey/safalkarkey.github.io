import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ContactForm, EducationForm, ExperienceForm, ProjectForm, SkillsForm, SummaryForm } from "./Forms.jsx";
import ItemList from "./ItemList.jsx";
import Paper from "./Paper.jsx";
import Preview from "./Preview.jsx";
import { STORAGE_KEY, blankResume, fileName, hasContent, loadResume, parseResume } from "./model.js";

const TABS = [
    ["contact", "Contact"],
    ["experience", "Experience"],
    ["projects", "Projects"],
    ["education", "Education"],
    ["skills", "Skills"],
    ["summary", "Summary"],
    ["preview", "Finish up and preview"],
];

const LISTS = {
    experience: { noun: "Experience", Form: ExperienceForm, title: "role", detail: "company", sortable: true },
    projects: { noun: "Project", Form: ProjectForm, title: "name", detail: "organisation" },
    education: { noun: "Education", Form: EducationForm, title: "degree", detail: "school", sortable: true },
};

const SAVE_DELAY = 400;
const MAX_FILE = 2_000_000;

const subscribeHash = (fn) => {
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
};

function useTab() {
    const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1));
    return TABS.some(([id]) => id === hash) ? hash : "contact";
}

/** Keep the resume in local storage. Returns [resume, setResume, status]. */
function useSavedResume() {
    const [resume, setResume] = useState(loadResume);
    const [status, setStatus] = useState("");
    const stored = useRef(null); // the text last known to be in storage
    const latest = useRef(resume);

    const save = useCallback(() => {
        const json = JSON.stringify(latest.current);
        if (json === stored.current) return;
        try {
            localStorage.setItem(STORAGE_KEY, json);
            stored.current = json;
            setStatus("saved");
        } catch {
            setStatus("failed");
        }
    }, []);

    useEffect(() => {
        latest.current = resume;
        // Nothing has changed yet on first render, so there is nothing to write.
        if (stored.current === null) stored.current = JSON.stringify(resume);
        const timer = setTimeout(save, SAVE_DELAY);
        return () => clearTimeout(timer);
    }, [resume, save]);

    useEffect(() => {
        // Another tab saved: follow it, so the two do not overwrite each other.
        const onStorage = (e) => {
            if (e.key !== STORAGE_KEY || !e.newValue) return;
            try {
                const next = parseResume(e.newValue);
                stored.current = JSON.stringify(next);
                setResume(next);
            } catch {
                // Not readable: keep what is on screen.
            }
        };
        window.addEventListener("pagehide", save);
        window.addEventListener("storage", onStorage);
        return () => {
            window.removeEventListener("pagehide", save);
            window.removeEventListener("storage", onStorage);
        };
    }, [save]);

    return [resume, setResume, status];
}

export default function ResumeApp() {
    const tab = useTab();
    const [resume, setResume, status] = useSavedResume();
    const [night, setNight] = useState(() => document.documentElement.dataset.theme === "dark");
    const [importError, setImportError] = useState("");
    const tabs = useRef(null);
    const filled = hasContent(resume);

    // Start each section at its top, with its tab in view on narrow screens.
    useEffect(() => {
        const strip = tabs.current;
        const link = strip.querySelector("[aria-current]");
        strip.scrollLeft = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
        window.scrollTo({ top: 0, behavior: "instant" });
    }, [tab]);

    // Browsers offer the page title as the PDF's file name.
    useEffect(() => {
        const title = document.title;
        const before = () => { document.title = fileName(resume); };
        const after = () => { document.title = title; };
        window.addEventListener("beforeprint", before);
        window.addEventListener("afterprint", after);
        return () => {
            window.removeEventListener("beforeprint", before);
            window.removeEventListener("afterprint", after);
        };
    }, [resume]);

    const toggleTheme = () => {
        const next = night ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
            localStorage.setItem("portfolio-mode", next);
        } catch {
            // Storage can be blocked; the choice then lasts for this visit.
        }
        setNight(!night);
    };

    const patch = (key) => (value) =>
        setResume((r) => ({ ...r, [key]: typeof value === "object" ? { ...r[key], ...value } : value }));

    const exportFile = () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(resume, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `${fileName(resume)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const importFile = async (file) => {
        setImportError("");
        try {
            if (file.size > MAX_FILE) throw new Error("Too large");
            const next = parseResume(await file.text());
            if (filled && !window.confirm("Replace the resume you are editing with this file?")) return;
            setResume(next);
            window.location.hash = "preview";
        } catch {
            setImportError(`${file.name} is not a resume exported from this page. Your current resume is unchanged.`);
        }
    };

    const startOver = () => {
        if (!window.confirm("Erase this resume and start with a blank one? Export it first if you want to keep it.")) return;
        setResume(blankResume());
        window.location.hash = "contact";
    };

    const position = TABS.findIndex(([id]) => id === tab);
    const next = TABS[position + 1];
    const list = LISTS[tab];

    return (
        <>
            <div className="editor">
                <header className="bar">
                    <a className="home" href="/">Safal Karki</a>
                    <h1>Resume builder</h1>
                    <p className={`status ${status}`} role="status">
                        {status === "saved" && "Saved in this browser"}
                        {status === "failed" && "Not saved: this browser is blocking storage. Export your resume to keep it."}
                    </p>
                    <button type="button" className="icon" onClick={toggleTheme} aria-label={night ? "Switch to daylight" : "Switch to night"}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            {night ? (
                                <path d="M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
                            ) : (
                                <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
                            )}
                        </svg>
                    </button>
                </header>

                <nav className="tabs" ref={tabs} aria-label="Resume sections">
                    {TABS.map(([id, label]) => (
                        <a key={id} href={`#${id}`} aria-current={id === tab ? "page" : undefined}>{label}</a>
                    ))}
                </nav>

                <main>
                    {tab === "contact" && (
                        <ContactForm value={resume.contact} onChange={patch("contact")}>
                            {!filled && <ImportButton label="Import a saved resume" onFile={importFile} />}
                        </ContactForm>
                    )}
                    {list && (
                        <ItemList key={tab} section={tab} {...list} value={resume[tab]} onChange={patch(tab)} />
                    )}
                    {tab === "skills" && <SkillsForm value={resume.skills} onChange={patch("skills")} />}
                    {tab === "summary" && <SummaryForm value={resume.summary} onChange={patch("summary")} />}
                    {tab === "preview" && (
                        <Preview style={resume.style} onStyle={patch("style")} filled={filled} onExport={exportFile} onStartOver={startOver}>
                            <ImportButton label="Import" onFile={importFile} />
                        </Preview>
                    )}
                    {importError && <p className="error" role="alert">{importError}</p>}
                    {next && <a className="btn solid next" href={`#${next[0]}`}>Next: {next[1]}</a>}
                </main>
            </div>
            <Paper resume={resume} shown={tab === "preview"} />
        </>
    );
}

function ImportButton({ label, onFile }) {
    const input = useRef(null);
    return (
        <>
            <button type="button" className="btn" onClick={() => input.current.click()}>{label}</button>
            <input
                ref={input}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                    const [file] = e.target.files;
                    e.target.value = ""; // so the same file can be chosen again
                    if (file) onFile(file);
                }}
            />
        </>
    );
}
