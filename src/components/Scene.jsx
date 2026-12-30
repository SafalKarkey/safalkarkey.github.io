import { useEffect, useId, useRef } from "react";
import Flags from "./Flags.jsx";
import { VIEW, VIEW_NARROW, useNarrow } from "./view.js";

/* The range north of Pokhara, drawn from code. Light comes from the right,
   where the sun rises when you face the mountains, so left faces are in shade. */

function random(seed) {
    let s = seed;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

// Subdivide between control points, nudging each midpoint, to roughen a ridge.
function roughen(points, amount, seed, depth = 4) {
    const rnd = random(seed);
    let line = points;
    for (let d = 0; d < depth; d++) {
        const next = [line[0]];
        for (let i = 1; i < line.length; i++) {
            const [ax, ay] = line[i - 1];
            const [bx, by] = line[i];
            const len = Math.hypot(bx - ax, by - ay);
            next.push(
                [(ax + bx) / 2 + (rnd() - 0.5) * len * amount * 0.5, (ay + by) / 2 + (rnd() - 0.5) * len * amount],
                [bx, by]
            );
        }
        line = next;
    }
    return line;
}

const draw = (pts) => "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
const FLOOR = 960;
const ground = (pts) => `${draw(pts)}L${pts.at(-1)[0]} ${FLOOR}L${pts[0][0]} ${FLOOR}Z`;

function snowRange(controls, seed) {
    const rnd = random(seed);
    const ridge = roughen(controls, 0.3, seed);
    const per = 16; // segments per control pair at depth 4
    const shade = [];
    const ribs = [];
    controls.forEach(([x, y], i) => {
        const prev = controls[i - 1];
        const next = controls[i + 1];
        if (!prev || !next || y > prev[1] || y > next[1]) return;
        // Shaded face: summit, left along the ridge to the col, then back up a crooked spine.
        const face = ridge.slice((i - 1) * per, i * per + 1).reverse();
        const drop = FLOOR - 160 - y; // the haze swallows the lower edge
        const spine = roughen(
            [[x, y], [x + 12, y + drop * 0.12], [x - 14, y + drop * 0.27], [x + 26, y + drop * 0.46], [x - 6, y + drop * 0.7], [x + 30, y + drop]],
            0.34, seed + i * 31, 3
        );
        shade.push(draw([...face, [prev[0] - 70, y + drop], ...spine.slice().reverse()]) + "Z");
        // Gullies on both faces, longer near the summit.
        for (let k = 0; k < 11; k++) {
            const side = k % 3 === 0 ? -1 : 1;
            const at = spine[Math.floor((0.05 + (k / 11) * 0.5) * (spine.length - 1))];
            const len = 46 + rnd() * 74;
            const tip = [at[0] + side * len * (0.55 + rnd() * 0.4), at[1] + len];
            const rib = roughen([at, tip], 0.3, seed + k * 7 + i, 2);
            const back = roughen([[tip[0] - side * 4, tip[1] + 6], [at[0] - side * 3, at[1] + 26 + rnd() * 18]], 0.3, seed + k * 11 + i, 2);
            ribs.push({ d: draw([...rib, ...back]) + "Z", lit: side < 0 });
        }
    });
    return { body: ground(ridge), shade: shade.join(""), dark: ribs.filter((r) => !r.lit).map((r) => r.d).join(""), light: ribs.filter((r) => r.lit).map((r) => r.d).join("") };
}

function forest(controls, seed, min, max) {
    const rnd = random(seed);
    const ridge = roughen(controls, 0.12, seed);
    let trees = "";
    for (let i = 1; i < ridge.length; i++) {
        const [ax, ay] = ridge[i - 1];
        const [bx, by] = ridge[i];
        for (let x = ax; x < bx; x += min * 0.32 + rnd() * min * 0.5) {
            const y = ay + ((x - ax) / (bx - ax || 1)) * (by - ay) + 5;
            const h = min + rnd() * rnd() * (max - min);
            const w = h * 0.2;
            trees += `M${(x - w).toFixed(1)} ${y.toFixed(1)}l${(w * 0.6).toFixed(1)} ${(-h * 0.45).toFixed(1)}l${(-w * 0.2).toFixed(1)} 0L${x.toFixed(1)} ${(y - h).toFixed(1)}l${(w * 0.6).toFixed(1)} ${(h * 0.55).toFixed(1)}l${(-w * 0.2).toFixed(1)} 0l${(w * 0.6).toFixed(1)} ${(h * 0.45).toFixed(1)}Z`;
        }
    }
    return ground(ridge) + trees;
}

const FAR = snowRange([[-40, 600], [90, 560], [190, 595], [330, 535], [430, 575], [590, 500], [700, 545], [830, 440], [930, 490], [1200, 420], [1310, 470], [1440, 385], [1540, 450], [1660, 410]], 77);
// Annapurna South, Hiunchuli, then the double summit of Machapuchare.
const MAIN = snowRange([[-40, 660], [130, 590], [250, 630], [430, 548], [540, 605], [670, 530], [800, 590], [1052, 196], [1068, 226], [1092, 206], [1290, 520], [1390, 455], [1480, 520], [1660, 430]], 4242);
const HILL_A = ground(roughen([[-40, 660], [200, 610], [420, 680], [700, 625], [930, 690], [1180, 620], [1400, 670], [1660, 600]], 0.16, 19));
const HILL_B = ground(roughen([[-40, 700], [260, 735], [520, 675], [820, 745], [1080, 700], [1340, 740], [1660, 670]], 0.14, 58));
const TREES = forest([[-40, 770], [180, 742], [460, 800], [760, 775], [1050, 812], [1340, 770], [1660, 742]], 91, 16, 40);
const NEAR = forest([[-40, 838], [200, 862], [520, 850], [760, 832], [880, 826], [1040, 850], [1320, 868], [1660, 832]], 12, 9, 22);

const rndStar = random(2024);
const STARS = Array.from({ length: 150 }, () => [rndStar() * 1600, rndStar() ** 1.3 * 470, 0.5 + rndStar() ** 3 * 1.7])
    .filter(([x, y]) => x > 780 || y < 80); // keep the sky behind the text clear
const rndLamp = random(31);
const LAMPS = Array.from({ length: 46 }, () => {
    const x = 180 + rndLamp() * 1300;
    return [x, 735 + rndLamp() * 45, 1 + rndLamp() * 1.3];
});

function Layer({ depth, view, children }) {
    return (
        <svg className="layer" data-depth={depth} viewBox={view.join(" ")} preserveAspectRatio="xMidYMax slice">
            {children}
        </svg>
    );
}

export default function Scene({ live = false }) {
    const id = useId();
    const root = useRef(null);
    const narrow = useNarrow();
    const view = narrow ? VIEW_NARROW : VIEW;

    useEffect(() => {
        if (!live || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
        const el = root.current;
        const layers = [...el.querySelectorAll(".layer")];
        const glow = el.querySelector(".glow");
        const start = performance.now();
        let frame = 0;
        let px = 0;
        let tx = 0;
        // First light touches the summits, then runs down the faces.
        const tick = (now) => {
            frame = 0;
            const t = Math.min(1, (now - start) / 3200);
            const eased = 1 - (1 - t) ** 3;
            glow.setAttribute("y1", 150 + eased * 90);
            glow.setAttribute("y2", 230 + eased * 470);
            px += (tx - px) * 0.08;
            const y = window.scrollY;
            if (y < window.innerHeight * 1.2) {
                for (const l of layers) {
                    const d = Number(l.dataset.depth);
                    l.style.transform = `translate3d(${(px * d * -16).toFixed(2)}px, ${(y * (1 - d) * 0.42).toFixed(1)}px, 0) scale(1.03)`;
                }
            }
            if (t < 1 || Math.abs(tx - px) > 0.002) ask();
        };
        const ask = () => {
            if (!frame) frame = requestAnimationFrame(tick);
        };
        const move = (e) => {
            if (e.pointerType !== "mouse") return;
            tx = e.clientX / window.innerWidth - 0.5;
            ask();
        };
        ask();
        window.addEventListener("scroll", ask, { passive: true });
        window.addEventListener("pointermove", move, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", ask);
            window.removeEventListener("pointermove", move);
        };
    }, [live]);

    return (
        <div className="scene" ref={root} aria-hidden="true">
            <Layer depth={0.05} view={view}>
                <defs>
                    <radialGradient id={`${id}sun`}>
                        <stop offset="0" style={{ stopColor: "var(--sun)" }} stopOpacity="0.95" />
                        <stop offset="1" style={{ stopColor: "var(--sun)" }} stopOpacity="0" />
                    </radialGradient>
                </defs>
                <g className="stars">
                    {[0, 1, 2].map((g) => (
                        <g key={g} className="twinkle" style={{ "--g": g }}>
                            {STARS.filter((_, i) => i % 3 === g).map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
                        </g>
                    ))}
                    <path className="meteor" d="M0 0L-150 -52" />
                    <path className="meteor second" d="M0 0L-110 -44" />
                </g>
                <circle className="sunglow" cx="1330" cy="470" r="520" fill={`url(#${id}sun)`} />
                {!live && <path className="moon" d="M1370 118a40 40 0 1 0 38 56a32 32 0 1 1 -38 -56Z" />}
            </Layer>
            <Layer depth={0.15} view={view}>
                <path d={FAR.body} className="far" />
                <path d={FAR.shade} className="far-shade" />
            </Layer>
            <Layer depth={0.3} view={view}>
                <defs>
                    <linearGradient id={`${id}lit`} className="glow" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="240" y2="700">
                        <stop offset="0" style={{ stopColor: "var(--snow)" }} />
                        <stop offset="0.45" style={{ stopColor: "var(--alpen)" }} />
                        <stop offset="1" style={{ stopColor: "var(--shade)" }} />
                    </linearGradient>
                    <linearGradient id={`${id}haze`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="470" y2="690">
                        <stop offset="0" style={{ stopColor: "var(--haze)" }} stopOpacity="0" />
                        <stop offset="1" style={{ stopColor: "var(--haze)" }} stopOpacity="0.95" />
                    </linearGradient>
                </defs>
                <path d={MAIN.body} fill={`url(#${id}lit)`} />
                <path d={MAIN.shade} className="main-shade" />
                <path d={MAIN.dark} className="main-shade" />
                <path d={MAIN.light} className="main-light" />
                <path d={MAIN.body} fill={`url(#${id}haze)`} />
            </Layer>
            <Layer depth={0.5} view={view}><path d={HILL_A} className="hill-a" /></Layer>
            <Layer depth={0.65} view={view}>
                <path d={HILL_B} className="hill-b" />
                <g className="lamps">
                    {/* Ten strips of the valley, lit one after another so each beat travels across it. */}
                    {Array.from({ length: 10 }, (_, g) => (
                        <g key={g} className="beat" style={{ "--g": g }}>
                            {LAMPS.filter(([x]) => Math.floor((x - 180) / 130) === g).map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
                        </g>
                    ))}
                </g>
            </Layer>
            <Layer depth={0.82} view={view}><path d={TREES} className="trees" /></Layer>
            {live && <Flags view={view} />}
            <Layer depth={1} view={view}><path d={NEAR} className="near" /></Layer>
        </div>
    );
}
