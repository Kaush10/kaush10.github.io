import { M as MODE_FRAMES, r as resolvePreset } from './orb-engine.js';
export const N = 566;
const FLY_MS = 950;
const SPREAD_MS = 380;
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const hash = (k) => {
    const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
};
function presetSize(px) {
    return px >= 48 ? 64 : px >= 26 ? 32 : 20;
}
export function legible(f, size) {
    if (size >= 40)
        return f;
    const k = Math.min(1, (40 - size) / 20);
    return { ...f, dots: f.dots.map((d) => ({ ...d, r: Math.max(d.r * (1 + 0.4 * k), 0.5 + 0.3 * k), white: Math.max(0, (d.white ?? 0) - 0.5 * k), a: Math.min(1, (d.a ?? 1) * (1 + 0.8 * k)) })) };
}
export class OrbEntity {
    constructor(size) {
        this.size = size;
        this.look = null;
        this.from = null;
        this.flightStart = 0;
        this.last = null;
        this.fromLines = null;
    }
    setState(orbState, now, still = false) {
        const key = `${orbState}|${still}`;
        if (this.look && this.look.key === key)
            return;
        const { mode, speed, opts } = resolvePreset(orbState, presetSize(this.size));
        const look = { key, state: orbState, mode, speed, opts, frame: MODE_FRAMES[mode], still };
        if (!this.look) {
            this.look = look;
            return;
        }
        this.from = this.last || this.targets(this.look, now).particles;
        this.fromLines = this.lastLines;
        this.flightStart = now;
        this.look = look;
    }
    targets(look, now) {
        const t = look.still ? 0.6 : (now / 1000) * look.speed;
        globalThis.__orbKeepOrder = true;
        let f;
        try {
            f = look.frame(this.size, t, look.opts);
        }
        finally {
            globalThis.__orbKeepOrder = false;
        }
        const M = f.dots.length || 1;
        const particles = new Array(N);
        let prevJ = -1;
        for (let k = 0; k < N; k++) {
            const j = Math.floor((k * M) / N);
            const d = f.dots[j] || { x: this.size / 2, y: this.size / 2, z: 0, r: 0.3, white: 0.5, a: 0 };
            particles[k] = { x: d.x, y: d.y, z: d.z, r: d.r, white: d.white, a: j === prevJ ? 0 : d.a ?? 1 };
            prevJ = j;
        }
        return { particles, lines: f.lines };
    }
    progress(now) {
        if (!this.from)
            return 1;
        return Math.min(1, (now - this.flightStart) / (FLY_MS + SPREAD_MS));
    }
    frame(now) {
        const { particles: target, lines } = this.targets(this.look, now);
        let shown = target;
        let outLines = lines;
        if (this.from) {
            const el = now - this.flightStart;
            shown = new Array(N);
            for (let k = 0; k < N; k++) {
                const p = ease(Math.min(1, Math.max(0, (el - hash(k) * SPREAD_MS) / FLY_MS)));
                const a = this.from[k];
                const b = target[k];
                const lift = Math.sin(Math.PI * p) * 0.08;
                const c = this.size / 2;
                const x = a.x + (b.x - a.x) * p;
                const y = a.y + (b.y - a.y) * p;
                shown[k] = {
                    x: c + (x - c) * (1 + lift),
                    y: c + (y - c) * (1 + lift),
                    z: a.z + (b.z - a.z) * p,
                    r: a.r + (b.r - a.r) * p,
                    white: a.white + (b.white - a.white) * p,
                    a: a.a + (b.a - a.a) * p,
                };
            }
            const q = ease(this.progress(now));
            outLines = [
                ...(this.fromLines || []).map((l) => ({ ...l, a: (l.a ?? 1) * (1 - q) })),
                ...lines.map((l) => ({ ...l, a: (l.a ?? 1) * q })),
            ];
            if (el >= FLY_MS + SPREAD_MS)
                this.from = this.fromLines = null;
        }
        this.last = shown;
        this.lastLines = lines;
        const dots = shown.filter((d) => d.a > 0.02).sort((p, q2) => p.z - q2.z);
        return { dots, lines: outLines.filter((l) => (l.a ?? 1) > 0.02) };
    }
}
