import { bind, buffer, layered, layerTarget, mipmaps, setup, texture, vao } from "./gl.js";
import { LEVELS } from "./geo.js";
import { clamp } from "./math.js";

/* Everything that is only worth having close up, fetched as the camera gets there: the aerial map, the outlines of
   the buildings, the roads and the trees. */
const DIR = "/lake/near/";
const Q = 2460; // side of one file, metres
const CELL = 410; // side of one mesh of buildings
const TILE = 512;
const MIPS = 4; // each square also comes at 256, 128 and 64 px, for when it is seen from afar or at a slant
const RES = [0.6, 1.2, 2.4, 4.8];
const PAINTED = [[2048, 0.25], [2048, 1]];
const { x: X0, z: Z0, sx: SX, sz: SZ } = LEVELS[0];

async function unzip(file) {
    const res = await fetch(DIR + file);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    const all = new Uint8Array(await res.arrayBuffer());
    if (all[0] !== 0x1f || all[1] !== 0x8b) return all;
    return new Uint8Array(await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

export class Near {
    constructor(gl, ground, quality) {
        this.gl = gl;
        this.ground = ground;
        this.q = quality;
        this.files = new Map();
        this.busy = 0;
        this.cells = new Map();
        this.air = layered(gl, TILE * 4, TILE * 4, RES.length, "srgb", { repeat: true, levels: MIPS });
        this.version = 0; // changes with everything that casts a shadow
        this.owner = new Float32Array(4 * 16 * 4).fill(1e9);
        for (let i = 2; i < this.owner.length; i += 4) this.owner[i] = 0;
        this.slots = Array.from({ length: 64 }, () => null);
        this.map = texture(gl, 4, 16, "rgba32f", { data: this.owner, linear: false });
        this.cols = Math.ceil((SX + 600) / CELL) + 1;
        this.rows = Math.ceil((SZ + 600) / CELL) + 1;
        this.ready = new Uint8Array(this.cols * this.rows);
        this.plan = texture(gl, this.cols, this.rows, "r8", { data: this.ready, linear: false });
        this.road = layered(gl, PAINTED[0][0], PAINTED[0][0], 2, "rgba8", { mips: true });
        this.paint = PAINTED.map(([n, res], i) => ({ ...layerTarget(gl, this.road, i), size: n * res, res, at: null }));
        const white = new Uint8Array([128, 128, 128, 255]);
        this.brick = texture(gl, 1, 1, "srgb", { data: white });
        this.plaster = texture(gl, 1, 1, "srgb", { data: white });
        for (const k of ["brick", "plaster"]) this.image(`${k}.webp`).then((source) => { this[k] = texture(gl, source.width, source.height, "srgb", { source, mips: true, repeat: true }); }).catch(() => {});
        fetch(`${DIR}index.json`).then((r) => r.json()).then((d) => { this.index = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, new Set(v)])); }).catch(() => {});
    }

    async image(file) {
        const res = await fetch(DIR + file);
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        return createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    }

    uniforms() {
        const [a, b] = this.paint, at = (p) => [p.at?.[0] ?? 0, p.at?.[1] ?? 0, p.size, p.at ? 1 : 0];
        return { uAir: this.air, uAirMap: this.map, uPlan: this.plan, uPlanSize: [this.cols, this.rows], uRoad: this.road, uRoadAt0: at(a), uRoadAt1: at(b), uBrick: this.brick, uPlaster: this.plaster };
    }

    /* Call once a frame, before drawing */
    update(cam, dt, programs) {
        if (!this.index) return;
        const reach = Math.min(cam.dist, 5000), fx = cam.pos[0] + cam.dir[0] * reach * 0.8, fz = cam.pos[2] + cam.dir[2] * reach * 0.8;
        this.height = cam.pos[1] - this.ground(cam.pos[0], cam.pos[2]);
        this.eye = [cam.pos[0], cam.pos[2]];
        this.aerial(fx, fz, cam, dt);
        const near = this.height < 2600;
        if (near) {
            const f = Math.min(this.q.plans * 0.55, reach), hx = cam.pos[0] + cam.dir[0] * f, hz = cam.pos[2] + cam.dir[2] * f;
            this.want("roads", hx, hz, 1100, (d) => this.roads(d));
            this.want("plans", hx, hz, this.q.plans, (d, i, j) => this.plans(d, i, j));
            this.want("trees", cam.pos[0], cam.pos[2], this.q.treeFar, (d) => this.trees(d));
            this.build(hx, hz);
            this.drawRoads(hx, hz, programs);
        }
        this.tidy(cam.pos[0], cam.pos[2]);
    }

    aerial(fx, fz, cam, dt) {
        const { gl, owner } = this, foot = (Math.hypot(this.height, 200) * 2 * Math.tan(cam.fov / 2)) / 900;
        let dirty = false;
        for (let l = 3; l >= 0; l--) {
            const size = TILE * RES[l];
            if (RES[l] * 3.2 < foot || (l === 0 && !this.q.sharp)) continue;
            const cx = Math.floor(fx / size - 1.5), cz = Math.floor(fz / size - 1.5), order = [];
            for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) order.push([cx + i, cz + j, Math.hypot((cx + i + 0.5) * size - fx, (cz + j + 0.5) * size - fz)]);
            order.sort((a, b) => a[2] - b[2]);
            for (const [x, z] of order) {
                const s = l * 16 + (((z % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4), key = `${RES[l]}_${x}_${z}`;
                if (this.slots[s] === key || this.busy >= 8 || !this.index.air.has(key)) continue;
                this.slots[s] = key;
                this.busy++;
                this.image(`${key}.avif`).then(async (b) => {
                    const all = [b];
                    for (let m = 1; m < MIPS; m++) all.push(await createImageBitmap(all[m - 1], { resizeWidth: TILE >> m, resizeHeight: TILE >> m, resizeQuality: "medium" }));
                    return all;
                }).then((all) => {
                    if (this.slots[s] !== key) { all.forEach((b) => b.close()); return; }
                    gl.activeTexture(gl.TEXTURE0);
                    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.air.t);
                    all.forEach((b, m) => {
                        const n = TILE >> m;
                        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, m, (s % 4) * n, (Math.floor(s / 4) % 4) * n, l, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
                        b.close();
                    });
                    owner.set([x, z, 0.001, 0], s * 4);
                }).catch(() => { if (this.slots[s] === key) this.slots[s] = null; }).finally(() => { this.busy--; });
                owner[s * 4 + 2] = 0;
                dirty = true;
            }
        }
        for (let i = 2; i < owner.length; i += 4) if (owner[i] > 0 && owner[i] < 1) { owner[i] = Math.min(1, owner[i] + dt * 2.5); dirty = true; }
        if (dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.map.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, 16, gl.RGBA, gl.FLOAT, owner); }
    }

    want(kind, x, z, r, use) {
        for (let j = Math.floor((z - r - Z0) / Q); j <= (z + r - Z0) / Q; j++) for (let i = Math.floor((x - r - X0) / Q); i <= (x + r - X0) / Q; i++) {
            const key = `${kind}_${i}_${j}`;
            if (this.files.has(key) || this.busy >= 12 || !this.index[kind].has(`${i}_${j}`)) continue;
            const f = { kind, i, j, x: X0 + i * Q, z: Z0 + j * Q };
            this.files.set(key, f);
            this.busy++;
            unzip(`${key}.bin`).then((d) => { Object.assign(f, use(d, i, j)); f.done = true; }).catch(() => { this.files.delete(key); }).finally(() => { this.busy--; });
        }
    }

    of(kind) { return [...this.files.values()].filter((f) => f.kind === kind && f.done); }

    /* ---------- roads ---------- */

    roads(d) {
        const n = new DataView(d.buffer, d.byteOffset).getUint32(0, true), out = new Float32Array(n * 8), u = (k, i) => d[4 + k * 2 * n + i] | (d[4 + (k * 2 + 1) * n + i] << 8);
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 4; k++) out[i * 8 + k] = u(k, i) * 0.08 - 1000;
            const at = 4 + 8 * n + i;
            out[i * 8 + 4] = d[at] / 5; out[i * 8 + 5] = d[at + n]; out[i * 8 + 6] = d[at + 2 * n]; out[i * 8 + 7] = (d[at + 3 * n] | (d[at + 4 * n] << 8)) / 10;
        }
        // in cells of 300 m, roads first and then crossings, so that only what is near gets painted
        const { gl } = this, order = [], runs = [new Map(), new Map()], sorted = new Float32Array(n * 8);
        for (let i = 0; i < n; i++) order.push([(out[i * 8 + 5] > 8 ? 1e6 : 0) + (Math.floor((out[i * 8 + 1] + out[i * 8 + 3]) / 600) + 20) * 100 + Math.floor((out[i * 8] + out[i * 8 + 2]) / 600) + 20, i]);
        order.sort((a, b) => a[0] - b[0]);
        order.forEach(([key, i], k) => {
            sorted.set(out.subarray(i * 8, i * 8 + 8), k * 8);
            const m = runs[key >= 1e6 ? 1 : 0], c = key % 1e6, long = Math.max(Math.abs(out[i * 8] - out[i * 8 + 2]), Math.abs(out[i * 8 + 1] - out[i * 8 + 3])) / 2;
            const r = m.get(c) || { x: ((c % 100) - 19.5) * 300, z: (Math.floor(c / 100) - 19.5) * 300, first: k, count: 0, pad: 0 };
            r.count++; r.pad = Math.max(r.pad, long); m.set(c, r);
        });
        for (const p of this.paint) p.old = true; // new roads: paint again, and show the old ones until then
        const b = buffer(gl, sorted);
        return { runs: runs.map((m) => [...m.values()]), b, vao: vao(gl, [[b, [[0, 4, gl.FLOAT, false, 32, 0, 1], [1, 4, gl.FLOAT, false, 32, 16, 1]]]]) };
    }

    drawRoads(x, z, p) {
        const { gl } = this, files = this.of("roads");
        if (!files.length) return;
        let painted = false;
        this.paint.forEach((t, k) => {
            const step = t.res * 128, sx = Math.round((x - t.size / 2) / step) * step, sz = Math.round((z - t.size / 2) / step) * step;
            if (t.at && !t.old && Math.hypot(t.at[0] - sx, t.at[1] - sz) < t.size * 0.12) return;
            if (k === 0 && this.height > 700) return;
            if (painted) return; // one a frame
            painted = true;
            t.old = false;
            t.at = [sx, sz];
            bind(gl, t);
            gl.disable(gl.DEPTH_TEST);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.BLEND);
            for (const pass of [0, 1]) {
                gl.blendEquation(pass ? gl.MIN : gl.MAX);
                for (const f of files) {
                    setup(gl, p.road, { uTo: [sx, sz, t.size, 0], uOrg: [f.x, f.z], uPxM: t.res, uPass: pass });
                    gl.bindVertexArray(f.vao);
                    gl.bindBuffer(gl.ARRAY_BUFFER, f.b);
                    for (const r of f.runs[pass]) {
                        const reach = t.size / 2 + 170 + r.pad;
                        if (Math.abs(f.x + r.x - sx - t.size / 2) > reach || Math.abs(f.z + r.z - sz - t.size / 2) > reach) continue;
                        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, r.first * 32);
                        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, r.first * 32 + 16);
                        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r.count);
                    }
                }
            }
            gl.blendEquation(gl.FUNC_ADD);
            gl.disable(gl.BLEND);
            mipmaps(gl, this.road);
        });
    }

    /* ---------- trees ---------- */

    trees(d) {
        const n = new DataView(d.buffer, d.byteOffset).getUint32(0, true), at = 516, out = new Uint32Array(n), first = new Uint32Array(257);
        for (let c = 0, i = 0; c < 256; c++) {
            const count = d[4 + c * 2] | (d[5 + c * 2] << 8), cx = (c % 16) * 256, cz = Math.floor(c / 16) * 256;
            first[c] = i;
            for (let k = 0; k < count; k++, i++) out[i] = ((cx + d[at + i]) | ((cz + d[at + n + i]) << 12) | (d[at + 2 * n + i] << 24)) >>> 0;
        }
        first[256] = n;
        const { gl } = this, b = buffer(gl, out);
        this.version++;
        return { b, first, vao: vao(gl, [[b, [[0, 1, gl.UNSIGNED_INT, false, 4, 0, 1, true]]]]) };
    }

    drawTrees(set, far, planes, eye) {
        const { gl } = this, side = Q / 16;
        for (const f of this.of("trees")) {
            if (Math.abs(f.x + Q / 2 - eye[0]) > far + Q / 2 || Math.abs(f.z + Q / 2 - eye[2]) > far + Q / 2) continue;
            set("uOrg", [f.x, f.z]);
            gl.bindVertexArray(f.vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, f.b);
            for (let c = 0; c < 256; c++) {
                const n = f.first[c + 1] - f.first[c];
                if (!n) continue;
                const x = f.x + ((c % 16) + 0.5) * side - eye[0], z = f.z + (Math.floor(c / 16) + 0.5) * side - eye[2];
                if (Math.hypot(x, z) > far + side * 0.71) continue;
                if (planes && planes.slice(0, 2).some((p) => p[0] * x + p[1] * -this.height + p[2] * z + p[3] < -side * 0.8 - 60)) continue;
                gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 4, f.first[c] * 4);
                gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
            }
        }
    }

    /* ---------- buildings ---------- */

    plans(d, i, j) {
        const v = new DataView(d.buffer, d.byteOffset), n = v.getUint32(0, true), m = v.getUint32(4, true), corners = d.subarray(8, 8 + n), h = new Float32Array(n), pts = new Float32Array(m * 2);
        let at = 8 + n;
        for (let k = 0; k < n; k++) h[k] = (d[at + k] | (d[at + n + k] << 8)) * 0.25;
        at += 2 * n;
        for (let k = 0, x = 0, z = 0; k < m; k++) {
            const a = d[at + k] | (d[at + m + k] << 8), b = d[at + 2 * m + k] | (d[at + 3 * m + k] << 8);
            x += a & 1 ? -((a + 1) >> 1) : a >> 1; z += b & 1 ? -((b + 1) >> 1) : b >> 1;
            pts[k * 2] = x * 0.1 - 300 + X0 + i * Q; pts[k * 2 + 1] = z * 0.1 - 300 + Z0 + j * Q;
        }
        for (let k = 0, first = 0; k < n; first += corners[k], k++) {
            let mx = 0, mz = 0; // by its middle, as the simple boxes are, or a house on the line would be drawn twice
            for (let c = first; c < first + corners[k]; c++) { mx += pts[c * 2] / corners[k]; mz += pts[c * 2 + 1] / corners[k]; }
            const cx = Math.floor((mx - X0 + 300) / CELL), cz = Math.floor((mz - Z0 + 300) / CELL), key = `${i},${j},${cx},${cz}`;
            let c = this.cells.get(key);
            if (!c) this.cells.set(key, c = { i, j, cx, cz, x: X0 - 300 + (cx + 0.5) * CELL, z: Z0 - 300 + (cz + 0.5) * CELL, list: [], pts });
            c.list.push([first, corners[k], h[k]]);
        }
        return {};
    }

    build(x, z) {
        const r = this.q.plans, t0 = performance.now(), todo = [];
        for (const c of this.cells.values()) {
            const d = Math.hypot(c.x - x, c.z - z);
            if (c.mesh && d > r * 1.35 + 300) this.drop(c);
            else if (!c.mesh && d < r) todo.push([d, c]);
        }
        todo.sort((a, b) => a[0] - b[0]);
        for (const [, c] of todo) {
            this.raise(c);
            if (performance.now() - t0 > 5) break;
        }
    }

    mark(c, on) {
        this.version++;
        if (c.cx < 0 || c.cz < 0 || c.cx >= this.cols || c.cz >= this.rows) return;
        this.ready[c.cz * this.cols + c.cx] = on ? 255 : 0;
        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.plan.t);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.cols, this.rows, gl.RED, gl.UNSIGNED_BYTE, this.ready);
    }
    drop(c) { this.gl.deleteBuffer(c.mesh.b); this.gl.deleteVertexArray(c.mesh.vao); c.mesh = null; this.mark(c, false); }

    raise(c) {
        const { gl } = this, m = new Mesh(c.x, c.z);
        for (const [first, n, h] of c.list) house(m, c.pts, first, n, h, this.ground, this.q.fancy);
        const b = buffer(gl, m.f.subarray(0, m.n * 7));
        c.mesh = { b, count: m.n, vao: vao(gl, [[b, [[0, 3, gl.FLOAT, false, 28, 0], [1, 4, gl.BYTE, true, 28, 12], [2, 2, gl.FLOAT, false, 28, 16], [3, 4, gl.UNSIGNED_BYTE, true, 28, 24]]]]) };
        this.mark(c, true);
    }

    drawPlans(set, planes, eye, at, reach) {
        const { gl } = this, near = (c) => Math.hypot(c.x - eye[0], c.z - eye[2]);
        // nearest first: what they hide is then never coloured in
        for (const c of [...this.cells.values()].filter((c) => c.mesh).sort((a, b) => near(a) - near(b))) {
            if (at && Math.hypot(c.x - at[0], c.z - at[1]) > reach + CELL) continue;
            const x = c.x - eye[0], z = c.z - eye[2];
            if (planes?.some((p) => p[0] * x + p[1] * (1330 - eye[1]) + p[2] * z + p[3] < -(Math.abs(p[0]) + Math.abs(p[2])) * CELL * 0.75 - Math.abs(p[1]) * 300)) continue;
            set("uOrg", [c.x, 0, c.z]);
            gl.bindVertexArray(c.mesh.vao);
            gl.drawArrays(gl.TRIANGLES, 0, c.mesh.count);
        }
    }

    tidy(x, z) {
        for (const [key, f] of this.files) {
            if (!f.done || Math.max(Math.abs(f.x + Q / 2 - x), Math.abs(f.z + Q / 2 - z)) < Q * 2.2) continue;
            if (f.kind === "plans") for (const [k, c] of this.cells) if (c.i === f.i && c.j === f.j) { if (c.mesh) this.drop(c); this.cells.delete(k); }
            if (f.b) { this.gl.deleteBuffer(f.b); this.gl.deleteVertexArray(f.vao); }
            this.files.delete(key);
        }
    }
}

/* ---------- one house: walls, parapet, roof, and the things people keep on it ---------- */

let pool = new Float32Array(7 * 200000);
class Mesh {
    constructor(x, z) { this.x = x; this.z = z; this.n = 0; this.f = pool; this.b = new Int8Array(pool.buffer); this.u = new Uint8Array(pool.buffer); }
    v(x, y, z, nx, ny, nz, u, w, a, b, c, d) {
        if ((this.n + 1) * 7 > this.f.length) { const g = new Float32Array(pool.length * 2); g.set(pool); pool = g; this.f = g; this.b = new Int8Array(g.buffer); this.u = new Uint8Array(g.buffer); }
        const i = this.n * 7, k = i * 4;
        this.f[i] = x - this.x; this.f[i + 1] = y; this.f[i + 2] = z - this.z;
        this.b[k + 12] = nx * 127; this.b[k + 13] = ny * 127; this.b[k + 14] = nz * 127; this.b[k + 15] = 0;
        this.f[i + 4] = u; this.f[i + 5] = w;
        this.u[k + 24] = a; this.u[k + 25] = b; this.u[k + 26] = c; this.u[k + 27] = d;
        this.n++;
    }
    // an upright rectangle from a to b, facing right of that direction
    wall(ax, az, bx, bz, y0, y1, w0, len, a, b, d, flip = 1) {
        const l = Math.hypot(bx - ax, bz - az) || 1, nx = ((bz - az) / l) * flip, nz = (-(bx - ax) / l) * flip, h = l / 2, c = Math.min(255, (len / 60) * 255), w1 = w0 + y1 - y0;
        this.v(ax, y0, az, nx, 0, nz, -h, w0, a, b, c, d); this.v(bx, y0, bz, nx, 0, nz, h, w0, a, b, c, d); this.v(bx, y1, bz, nx, 0, nz, h, w1, a, b, c, d);
        this.v(ax, y0, az, nx, 0, nz, -h, w0, a, b, c, d); this.v(bx, y1, bz, nx, 0, nz, h, w1, a, b, c, d); this.v(ax, y1, az, nx, 0, nz, -h, w1, a, b, c, d);
    }
    flat(p, y, ny, a, d, u = 1) { for (const [x, z] of p) this.v(x, y, z, 0, ny, 0, u, 0, a, 0, 0, d); }
    // a box turned to lie along (cx, cz)
    box(x, z, dx, dz, hx, hz, y0, y1, a, d, side = 0) {
        const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + dx * s * hx - dz * t * hz, z + dz * s * hx + dx * t * hz]);
        for (let i = 0; i < 4; i++) { const [q, r] = [p[i], p[(i + 1) % 4]]; this.wall(q[0], q[1], r[0], r[1], y0, y1, 0, 1, a, side, d); }
        this.flat([p[0], p[2], p[1], p[0], p[3], p[2]], y1, 1, a, d);
    }
    tank(x, z, y, r, h, a, d) {
        const s = 8, at = (i) => [x + Math.cos((i / s) * 6.2832) * r, z + Math.sin((i / s) * 6.2832) * r];
        for (let i = 0; i < s; i++) { const p = at(i), q = at(i + 1), c = (k) => [Math.cos((k / s) * 6.2832), Math.sin((k / s) * 6.2832)], [m, n] = [c(i), c(i + 1)];
            for (const [e, f, g] of [[p, m, 0], [q, n, 0], [q, n, 1], [p, m, 0], [q, n, 1], [p, m, 1]]) this.v(e[0], y + g * h, e[1], f[0], 0, f[1], 0, 0, a, 0, 0, d);
            this.flat([p, q, [x, z]], y + h, 1, a, d); }
    }
}

function ears(p) { // triangles of a simple polygon, as indices
    const n = p.length, out = [], left = Array.from({ length: n }, (_, i) => i), area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = n * n;
    for (let i = 0; left.length > 3 && guard-- > 0;) {
        const m = left.length, [ia, ib, ic] = [left[(i + m - 1) % m], left[i % m], left[(i + 1) % m]], [a, b, c] = [p[ia], p[ib], p[ic]];
        if (area(a, b, c) > 1e-6 && !left.some((k) => k !== ia && k !== ib && k !== ic && area(a, b, p[k]) >= 0 && area(b, c, p[k]) >= 0 && area(c, a, p[k]) >= 0)) { out.push(ia, ib, ic); left.splice(i % m, 1); i = 0; } else if (++i > m * 2) break;
    }
    if (left.length === 3) out.push(...left); else for (let i = 1; i < left.length - 1; i++) out.push(left[0], left[i], left[i + 1]);
    return out;
}
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

function house(m, pts, first, n, h, ground, fancy) {
    const p = [];
    let low = 1e9, high = -1e9, cx = 0, cz = 0, area = 0, long = 0, li = 0;
    for (let i = 0; i < n; i++) { const x = pts[(first + i) * 2], z = pts[(first + i) * 2 + 1], y = ground(x, z); p.push([x, z]); low = Math.min(low, y); high = Math.max(high, y); cx += x / n; cz += z / n; }
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); area += (a[0] * b[1] - b[0] * a[1]) / 2; if (l > long) { long = l; li = i; } }
    const r = (k) => hash(cx * 0.37 + k * 3.1, cz * 0.71), street = (low + high) / 2 + 0.1, y0 = low - 1.5, seed = Math.floor(r(1) * 256), top = street + h, tin = h < 3.6 || (area < 30 && h < 5), parapet = tin ? 0 : r(2) < 0.85 ? 0.95 : 0.3, kind = Math.min(99, Math.round((h + parapet) * 2));
    for (let i = 0; i < n; i++) {
        const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), side = Math.floor((l > long * 0.8 && r(20) < 0.7 ? 0.5 + 0.5 * r(5 + i) : r(5 + i)) * 255);
        m.wall(a[0], a[1], b[0], b[1], y0, top + parapet, y0 - street, l, seed, side, kind);
        if (parapet > 0.5) { // its inner face stands a little way in: two faces in one place flicker
            const ix = (-(b[1] - a[1]) / (l || 1)) * 0.12, iz = ((b[0] - a[0]) / (l || 1)) * 0.12;
            m.wall(a[0] + ix, a[1] + iz, b[0] + ix, b[1] + iz, top, top + parapet, 0, l, seed, 0, 205, -1);
        }
        // floors that jut out above the street, with a railing
        if (fancy && l > 4.5 && h > 6 && side > 128 && r(40 + i) < 0.42) {
            const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, nx = dz, nz = -dx, w = Math.min(l * 0.42, 1.4 + r(60 + i) * 2.4), mid = l * (0.35 + 0.3 * r(70 + i)), ox = a[0] + dx * mid + nx * 0.55, oz = a[1] + dz * mid + nz * 0.55;
            for (let f = 1; f * 3.05 < h - 2; f++) { const y = street + f * 3.05; m.box(ox, oz, dx, dz, w, 0.55, y - 0.14, y, seed, 205); m.box(ox + nx * 0.5, oz + nz * 0.5, dx, dz, w, 0.05, y, y + 0.95, seed, r(90) < 0.5 ? 203 : 205); }
        }
    }
    const t = ears(p);
    for (let i = 0; i < t.length; i += 3) for (const k of [t[i], t[i + 2], t[i + 1]]) m.v(p[k][0], top, p[k][1], 0, 1, 0, cx - m.x, cz - m.z, seed, tin ? 255 : 0, 0, 200);
    if (tin || area < 28) return;
    const a = p[li], b = p[(li + 1) % n], dx = (b[0] - a[0]) / long, dz = (b[1] - a[1]) / long, w = Math.sqrt(area), in_ = (x, z) => { let s = false; for (let i = 0, j = n - 1; i < n; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) s = !s; return s; };
    const spot = (u, v) => { const x = cx + (dx * u - dz * v) * w, z = cz + (dz * u + dx * v) * w; return in_(x, z) && in_(x + 0.8, z + 0.8) && in_(x - 0.8, z - 0.8) ? [x, z] : null; };
    const s = spot(r(30) < 0.5 ? 0.24 : -0.24, r(31) < 0.5 ? 0.2 : -0.2);
    if (s && r(32) < 0.72) { m.box(s[0], s[1], dx, dz, 1.5, 1.2, top, top + 2.5, seed, 5, 40); if (r(33) < 0.6) m.tank(s[0], s[1], top + 2.5, 0.55, 1.2, seed, r(34) < 0.7 ? 202 : 203); }
    for (let k = 0; k < 2 + (area > 140 ? 2 : 0); k++) { const q = spot((r(50 + k) - 0.5) * 0.8, (r(54 + k) - 0.5) * 0.8); if (q && r(58 + k) < 0.55) m.tank(q[0], q[1], top, 0.5 + r(62 + k) * 0.2, 1.15, seed, r(66 + k) < 0.68 ? 202 : 203); }
    const q = spot(0.1, -0.12);
    if (fancy && q && r(80) < 0.22) m.box(q[0], q[1], 0.9, 0.436, 1.4, 0.9, top + 0.35, top + 0.5, seed, 204);
}

export const planReach = (q, h) => clamp(q.plans - h * 0.1, 300, q.plans);
