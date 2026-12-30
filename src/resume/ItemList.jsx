import { useState } from "react";
import { Switch } from "./Forms.jsx";
import { blankItem, copyItem, itemHasContent, orderedItems } from "./model.js";

/** A section made of entries: the list on the left, the selected entry's form on the right. */
export default function ItemList({ section, noun, Form, title, detail, sortable, value, onChange }) {
    const items = orderedItems(section, value);
    const [picked, setPicked] = useState(items[0]?.id);
    const index = Math.max(0, items.findIndex((i) => i.id === picked));
    const item = items[index];
    const sorted = sortable && value.sort;
    const name = (it, i) => it[title].trim() || `${noun} ${i + 1}`;

    const add = () => {
        const fresh = blankItem(section);
        onChange({ items: [...value.items, fresh] });
        setPicked(fresh.id);
    };
    const duplicate = () => {
        const copy = copyItem(item);
        const at = value.items.indexOf(item) + 1;
        onChange({ items: value.items.toSpliced(at, 0, copy) });
        setPicked(copy.id);
    };
    const remove = () => {
        if (itemHasContent(section, item) && !window.confirm(`Delete ${name(item, index)}?`)) return;
        onChange({ items: value.items.filter((i) => i !== item) });
        setPicked((items[index + 1] ?? items[index - 1])?.id);
    };
    const move = (step) => onChange({ items: items.toSpliced(index, 1).toSpliced(index + step, 0, item) });
    const edit = (change) => onChange({ items: value.items.map((i) => (i === item ? { ...i, ...change } : i)) });

    return (
        <div className="split">
            <aside className="panel list">
                <div className="panel-head">
                    <h2>{noun === "Project" ? "Projects" : noun}</h2>
                    <button type="button" className="icon" onClick={add} aria-label={`Add ${noun.toLowerCase()}`}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
                    </button>
                </div>
                <ol>
                    {items.map((it, i) => (
                        <li key={it.id}>
                            <button type="button" aria-current={i === index ? "true" : undefined} onClick={() => setPicked(it.id)}>
                                <strong>{name(it, i)}</strong>
                                <span>{it[detail].trim() || "No details yet"}</span>
                            </button>
                        </li>
                    ))}
                </ol>
                {/* Switching sorting off keeps the order on screen, ready to rearrange. */}
                {sortable && <Switch label="Sort by date" checked={value.sort} onChange={(sort) => onChange(sort ? { sort } : { sort, items })} />}
            </aside>

            <section className="panel">
                {item ? (
                    <>
                        <div className="panel-head">
                            <h2>{name(item, index)}</h2>
                            <div className="tools">
                                {!sorted && items.length > 1 && (
                                    <>
                                        <button type="button" onClick={() => move(-1)} disabled={index === 0}>Move up</button>
                                        <button type="button" onClick={() => move(1)} disabled={index === items.length - 1}>Move down</button>
                                    </>
                                )}
                                <button type="button" onClick={duplicate}>Duplicate</button>
                                <button type="button" onClick={remove}>Delete</button>
                            </div>
                        </div>
                        <Form key={item.id} item={item} onChange={edit} />
                    </>
                ) : (
                    <div className="empty">
                        <p>This section is empty, so it is left off the resume.</p>
                        <button type="button" className="btn" onClick={add}>Add {noun.toLowerCase()}</button>
                    </div>
                )}
            </section>
        </div>
    );
}
