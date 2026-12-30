import { useEffect, useState } from "react";

/* The Easter egg: press the moon and it tells you what it saw. */
export default function Moon({ ip }) {
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        if (!seen) return undefined;
        const timer = setTimeout(() => setSeen(false), 8000);
        return () => clearTimeout(timer);
    }, [seen]);
    return (
        <div className="moon-spot">
            <button type="button" className="moon-button" aria-label="Press the light in the sky" aria-expanded={seen} onClick={() => setSeen(!seen)}>
                <span className="halo" />
                <span className="halo late" />
                <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M44 8a43 43 0 1 0 48 62a36 36 0 1 1 -48 -62Z" /></svg>
            </button>
            <p className="moon-log" role="status">
                {seen && (
                    <span>
                        {ip ? <>I see you, <code>{ip}</code>. Your visit is in the log.</> : "Too cloudy tonight. I can't see your address."}
                    </span>
                )}
            </p>
        </div>
    );
}
