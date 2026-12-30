import { useId } from "react";
import { MONTHS, joinDate, linkedinHandle, splitDate } from "./model.js";

function Field({ label, hint, value, onChange, area, wide, aside, prefix, ...input }) {
    const id = useId();
    const Tag = area ? "textarea" : "input";
    const control = (
        <Tag
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={hint ? `${id}-hint` : undefined}
            {...input}
        />
    );
    return (
        <div className={`field${wide || area ? " wide" : ""}`}>
            <div className="label">
                <label htmlFor={id}>{label}</label>
                {aside}
            </div>
            {prefix ? <div className="prefixed"><span aria-hidden="true">{prefix}</span>{control}</div> : control}
            {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
        </div>
    );
}

export function Switch({ label, checked, onChange }) {
    return (
        <label className="switch">
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        </label>
    );
}

function MonthYear({ label, value, onChange, disabled }) {
    const { year, month } = splitDate(value);
    return (
        <div className="month-year" role="group" aria-label={label}>
            <select aria-label={`${label} month`} value={month} disabled={disabled} onChange={(e) => onChange(joinDate(year, e.target.value))}>
                <option value="">Month</option>
                {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
            </select>
            <input
                aria-label={`${label} year`}
                inputMode="numeric"
                placeholder="Year"
                value={year}
                disabled={disabled}
                onChange={(e) => onChange(joinDate(e.target.value.replace(/\D/g, "").slice(0, 4), month))}
            />
        </div>
    );
}

export function ContactForm({ value, onChange, children }) {
    const bind = (key) => ({ value: value[key], onChange: (v) => onChange({ [key]: v }) });
    return (
        <section className="panel">
            <div className="panel-head">
                <h2>Contact</h2>
                {children}
            </div>
            <div className="fields">
                <Field label="Full name" autoComplete="name" placeholder="Maya Gurung" {...bind("name")} />
                <Field label="Email address" type="email" autoComplete="email" placeholder="maya@example.com" {...bind("email")} />
                <Field label="Phone number" type="tel" autoComplete="tel" placeholder="+977 98XXXXXXXX" {...bind("phone")} />
                <Field
                    label="LinkedIn"
                    prefix="linkedin.com/in/"
                    placeholder="maya-gurung"
                    autoCapitalize="none"
                    spellCheck={false}
                    {...bind("linkedin")}
                    onBlur={(e) => onChange({ linkedin: linkedinHandle(e.target.value) })}
                />
                <Field label="Job title" autoComplete="organization-title" placeholder="Security Engineer" {...bind("jobTitle")} />
                <Field label="Website or other link" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="example.com" {...bind("website")} />
                <Field
                    label="Country"
                    autoComplete="country-name"
                    placeholder="Nepal"
                    {...bind("country")}
                    aside={<Switch label="Show on resume" checked={value.showCountry} onChange={(v) => onChange({ showCountry: v })} />}
                />
                <Field
                    label="State or province"
                    autoComplete="address-level1"
                    placeholder="Bagmati"
                    {...bind("state")}
                    aside={<Switch label="Show on resume" checked={value.showState} onChange={(v) => onChange({ showState: v })} />}
                />
            </div>
        </section>
    );
}

export function ExperienceForm({ item, onChange }) {
    const bind = (key) => ({ value: item[key], onChange: (v) => onChange({ [key]: v }) });
    return (
        <div className="fields">
            <Field wide label="What was your role?" placeholder="Security Analyst" {...bind("role")} />
            <Field wide label="Which company was it?" placeholder="Himal Systems" {...bind("company")} />
            <div className="field">
                <div className="label"><span>Started</span></div>
                <MonthYear label="Started" {...bind("start")} />
            </div>
            <div className="field">
                <div className="label">
                    <span>Ended</span>
                    <Switch label="I work here now" checked={item.present} onChange={(v) => onChange({ present: v })} />
                </div>
                <MonthYear label="Ended" disabled={item.present} {...bind("end")} />
            </div>
            <Field wide label="Where was it?" placeholder="Kathmandu, Nepal" {...bind("location")} />
            <Field
                area
                rows={8}
                label="What did you do there?"
                hint="Each line becomes a bullet point. Start with a verb, and add a number where you have one."
                placeholder={"Cut alert noise by 40% by moving detection rules into CI/CD.\nRan penetration tests on 12 client web apps."}
                {...bind("bullets")}
            />
        </div>
    );
}

export function ProjectForm({ item, onChange }) {
    const bind = (key) => ({ value: item[key], onChange: (v) => onChange({ [key]: v }) });
    return (
        <div className="fields">
            <Field wide label="What is the project called?" placeholder="Trail Weather Map" {...bind("name")} />
            <Field wide label="Who was it for?" placeholder="A company, school or event" {...bind("organisation")} />
            <Field
                area
                rows={6}
                label="What did you build?"
                hint="Each line becomes a bullet point."
                placeholder={"Built a map that shows live weather on 30 trekking routes.\nUsed React, Node.js and PostGIS."}
                {...bind("bullets")}
            />
        </div>
    );
}

export function EducationForm({ item, onChange }) {
    const bind = (key) => ({ value: item[key], onChange: (v) => onChange({ [key]: v }) });
    return (
        <div className="fields">
            <Field wide label="What is your degree or qualification, and major?" placeholder="Bachelor in Computer Engineering" {...bind("degree")} />
            <Field wide label="Where did you earn it?" placeholder="Institute of Engineering" {...bind("school")} />
            <Field label="Where is the institution?" placeholder="Kathmandu" {...bind("location")} />
            <Field label="When did you earn it?" placeholder="2025" {...bind("year")} />
            <Field label="Did you minor in anything?" placeholder="Mathematics" {...bind("minor")} />
            <Field label="GPA, if you want to show it" placeholder="3.8" {...bind("gpa")} />
            <Field area rows={4} label="Anything else to add?" hint="Each line becomes a bullet point." placeholder="Awarded a full scholarship for four years." {...bind("notes")} />
        </div>
    );
}

export function SkillsForm({ value, onChange }) {
    return (
        <section className="panel">
            <div className="panel-head"><h2>Skills</h2></div>
            <div className="fields">
                <Field
                    area
                    rows={12}
                    label="Which skills do you have?"
                    hint="Put each group on its own line, with a name and a colon in front if you like."
                    placeholder={"Cloud: AWS, Kubernetes, Docker\nLanguages: Python, TypeScript, Bash"}
                    value={value}
                    onChange={onChange}
                />
            </div>
        </section>
    );
}

export function SummaryForm({ value, onChange }) {
    return (
        <section className="panel">
            <div className="panel-head"><h2>Summary</h2></div>
            <div className="fields">
                <Field
                    area
                    rows={8}
                    label="Who are you, professionally?"
                    hint="Three or four sentences is plenty. It appears first on the resume."
                    placeholder="Security engineer with three years of experience in detection, cloud and penetration testing."
                    value={value}
                    onChange={onChange}
                />
            </div>
        </section>
    );
}
