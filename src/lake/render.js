import { bind, buffer, layered, layerTarget, mipmaps, multisampled, program, quad, QUAD, set, target, texture, setup, vao } from "./gl.js";
import { DAM, LAKE_LOW, LAKE_TOP, LEVELS, PLACES, xz } from "./geo.js";
import { clamp, cross, looking, multiply, norm, ortho, perspective, smooth, apply } from "./math.js";
import * as air from "./shaders/air.js";
import * as land from "./shaders/land.js";
import * as town from "./shaders/city.js";
import * as post from "./shaders/post.js";
import * as nearby from "./shaders/near.js";
import { Near } from "./near.js";
import { boudha, dharahara, lotus, swayambhu, TEMPLES } from "./mesh.js";
import { groundReader } from "./data.js";

const FAR = 420000, AP_FAR = 190000, LEAF = 620, TOP = 9; // the root squares are LEAF * 2^TOP wide
const SIM = { n: 512, size: 8200 };

export class Renderer {
    constructor(gl, data, quality) {
        this.gl = gl;
        this.q = quality;
        this.data = data;
        this.frame = 0;
        this.groundRaw = groundReader(data.heights);
        this.shadowKey = "";
        this.stroke = [];
        this.compile();
    }

    /* The programs compile side by side while the page stays alive; the rest waits for those the opening needs */
    async prepare() {
        const { p } = this, later = [p.city, p.cityS, p.plan, p.planS, p.wood, p.woodS, p.auto, p.lamp, p.car, p.road];
        while (Object.values(p).some((q) => !later.includes(q) && !q.done())) await new Promise((r) => setTimeout(r, 40));
        this.upload();
        this.meshes();
        this.near = new Near(this.gl, this.groundRaw, this.q);
    }

    compile() {
        const { gl } = this;
        const P = (name, vs, fs) => program(gl, name, vs, fs);
        this.p = {
            tr: P("transmittance", QUAD, air.transmittanceFS), ms: P("scattering", QUAD, air.multiFS), sky: P("sky", QUAD, air.skyFS), ap: P("aerial", QUAD, air.aerialFS),
            amb: P("ambient", QUAD, air.ambientFS), back: P("backdrop", QUAD, air.backdropFS), star: P("stars", air.starVS, air.starFS),
            normal: P("normals", QUAD, land.normalFS), shadow: P("shadow", QUAD, land.shadowFS), land: P("land", land.landVS, land.landFS), tree: P("trees", land.treeVS, land.treeFS), water: P("water", land.waterVS, land.waterFS),
            bed: P("bed", QUAD, land.bedFS), flux: P("flux", QUAD, land.fluxFS), depth: P("depth", QUAD, land.depthFS), eta: P("surface", QUAD, land.etaFS),
            city: P("city", town.cityVS, town.cityFS), cityS: P("city shadow", town.cityShadowVS, town.noneFS), mon: P("monuments", town.monumentVS, town.monumentFS), monS: P("monument shadow", town.monumentShadowVS, town.noneFS),
            lamp: P("lamps", town.lampVS, town.lampFS), car: P("cars", town.carVS, town.lampFS), road: P("roads", nearby.roadVS, nearby.roadFS), plan: P("houses", nearby.planVS, nearby.planFS), planS: P("house shadows", nearby.planShadowVS, town.noneFS), wood: P("real trees", nearby.treeNearVS, nearby.treeNearFS), woodS: P("tree shadows", nearby.treeCastVS, nearby.treeCastFS), auto: P("traffic", nearby.autoVS, nearby.autoFS), blade: P("blade", town.bladeVS, town.bladeFS),
            mist: P("mist", QUAD, post.mistFS), merge: P("merge", QUAD, post.mergeFS), down: P("down", QUAD, post.downFS), up: P("up", QUAD, post.upFS), final: P("final", QUAD, post.finalFS),
        };
    }

    upload() {
        const { gl, data } = this;
        const maps = data.heights.map((h, i) => texture(gl, LEVELS[i].w, LEVELS[i].h, "r32f", { data: h, linear: false }));
        const photo = texture(gl, data.photos[0].width, data.photos[0].height, "srgb", { source: data.photos[0], mips: true });
        // the two wider photographs share a texture, stretched to one size
        const wide = layered(gl, 1536, 1456, 2, "srgb", { mips: true });
        [1, 2].forEach((k) => {
            const one = texture(gl, data.photos[k].width, data.photos[k].height, "srgb", { source: data.photos[k] }), from = target(gl, one.w, one.h, one), to = layerTarget(gl, wide, k - 1);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.f);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.f);
            gl.blitFramebuffer(0, 0, one.w, one.h, 0, 0, wide.w, wide.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
            gl.deleteFramebuffer(from.f); gl.deleteFramebuffer(to.f); gl.deleteTexture(one.t);
        });
        mipmaps(gl, wide);
        data.photos.forEach((b) => b.close());
        this.aux = texture(gl, 1024, 864, "rgba8", { data: interleave(data.aux, 1024 * 864, 4) });
        this.maskT = texture(gl, 2048, 1728, "rg8", { data: interleave(data.mask, 2048 * 1728, 2), mips: true });
        this.fixed = { uHi: maps[0], uHm: maps[1], uHo: maps[2], uAi: photo, uAw: wide, uAux: this.aux, uMask: this.maskT };

        const lut = (w, h, format = "rgba16f") => { const t = texture(gl, w, h, format); return target(gl, w, h, t); };
        this.tr = lut(256, 64); this.ms = lut(32, 32); this.sky = lut(256, 128); this.ap = lut(2048, 36); this.amb = lut(2, 1);
        // the sky map goes all the way round the compass
        gl.bindTexture(gl.TEXTURE_2D, this.sky.tex.t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        this.sh = lut(this.q.shadow, Math.round(this.q.shadow * 0.84375), "r8"); this.shM = lut(768, 728, "r8");
        const box = texture(gl, this.q.box, this.q.box, "depth", { compare: true });
        this.box = target(gl, this.q.box, this.q.box, null, box);

        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        // normals and openness, once
        const N = layered(gl, LEVELS[0].w, LEVELS[0].h, 3, "rgba8", { mips: true });
        maps.forEach((t, i) => {
            const l = LEVELS[i], fb = layerTarget(gl, N, i);
            bind(gl, fb);
            setup(gl, this.p.normal, this.fixed, { uH: t, uRect: [l.x, l.z, l.sx, l.sz], uStep: [l.sx / l.w, l.sz / l.h] });
            quad(gl);
            gl.deleteFramebuffer(fb.f);
        });
        mipmaps(gl, N);
        this.fixed.uN = N;

        // soft tiling noise for the mist
        const n = 48, v = new Uint8Array(n ** 3), grid = (k, seed) => { const r = new Float32Array(k ** 3); let s = seed; for (let i = 0; i < r.length; i++) { s = (s * 16807) % 2147483647; r[i] = s / 2147483647; } return r; };
        const octaves = [[4, 0.55, grid(4, 11)], [8, 0.3, grid(8, 23)], [16, 0.15, grid(16, 47)]];
        for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
            let sum = 0;
            for (const [k, a, g] of octaves) {
                const p = [x, y, z].map((c) => (c / n) * k), f = p.map(Math.floor), t = p.map((c, j) => { const u = c - f[j]; return u * u * (3 - 2 * u); });
                const s = (a1, b1, c1) => g[((f[2] + c1) % k) * k * k + ((f[1] + b1) % k) * k + ((f[0] + a1) % k)];
                const l = (b1, c1) => s(0, b1, c1) + (s(1, b1, c1) - s(0, b1, c1)) * t[0];
                const q = l(0, 0) + (l(1, 0) - l(0, 0)) * t[1], w = l(0, 1) + (l(1, 1) - l(0, 1)) * t[1];
                sum += a * (q + (w - q) * t[2]);
            }
            v[i] = sum * 255;
        }
        this.noise = texture(gl, n, n, "r8", { data: v, d: n, repeat: true });

        // the patch of the gorge where the water is simulated, with the lake at its northern and eastern edge
        const s = SIM.size;
        this.simRect = [DAM.at[0] - s * 0.6, DAM.at[1] - s * 0.4, s, s];
        const state = () => [0, 1].map(() => lut(SIM.n, SIM.n, "rgba32f"));
        this.simState = state(); this.simFlux = state();
        this.bed = lut(SIM.n, SIM.n, "r32f"); this.eta = lut(SIM.n, SIM.n, "r32f");
        for (const t of [...this.simState, ...this.simFlux, this.bed, this.eta]) { gl.bindTexture(gl.TEXTURE_2D, t.tex.t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }
        this.flow = this.simState[0];
        const fill = new Uint8Array(SIM.n * SIM.n);
        for (let j = 0; j < SIM.n; j++) for (let i = 0; i < SIM.n; i++) {
            const x = this.simRect[0] + ((i + 0.5) / SIM.n) * s, z = this.simRect[1] + ((j + 0.5) / SIM.n) * s;
            fill[j * SIM.n + i] = this.fillLevel(x, z) <= LAKE_TOP ? 255 : 0;
        }
        this.fill = texture(gl, SIM.n, SIM.n, "r8", { data: fill, linear: false });
    }

    // The lake level at which this spot goes under, or 1455 if it never does
    fillLevel(x, z) {
        const l = LEVELS[0], i = Math.floor(((x - l.x) / l.sx) * 1024), j = Math.floor(((z - l.z) / l.sz) * 864);
        return i < 0 || j < 0 || i > 1023 || j > 863 ? 1455 : 1200 + this.data.aux[j * 1024 + i];
    }

    meshes() {
        const { gl, data } = this;
        // one square of 32 x 32 cells, used for every piece of ground
        const n = 32, g = new Float32Array((n + 1) ** 2 * 2), idx = new Uint16Array(n * n * 6);
        for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { g[k++] = i / n; g[k++] = j / n; }
        for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; for (const v of (i + j) % 2 ? [a, b, a + 1, a + 1, b, b + 1] : [a, b, b + 1, a, b + 1, a + 1]) idx[k++] = v; }
        const grid = buffer(gl, g), index = buffer(gl, idx, gl.ELEMENT_ARRAY_BUFFER);
        this.nodeBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, 2048 * 16, gl.DYNAMIC_DRAW);
        this.landVAO = vao(gl, [[grid, [[0, 2, gl.FLOAT, false, 0, 0]]], [this.nodeBuffer, [[1, 4, gl.FLOAT, false, 16, 0, 1]]]], index);
        this.bounds = new Map();
        this.none = gl.createVertexArray();

        const cb = buffer(gl, data.city.data);
        const layout = (first) => vao(gl, [[cb, [[0, 3, gl.UNSIGNED_INT, false, 12, first * 12, 1, true]]]]);
        for (const c of data.city.chunks) { c.vao = layout(c.first); c.y = this.groundRaw(c.x + data.city.size / 2, c.z + data.city.size / 2); }
        data.city.data = null;

        this.lampCount = data.lamps.length / 6;
        const lamps = new Uint32Array(this.lampCount * 2), l8 = data.lamps;
        for (let i = 0; i < this.lampCount; i++) { const k = i * 6; lamps[i * 2] = (l8[k] | (l8[k + 1] << 8) | (l8[k + 2] << 16) | (l8[k + 3] << 24)) >>> 0; lamps[i * 2 + 1] = l8[k + 4] | (l8[k + 5] << 8); }
        const lb = buffer(gl, lamps);
        this.lampVAO = vao(gl, [[lb, [[0, 2, gl.UNSIGNED_INT, false, 8, 0, 0, true]]]]);
        this.starCount = data.stars.length / 6;
        const stars = new Float32Array(this.starCount * 4), sv = new DataView(data.stars.buffer, data.stars.byteOffset);
        for (let i = 0; i < this.starCount; i++) stars.set([sv.getUint16(i * 6, true) / 65535, sv.getInt16(i * 6 + 2, true) / 32767, sv.getUint8(i * 6 + 4) / 255, sv.getUint8(i * 6 + 5) / 255], i * 4);
        this.starVAO = vao(gl, [[buffer(gl, stars), [[0, 2, gl.FLOAT, false, 16, 0], [1, 2, gl.FLOAT, false, 16, 8]]]]);

        // main roads as chains of points, and cars that run along them
        const head = new Uint32Array(data.paths.buffer.slice(data.paths.byteOffset, data.paths.byteOffset + 8)), roads = head[0], points = head[1];
        const len = new Uint16Array(data.paths.buffer.slice(data.paths.byteOffset + 8, data.paths.byteOffset + 8 + roads * 2));
        const pts = new Float32Array(1024 * Math.ceil(points / 1024) * 4), raw = new Uint16Array(data.paths.buffer.slice(data.paths.byteOffset + 8 + roads * 2));
        const l0 = LEVELS[0];
        for (let i = 0; i < points; i++) { pts[i * 4] = l0.x + (raw[i * 2] / 65535) * l0.sx; pts[i * 4 + 1] = l0.z + (raw[i * 2 + 1] / 65535) * l0.sz; }
        this.path = texture(gl, 1024, Math.ceil(points / 1024), "rgba32f", { data: pts, linear: false });
        const cars = [];
        for (let r = 0, at = 0; r < roads; at += len[r], r++) for (let i = 0; i < len[r] * this.q.traffic; i++) if (len[r] > 3) cars.push(at, len[r], Math.random() * len[r], (Math.random() > 0.5 ? 1 : -1) * (0.32 + Math.random() * 0.3));
        this.carCount = cars.length / 4;
        const carBuffer = buffer(gl, new Float32Array(cars));
        this.carVAO = vao(gl, [[carBuffer, [[0, 4, gl.FLOAT, false, 16, 0]]]]);
        this.autoVAO = vao(gl, [[carBuffer, [[0, 4, gl.FLOAT, false, 16, 0, 1]]]]);

        const low = (x, z, r) => { let y = 1e9; for (let i = 0; i < 24; i++) y = Math.min(y, this.groundRaw(x + Math.cos(i) * r, z + Math.sin(i) * r)); return y; };
        const put = (mesh, lon, lat, r, turn, order) => { const [x, z] = xz(lon, lat); return { ...this.mesh(mesh), at: [x, low(x, z, r) + 1, z], turn, order }; };
        this.monuments = [
            put(boudha(), 85.36197, 27.72149, 60, 0, 0.05), put(TEMPLES.pashupati(), 85.3487, 27.71049, 25, 0.1, 0.05), put(dharahara(), 85.31193, 27.70058, 25, 0, 0.5),
            put(TEMPLES.taleju(), 85.30754, 27.70485, 30, 0.12, 0.05), put(TEMPLES.kasthamandap(), 85.30578, 27.7039, 20, 0.12, 0.05), put(TEMPLES.patan(), 85.32513, 27.67364, 30, 0.1, 0.05), put(TEMPLES.nyatapola(), 85.42935, 27.67133, 25, -0.2, 0.05),
        ];
        const [sx, sz] = xz(85.2904, 27.71495);
        this.hill = [sx, this.groundRaw(sx, sz) - 4, sz];
        this.swayambhu = { ...this.mesh(swayambhu()), at: this.hill, turn: 0.35, order: 0 };
        this.lotus = { ...this.mesh(lotus()), at: this.hill, turn: 0 };
        this.bladeBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.bladeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, 512 * 16, gl.DYNAMIC_DRAW);
        this.bladeVAO = vao(gl, [[this.bladeBuffer, [[0, 4, gl.FLOAT, false, 16, 0]]]]);
        for (const p of PLACES) { const [x, z] = xz(...p.at); p.pos = [x, this.groundRaw(x, z), z]; }
    }

    mesh({ data, count }) {
        const { gl } = this, b = buffer(gl, data);
        return { count, vao: vao(gl, [[b, [[0, 3, gl.FLOAT, false, 28, 0], [1, 3, gl.FLOAT, false, 28, 12], [2, 4, gl.UNSIGNED_BYTE, true, 28, 24]]]]) };
    }

    resize(w, h) {
        const { gl } = this;
        if (this.w === w && this.h === h) return;
        [this.w, this.h] = [w, h];
        for (const t of this.screen || []) { if (t.f) gl.deleteFramebuffer(t.f); if (t.tex) gl.deleteTexture(t.tex.t); if (t.depth && t.depth !== t.tex) gl.deleteTexture(t.depth.t); (t.bufs || []).forEach((b) => gl.deleteRenderbuffer(b)); }
        const color = (a, b, depth) => target(gl, a, b, texture(gl, a, b, "rgba16f"), depth ? texture(gl, a, b, "depth", { linear: false }) : null);
        const max = Math.min(this.q.msaa, gl.getParameter(gl.MAX_SAMPLES));
        this.msaa = max > 1 ? multisampled(gl, w, h, max) : null;
        if (this.msaa && !this.msaa.ok) this.msaa = null;
        this.hdr = color(w, h, true);
        this.merged = color(w, h);
        const half = [Math.ceil(w / 2), Math.ceil(h / 2)];
        this.mistT = color(...half);
        this.reflect = color(...half, true);
        this.bloom = [];
        for (let i = 0, [a, b] = half; i < 6 && Math.min(a, b) > 6; i++, a = Math.ceil(a / 2), b = Math.ceil(b / 2)) this.bloom.push(color(a, b));
        this.screen = [this.msaa, this.hdr, this.merged, this.mistT, this.reflect, ...this.bloom].filter(Boolean);
    }

    /* Which squares of ground to draw: small ones near the camera, large ones far away */
    nodes(cam, planes, minSize = 0) {
        const O = LEVELS[2], list = [], range = this.q.range;
        const visit = (x, z, size) => {
            if (x > O.x + O.sx || z > O.z + O.sz || x + size < O.x || z + size < O.z) return;
            const key = `${x},${z},${size}`;
            let b = this.bounds.get(key);
            if (!b) {
                let lo = 1e9, hi = -1e9;
                for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { const h = this.groundRaw(clamp(x + (size * i) / 8, O.x, O.x + O.sx), clamp(z + (size * j) / 8, O.z, O.z + O.sz)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
                const pad = Math.min(900, size * 0.12);
                b = [lo - pad - 20, hi + pad + 20];
                if (Math.hypot(x + size / 2 - DAM.at[0], z + size / 2 - DAM.at[1]) < size * 0.75 + 1600) b[1] = Math.max(b[1], 1650);
                this.bounds.set(key, b);
            }
            const dx = Math.max(x - cam[0], cam[0] - x - size, 0), dz = Math.max(z - cam[2], cam[2] - z - size, 0), dy = Math.max(b[0] - cam[1], cam[1] - b[1], 0);
            const flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy), drop = flat * flat * 6.77e-8, far = Math.hypot(dx + size, dz + size);
            const c = [x + size / 2 - cam[0], (b[0] + b[1] - drop - far * far * 6.77e-8) / 2 - cam[1], z + size / 2 - cam[2]], e = [size / 2, (b[1] - b[0] - drop + far * far * 6.77e-8) / 2, size / 2];
            for (const p of planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -(Math.abs(p[0]) * e[0] + Math.abs(p[1]) * e[1] + Math.abs(p[2]) * e[2])) return;
            if (size > LEAF * 1.01 && size > minSize && d < size * range) { const h = size / 2; visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h); } else list.push([d, x, z, size]);
        };
        const S = LEAF * 2 ** TOP;
        for (let z = O.z; z < O.z + O.sz; z += S) for (let x = O.x; x < O.x + O.sx; x += S) visit(x, z, S);
        list.sort((a, b) => a[0] - b[0]);
        const n = Math.min(2048, list.length), out = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) out.set([list[i][1], list[i][2], list[i][3], list[i][3] * 2], i * 4);
        return out;
    }

    drawNodes(nodes) {
        const { gl } = this;
        gl.bindVertexArray(this.landVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, nodes);
        gl.drawElementsInstanced(gl.TRIANGLES, 32 * 32 * 6, gl.UNSIGNED_SHORT, 0, nodes.length / 4);
    }

    /* Move the water in the gorge on by one frame */
    simulate(S) {
        const { gl, p } = this;
        gl.disable(gl.DEPTH_TEST);
        const shared = { ...this.fixed, uSimRect: this.simRect, uCut: S.cut, uErode: S.erode, uFill: this.fill, uLevel: S.level, uBed: this.bed.tex, uDx: SIM.size / SIM.n, uDt: 0.16 };
        bind(gl, this.bed);
        setup(gl, p.bed, shared);
        quad(gl);
        if (S.simReset) {
            for (const t of [...this.simState, ...this.simFlux]) { bind(gl, t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
            // begin with the lake already standing behind the wall
            bind(gl, this.simState[0]);
            setup(gl, p.depth, shared, { uState: this.simState[1].tex, uFlux: this.simFlux[0].tex, uStart: 1 });
            quad(gl);
            S.simReset = false;
        }
        for (let i = 0; i < S.simSteps; i++) {
            bind(gl, this.simFlux[1]);
            setup(gl, p.flux, shared, { uState: this.simState[0].tex, uFlux: this.simFlux[0].tex });
            quad(gl);
            this.simFlux.reverse();
            bind(gl, this.simState[1]);
            setup(gl, p.depth, shared, { uState: this.simState[0].tex, uFlux: this.simFlux[0].tex, uStart: 0 });
            quad(gl);
            this.simState.reverse();
        }
        bind(gl, this.eta);
        setup(gl, p.eta, shared, { uState: this.simState[0].tex });
        quad(gl);
        this.flow = this.simState[0];
    }

    render(S) {
        const { gl, p, w, h } = this;
        this.frame++;
        const { cam } = S;
        const near = clamp((cam.pos[1] - this.groundRaw(cam.pos[0], cam.pos[2])) * 0.09, 2, 60);
        const proj = perspective(cam.fov, w / h, near, FAR), view = looking(cam.dir), vp = multiply(proj, view);
        this.vp = vp;
        const t = Math.tan(cam.fov / 2), right = norm(cross(cam.dir, [0, 1, 0])), up = cross(right, cam.dir);
        const rays = { uRayX: right.map((v) => v * t * (w / h)), uRayY: up.map((v) => v * t), uRayZ: cam.dir };
        const m = S.matrix, skyM = [m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1];
        const alt = Math.max(0.6, cam.pos[1] / 1000);
        const L = S.sunE > 0 ? S.sun : S.moon;

        const close = S.city >= 1 && [p.plan, p.planS, p.wood, p.woodS, p.auto, p.road].every((q) => q.done()), set1 = (prog) => (key, v) => set(gl, prog, key, v);
        if (close || S.city > 0.6) this.near.update(cam, S.dt || 0.016, p);
        const back = cam.dir.map((v) => -v), pxAngle = (2 * t) / h;
        const world = {
            ...this.fixed, ...this.near.uniforms(), uNearOn: close ? 1 : 0, uEye: [cam.pos[0], cam.pos[2]], uShown: 1e9, uPxAngle: pxAngle, uRight: right, uBack: back, uTreeFar: this.q.treeFar, uTr: this.tr.tex, uMs: this.ms.tex, uSky: this.sky.tex, uAP: this.ap.tex, uAmb: this.amb.tex, uSh: this.sh.tex, uShM: this.shM.tex, uBox: this.box.tex,
            uCam: cam.pos, uSun: S.sun, uMoon: S.moon, uSunE: S.sunE, uMoonE: S.moonE, uGlow: S.glow, uNight: S.night, uTime: S.time, uHaze: S.haze, uAlt: alt, uAPfar: AP_FAR,
            uVPmain: vp, uVP: vp, uSkyM: skyM, uCut: S.cut, uErode: S.erode, uLevel: S.level, uCity: S.city, uWet: S.wet, uClip: 0, uRange: this.q.range, uSimRect: this.simRect, uEta: this.eta.tex, uFlow: this.flow.tex,
            uSimOn: 0, uReflectOn: 0, uReflect: this.reflect.tex, uRes: [w, h], uPx: Math.max(1, h / 900), uFocal: h / (2 * t), uLit: S.lit, uMist: S.mist, uMistTop: S.mistTop, uCirrus: S.cirrus, uDraining: S.simOn ? 1 : 0, ...rays,
        };
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
        if (this.frame > 60 && this.frame % 24 === 0) this.warm(world);

        const pass = (t2, prog, ...more) => { bind(gl, t2); setup(gl, prog, world, ...more); quad(gl); };
        if (this.hazeKey !== S.haze) { this.hazeKey = S.haze; pass(this.tr, p.tr); pass(this.ms, p.ms); }
        // on small graphics chips the sky is worked out every third frame; it changes slowly
        if (!this.q.easy || this.frame % 3 === 1) { pass(this.sky, p.sky); pass(this.amb, p.amb); }
        pass(this.ap, p.ap);

        // Mountain shadows, only when the light has moved or the rock has
        const key = `${L.map((v) => v.toFixed(3))}|${S.cut.toFixed(2)}|${S.erode.toFixed(1)}`;
        if (key !== this.shadowKey) {
            this.shadowKey = key;
            LEVELS.slice(0, 2).forEach((l, i) => pass(i ? this.shM : this.sh, p.shadow, { uRect: [l.x, l.z, l.sx, l.sz], uL: L, uReach: i ? 60000 : 22000 }));
        }
        if (S.simOn) this.simulate(S);

        const planes = frustum(vp);
        const nodes = this.nodes(cam.pos, planes);
        const chunks = this.visibleChunks(cam, planes, S);

        // Shadows of buildings and temples around the point being looked at
        let boxOn = 0;
        const height = cam.pos[1] - this.groundRaw(cam.pos[0], cam.pos[2]);
        // The map is drawn from a fixed spot in fixed steps of size, and again only when something in it has changed.
        const want = clamp(cam.dist * 1.25, 500, 5200), step = Math.log2(want / 500) * 2;
        if (this.boxStep === undefined || step > this.boxStep || step < this.boxStep - 1.25) this.boxStep = Math.ceil(step - 1e-6);
        const reach = 500 * 2 ** (this.boxStep / 2), grid = reach / 8, ahead = Math.min(cam.dist, want), snap = (v, g) => Math.round(v / g) * g;
        const ax = snap(cam.pos[0] + cam.dir[0] * ahead, grid), az = snap(cam.pos[2] + cam.dir[2] * ahead, grid), from = [ax, this.groundRaw(ax, az), az], eye = [snap(cam.pos[0], 40), snap(cam.pos[2], 40)];
        let boxVP = this.boxVP;
        if (S.city > 0.02 && L[1] > 0.02 && height < 6500) {
            boxOn = 1;
            const trees = close && reach < 2200 && height < 1200;
            const now = [from, reach, L.map((v) => v.toFixed(3)), S.city, S.stupa, S.lotus, close, trees && eye, this.near.version, this.q.density].join();
            if (now !== this.boxKey) {
                this.boxKey = now;
                boxVP = this.boxVP = this.lightMatrix(L, from, reach);
                this.boxFrom = from;
                const there = { ...world, uCam: from, uBoxVP: boxVP };
                bind(gl, this.box);
                gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
                setup(gl, p.cityS, there, { uPart: 0, uChunkSize: this.data.city.size });
                const size = this.data.city.size;
                for (const c of this.data.city.chunks) {
                    const d = Math.hypot(c.x + size / 2 - ax, c.z + size / 2 - az);
                    if (d > reach * 1.2 + size) continue;
                    set(gl, p.cityS, "uChunk", [c.x, c.z]);
                    gl.bindVertexArray(c.vao);
                    gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, Math.ceil(c.count * clamp(2600 / reach, 0.35, 1) * this.q.density));
                }
                this.drawMonuments(p.monS, there, S);
                if (close) {
                    setup(gl, p.planS, there);
                    this.near.drawPlans(set1(p.planS), null, from, [ax, az], reach * 1.2);
                    if (trees) {
                        // trees turn to face the light
                        const lr = norm(cross([0, 1, 0], L)); setup(gl, p.woodS, there, { uRight: lr, uBack: L, uEye: eye });
                        this.near.drawTrees(set1(p.woodS), Math.min(this.q.treeFar, reach * 1.6), null, [eye[0], 0, eye[1]]);
                    }
                }
                gl.disable(gl.POLYGON_OFFSET_FILL);
            }
            // the same map, seen from where the camera is now
            const f = this.boxFrom;
            boxVP = multiply(this.boxVP, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, cam.pos[0] - f[0], cam.pos[1] - f[1], cam.pos[2] - f[2], 1]));
        }
        Object.assign(world, { uBoxVP: boxVP, uBoxOn: boxOn });

        // The mountains upside down, for the lake to reflect
        const lake = S.level > LAKE_LOW + 1; // drained, it would lie unseen below the valley
        if (lake && this.q.reflect) {
            const pos = [cam.pos[0], 2 * S.level - cam.pos[1], cam.pos[2]];
            const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
            const rvp = multiply(multiply(proj, view), flip);
            bind(gl, this.reflect);
            gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            const rn = this.nodes(pos, frustum(rvp), 1200);
            setup(gl, p.land, world, { uCam: pos, uVP: rvp, uClip: S.level, uRange: this.q.range, uBoxOn: 0 });
            this.drawNodes(rn);
            this.drawMonuments(p.mon, { ...world, uCam: pos, uVP: rvp, uBoxOn: 0, uClip: S.level }, S);
            world.uReflectOn = 1;
        }

        bind(gl, this.msaa || this.hdr);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        // buildings before the ground, which costs the most to colour and is mostly behind them
        this.drawMonuments(p.mon, world, S);
        if (close) {
            setup(gl, p.plan, world);
            this.near.drawPlans(set1(p.plan), planes, cam.pos);
        }
        if (S.city > 0) {
            setup(gl, p.city, world, { uChunkSize: this.data.city.size, uPart: 0 });
            const draw = (c, part) => { const n = part * 1.18 + 1; set(gl, p.city, "uShown", n); set(gl, p.city, "uChunk", [c.x, c.z]); gl.bindVertexArray(c.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, Math.min(Math.ceil(n), Math.ceil(c.count * this.q.density))); };
            for (const c of chunks) draw(c, c.draw);
            for (const part of [1, 2]) { set(gl, p.city, "uPart", part); for (const c of chunks) if (c.d < 2300) draw(c, c.draw * smooth(2300, 900, c.d)); }
        }
        setup(gl, p.land, world);
        this.drawNodes(nodes);
        if (close) {
            if (height < 1800) { setup(gl, p.wood, world); this.near.drawTrees(set1(p.wood), this.q.treeFar, planes, cam.pos); }
            if (height < 700 && S.sunE > 0) { setup(gl, p.auto, world, { uPath: this.path }); gl.bindVertexArray(this.autoVAO); gl.drawArraysInstanced(gl.TRIANGLES, 0, 72, Math.floor(this.carCount * S.traffic)); }
        } else if (S.city < 1 && height < (this.q.easy ? 1300 : 2600)) {
            const n = this.q.trees, ahead = n * 13 * 0.36, flat = Math.hypot(cam.dir[0], cam.dir[2]) || 1;
            setup(gl, p.tree, world, { uGridN: n, uGridStep: 13, uGridAt: [Math.floor((cam.pos[0] + (cam.dir[0] / flat) * ahead) / 13), Math.floor((cam.pos[2] + (cam.dir[2] / flat) * ahead) / 13)] });
            gl.bindVertexArray(this.none);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 72, n * n);
        }
        if (lake || S.simOn) {
            const l = LEVELS[0];
            if (lake) {
                setup(gl, p.water, world, { uSimOn: 0 });
                const wn = []; const step = l.sx / 12; // the flat lake needs few vertices: only the curve of the earth bends it
                for (let z = l.z; z < l.z + l.sz; z += step) for (let x = l.x; x < l.x + l.sx; x += step) wn.push(x, z, step, 0);
                this.drawNodes(new Float32Array(wn));
            }
            if (S.simOn) {
                setup(gl, p.water, world, { uSimOn: 1 });
                const [x0, z0, s] = this.simRect, sn = [];
                for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) sn.push(x0 + (i * s) / 14, z0 + (j * s) / 14, s / 14, 0);
                this.drawNodes(new Float32Array(sn));
            }
        }
        // Sky last, where nothing else is
        setup(gl, p.back, world); quad(gl);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        if (S.sunE < 0.05) { setup(gl, p.star, world); gl.bindVertexArray(this.starVAO); gl.drawArrays(gl.POINTS, 0, this.starCount); }
        if (S.night > 0.01 && S.city > 0.02) {
            const l = LEVELS[0];
            setup(gl, p.lamp, world, { uField: [l.x, l.z, l.sx, l.sz] }); gl.bindVertexArray(this.lampVAO); gl.drawArrays(gl.POINTS, 0, Math.floor(this.lampCount * this.q.density));
            setup(gl, p.car, world, { uPath: this.path }); gl.bindVertexArray(this.carVAO); gl.drawArrays(gl.POINTS, 0, Math.floor(this.carCount * S.traffic));
        }
        gl.disable(gl.BLEND); gl.depthMask(true);

        if (this.msaa) {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.f);
            gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        }
        gl.disable(gl.DEPTH_TEST);
        const depth = this.hdr.depth;
        if (S.mist > 0.005) pass(this.mistT, p.mist, { uDepth: depth, uN3: this.noise, uClipZ: [near, FAR] });
        pass(this.merged, p.merge, { uSrc: this.hdr.tex, uMistT: this.mistT.tex, uDepth: depth, uExposure: S.exposure, uMist: S.mist > 0.005 ? S.mist : 0 });
        if (S.blade > 0.01 && this.stroke.length > 1) this.drawBlade(S);

        let src = this.merged;
        this.bloom.forEach((b, i) => { pass(b, p.down, { uSrc: src.tex, uFirst: i ? 0 : 1 }); src = b; });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = this.bloom.length - 1; i > 0; i--) pass(this.bloom[i - 1], p.up, { uSrc: this.bloom[i].tex, uGain: 0.9 });
        gl.disable(gl.BLEND);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        setup(gl, p.final, world, { uSrc: this.merged.tex, uBloom: this.bloom[0].tex, uBloomGain: 0.055, uFade: S.fade, uFlash: S.flash, uShake: S.shake, uCool: S.cool });
        quad(gl);
    }

    /* Graphics drivers finish a program only when it is first used, which can take a second. Do that early, one at a
       time, with a triangle that lands nowhere. */
    warm(world) {
        const { gl, p } = this;
        this.cold ??= [[p.city, 1, true], [p.plan, 1], [p.wood, 1, true], [p.auto, 1], [p.mon, 1], [p.road, 2], [p.cityS, 3, true], [p.planS, 3], [p.woodS, 3, true], [p.lamp, 1, true], [p.car, 1]];
        const next = this.cold.find((c) => c[0].done());
        if (!next) return;
        this.cold.splice(this.cold.indexOf(next), 1);
        const [prog, where, whole] = next, none = new Float32Array(16);
        bind(gl, where === 1 ? this.msaa || this.hdr : where === 2 ? this.near.paint[0] : this.box);
        if (where !== 2) gl.enable(gl.DEPTH_TEST);
        setup(gl, prog, world, { uVP: none, uBoxVP: none, uTo: [1e9, 1e9, 1, 0] });
        gl.bindVertexArray(this.none);
        for (let i = 0; i < 5; i++) if (whole && !i) gl.vertexAttribI4ui(0, 0, 0, 0, 0); else gl.vertexAttrib4f(i, 0, 0, 0, 0);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
        gl.disable(gl.DEPTH_TEST);
    }

    lightMatrix(L, from, reach) {
        const view = looking(L.map((v) => -v), Math.abs(L[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0]);
        // move in whole texels, or the edges of the shadows would crawl
        const texel = (2 * reach) / this.q.box, origin = apply(view, from, 0);
        const [x, y] = [0, 1].map((i) => origin[i] - Math.round(origin[i] / texel) * texel);
        const move = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1]);
        return multiply(ortho(reach, -reach * 2 - 2000, reach * 2 + 2000), multiply(move, view));
    }

    visibleChunks(cam, planes, S) {
        if (S.city <= 0) return [];
        const { chunks, size } = this.data.city, out = [], half = size / 2;
        for (const c of chunks) {
            const x = c.x + half - cam.pos[0], y = c.y - cam.pos[1], z = c.z + half - cam.pos[2], d = Math.hypot(Math.max(0, Math.abs(x) - half), y, Math.max(0, Math.abs(z) - half));
            if (d > 26000) continue;
            if (planes.some((q) => q[0] * x + q[1] * y + q[2] * z + q[3] < -(Math.abs(q[0]) + Math.abs(q[2])) * half - Math.abs(q[1]) * 260)) continue;
            c.d = d;
            c.draw = c.count * clamp((this.q.cityRange / Math.max(d, 1)) ** 1.3, 0.06, 1) * this.q.density;
            out.push(c);
        }
        return out.sort((a, b) => a.d - b.d);
    }

    drawMonuments(prog, world, S) {
        const { gl } = this;
        const one = (m, more) => { set(gl, prog, "uAt", m.at); set(gl, prog, "uTurn", m.turn); for (const k in more) set(gl, prog, k, more[k]); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); };
        setup(gl, prog, world);
        for (const m of this.monuments) { const r = smooth(m.order, m.order + 0.12, S.city); if (r > 0) one(m, { uScale: 1, uRise: r, uBright: 0.0065 * S.night }); }
        if (S.stupa > 0) one(this.swayambhu, { uScale: 1, uRise: S.stupa, uBright: 0.0065 * S.night });
        if (S.lotus > 0.01) one(this.lotus, { uScale: 150 * S.lotus, uRise: 0.6 + 0.4 * S.lotus, uBright: 3.4 / S.exposure });
    }

    drawBlade(S) {
        const { gl, stroke, w, h } = this, out = [], n = Math.min(255, stroke.length), from = stroke.length - n;
        for (let i = 0; i < n; i++) {
            const a = stroke[Math.max(0, from + i - 1)], b = stroke[Math.min(stroke.length - 1, from + i + 1)], q = stroke[from + i];
            const dx = (b[0] - a[0]) * w, dy = (b[1] - a[1]) * h, l = Math.hypot(dx, dy) || 1, k = i / (n - 1), wide = 44 * Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.04)) ** 0.6 * (h / 900);
            for (const s of [-1, 1]) out.push(q[0] * 2 - 1 + ((-dy / l) * s * wide) / w, 1 - q[1] * 2 + ((-dx / l) * s * wide) / h, s, k);
        }
        bind(gl, this.merged);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        setup(gl, this.p.blade, { uTime: S.time, uPower: S.blade });
        gl.bindVertexArray(this.bladeVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.bladeBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(out));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, out.length / 4);
        gl.disable(gl.BLEND);
    }

    // Where a point of the world is on the screen, 0 to 1 from the top left, or null behind the camera
    project(pos, cam) {
        const r = [pos[0] - cam.pos[0], pos[1] - cam.pos[1], pos[2] - cam.pos[2]];
        r[1] -= (r[0] ** 2 + r[2] ** 2) * 6.77e-8;
        const c = apply(this.vp, r);
        return c[3] <= 0 ? null : [(c[0] / c[3]) * 0.5 + 0.5, 0.5 - (c[1] / c[3]) * 0.5, c[3]];
    }

    // Does a hill stand between the camera and this point?
    hidden(pos, cam) {
        for (let i = 1; i < 40; i++) {
            const t = (i / 40) ** 1.5, x = cam.pos[0] + (pos[0] - cam.pos[0]) * t, z = cam.pos[2] + (pos[2] - cam.pos[2]) * t, d = Math.hypot(pos[0] - cam.pos[0], pos[2] - cam.pos[2]);
            const line = cam.pos[1] + (pos[1] - d * d * 6.77e-8 - cam.pos[1]) * t, y = this.groundRaw(x, z) - (d * t) ** 2 * 6.77e-8;
            if (y > line + 12) return true;
        }
        return false;
    }
}

function interleave(raw, n, k) {
    const out = new Uint8Array(n * k);
    for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) out[i * k + c] = raw[c * n + i];
    return out;
}

function frustum(m) {
    const row = (r) => [m[r], m[4 + r], m[8 + r], m[12 + r]], w = row(3);
    return [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]].map(([r, s]) => row(r).map((v, i) => w[i] + s * v));
}
