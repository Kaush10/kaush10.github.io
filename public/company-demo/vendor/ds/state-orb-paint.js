const COLOR = { working: [107, 140, 255], needs: [255, 181, 71], blocked: [255, 159, 10], queued: [154, 163, 173], idle: [154, 163, 173] };
const TAU = Math.PI * 2;
const hash = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const clamp = (x) => Math.min(1, Math.max(0, x));
export const FLY = 1.05, FADE = 0.6;
const hazard = (t) => { const p = ((t % 2.4) + 2.4) % 2.4; return Math.min(1, Math.exp(-(((p - 0.18) / 0.08) ** 2)) + Math.exp(-(((p - 0.52) / 0.08) ** 2))); };
const SHAPE = {
    working(i, n, t) {
        const k = i % 3, a = t * (2.2 + k * 0.6) + i * 2.39996, tilt = k * TAU / 3 + 0.4, ex = Math.cos(a) * 0.8, ey = Math.sin(a) * 0.3, z = Math.sin(a);
        return [ex * Math.cos(tilt) - ey * Math.sin(tilt), ex * Math.sin(tilt) + ey * Math.cos(tilt), 0.3 + 0.35 * (z + 1), 0.7 + 0.25 * (z + 1)];
    },
    needs(i, n, t) {
        const ring = i % 3, per = Math.max(4, Math.floor(n / 3)), j = Math.floor(i / 3), p = ((t / 1.7) + ring / 3) % 1, r = 0.16 + p * 0.84, a = j / per * TAU + ring * 0.5;
        return [Math.cos(a) * r, Math.sin(a) * r, Math.pow(1 - p, 1.3) * 0.95 + 0.05, 1 - p * 0.35];
    },
    blocked(i, n, t) {
        const g = Math.max(2, Math.floor(Math.sqrt(n)));
        if (i >= g * g)
            return [0, 0, 0, 0];
        return [((i % g) / (g - 1) - 0.5) * 1.05, (Math.floor(i / g) / (g - 1) - 0.5) * 1.05, 0.32 + 0.68 * hazard(t), 1];
    },
    queued(i, n, t) {
        const f = i / n, a = -Math.PI / 2 + t * TAU / 9 - f * TAU * 0.72, r = 0.74 + (hash(i) - 0.5) * 0.08;
        return [Math.cos(a) * r, Math.sin(a) * r, i === 0 ? 1 : 0.2 + 0.28 * (1 - f), i === 0 ? 1.4 : 0.8];
    },
    idle: () => [0, 0, 0, 0.4],
};
const LOOK = {
    working: { glow: () => 0, core: 1, trail: 1 },
    needs: { glow: (t) => 0.42 + 0.16 * Math.sin(t * TAU / 1.7), core: 0.9, trail: 0 },
    blocked: { glow: (t) => 0.14 + 0.4 * hazard(t), core: 0, trail: 0 },
    queued: { glow: () => 0.08, core: 0, trail: 0 },
    idle: { glow: () => 0, core: 0, trail: 0 },
};
export const stateOrb = (state) => ({ state, prev: state, fly: -9, from: null, last: null, size: 0 });
export function sizeOrb(o, size, dpr) {
    if (size === o.size && dpr === o.dpr)
        return false;
    Object.assign(o, { size, dpr, n: size < 24 ? 14 : size < 40 ? 22 : size < 100 ? 54 : 64, from: null, last: null });
    return true;
}
function place(o, i, t) {
    const p = SHAPE[o.state](i, o.n, t);
    if (!o.from)
        return p;
    const d = clamp(((t - o.fly) / FLY - hash(i) * 0.35) / 0.65);
    if (d >= 1)
        return p;
    const e = ease(d), q = o.from[i] || [0, 0, 0, 0];
    return [q[0] + (p[0] - q[0]) * e, q[1] + (p[1] - q[1]) * e, q[2] + (p[2] - q[2]) * e, q[3] + (p[3] - q[3]) * e];
}
export function retargetOrb(o, next, t) {
    if (next === o.state)
        return false;
    o.from = o.last;
    o.prev = o.state;
    o.state = next;
    o.fly = t;
    return true;
}
export const settled = (o, t) => !o.from && t - o.fly > FADE;
export function paintStateOrb(o, ctx, time, still) {
    const { size: s, dpr, n } = o;
    if (!s)
        return;
    const t = still ? 0.55 : time, R = s * 0.42, c = s / 2, small = s < 30;
    const w = still ? 1 : ease(clamp((time - o.fly) / FADE)), A = LOOK[o.prev], B = LOOK[o.state];
    const mix = (a, b) => a + (b - a) * w;
    const col = COLOR[o.prev].map((v, k) => Math.round(mix(v, COLOR[o.state][k])));
    const core = mix(A.core, B.core), trail = mix(A.trail, B.trail);
    const [r, g, b] = col;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s, s);
    if (core > 0.01) {
        const cr = (0.1 + 0.03 * Math.sin(t * 5)) * R * 2.4;
        const cg = ctx.createRadialGradient(c, c, 0, c, c, cr);
        cg.addColorStop(0, `rgba(255,255,255,${0.95 * core})`);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(c, c, cr, 0, TAU);
        ctx.fill();
    }
    const dot = small ? Math.max(0.8, s * 0.05) : Math.max(1.1, s * 0.017), tint = (a) => `rgba(${255 - Math.round((255 - r) * 0.15)},${255 - Math.round((255 - g) * 0.15)},${255 - Math.round((255 - b) * 0.15)},${a})`;
    const pts = new Array(n);
    for (let i = 0; i < n; i++) {
        const p = place(o, i, t);
        pts[i] = p;
        if (trail > 0.01 && !still)
            for (let h = 1; h <= (small ? 2 : 4); h++) {
                const q = place(o, i, t - h * 0.03);
                ctx.fillStyle = `rgba(255,255,255,${(q[2] * 0.2 * trail) / h})`;
                ctx.beginPath();
                ctx.arc(c + q[0] * R, c + q[1] * R, dot * q[3] * (1 - h * 0.15), 0, TAU);
                ctx.fill();
            }
        if (p[2] <= 0.005)
            continue;
        ctx.fillStyle = tint(p[2]);
        ctx.beginPath();
        ctx.arc(c + p[0] * R, c + p[1] * R, dot * p[3], 0, TAU);
        ctx.fill();
    }
    o.last = pts;
    if (o.from && time - o.fly > FLY)
        o.from = null;
}
export function pointsAt(o, t) {
    const pts = new Array(o.n);
    for (let i = 0; i < o.n; i++)
        pts[i] = place(o, i, t);
    return pts;
}
