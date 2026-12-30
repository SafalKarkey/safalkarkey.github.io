import { useId } from "react";
import { Switch } from "./Forms.jsx";
import { DEFAULT_STYLE, FONTS, LEADING, PAPERS, SIZE, SPACING } from "./model.js";

function Choice({ label, value, options, onChange }) {
    const id = useId();
    return (
        <div className="choice">
            <label htmlFor={id}>{label}</label>
            <select id={id} value={value} onChange={(e) => onChange(options[e.target.selectedIndex][0])}>
                {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
            </select>
        </div>
    );
}

const numbers = (list) => list.map((n) => [n, String(n)]);

export default function Preview({ style, onStyle, filled, onExport, onStartOver, children }) {
    const colorId = useId();
    const print = async () => {
        await document.fonts.ready;
        window.print();
    };
    const changed = Object.keys(DEFAULT_STYLE).some((k) => style[k] !== DEFAULT_STYLE[k]);

    return (
        <section className="panel">
            <div className="panel-head">
                <h2>Finish up</h2>
                <div className="actions">
                    <button type="button" className="btn solid" onClick={print} disabled={!filled}>Download PDF</button>
                    <button type="button" className="btn" onClick={onExport} disabled={!filled}>Export</button>
                    {children}
                    <button type="button" className="btn" onClick={onStartOver} disabled={!filled}>Start over</button>
                </div>
            </div>
            <p className="hint">
                {filled
                    ? "Download opens your print window: choose “Save as PDF” there. Export saves an editable copy, to back up or move to another browser. Import takes that copy, or an existing resume as a PDF."
                    : "Your resume is blank. Fill in a section, or import a PDF or a copy you exported earlier."}
            </p>
            <div className="toolbar" role="group" aria-label="Formatting">
                <Choice label="Font" value={style.font} options={Object.keys(FONTS).map((f) => [f, f])} onChange={(font) => onStyle({ font })} />
                <div className="choice" role="group" aria-label="Text size">
                    <span>Text size</span>
                    <div className="stepper">
                        <button type="button" aria-label="Smaller text" disabled={style.size <= SIZE.min} onClick={() => onStyle({ size: style.size - SIZE.step })}>−</button>
                        <output>{style.size}</output>
                        <button type="button" aria-label="Larger text" disabled={style.size >= SIZE.max} onClick={() => onStyle({ size: style.size + SIZE.step })}>+</button>
                    </div>
                </div>
                <Choice label="Line height" value={style.leading} options={numbers(LEADING)} onChange={(leading) => onStyle({ leading })} />
                <Choice label="Section spacing" value={style.spacing} options={numbers(SPACING)} onChange={(spacing) => onStyle({ spacing })} />
                <Choice label="Paper" value={style.paper} options={Object.entries(PAPERS).map(([k, p]) => [k, p.label])} onChange={(paper) => onStyle({ paper })} />
                <div className="choice">
                    <label htmlFor={colorId}>Text colour</label>
                    <input id={colorId} type="color" value={style.color} onChange={(e) => onStyle({ color: e.target.value })} />
                </div>
                <Switch label="Divider lines" checked={style.dividers} onChange={(dividers) => onStyle({ dividers })} />
                {changed && <button type="button" className="reset" onClick={() => onStyle(DEFAULT_STYLE)}>Reset formatting</button>}
            </div>
        </section>
    );
}
