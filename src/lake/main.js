import "./lake.css";
import { createGL } from "./gl.js";
import { DAM, LAKE_LOW, LAKE_TOP, PEAKS, PLACES } from "./geo.js";
import { Camera } from "./camera.js";
import { Renderer } from "./render.js";
import { Sound } from "./audio.js";
import { clamp, ease, mix, smooth } from "./math.js";
import { atHour, clockText, hourOf, sunMoon } from "./sky.js";
import { load } from "./data.js";
import { graphics, hint } from "./graphics.js";

// The valley from west to east through the old city, in metres: the loading bar fills it with water
const PROFILE = [1418,1403,1406,1387,1387,1380,1379,1391,1408,1423,1493,1471,1416,1370,1347,1329,1325,1338,1331,1296,1291,1293,1297,1295,1298,1291,1286,1301,1305,1306,1300,1293,1290,1294,1302,1297,1298,1306,1314,1317,1312,1299,1307,1317,1333,1335,1323,1330,1334,1327,1324,1328,1329,1312,1308,1310,1317,1320,1336,1353,1352,1363,1371,1372,1368,1358,1366,1356,1342,1334,1346,1342,1353,1362,1371,1368,1356,1363,1349,1359,1369,1374,1412,1514,1591,1650,1698,1733,1722,1753,1790,1772,1776,1770,1843,1928,2014,1974,1788,1638];

const $ = (id) => document.getElementById(id);
const canvas = $("view");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(pointer: coarse)").matches;
// Pauses run on the clock of the animation, so they stay in step with it on slow machines and in hidden tabs
const timers = new Set();
const wait = (s) => new Promise((done) => { timers.add({ left: s, done }); });
const linear = (t) => t;

const QUALITY = {
    high: { msaa: 4, dpr: 1.5, shadow: 1536, box: 2048, density: 1, range: 3.1, cityRange: 5200, reflect: true, traffic: 0.3, trees: 360, plans: 1050, treeFar: 1100, fancy: true, sharp: true },
    low: { msaa: 2, dpr: 1.25, shadow: 768, box: 1024, density: 0.7, range: 2.2, cityRange: 2600, reflect: true, traffic: 0.1, trees: 170, plans: 480, treeFar: 450, fancy: false, sharp: false },
    // graphics built into the processor
    light: { msaa: 2, dpr: 1, shadow: 1024, box: 1024, density: 0.55, range: 2, cityRange: 1500, reflect: true, traffic: 0.06, trees: 120, plans: 430, treeFar: 420, fancy: false, sharp: true, easy: true },
};

/* Everything the picture depends on */
const S = {
    ms: Date.now(), hour: 7.35, live: false, time: 0, level: LAKE_TOP, cut: 0, erode: 0, simOn: false, simReset: true, simSteps: 10,
    city: 0, wet: 1, stupa: 0, lotus: 1, mist: 0.9, mistTop: 1440, haze: 0.75, cirrus: 0.8, traffic: 1, blade: 0, fade: 0, flash: 0, shake: [0, 0], flood: 0,
};
const sound = new Sound();
let camera, view, step = "loading", scale = 1;

/* Move values of S over time. A later tween of the same value replaces the earlier one. */
const tweens = new Map();
function tween(goal, seconds, curve = ease) {
    return Promise.all(Object.entries(goal).map(([key, to]) => new Promise((done) => {
        tweens.get(key)?.done();
        if (!seconds) { S[key] = to; tweens.delete(key); done(); return; }
        tweens.set(key, { from: S[key], to, seconds, t: 0, curve, done });
    })));
}
function runTweens(dt) {
    for (const t of timers) if ((t.left -= dt) <= 0) { timers.delete(t); t.done(); }
    for (const [key, w] of tweens) {
        w.t = Math.min(1, w.t + dt / w.seconds);
        S[key] = mix(w.from, w.to, w.curve(w.t));
        if (w.t >= 1) { tweens.delete(key); w.done(); }
    }
}

const curve = (x, points) => {
    let i = 0;
    while (i < points.length - 2 && x > points[i + 1][0]) i++;
    const [[a, p], [b, q]] = [points[i], points[i + 1]];
    return mix(p, q, clamp((x - a) / (b - a)));
};

function light() {
    if (S.live) { S.ms = Date.now(); S.hour = hourOf(S.ms); }
    const sky = sunMoon(atHour(S.ms, S.hour));
    const e = (Math.asin(sky.sun[1]) * 180) / Math.PI;
    Object.assign(S, sky);
    S.elevation = e;
    S.sunE = e > -3 ? 1 : 0;
    S.glow = e > -19 ? 1 : 0;
    S.moonE = 0.0016 * sky.lit ** 1.4 * smooth(-0.03, 0.12, sky.moon[1]) * smooth(-1, -9, e);
    S.night = smooth(3, -5, e);
    S.cool = smooth(-5, -11, e);
    // the eye opens as the light goes; a bright moon closes it a little again
    S.exposure = 2 ** (curve(e, [[-18, 9.4], [-12, 9.4], [-8, 9.2], [-4, 8.3], [-1, 6.3], [3, 4.5], [10, 3.75], [25, 3.45], [60, 3.3]]) - 0.9 * smooth(0.0002, 0.0011, S.moonE));
    // lamps look about as bright at dusk as at midnight
    S.night *= Math.min(9, (680 / S.exposure) ** 0.8);
    const h = S.hour;
    S.lit = Math.min(1, S.night) * (h > 12 ? mix(0.5, 0.2, smooth(20.5, 23.8, h)) : mix(0.1, 0.34, smooth(4.5, 6.2, h)));
    // winter fog lies in the valley from before dawn until the sun has worked on it
    if (step === "free") { const f = h < 12 ? smooth(1, 5.5, h) * smooth(9.6, 7.4, h) : 0; S.mist += (0.42 * f - S.mist) * 0.06; S.mistTop = 1395; }
    S.traffic = h > 5 && h < 21 ? 1 : mix(0.12, 0.75, h >= 21 ? smooth(24, 21, h) : smooth(3.5, 5, h));
}

/* ---------- words and controls ---------- */

function say(text) {
    const el = $("line");
    if (el.textContent === text) return;
    el.classList.add("out");
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { el.textContent = text; el.classList.remove("out"); }, still ? 0 : 320);
}
function enter(name) {
    step = name;
    document.body.dataset.step = name;
}
function gauge() {
    const el = $("gauge");
    el.hidden = step !== "drain";
    if (el.hidden) return;
    el.firstChild.textContent = `${Math.round(S.level).toLocaleString("en")} m`;
    el.lastChild.textContent = "lake level above the sea";
}

let run = 0; // a new run of the story makes the old one stop at its next pause
const pause = async (mine, promise) => { await promise; if (mine !== run) throw new Error("replaced"); };
const quiet = (e) => { if (e.message !== "replaced") throw e; };

const GORGE = { x: DAM.at[0], y: 1400, z: DAM.at[1] };

async function openLake() {
    const mine = ++run;
    tweens.clear();
    Object.assign(S, { live: false, hour: 7.42, level: LAKE_TOP, cut: 0, erode: 0, simOn: false, simReset: true, city: 0, wet: 1, stupa: 0, lotus: 1, mist: 0.85, mistTop: 1425, fade: 0, haze: 0.7 });
    camera.free = false;
    camera.drift = false;
    $("dock").hidden = true;
    $("go").hidden = true;
    $("skip").hidden = false;
    enter("lake");
    say("This valley was once a lake. The story says a lotus shone on it.");
    const [hx, hy, hz] = view.hill;
    const near = { x: hx, y: hy + 75, z: hz };
    camera.to({ ...near, y: hy + 500, dist: 9500, yaw: 0.3, pitch: 0.17, fov: 0.62 }, 0);
    tween({ fade: 1 }, still ? 0.3 : 2.4);
    tween({ hour: 7.75 }, 14, linear);
    try {
        await pause(mine, still ? wait(6) : camera.to({ y: hy + 70, dist: 880, yaw: 0.12, pitch: 0.075 }, 12));
        say("Manjushri came to see it, and found one gorge that could let the water out.");
        tween({ hour: 9.3, mist: 0.16 }, still ? 0 : 8);
        await pause(mine, camera.to({ ...GORGE, y: 1395, dist: 2500, yaw: 0.36, pitch: 0.36, fov: 0.8 }, still ? 0 : 8, { lift: 2400 }));
        if (still) await pause(mine, wait(4));
        enter("sword");
        say(touch ? "Swipe across the wall of rock to cut it." : "Drag across the wall of rock to cut it.");
        $("go").textContent = "Swing the sword";
        $("go").hidden = false;
    } catch (e) { quiet(e); }
}

async function cutGorge() {
    if (step !== "sword") return;
    const mine = ++run;
    enter("cut");
    $("go").hidden = true;
    say("");
    sound.strike();
    Object.assign(S, { simOn: true, simReset: true, flash: still ? 0 : 1 });
    tween({ flash: 0 }, 0.9, linear);
    tween({ cut: 1 }, 0.9, (t) => 1 - (1 - t) ** 3);
    tween({ erode: 1 }, 15, (t) => t * t);
    tween({ flood: 1 }, 1.5);
    shock = still ? 0 : 1;
    try {
        await pause(mine, wait(1.8));
        say("The lake runs out through the gorge.");
        await pause(mine, camera.to({ dist: 3300, yaw: 0.95, pitch: 0.30, y: 1330 }, still ? 0 : 7));
        enter("drain");
        const [hx, hy, hz] = view.hill;
        tween({ level: LAKE_LOW }, 27, (t) => 1 - (1 - t) ** 1.5);
        tween({ hour: 11, mist: 0.02, haze: 0.45 }, 20);
        await pause(mine, wait(still ? 0 : 3.5));
        await pause(mine, camera.to({ x: hx + 1200, y: 1340, z: hz + 2800, dist: 11500, yaw: 0.12, pitch: 0.36, fov: 0.72 }, still ? 0 : 9, { lift: 2500 }));
        say("The bed of the lake dries, and rivers find their way across it.");
        await pause(mine, camera.to({ x: hx, y: hy, z: hz, dist: 900, yaw: 0.45, pitch: 0.2 }, still ? 0 : 9));
        say("The lotus comes to rest on its hill. People will call it Swayambhu.");
        tween({ lotus: 0 }, 5);
        tween({ stupa: 1 }, 5);
        sound.bell(196, 0.22, 9);
        tween({ wet: 0 }, 12);
        await pause(mine, wait(6));
        await rise(mine);
    } catch (e) { quiet(e); }
}

async function rise(mine) {
    enter("rise");
    S.simOn = false;
    tween({ flood: 0, level: LAKE_LOW }, 2);
    say("Towns grow on the good soil: Kathmandu, Patan, Bhaktapur.");
    tween({ hour: 16.1 }, 18);
    tween({ city: 1 }, 19, (t) => t ** 1.25);
    camera.to({ x: 0, y: 1330, z: 0, dist: 12500, yaw: 0.05, pitch: 0.5, fov: 0.72 }, still ? 0 : 9);
    await pause(mine, wait(still ? 5 : 9.2));
    say(`Then one city, of ${view.data.city.count.toLocaleString("en")} buildings and counting.`);
    camera.to({ x: -1400, z: -500, dist: 7200, yaw: -0.5, pitch: 0.33 }, still ? 0 : 11);
    await pause(mine, wait(10));
    // from the light of the story to the light outside, forwards through the day
    const now = hourOf(Date.now()), goal = now < S.hour ? now + 24 : now;
    say("Now the light turns to this very minute.");
    await pause(mine, tween({ hour: goal }, still ? 0 : 7));
    await today(mine, false);
}

async function today(mine = ++run, jump = true) {
    tweens.clear();
    Object.assign(S, { cut: 1, erode: 1, simOn: false, city: 1, wet: 0, stupa: 1, lotus: 0, level: LAKE_LOW, live: true, flood: 0, flash: 0, blade: 0, haze: 0.45, mist: 0.25, mistTop: 1390 });
    $("level").value = 0;
    if (jump) { S.fade = 0; tween({ fade: 1 }, still ? 0.3 : 1.6); camera.to({ x: -1400, y: 1340, z: -500, dist: 7200, yaw: -0.5, pitch: 0.33, fov: 0.72 }, 0); }
    enter("free");
    $("go").hidden = true;
    $("skip").hidden = true;
    $("dock").hidden = false;
    camera.free = true;
    camera.drift = !still;
    camera.idle = 0;
    say(`This is Kathmandu at ${clockText(hourOf(Date.now()))}. Go anywhere.`);
    clearTimeout(today.timer);
    today.timer = setTimeout(() => { if (step === "free" && mine === run) document.body.dataset.quiet = ""; }, 9000);
}

/* ---------- the sword, and looking around ---------- */

let shock = 0;
const pointers = new Map();
let pinch = null;

canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey });
    if (step === "sword") { view.stroke = [[e.clientX / innerWidth, e.clientY / innerHeight]]; tweens.delete("blade"); S.blade = 1; }
    if (camera?.free) { camera.held = true; camera.take(); camera.spin = [0, 0]; }
    pinch = null;
});
canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (step === "sword") {
        for (const q of e.getCoalescedEvents?.() ?? [e]) view.stroke.push([q.clientX / innerWidth, q.clientY / innerHeight]);
        [p.x, p.y] = [e.clientX, e.clientY];
        return;
    }
    if (!camera?.free) return;
    if (pointers.size === 2) {
        [p.x, p.y] = [e.clientX, e.clientY];
        const [a, b] = [...pointers.values()], now = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(a.y - b.y, a.x - b.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch) {
            camera.scale(pinch.d / Math.max(now.d, 1));
            let t = now.a - pinch.a;
            if (Math.abs(t) > 3) t = 0;
            camera.turn(-t, 0);
            camera.pan((now.x - pinch.x) / innerHeight, (now.y - pinch.y) / innerHeight);
        }
        pinch = now;
        return;
    }
    if (p.pan) camera.pan(dx / innerHeight, dy / innerHeight);
    else camera.turn((-dx / innerHeight) * 1.9, (dy / innerHeight) * 1.5);
    [p.x, p.y] = [e.clientX, e.clientY];
});
const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    pinch = null;
    if (camera && !pointers.size) camera.held = false;
    if (step !== "sword") return;
    const s = view.stroke, at = view.project([DAM.at[0], 1400, DAM.at[1]], camera), k = innerWidth / innerHeight;
    let long = 0, near = 9;
    for (let i = 1; i < s.length; i++) {
        const [ax, ay, bx, by] = [s[i - 1][0] * k, s[i - 1][1], s[i][0] * k, s[i][1]], l2 = (bx - ax) ** 2 + (by - ay) ** 2;
        long += Math.sqrt(l2);
        const t = l2 ? clamp(((at[0] * k - ax) * (bx - ax) + (at[1] - ay) * (by - ay)) / l2) : 0;
        near = Math.min(near, Math.hypot(ax + (bx - ax) * t - at[0] * k, ay + (by - ay) * t - at[1]));
    }
    tween({ blade: 0 }, 1.1, linear);
    if (long > 0.16 && near < 0.2) cutGorge();
    else say(long > 0.16 ? "Closer. Cut through the marked wall." : "Longer. Cut right across the marked wall.");
};
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (camera?.free) camera.scale(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * 0.0016)); }, { passive: false });
canvas.addEventListener("dblclick", () => { if (camera?.free) camera.to({ dist: Math.max(200, camera.s.dist * 0.45) }, 1.2); });
canvas.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!/^(arrow(up|down|left|right)|[wasdqe]|[-_=+])$/.test(k)) return;
    camera?.keys.add(k);
    if (camera?.free) { camera.take(); e.preventDefault(); }
});
addEventListener("keyup", (e) => camera?.keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => camera?.keys.clear());

$("go").addEventListener("click", () => {
    const at = view.project([DAM.at[0], 1400, DAM.at[1]], camera), n = 40;
    view.stroke = [];
    S.blade = 1;
    const draw = (i) => {
        if (step !== "sword") return;
        const t = i / n;
        view.stroke.push([at[0] + (t - 0.5) * 0.5, at[1] - (t - 0.5) * 0.34 - Math.sin(t * Math.PI) * 0.05]);
        if (i < n) requestAnimationFrame(() => draw(i + 2)); else { tween({ blade: 0 }, 1.1, linear); cutGorge(); }
    };
    draw(still ? n : 0);
});
$("skip").addEventListener("click", () => today());
$("again").addEventListener("click", () => { delete document.body.dataset.quiet; openLake(); });
$("about").addEventListener("click", () => $("notes").showModal());
$("sound").addEventListener("click", () => $("sound").setAttribute("aria-pressed", sound.toggle()));

/* ---------- the dock ---------- */

$("hour").addEventListener("input", (e) => { tweens.delete("hour"); S.live = false; S.hour = Math.min(23.999, Number(e.target.value)); });
$("now").addEventListener("click", () => {
    const now = hourOf(Date.now());
    tween({ hour: now }, still ? 0 : 1.8).then(() => { if (Math.abs(S.hour - now) < 0.01) S.live = true; });
});
$("level").addEventListener("input", (e) => {
    const v = Number(e.target.value);
    tween({ level: v ? mix(1286, LAKE_TOP, v ** 0.8) : LAKE_LOW }, 0.35, linear);
});
function visit(id) {
    const p = PLACES.find((q) => q.id === id);
    if (!p) return;
    $("place").value = id;
    camera.idle = 0;
    camera.visit(p.pos, p.view, still ? 0 : undefined);
    say(p.name);
}
$("place").append(new Option("Choose a place", ""), ...PLACES.map((p) => new Option(p.name, p.id)));
$("place").addEventListener("change", (e) => visit(e.target.value));

const tags = [];
function makeLabels() {
    for (const p of PLACES) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "tag place";
        el.tabIndex = -1; // the list in the dock does the same for the keyboard
        el.innerHTML = `<b>${p.name}</b><i lang="ne">${p.deva}</i>`;
        el.addEventListener("click", () => visit(p.id));
        tags.push({ el, pos: [p.pos[0], p.pos[1] + p.up, p.pos[2]], place: true });
    }
    for (const p of PEAKS) {
        const el = document.createElement("span");
        el.className = "tag peak";
        el.innerHTML = `<b>${p.name}</b><i>${p.height.toLocaleString("en")} m</i>`;
        // the maps are too coarse to hold a summit, so find the highest ground near it
        let best = [0, 0, 0];
        for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const x = p.at[0] + i * 130, z = p.at[1] + j * 130, y = view.groundRaw(x, z); if (y > best[1]) best = [x, y, z]; }
        tags.push({ el, pos: best, peak: true, rank: p.height });
    }
    $("labels").append(...tags.map((t) => t.el));
    tags.sort((a, b) => (b.rank || 1e5) - (a.rank || 1e5));
}
let turnOf = 0;
function placeLabels() {
    const free = step === "free", W = innerWidth, H = innerHeight, used = [], floor = free ? 1 - ($("dock").offsetHeight + (W < 700 ? 112 : 84)) / H : 1;
    turnOf = (turnOf + 1) % tags.length;
    tags.forEach((t, i) => {
        const at = free ? view.project(t.pos, camera) : null;
        let show = at && at[0] > 0.02 && at[0] < 0.98 && at[1] > 0.07 && at[1] < floor && !(at[1] < 0.15 && (at[0] < 0.2 || at[0] > 0.88));
        if (show && t.place) show = at[2] > 260 && at[2] < 21000;
        if (show && t.peak) show = S.elevation > -4 || S.moonE > 0.0003;
        if (show && (i === turnOf || t.behind === undefined)) t.behind = view.hidden(t.pos, camera);
        if (show) show = !t.behind;
        if (show) {
            const x = at[0] * W, y = at[1] * H, w = t.place ? 84 : 58;
            // the nearer of two crowded names wins, by the order of the list
            if (used.some((u) => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 54)) show = false;
            else { used.push([x, y, w]); t.el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
        }
        if (t.shown !== show) { t.shown = show; t.el.classList.toggle("on", Boolean(show)); }
    });
}

let lastClock = "";
function dockValues() {
    const text = clockText(S.hour % 24) + (S.live ? ", now" : "");
    if (text !== lastClock) { lastClock = text; $("clock").textContent = text; if (document.activeElement !== $("hour") || S.live) $("hour").value = S.hour % 24; }
    const deep = S.level > 1286 ? `${Math.round(S.level).toLocaleString("en")} m` : "Dry";
    if ($("depth").textContent !== deep) $("depth").textContent = deep;
    $("now").disabled = S.live;
}

new ResizeObserver(([e]) => { if (e.contentRect.height) document.body.style.setProperty("--dock", `${$("dock").offsetHeight}px`); }).observe($("dock"));

/* ---------- the loop ---------- */

function fit() {
    const dpr = Math.min(devicePixelRatio || 1, view.q.dpr) * scale;
    const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    view.resize(w, h);
}

// Draw fewer pixels when frames come late, and more again when there is time to spare
const pace = { sum: 0, n: 0, calm: 0, tries: 0 };
function keepPace(dt) {
    if (dt > 0.25) return;
    pace.sum += dt;
    if (++pace.n < 45) return;
    const mean = pace.sum / pace.n;
    pace.sum = pace.n = 0;
    // a small chip gets a clear picture at 30 frames a second rather than a blurred one at 60
    const easy = view.q.easy, late = easy ? 0.04 : 0.0235, spare = easy ? 0.027 : 0.0172, least = easy ? 0.65 : 0.45;
    if (mean > late * 1.25 && scale <= Math.max(0.6, least) && view.q.density > 0.35) {
        // fewer pixels were not enough, so draw less of the city and shorter ranges too
        view.q = { ...view.q, density: view.q.density * 0.6, cityRange: view.q.cityRange * 0.6, range: Math.max(1.8, view.q.range * 0.8), trees: Math.round(view.q.trees * 0.6), reflect: view.q.density > 0.6 };
    }
    if (mean > late && scale > least) { if (pace.rose) pace.tries++; scale = Math.max(least, scale * (mean > late * 1.7 ? 0.7 : 0.85)); pace.calm = 0; pace.rose = false; }
    else if (mean < spare && scale < 1 && ++pace.calm > 10 * 2 ** Math.min(pace.tries, 4)) { scale = Math.min(1, scale * 1.12); pace.calm = -20; pace.rose = true; } // wait longer each time it proves too much, or the picture would keep changing
}

let last = 0;
function tick(now) {
    requestAnimationFrame(tick);
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw) * (import.meta.env.DEV ? window.lake.speed : 1);
    last = now;
    keepPace(raw);
    advance(dt);
}
function advance(dt) {
    S.time += dt;
    S.dt = dt;
    runTweens(dt);
    light();
    camera.water = S.level > 1286 && step === "free" ? S.level : 0;
    camera.update(dt);
    shock *= Math.exp(-dt * 1.6);
    const a = shock * 0.011 + (step === "drain" || step === "cut" ? S.flood * 0.0006 : 0);
    S.shake = still ? [0, 0] : [Math.sin(S.time * 61) * a, Math.cos(S.time * 47) * a];
    fit();
    S.cam = camera;
    view.render(S);
    placeLabels();
    gauge();
    if (step === "free") dockValues();
    mark();
    const cityNear = S.city * smooth(9000, 1500, camera.dist);
    sound.update({ height: Math.max(0, camera.pos[1] - 1320), flood: S.flood, city: cityNear, day: 1 - S.night });
}

// The place to cut, marked until it is cut
const target = document.createElement("div");
target.id = "target";
document.body.append(target);
function mark() {
    const at = step === "sword" ? view.project([DAM.at[0], 1412, DAM.at[1]], camera) : null;
    target.classList.toggle("on", Boolean(at));
    if (at) target.style.transform = `translate(${at[0] * innerWidth}px,${at[1] * innerHeight}px)`;
}

function progress(p) {
    const svg = $("fill").firstElementChild, y = (h) => 90 - ((h - 1230) / 420) * 90, line = PROFILE.map((h, i) => `${((i / 99) * 400).toFixed(1)} ${y(h).toFixed(1)}`).join("L");
    if (!svg.firstChild) svg.innerHTML = `<rect class="lake" width="400" height="200"/><path class="rock" d="M0 95L${line}L400 95Z"/>`;
    const level = mix(1255, LAKE_TOP, p);
    svg.firstChild.setAttribute("y", y(level).toFixed(2));
    $("fill").setAttribute("aria-valuenow", Math.round(p * 100));
    $("fill").querySelector("output").textContent = `${Math.round(level).toLocaleString("en")} m`;
}

function fail(text) {
    enter("failed");
    say(text);
}

async function start() {
    progress(0);
    const gl = createGL(canvas);
    if (!gl) { fail("This page needs WebGL 2, which is not available here. Try another browser, or turn on graphics acceleration."); return; }
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("The graphics were interrupted. Reload the page to start again."); });
    const weak = touch || (navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) <= 4;
    const chip = graphics(gl);
    hint(chip);
    try {
        const data = await load(weak || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192, progress);
        const renderer = new Renderer(gl, data, chip !== "card" ? QUALITY.light : weak ? QUALITY.low : QUALITY.high);
        await renderer.prepare();
        view = renderer;
        $("count").textContent = data.city.count.toLocaleString("en");
        camera = new Camera(view.groundRaw);
        makeLabels();
        light();
        fit();
        if (import.meta.env.DEV) Object.assign(window, { lake: { S, view, camera, today, openLake, cutGorge, visit, advance, light, speed: 1, tween, enter, get step() { return step; } } });
        await openLake.call(null, last = performance.now(), requestAnimationFrame(tick));
    } catch (e) {
        console.error(e);
        fail(view ? "Something went wrong while drawing the valley. Reload the page to try again." : "The valley could not be loaded. Check your connection and reload the page.");
    }
}
start();
