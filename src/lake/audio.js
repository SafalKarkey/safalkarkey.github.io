/* All sound is made here, from noise and sine waves. It starts only when the visitor turns it on. */
export class Sound {
    on = false;

    toggle() {
        this.on = !this.on;
        if (this.on && !this.ctx) this.build();
        if (this.on) this.ctx.resume();
        this.master?.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.4);
        if (!this.on) setTimeout(() => { if (!this.on) this.ctx.suspend(); }, 1800);
        return this.on;
    }

    build() {
        const c = (this.ctx = new AudioContext());
        this.master = c.createGain();
        this.master.gain.value = 0;
        const limit = c.createDynamicsCompressor();
        this.master.connect(limit).connect(c.destination);
        // a long, dark echo, as from hills
        const rate = c.sampleRate, len = rate * 5, ir = c.createBuffer(2, len, rate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let s = 0; for (let i = 0; i < len; i++) { const t = i / len; s += (Math.random() * 2 - 1 - s) * (0.5 - 0.42 * t); d[i] = s * (1 - t) ** 3; } }
        this.echo = c.createConvolver();
        this.echo.buffer = ir;
        const wet = c.createGain();
        wet.gain.value = 0.8;
        this.echo.connect(wet).connect(this.master);

        const noise = c.createBuffer(1, rate * 7, rate), d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const layer = (type, freq, q) => {
            const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            src.buffer = noise; src.loop = true; src.start(0, Math.random() * 6);
            Object.assign(f, { type }); f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
            src.connect(f).connect(g).connect(this.master);
            return { f, g };
        };
        this.wind = layer("bandpass", 320, 0.7);
        this.rush = layer("lowpass", 240, 0.4);
        this.spray = layer("bandpass", 1700, 0.4);
        this.town = layer("bandpass", 190, 0.5);

        // drone: a fifth and an octave on D, each slightly out of tune with itself
        this.drone = c.createGain();
        this.drone.gain.value = 0;
        this.drone.connect(this.echo);
        this.drone.connect(this.master);
        for (const [f, a] of [[73.42, 0.5], [73.61, 0.4], [110.13, 0.26], [146.8, 0.2], [220.3, 0.07], [293.9, 0.045]]) {
            const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
            o.frequency.value = f; g.gain.value = a * 0.16; lfo.frequency.value = 0.03 + Math.random() * 0.08; lg.gain.value = a * 0.07;
            lfo.connect(lg).connect(g.gain); o.connect(g).connect(this.drone); o.start(); lfo.start();
        }
        this.next = c.currentTime + 6;
    }

    // A struck bowl or temple bell: a few partials that do not quite fit together
    bell(f = 220, gain = 0.25, long = 7) {
        if (!this.on) return;
        const c = this.ctx, t = c.currentTime;
        for (const [r, a, k] of [[1, 1, 1], [1.004, 0.7, 0.9], [2.71, 0.5, 0.6], [5.18, 0.24, 0.32], [8.3, 0.1, 0.16]]) {
            const o = c.createOscillator(), g = c.createGain();
            o.frequency.value = f * r;
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a, t + 0.008); g.gain.exponentialRampToValueAtTime(1e-4, t + long * k);
            o.connect(g); g.connect(this.echo); g.connect(this.master); o.start(t); o.stop(t + long * k + 0.1);
        }
    }

    strike() {
        if (!this.on) return;
        const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(24, t + 1.6);
        g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(1e-3, t + 2.6);
        o.connect(g).connect(this.master); o.start(t); o.stop(t + 2.7);
        this.bell(660, 0.16, 4); this.bell(110, 0.3, 9);
    }

    update({ height, flood, city, day }) {
        if (!this.on || !this.ctx) return;
        const t = this.ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, 0.5);
        const gust = 0.6 + 0.4 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1);
        to(this.wind.g.gain, 0.10 * gust * Math.min(1, 0.35 + height / 4000)); to(this.wind.f.frequency, 240 + 260 * gust);
        to(this.rush.g.gain, flood * 1.1); to(this.spray.g.gain, flood * 0.13);
        to(this.town.g.gain, city * 0.10 * Math.exp(-height / 900) * (0.35 + 0.65 * day)); to(this.drone.gain, 0.9);
        if (t > this.next && city > 0.5 && height < 2600) { this.bell([293.7, 329.6, 392, 440, 523.3][Math.floor(Math.random() * 5)], 0.05, 5); this.next = t + 5 + Math.random() * 12; }
    }
}
