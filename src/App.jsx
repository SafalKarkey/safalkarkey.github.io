import { useEffect, useState } from "react";
import Moon from "./components/Moon.jsx";
import Scene from "./components/Scene.jsx";
import Synapse from "./components/Synapse.jsx";
import { useMotion } from "./components/useMotion.js";
import { EDUCATION, EMAIL, NAV, PROJECTS, QUOTES, SKILLS, SOCIALS, TIMELINE, USEFUL_LINKS } from "./data.js";

const nepalTime = () =>
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kathmandu", hour: "numeric", minute: "2-digit" }).format(new Date());

const external = { target: "_blank", rel: "noopener noreferrer" };

function Header({ night, onToggle }) {
    const [open, setOpen] = useState(false);
    const [solid, setSolid] = useState(false);
    const [active, setActive] = useState("");

    useEffect(() => {
        const onScroll = () => setSolid(window.scrollY > window.innerHeight * 0.7);
        const watcher = new IntersectionObserver(
            (entries) => entries.forEach((e) => {
                if (e.isIntersecting) setActive(e.target.id);
            }),
            { rootMargin: "-45% 0px -50% 0px" }
        );
        ["home", ...NAV.map((n) => n.id)].forEach((id) => watcher.observe(document.getElementById(id)));
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => {
            watcher.disconnect();
            window.removeEventListener("scroll", onScroll);
        };
    }, []);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            setOpen(false);
            document.getElementById("menu-button")?.focus();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open]);

    return (
        <header className={`top${solid || open ? " solid" : ""}`}>
            <a className="brand" href="#home" onClick={() => setOpen(false)}>Safal Karki</a>
            <nav id="menu" className={open ? "open" : ""} aria-label="Main">
                {NAV.map((n) => (
                    <a key={n.id} href={`#${n.id}`} aria-current={active === n.id ? "true" : undefined} onClick={() => setOpen(false)}>
                        {n.label}
                    </a>
                ))}
                <a href="/blog">Blog</a>
            </nav>
            <button type="button" className="icon" onClick={onToggle} aria-label={night ? "Switch to daylight" : "Switch to night"}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    {night ? (
                        <path d="M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
                    ) : (
                        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
                    )}
                </svg>
            </button>
            <button type="button" id="menu-button" className="icon menu-button" aria-expanded={open} aria-controls="menu" aria-label="Menu" onClick={() => setOpen(!open)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? "M5 5l14 14M19 5L5 19" : "M3 8h18M3 16h18"} /></svg>
            </button>
        </header>
    );
}

function Clock() {
    const [time, setTime] = useState(nepalTime);
    useEffect(() => {
        const timer = setInterval(() => setTime(nepalTime()), 5000);
        return () => clearInterval(timer);
    }, []);
    return <>{time}</>;
}

function Contact({ night }) {
    const [copied, setCopied] = useState("");
    const [quote, setQuote] = useState(0);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(EMAIL);
            setCopied("Copied");
        } catch {
            setCopied("Press and hold the address to copy it");
        }
        setTimeout(() => setCopied(""), 2500);
    };
    const [text, author] = QUOTES[quote];

    return (
        <footer className={`contact ${night ? "night" : "day"}`} id="contact">
            <Scene />
            <div className="contact-text">
                <h2>Need someone on watch?</h2>
                <p>
                    If you are hiring, collaborating, or exploring an idea that needs disciplined engineering execution,
                    write to me directly.
                </p>
                <a className="email" href={`mailto:${EMAIL}`}>{EMAIL}</a>
                <div className="actions">
                    <button type="button" className="btn solid" onClick={copy}>Copy address</button>
                    {SOCIALS.map((s) => <a key={s.label} className="btn" href={s.href} {...external}>{s.label}</a>)}
                </div>
                <p className="copied" role="status">{copied}</p>
            </div>
            <div className="foot">
                <nav className="useful" aria-labelledby="useful-title">
                    <h3 id="useful-title">Useful links</h3>
                    {USEFUL_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
                </nav>
                <button type="button" onClick={() => setQuote((quote + 1) % QUOTES.length)} title="Show another quote">
                    “{text}” {author}
                </button>
                <span>© {new Date().getFullYear()} Safal Karki</span>
            </div>
        </footer>
    );
}

function Timeline({ entries }) {
    return (
        <ol>
            {entries.map((t) => (
                <li key={t.title} className={t.now ? "now" : undefined}>
                    <p className="when">{t.when}</p>
                    <div>
                        <h3>{t.title}</h3>
                        <p className="where">{t.where}</p>
                        {t.points && <ul>{t.points.map((p) => <li key={p}>{p}</li>)}</ul>}
                    </div>
                </li>
            ))}
        </ol>
    );
}

export default function App() {
    const [night, setNight] = useState(() => document.documentElement.dataset.theme === "dark");
    const [ip, setIp] = useState(null);
    useMotion();

    // Served by the Cloudflare Pages Function in functions/ip.ts. Absent in dev.
    useEffect(() => {
        const abort = new AbortController();
        fetch("/ip", { signal: abort.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => data?.ip && setIp(data.ip))
            .catch(() => {});
        return () => abort.abort();
    }, []);

    const toggle = () => {
        const next = night ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
            localStorage.setItem("portfolio-mode", next);
        } catch {
            // Storage can be blocked; the choice then lasts for this visit.
        }
        setNight(!night);
    };

    return (
        <>
            <a className="skip" href="#about">Skip to content</a>
            <Header night={night} onToggle={toggle} />
            <main>
                <section className={`hero ${night ? "night" : "day"}`} id="home">
                    <Scene live />
                    <div className="hero-text">
                        <h1 aria-label="Safal Karki">
                            {["Safal", "Karki"].map((word, w) => (
                                <span key={word} className="word" aria-hidden="true">
                                    {[...word].map((c, i) => <span key={i} style={{ "--i": w * 5 + i }}>{c}</span>)}
                                </span>
                            ))}
                        </h1>
                        <p className="deva" lang="ne">सफल कार्की</p>
                        <p className="role">
                            AI security engineer in Nepal. I test LLM agents, map attack paths and turn what I find into defenses.
                        </p>
                        <div className="actions">
                            <a className="btn solid" href="#projects">See my work</a>
                            <a className="btn" href="/assets/Resume.pdf" download>Download resume</a>
                        </div>
                        <p className="clock"><Clock /> in Nepal</p>
                    </div>
                    <Moon ip={ip} />
                </section>

                <section className="band about" id="about">
                    <div className="about-text">
                        <h2>Most of security is paying attention</h2>
                        <p>
                            I approach defense with an attacker's mindset. I map multi-stage attack paths across web,
                            Active Directory, networks and virtualization, then turn them into hardening, detection
                            rules and remediation plans that engineering teams can act on.
                        </p>
                        <p>
                            Behind that is over a year of hands-on SecOps: SIEM detection tuning, vulnerability
                            assessment, network and firewall auditing, and cloud asset risk on AWS.
                        </p>
                        <p className="current">
                            Now an AI Security Engineer at <strong>Waft X</strong>, running adversarial tests against
                            production LLM agents.
                        </p>
                    </div>
                    <figure>
                        <img src="/assets/watching-the-range.webp" width="1200" height="1600" loading="lazy" alt="Safal seen from behind, looking across a lake in Pokhara towards snow-covered mountains" />
                        <figcaption>Pokhara, looking north at the range drawn above.</figcaption>
                    </figure>
                </section>

                <section className="band proton" aria-labelledby="proton-title">
                    {[0, 1, 5, 6].map((g) => <span key={g} className="ring" style={{ "--g": g }} aria-hidden="true" />)}
                    <h2 id="proton-title">Proton Mail lists me as a security contributor</h2>
                    <div>
                        <p>For helping improve Proton Mail security through responsible disclosure.</p>
                        <a className="btn" href="https://proton.me/blog/protonmail-security-contributors" {...external}>See the list</a>
                    </div>
                </section>

                <section className="band experience" id="experience">
                    <h2>Experience</h2>
                    <Timeline entries={TIMELINE} />
                    <h2 className="education">Education</h2>
                    <Timeline entries={EDUCATION} />
                </section>

                <section className="band skills" id="skills">
                    <h2>What I work with</h2>
                    <div className="skill-list">
                        {SKILLS.map((s) => (
                            <article key={s.name}>
                                <h3>{s.name}</h3>
                                <ul>{s.items.map((t) => <li key={t}>{t}</li>)}</ul>
                            </article>
                        ))}
                    </div>
                </section>

                <section className="band projects" id="projects">
                    <h2>Things I have built</h2>
                    <Synapse />
                    <div className="project-grid">
                        {PROJECTS.map((p) => (
                            <article key={p.name} className={p.img}>
                                <a className="shot" href={p.links[0][1]} {...external} tabIndex={-1} aria-hidden="true">
                                    <img src={`/assets/projects/${p.img}.webp`} width={p.w} height={p.h} alt={p.alt} loading="lazy" />
                                </a>
                                <h3>{p.name}</h3>
                                <p>{p.text}</p>
                                <p className="links">
                                    {p.links.map(([label, href]) => (
                                        <a key={label} href={href} {...external} aria-label={`${label}: ${p.name}`}>{label}</a>
                                    ))}
                                </p>
                            </article>
                        ))}
                    </div>
                </section>
            </main>
            <Contact night={night} />
        </>
    );
}
