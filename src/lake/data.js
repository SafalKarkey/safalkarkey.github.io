import { LEVELS } from "./geo.js";

const base = "/lake/";

async function bytes(file, onBytes) {
    const res = await fetch(`${base}${file}.bin`);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    // Some servers undo the gzip themselves, so look at the first bytes to see whether it is still there
    const reader = res.body.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        size += value.length;
        onBytes(value.length);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    if (all[0] !== 0x1f || all[1] !== 0x8b) return all;
    return new Uint8Array(await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

async function picture(file, onBytes) {
    const res = await fetch(`${base}${file}.webp`);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    const blob = await res.blob();
    onBytes(blob.size);
    return createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
}

// Heights are stored as the error of a guess made from three neighbours, low bytes first and high bytes after
function heights(raw, { w, h, quant }) {
    const n = w * h, v = new Int32Array(n), out = new Float32Array(n);
    for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const z = raw[i] | (raw[n + i] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1;
        v[i] = d + (x && y ? v[i - 1] + v[i - w] - v[i - w - 1] : x ? v[i - 1] : y ? v[i - w] : 0);
        out[i] = v[i] * quant;
    }
    return out;
}

function city(raw) {
    const head = new DataView(raw.buffer, raw.byteOffset);
    const chunks = head.getUint32(0, true), n = head.getUint32(4, true), size = head.getFloat32(8, true);
    let at = 12;
    const list = [];
    for (let i = 0, first = 0; i < chunks; i++, at += 12) {
        const count = head.getUint32(at + 8, true);
        list.push({ x: head.getFloat32(at, true), z: head.getFloat32(at + 4, true), count, first });
        first += count;
    }
    // columns to rows, 12 bytes for each building
    const out = new Uint8Array(n * 12);
    for (let k = 0; k < 12; k++) for (let i = 0, p = at + k * n; i < n; i++) out[i * 12 + k] = raw[p + i];
    return { chunks: list, size, data: out, count: n };
}

export async function load(small, onProgress) {
    const total = small ? 9.5e6 : 13e6;
    let got = 0;
    const tick = (n) => { got += n; onProgress(Math.min(0.97, got / total)); };
    const maps = LEVELS.map((l) => bytes(l.file, tick).then((raw) => heights(raw, l)));
    const [inner, mid, outer, aux, mask, buildings, lamps, paths, stars, ai, am, ao] = await Promise.all([
        ...maps, bytes("lake", tick), bytes("mask", tick), bytes("city", tick).then(city), bytes("lamps", tick), bytes("paths", tick), bytes("stars", tick),
        picture(small ? "inner-small" : "inner-photo", tick), picture("mid-photo", tick), picture("outer-photo", tick),
    ]);
    onProgress(1);
    return { heights: [inner, mid, outer], photos: [ai, am, ao], aux, mask, city: buildings, lamps, paths, stars };
}

/* The same ground the shaders see, for the camera and for placing things */
export function groundReader(maps) {
    const at = (k, x, z) => {
        const l = LEVELS[k], u = (x - l.x) / l.sx, v = (z - l.z) / l.sz;
        if (u < 0 || v < 0 || u > 1 || v > 1) return null;
        const px = Math.min(l.w - 1.001, Math.max(0, u * l.w - 0.5)), pz = Math.min(l.h - 1.001, Math.max(0, v * l.h - 0.5));
        const i = Math.floor(px), j = Math.floor(pz), a = px - i, b = pz - j, m = maps[k], o = j * l.w + i;
        return (m[o] * (1 - a) + m[o + 1] * a) * (1 - b) + (m[o + l.w] * (1 - a) + m[o + l.w + 1] * a) * b;
    };
    return (x, z) => at(0, x, z) ?? at(1, x, z) ?? at(2, x, z) ?? 0;
}
