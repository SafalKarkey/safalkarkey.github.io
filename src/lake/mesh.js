/* Temples, stupas and the lotus, built from numbers. One unit is a metre. */

const MATTE = 0, GOLD = 64, FLAG = 128, PETAL = 200, GLOW = 255;
const FLAGS = [[70, 120, 215], [245, 243, 235], [215, 45, 60], [60, 160, 95], [245, 195, 60]];

class Mesh {
    constructor() { this.data = []; }
    tri(a, b, c, color, kind = MATTE, normals = null) {
        const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const l = Math.hypot(...n);
        if (l < 1e-9) return;
        n = n.map((v) => v / l);
        [a, b, c].forEach((p, i) => this.data.push(...p, ...(normals ? normals[i] : n), ...color, kind));
    }
    quad(a, b, c, d, color, kind, normals) {
        this.tri(a, b, c, color, kind, normals && [normals[0], normals[1], normals[2]]);
        this.tri(a, c, d, color, kind, normals && [normals[0], normals[2], normals[3]]);
    }
    // Rings of [radius, y], round (many sides) or square (4 sides, radius = half width)
    lathe(rings, sides, color, kind = MATTE, at = [0, 0, 0], turn = 0) {
        const k = sides === 4 ? Math.SQRT2 : 1;
        const point = ([r, y], i) => { const a = ((i + (sides === 4 ? 0.5 : 0)) / sides) * 2 * Math.PI + turn; return [at[0] + Math.sin(a) * r * k, at[1] + y, at[2] + Math.cos(a) * r * k]; };
        for (let j = 1; j < rings.length; j++) {
            const [p, q] = [rings[j - 1], rings[j]];
            const dy = q[1] - p[1], dr = q[0] - p[0], l = Math.hypot(dy, dr) || 1;
            for (let i = 0; i < sides; i++) {
                const n = (s) => { const a = (s / sides) * 2 * Math.PI + turn; return [(Math.sin(a) * dy) / l, -dr / l, (Math.cos(a) * dy) / l]; };
                this.quad(point(p, i), point(p, i + 1), point(q, i + 1), point(q, i), color, kind, sides > 6 ? [n(i), n(i + 1), n(i + 1), n(i)] : null);
            }
        }
    }
    box(w, y0, y1, color, kind = MATTE, at = [0, 0, 0], d = w) {
        const [x, z] = [w / 2, d / 2];
        const p = (sx, y, sz) => [at[0] + sx * x, at[1] + y, at[2] + sz * z];
        for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]])
            this.quad(p(a[0], y0, a[1]), p(b[0], y0, b[1]), p(b[0], y1, b[1]), p(a[0], y1, a[1]), color, kind);
        this.quad(p(-1, y1, 1), p(1, y1, 1), p(1, y1, -1), p(-1, y1, -1), color, kind);
    }
    flags(from, to, count, size = 1.5) {
        const sag = Math.hypot(to[0] - from[0], to[2] - from[2]) * 0.12;
        const at = (t) => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? sag * 4 * t * (1 - t) : 0));
        for (let i = 0; i < count; i++) {
            const a = at((i + 0.12) / count), b = at((i + 0.88) / count);
            this.quad([a[0], a[1] - size, a[2]], [b[0], b[1] - size, b[2]], b, a, FLAGS[i % 5], FLAG);
        }
    }
    // The painted eyes that look out from all four sides of a stupa
    eyes(half, y, h) {
        for (let side = 0; side < 4; side++) {
            const a = (side * Math.PI) / 2, off = half + 0.06;
            const p = (u, v, lift = 0) => [Math.sin(a) * (off + lift) + Math.cos(a) * u * half, y + v * h, Math.cos(a) * (off + lift) - Math.sin(a) * u * half];
            const fan = (cx, cy, shape, color, lift) => { for (let i = 0; i < 20; i++) this.tri(p(cx, cy, lift), p(...shape(i / 20), lift), p(...shape((i + 1) / 20), lift), color); };
            for (const s of [-1, 1]) {
                const c = s * 0.46;
                const lens = (g) => (t) => { const u = Math.cos(t * 2 * Math.PI), v = Math.sin(t * 2 * Math.PI); return [c + u * 0.36 * g, 0.5 + (v > 0 ? 0.1 : 0.15) * g * v * (1 - u * u * 0.45)]; };
                fan(c, 0.5, lens(1.12), [25, 25, 40], 0);
                fan(c, 0.5, lens(1), [250, 248, 240], 0.03);
                fan(c, 0.5, (t) => [c + Math.cos(t * 2 * Math.PI) * 0.12, 0.5 + Math.sin(t * 2 * Math.PI) * 0.1], [40, 85, 165], 0.06);
                fan(c, 0.5, (t) => [c + Math.cos(t * 2 * Math.PI) * 0.055, 0.5 + Math.sin(t * 2 * Math.PI) * 0.05], [12, 12, 20], 0.09);
                for (let i = 0; i < 12; i++) {
                    const brow = (t, w) => [c + (t - 0.5) * 0.82, 0.7 + Math.sin(t * Math.PI) * 0.13 + w];
                    this.quad(p(...brow(i / 12, 0), 0.03), p(...brow((i + 1) / 12, 0), 0.03), p(...brow((i + 1) / 12, 0.045), 0.03), p(...brow(i / 12, 0.045), 0.03), [180, 40, 45]);
                }
            }
            // Between them the numeral one, for unity
            const curl = (t) => [Math.sin(t * 5.2) * 0.075 * (1 - t * 0.4), 0.48 - t * 0.34];
            for (let i = 0; i < 10; i++) { const [u, v] = curl(i / 10), [u2, v2] = curl((i + 1) / 10); this.quad(p(u - 0.03, v, 0.03), p(u2 - 0.03, v2, 0.03), p(u2 + 0.03, v2, 0.03), p(u + 0.03, v, 0.03), [180, 40, 45]); }
        }
    }
    done() {
        const n = this.data.length / 10;
        const out = new ArrayBuffer(n * 28), f = new Float32Array(out), b = new Uint8Array(out);
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 6; k++) f[i * 7 + k] = this.data[i * 10 + k];
            for (let k = 0; k < 4; k++) b[i * 28 + 24 + k] = this.data[i * 10 + 6 + k];
        }
        return { data: out, count: n };
    }
}

const dome = (r, h, y) => Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI * 0.5; return [r * Math.cos(a) ** 0.82, y + h * Math.sin(a)]; });
const WHITE = [226, 222, 212], CREAM = [214, 200, 172], GILT = [226, 172, 92], BRICK = [142, 92, 74], TILE = [116, 76, 62], WOOD = [80, 52, 40], STONE = [146, 138, 128];

export function boudha() {
    const m = new Mesh();
    // three terraces in the shape of a mandala, then the dome
    for (const [w, y0, y1] of [[84, -6, 4], [70, 4, 7.6], [57, 7.6, 11]]) {
        m.box(w, y0, y1, WHITE);
        m.box(w * 0.62, y0, y1 - 0.1, WHITE, MATTE, [0, 0, 0], w * 1.16);
        m.box(w * 1.16, y0, y1 - 0.1, WHITE, MATTE, [0, 0, 0], w * 0.62);
    }
    m.lathe([[19.6, 11], [19.6, 13]], 48, WHITE);
    m.lathe(dome(18.6, 13, 13), 48, WHITE);
    for (let i = 0; i < 48; i++) { // saffron water thrown over the dome in arcs
        const a = (i / 48) * 2 * Math.PI, b = ((i + 1) / 48) * 2 * Math.PI, arc = (t) => 18.5 + 2.6 * Math.abs(Math.sin(t * 6));
        const on = (t, y) => { const s = Math.min(1, (y - 13) / 13), r = 18.75 * Math.cos(Math.asin(s)) ** 0.82; return [Math.sin(t) * r, y, Math.cos(t) * r]; };
        m.quad(on(a, arc(a)), on(b, arc(b)), on(b, arc(b) + 0.9), on(a, arc(a) + 0.9), [232, 168, 60]);
    }
    m.box(9, 25.4, 31.6, GILT, GOLD);
    m.eyes(4.5, 25.4, 6.2);
    m.box(10.4, 31.6, 32.4, GILT, GOLD);
    for (let i = 0; i < 13; i++) m.box(8.4 - i * 0.56, 32.4 + i * 0.72, 33.0 + i * 0.72, GILT, GOLD);
    m.lathe([[1.9, 41.4], [2.0, 41.8], [1.1, 42.7], [0.4, 43]], 16, GILT, GOLD);
    m.lathe([[0.5, 42.4], [0.9, 43.6], [0.12, 46]], 10, GILT, GOLD);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * Math.PI, r = i % 2 ? 46 : 38; m.flags([Math.sin(a) * 1.2, 42, Math.cos(a) * 1.2], [Math.sin(a) * r, i % 2 ? 3 : 8, Math.cos(a) * r], 34, 0.85); }
    return m.done();
}

export function swayambhu() {
    const m = new Mesh();
    m.lathe([[34, -14], [31, 0], [0, 0.05]], 28, STONE);
    m.lathe([[11.5, 0], [11.5, 1.6]], 40, WHITE);
    m.lathe(dome(10.4, 8.6, 1.6), 40, WHITE);
    m.box(5.8, 9.7, 13.9, GILT, GOLD);
    m.eyes(2.9, 9.7, 4.2);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; m.tri([Math.sin(a) * 3.3 - Math.cos(a) * 3, 13.9, Math.cos(a) * 3.3 + Math.sin(a) * 3], [Math.sin(a) * 3.3 + Math.cos(a) * 3, 13.9, Math.cos(a) * 3.3 - Math.sin(a) * 3], [Math.sin(a) * 3, 17.6, Math.cos(a) * 3], GILT, GOLD); }
    for (let i = 0; i < 13; i++) m.lathe([[2.5 - i * 0.14, 14.2 + i * 0.78], [2.6 - i * 0.14, 14.5 + i * 0.78], [2.3 - i * 0.14, 14.9 + i * 0.78]], 18, GILT, GOLD);
    m.lathe([[1.5, 24.4], [1.7, 25], [0.2, 25.2], [0.5, 26], [0.06, 28.5]], 12, GILT, GOLD);
    // the two tall shikharas on either side
    for (const x of [-17, 17]) { m.box(5.6, 0, 3, WHITE, MATTE, [x, 0, 9]); m.lathe([[2.6, 3], [2.5, 8], [1.7, 12], [0.5, 14.5], [0.1, 16.5]], 8, CREAM, MATTE, [x, 0, 9]); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * Math.PI; m.flags([0, 24.6, 0], [Math.sin(a) * 30, 3, Math.cos(a) * 30], 26, 0.7); }
    return m.done();
}

function pagoda(m, { at = [0, 0, 0], steps = 3, base = 14, rise = 1.4, tiers = 3, width = 7, height = 4.6, roof = TILE, kind = MATTE, shrink = 0.72 }) {
    let y = 0;
    m.box(base + 3, -8, 0.2, BRICK, MATTE, at);
    for (let i = 0; i < steps; i++) { const w = base - (i * (base - width - 2)) / Math.max(1, steps); m.box(w, y, y + rise, i % 2 ? STONE : BRICK, MATTE, at); y += rise; }
    let w = width;
    for (let i = 0; i < tiers; i++) {
        const h = height * (1 - i * 0.08);
        m.box(w, y, y + h, BRICK, MATTE, at);
        m.box(w * 1.03, y + h * 0.55, y + h * 0.72, WOOD, MATTE, at);
        m.box(w * 0.3, y + 0.2, y + h * 0.5, [255, 190, 110], GLOW, at, w * 1.02);
        const eave = w * 0.5 + 2.4 * (w / width) + 0.4, top = y + h;
        // struts under a roof that kicks up at the eaves
        m.lathe([[w * 0.5, top - 1.4], [eave - 0.3, top - 0.35]], 4, WOOD, MATTE, at);
        m.lathe([[eave, top - 0.45], [eave * 0.99, top - 0.1], [eave * 0.76, top + 0.75], [w * shrink * 0.5, top + 2.1 * (w / width) + 0.4]], 4, roof, kind, at);
        y = top + 1.1 * (w / width);
        w *= shrink;
    }
    m.lathe([[w * 0.62, y], [w * 0.2, y + 1.7], [0.45, y + 2.1], [0.6, y + 2.8], [0.08, y + 4.6]], 4, GILT, GOLD, at);
    return y;
}

export const TEMPLES = {
    pashupati() { const m = new Mesh(); pagoda(m, { steps: 1, base: 24, width: 13, tiers: 2, height: 7, roof: GILT, kind: GOLD, shrink: 0.58 }); for (const [x, z] of [[-26, 14], [-30, -6], [24, 20], [27, -16], [-14, 30]]) pagoda(m, { at: [x, 0, z], steps: 1, base: 7, width: 4, tiers: 1, height: 3.4, roof: x > 0 ? TILE : WHITE }); return m.done(); },
    taleju() { const m = new Mesh(); pagoda(m, { steps: 9, base: 34, rise: 1.7, width: 10, tiers: 3, height: 5, roof: GILT, kind: GOLD }); pagoda(m, { at: [-46, 0, 62], steps: 4, base: 18, rise: 1.5, width: 9, tiers: 3, height: 4.4 }); return m.done(); },
    kasthamandap() { const m = new Mesh(); pagoda(m, { steps: 1, base: 22, width: 17, tiers: 3, height: 5, shrink: 0.62 }); pagoda(m, { at: [44, 0, -38], steps: 5, base: 20, rise: 1.4, width: 8, tiers: 3, height: 4.4 }); return m.done(); },
    patan() {
        const m = new Mesh();
        // Krishna Mandir, all in stone, between brick pagodas
        m.box(13, -5, 1.6, STONE); m.box(10, 1.6, 6, STONE); m.box(7.6, 6, 10, STONE); m.box(5.6, 10, 13.4, STONE);
        for (const [x, z, y] of [[-4, -4, 6], [4, -4, 6], [-4, 4, 6], [4, 4, 6], [-3, -3, 10], [3, -3, 10], [-3, 3, 10], [3, 3, 10]]) m.lathe([[1.1, y], [0.9, y + 1.6], [0.1, y + 3.2]], 8, STONE, MATTE, [x, 0, z]);
        m.lathe([[2.4, 13.4], [2.2, 17], [1.2, 20], [0.4, 21.5]], 8, STONE); m.lathe([[0.5, 21.4], [0.6, 22], [0.05, 24]], 8, GILT, GOLD);
        pagoda(m, { at: [2, 0, -48], steps: 2, base: 17, width: 9, tiers: 3, height: 4.8, roof: GILT, kind: GOLD });
        pagoda(m, { at: [6, 0, -24], steps: 3, base: 15, width: 7, tiers: 2, height: 4.6 });
        pagoda(m, { at: [42, 0, -10], steps: 1, base: 15, width: 10, tiers: 3, height: 6 });
        return m.done();
    },
    nyatapola() { const m = new Mesh(); pagoda(m, { steps: 5, base: 27, rise: 1.9, width: 11, tiers: 5, height: 4, shrink: 0.82 }); pagoda(m, { at: [36, 0, 26], steps: 1, base: 20, width: 13, tiers: 3, height: 5, shrink: 0.66 }); return m.done(); },
};

export function dharahara() {
    const m = new Mesh();
    m.lathe([[11, -6], [11, 2.5], [8.6, 3], [7.4, 6], [6.2, 40], [5.3, 58], [6.6, 59.4], [6.6, 60.6], [4.6, 60.7], [4.4, 66], [5, 66.6]], 28, WHITE);
    m.lathe(dome(4.4, 4, 66.6), 24, WHITE);
    m.lathe([[0.7, 70.4], [0.9, 71.4], [0.3, 72.2], [0.12, 78]], 10, GILT, GOLD);
    for (let f = 0; f < 9; f++) for (let k = 0; k < 8; k++) {
        const y = 8 + f * 5.4, a = (k / 8) * 2 * Math.PI, r = 7.38 - (y - 6) * 0.0353, s = 0.09;
        const p = (t, h) => [Math.sin(a + t) * r, y + h, Math.cos(a + t) * r];
        m.quad(p(-s, 0), p(s, 0), p(s, 2.1), p(-s, 2.1), [255, 196, 120], GLOW);
    }
    return m.done();
}

/* The lotus of the legend, on the water where Swayambhu stands now */
export function lotus() {
    const m = new Mesh();
    const ring = (count, len, wide, lift, open, turn, color) => {
        for (let i = 0; i < count; i++) {
            const a = ((i + turn) / count) * 2 * Math.PI;
            const at = (t, s) => {
                const r = 0.1 + len * Math.sin(t * open) / Math.sin(open), y = lift * (1 - Math.cos(t * 1.5)) / (1 - Math.cos(1.5));
                const half = wide * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.8 * (1 - t ** 7), cup = s * s * half * 0.55;
                return [Math.sin(a) * (r - cup * 0.4) + Math.cos(a) * s * half, y + cup, Math.cos(a) * (r - cup * 0.4) - Math.sin(a) * s * half];
            };
            for (let j = 0; j < 9; j++) for (let k = -2; k < 2; k++) {
                const [t, u] = [j / 9, (j + 1) / 9];
                m.quad(at(t, k / 2), at(t, (k + 1) / 2), at(u, (k + 1) / 2), at(u, k / 2), color.map((c, q) => Math.round(c * (0.8 + 0.2 * (1 - t)) - (q === 1 ? 70 * t : 0))), PETAL);
            }
        }
    };
    ring(12, 1.0, 0.24, 0.3, 1.45, 0, [250, 205, 215]);
    ring(10, 0.82, 0.24, 0.52, 1.4, 0.5, [252, 200, 214]);
    ring(8, 0.58, 0.22, 0.68, 1.35, 0.2, [255, 214, 222]);
    ring(6, 0.34, 0.17, 0.7, 1.2, 0.6, [255, 228, 230]);
    m.lathe([[0.02, 0.05], [0.13, 0.3], [0.15, 0.36], [0.02, 0.39]], 16, [255, 214, 120], GLOW);
    return m.done();
}
