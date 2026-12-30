import { useEffect, useRef } from "react";

/* Prayer flags on a line, in their traditional order. Each flag is a damped
   spring pushed by the wind, and by the pointer when it passes close. */

const ORDER = ["sky", "air", "fire", "water", "earth"];
const FROM = [872, 566];
const TO = [1640, 452];
const SAG = 150;
const COUNT = 25;

const line = (t, sway) => [
    FROM[0] + (TO[0] - FROM[0]) * t,
    FROM[1] + (TO[1] - FROM[1]) * t + SAG * 4 * t * (1 - t) + sway * Math.sin(Math.PI * t),
];

function flagPath(i, angle, sway) {
    const a = line((i + 0.12) / COUNT, sway);
    const b = line((i + 0.94) / COUNT, sway);
    const h = 33;
    const dx = Math.sin(angle) * h;
    const dy = Math.cos(angle) * h;
    const belly = angle * 9;
    const p = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    return `M${p(...a)}L${p(...b)}Q${p(b[0] + dx * 0.3 - belly, b[1] + dy * 0.55)} ${p(b[0] + dx, b[1] + dy)}`
        + `Q${p((a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy + belly * 0.5)} ${p(a[0] + dx, a[1] + dy)}`
        + `Q${p(a[0] + dx * 0.3 - belly, a[1] + dy * 0.55)} ${p(...a)}Z`;
}

const ropePath = (sway) => "M" + Array.from({ length: 41 }, (_, i) => line(i / 40, sway).map((n) => n.toFixed(1)).join(" ")).join("L");

export default function Flags({ view }) {
    const svg = useRef(null);

    useEffect(() => {
        const el = svg.current;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
        const rope = el.querySelector(".rope");
        const flags = [...el.querySelectorAll(".flag")];
        const state = flags.map(() => ({ a: 0.2, v: 0 }));
        let frame = 0;
        let matrix = null;
        let last = null;

        const tick = (now) => {
            const t = now / 1000;
            const sway = Math.sin(t * 0.9) * 5;
            rope.setAttribute("d", ropePath(sway));
            state.forEach((s, i) => {
                const gust = 0.24 + 0.2 * Math.sin(t * 1.1 - i * 0.32) + 0.12 * Math.sin(t * 2.7 - i * 0.75);
                s.v = (s.v + (gust - s.a) * 0.05) * 0.93;
                s.a = Math.max(-1.3, Math.min(1.3, s.a + s.v));
                flags[i].setAttribute("d", flagPath(i, s.a, sway));
            });
            frame = requestAnimationFrame(tick);
        };
        const refresh = () => {
            matrix = null;
        };
        const move = (e) => {
            if (!frame) return;
            matrix ??= el.getScreenCTM()?.inverse();
            if (!matrix) return;
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
            if (last) {
                const push = Math.max(-40, Math.min(40, p.x - last.x));
                state.forEach((s, i) => {
                    const [x, y] = line((i + 0.5) / COUNT, 0);
                    const near = 1 - Math.hypot(p.x - x, p.y - y - 16) / 110;
                    if (near > 0) s.v += push * near * 0.006;
                });
            }
            last = p;
        };
        const watcher = new IntersectionObserver(([entry]) => {
            cancelAnimationFrame(frame);
            frame = entry.isIntersecting ? requestAnimationFrame(tick) : 0;
        });
        watcher.observe(el);
        window.addEventListener("pointermove", move, { passive: true });
        window.addEventListener("scroll", refresh, { passive: true });
        window.addEventListener("resize", refresh);
        return () => {
            watcher.disconnect();
            cancelAnimationFrame(frame);
            window.removeEventListener("pointermove", move);
            window.removeEventListener("scroll", refresh);
            window.removeEventListener("resize", refresh);
        };
    }, [view]);

    return (
        <svg ref={svg} className="layer" data-depth="1" viewBox={view.join(" ")} preserveAspectRatio="xMidYMax slice">
            <path className="pole" d="M868 552h8l3 330h-14Z" />
            <path className="rope" d={ropePath(0)} />
            {Array.from({ length: COUNT }, (_, i) => (
                <path key={i} className={`flag ${ORDER[i % 5]}`} d={flagPath(i, 0.2, 0)} />
            ))}
        </svg>
    );
}
