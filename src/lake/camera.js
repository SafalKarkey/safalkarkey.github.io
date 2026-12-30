import { clamp, ease, mix, norm, smooth } from "./math.js";

/* The camera looks at a point on the ground from a distance, a compass direction and an angle above the horizon. */
export class Camera {
    constructor(ground) {
        this.ground = ground;
        this.s = { x: 0, y: 1400, z: 0, dist: 9000, yaw: 0, pitch: 0.3, fov: 0.7 };
        this.spin = [0, 0];
        this.zoom = 0;
        this.keys = new Set();
        this.free = false;
        this.flight = null;
        this.idle = 0;
        this.water = 0;
        this.update(0);
    }

    // Fly to a new view. `lift` makes long flights rise on the way.
    to(goal, seconds, { lift = 0, curve = ease } = {}) {
        const from = { ...this.s }, end = { ...from, ...goal };
        while (end.yaw - from.yaw > Math.PI) end.yaw -= 2 * Math.PI;
        while (end.yaw - from.yaw < -Math.PI) end.yaw += 2 * Math.PI;
        this.spin = [0, 0];
        this.zoom = 0;
        this.aim = null;
        if (!seconds) { this.s = end; this.flight = null; return Promise.resolve(); }
        return new Promise((done) => { this.flight = { from, end, seconds, t: 0, lift, curve, done }; });
    }

    visit(pos, [dist, bearing, pitch], seconds) {
        const far = Math.hypot(pos[0] - this.s.x, pos[2] - this.s.z);
        return this.to({ x: pos[0], y: pos[1] + 12, z: pos[2], dist, yaw: (bearing * Math.PI) / 180, pitch, fov: 0.72 }, seconds ?? clamp(2.6 + far / 5000, 2.6, 6), { lift: clamp(far * 0.35, 0, 4200) });
    }

    turn(dx, dy) { this.take(); this.spin = [dx, dy]; this.s.yaw += dx; this.s.pitch = clamp(this.s.pitch + dy, -0.12, 1.5); }
    take() { if (this.free) { this.flight?.done(); this.flight = null; } this.idle = 0; }
    pan(dx, dy) {
        this.take();
        const { s } = this, k = s.dist * 2 * Math.tan(s.fov / 2), c = Math.cos(s.yaw), n = Math.sin(s.yaw), f = Math.min(3, 1 / Math.max(0.25, Math.sin(Math.max(0.05, s.pitch))));
        // the ground follows the pointer: right is (c, n) on the map, and away from the eye is (n, -c)
        s.x = clamp(s.x - (dx * c - dy * f * n) * k, -17500, 17500);
        s.z = clamp(s.z - (dx * n + dy * f * c) * k, -15500, 15500);
        this.aim = this.ground(s.x, s.z) + 12;
    }
    scale(k) { this.take(); this.s.dist = clamp(this.s.dist * k, 45, 34000); }

    update(dt) {
        const { s } = this;
        this.idle += dt;
        if (this.flight) {
            const f = this.flight;
            f.t = Math.min(1, f.t + dt / f.seconds);
            const k = f.curve(f.t);
            for (const p in f.end) s[p] = p === "dist" ? Math.exp(mix(Math.log(f.from.dist), Math.log(f.end.dist), k)) : mix(f.from[p], f.end[p], k);
            s.dist += f.lift * Math.sin(Math.PI * k);
            if (f.t >= 1) { this.flight = null; f.done(); }
        } else if (this.free) {
            const on = (...k) => (k.some((n) => this.keys.has(n)) ? 1 : 0), v = dt * 0.55;
            const px = on("d", "arrowright") - on("a", "arrowleft"), pz = on("w", "arrowup") - on("s", "arrowdown"), yaw = on("e") - on("q"), zoom = on("-", "_") - on("=", "+");
            if (px || pz) this.pan(-px * v, pz * v);
            if (yaw) this.turn(yaw * dt * 0.9, 0);
            if (zoom) this.scale(1 + zoom * dt * 1.2);
            if (!this.held) {
                const k = Math.exp(-dt * 4.5);
                s.yaw += this.spin[0] * dt * 60; s.pitch = clamp(s.pitch + this.spin[1] * dt * 60, -0.12, 1.5);
                this.spin = this.spin.map((n) => (Math.abs(n) < 1e-5 ? 0 : n * k));
            }
            // follow the height of the land gently, not bump by bump
            if (this.aim != null) s.y += (this.aim - s.y) * (1 - Math.exp(-dt * 5));
            if (this.drift) s.yaw += dt * 0.022 * smooth(7, 13, this.idle);
        }
        const cp = Math.cos(s.pitch), dir = norm([Math.sin(s.yaw) * cp, -Math.sin(s.pitch), -Math.cos(s.yaw) * cp]);
        const pos = [s.x - dir[0] * s.dist, s.y - dir[1] * s.dist, s.z - dir[2] * s.dist];
        const floor = this.ground(pos[0], pos[2]) + clamp(s.dist * 0.05, 5, 160);
        // slide over hills rather than through them, and stay above the lake when it comes back
        pos[1] = Math.max(pos[1], floor, this.water + 45);
        this.pos = pos;
        this.dir = norm([s.x - pos[0], s.y - pos[1], s.z - pos[2]]);
        this.fov = s.fov;
        this.dist = Math.hypot(s.x - pos[0], s.y - pos[1], s.z - pos[2]);
    }
}
