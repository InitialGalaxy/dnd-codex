// ===== Particle effects: the engine =====
// Built the way Unity's particle system (Shuriken) is: an effect has emitters, and each emitter is a set of modules
// (main, emission, shape, colour/size/velocity over lifetime, forces, noise, sub-emitters, renderer). Everything is
// described by numbers and drawn by code: no pictures. Units are map squares (5 ft) and seconds.
//
// The look is top-down with a little height: each particle has a height (z) that's drawn up the screen, so fire and
// smoke rise, sparks arc and land. Gravity works on the height.
//
// Solid by design:
//  - every emitter keeps its particles in fixed typed arrays (struct of arrays), made once; dead ones are swapped
//    out, so nothing is created per frame and there are no garbage-collection stutters;
//  - a fixed timestep and seeded randomness: the same effect, seed and time look the same on every screen
//    (what lets the tabletop send "this effect, here, seed, started at" instead of pictures);
//  - one animation loop for every view, running only while something's playing; a particle budget per device.

const FX_DT = 1 / 60, FX_MAXP = 1600, FX_TAU = Math.PI * 2;
const FX_BUDGET = () => (matchMedia && matchMedia("(pointer: coarse)").matches ? 0.5 : 1);
// Seeded random numbers (mulberry32).
function fxRng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fxClamp = (v, a, b) => v < a ? a : v > b ? b : v;
// A curve: points [[t, v], …] with t from 0 to 1, straight lines between.
function fxCurve(k, t) { if (!k || !k.length) return 1; if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i], u = (t - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * u; } return k[k.length - 1][1]; }
// A value, the way Unity's MinMaxCurve works: a number; {m:"r",a,b} random between two; {m:"c",k,s} a curve (times s);
// {m:"rc",k,k2,s} random between two curves. t is how far along (0–1), r the particle's own random number.
function fxVal(v, t, r) {
  if (typeof v === "number") return v; if (!v) return 0;
  if (v.m === "r") return v.a + (v.b - v.a) * r;
  if (v.m === "c") return fxCurve(v.k, t) * (v.s == null ? 1 : v.s);
  if (v.m === "rc") { const a = fxCurve(v.k, t), b = fxCurve(v.k2 || v.k, t); return (a + (b - a) * r) * (v.s == null ? 1 : v.s); }
  return Number(v.v) || 0;
}
const fxMaxOf = v => typeof v === "number" ? v : !v ? 0 : v.m === "r" ? Math.max(v.a, v.b) : v.m === "c" || v.m === "rc" ? Math.max(...(v.k || [[0, 1]]).concat(v.k2 || []).map(p => p[1])) * (v.s == null ? 1 : v.s) : 0;
const fxHex = h => { const s = String(h || "#ffffff").replace("#", ""), f = s.length === 3 ? s.split("").map(c => c + c).join("") : s.padEnd(6, "0"); return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)]; };
// A gradient: stops [[t, "#rrggbb", alpha], …]. Gives [r, g, b, a] (0–255, 0–1).
function fxGrad(g, t, out) { out = out || [255, 255, 255, 1]; if (!g || !g.length) { out[0] = out[1] = out[2] = 255; out[3] = 1; return out; }
  let i = 1; while (i < g.length && t > g[i][0]) i++; const a = g[Math.max(0, i - 1)], b = g[Math.min(g.length - 1, i)], u = b === a ? 0 : fxClamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1);
  const ca = a._c || (a._c = fxHex(a[1])), cb = b._c || (b._c = fxHex(b[1])); out[0] = ca[0] + (cb[0] - ca[0]) * u; out[1] = ca[1] + (cb[1] - ca[1]) * u; out[2] = ca[2] + (cb[2] - ca[2]) * u;
  out[3] = (a[2] == null ? 1 : a[2]) + ((b[2] == null ? 1 : b[2]) - (a[2] == null ? 1 : a[2])) * u; return out; }
// Smooth swirling noise (deterministic): an angle to push a particle along.
const fxNoise = (x, y, t) => Math.sin(1.7 * x + 0.9 * t + 1.3 * Math.sin(1.1 * y - 0.6 * t)) + Math.sin(1.3 * y - 1.1 * t + 1.7 * Math.sin(0.9 * x + 0.7 * t));

// ----- One emitter, playing -----
class FxEmitter {
  constructor(fx, d, idx, seed) {
    this.fx = fx; this.d = d; this.i = idx; this.rnd = fxRng(seed * 31 + idx * 977 + 13); this.acc = 0; this.cyc = -1; this.burstN = [];
    // Spread over a bigger area (a 40 ft fireball from a 20 ft one): particles stay about their size and fill it, more of
    // them (in step with the outline's length, or the area's size); a single big glow just grows.
    const sp = fx.sp || 1, S = d.shape || {}, T = S.type || "point", few = (d.main.max || 300) <= 4, still = T === "point" && !fxMaxOf(d.main.speed);
    this.dm = few || sp === 1 ? 1 : Math.max(0.25, Math.min(6, T === "ring" || T === "line" || S.edge ? sp : still ? 1 : sp * sp));
    this.sk = few ? fx.k : fx.k / sp * Math.pow(sp, 0.3);
    const max = Math.max(1, Math.min(FX_MAXP, Math.round((d.main.max || 300) * FX_BUDGET() * Math.max(1, this.dm)))); this.max = max; this.n = 0;
    const F = () => new Float32Array(max);
    Object.assign(this, { x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), age: F(), life: F(), s0: F(), rot: F(), spin: F(), r0: F(), r1: F(), r2: F(), r3: F(), cr: F(), cg: F(), cb: F(), ca: F() });
  }
  // Where a new particle starts and which way it heads, from the shape (in the effect's own frame: +x is "forward").
  shape(o) {
    const S = this.d.shape || {}, R = this.rnd, t = S.type || "point", arc = (S.arc == null ? 360 : S.arc) * Math.PI / 180;
    let px = 0, py = 0, dx = 1, dy = 0;
    if (t === "circle" || t === "ring") { const a = (R() - 0.5) * arc, rr = (S.r || 0) * (t === "ring" || S.edge ? 1 - (S.thick || 0) * R() : Math.sqrt(R())); px = Math.cos(a) * rr; py = Math.sin(a) * rr; dx = Math.cos(a); dy = Math.sin(a); }
    else if (S.edge && (t === "cone" || t === "box" || t === "line")) { // the outline only (a ring of fire in that shape); thickness pulls some inward
      let cx = 0, cy = 0; const u = R(), th = 1 - (S.thick || 0) * R();
      if (t === "cone") { const half = (S.a == null ? 30 : S.a) * Math.PI / 360, L = S.len || 1, side = L / Math.cos(half), endW = 2 * L * Math.tan(half), tot = side * 2 + endW; let q = u * tot; cx = L * 2 / 3; // (straight across the end, as the rules draw a cone)
        if (q < side) { px = Math.cos(half) * q; py = Math.sin(half) * q; } else if ((q -= side) < side) { px = Math.cos(-half) * q; py = Math.sin(-half) * q; } else { px = L; py = -endW / 2 + (q - side); } }
      else { const w = t === "box" ? S.w || 1 : S.len || 1, h = t === "box" ? S.h || 1 : S.w || 1, x0 = t === "box" ? -w / 2 : 0; let q = u * 2 * (w + h); cx = x0 + w / 2;
        if (q < w) { px = x0 + q; py = -h / 2; } else if ((q -= w) < h) { px = x0 + w; py = -h / 2 + q; } else if ((q -= h) < w) { px = x0 + w - q; py = h / 2; } else { px = x0; py = h / 2 - (q - w); } }
      px = cx + (px - cx) * th; py = cy + (py - cy) * th; const l = Math.hypot(px - cx, py - cy) || 1; dx = (px - cx) / l; dy = (py - cy) / l; }
    else if (t === "cone") { const half = (S.a == null ? 30 : S.a) * Math.PI / 360, r = S.r || 0, s = (R() * 2 - 1); let a;
      if (r > 0) { py = s * r; a = s * half; } else a = (R() * 2 - 1) * half; dx = Math.cos(a); dy = Math.sin(a);
      if (S.len) { const l = S.len * R(); px += dx * l; py += dy * l; } }
    else if (t === "line") { px = (S.len || 1) * R(); py = (R() - 0.5) * (S.w || 0); dx = 1; dy = 0;
      if (S.jag) { const ph = this.phase || 0, f = S.jagf || 0.6, u = px / (S.len || 1), env = Math.sin(Math.PI * u) * 0.7 + 0.3; // a jagged path (lightning), new each burst
        py += S.jag * env * (Math.sin(px * f * 2.1 + ph) * 0.5 + Math.sin(px * f * 4.7 + ph * 1.9) * 0.3 + Math.sin(px * f * 9.3 + ph * 3.1) * 0.2); }
      if (S.mid) px -= (S.len || 1) / 2; } // (mid: centred on where it is, so it turns about its middle)
    else if (t === "box") { px = (R() - 0.5) * (S.w || 1); py = (R() - 0.5) * (S.h || 1); dx = 1; dy = 0; }
    else { const a = R() * FX_TAU; dx = Math.cos(a); dy = Math.sin(a); if (S.dir === "shape") { dx = Math.cos(a); dy = Math.sin(a); } }
    const mode = S.dir || "shape";
    if (mode === "fwd") { dx = 1; dy = 0; } else if (mode === "random") { const a = R() * FX_TAU; dx = Math.cos(a); dy = Math.sin(a); } else if (mode === "in") { const l = Math.hypot(px, py) || 1; dx = -px / l; dy = -py / l; }
    if (S.spread) { const a = R() * FX_TAU, k = S.spread; dx = dx * (1 - k) + Math.cos(a) * k; dy = dy * (1 - k) + Math.sin(a) * k; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
    const rotD = (S.rot || 0) + (S.rr ? (this.phase || 0) * 3.6 : 0); // (rr: a new random turn each burst, for crackling arcs)
    if (rotD) { const c = Math.cos(rotD * Math.PI / 180), s = Math.sin(rotD * Math.PI / 180); [px, py] = [px * c - py * s, px * s + py * c]; [dx, dy] = [dx * c - dy * s, dx * s + dy * c]; }
    o[0] = px + (S.ox || 0); o[1] = py + (S.oy || 0); o[2] = dx; o[3] = dy; return o;
  }
  // A new particle. at: [x, y, vx, vy, z] in the map's frame for one born from another (a sub-emitter); else from the shape.
  spawn(tn, at, inherit) {
    if (this.n >= this.max) return -1; const d = this.d, M = d.main, R = this.rnd, i = this.n++, fx = this.fx;
    const r0 = R(), r1 = R(), r2 = R(), r3 = R(); this.r0[i] = r0; this.r1[i] = r1; this.r2[i] = r2; this.r3[i] = r3;
    const sp = fxVal(M.speed, tn, r1);
    if (at) { const o = this.shape(FX_SH); o[1] *= fx.f; o[3] *= fx.f; const c = fx.cos, s = fx.sin, dx = o[2] * c - o[3] * s, dy = o[2] * s + o[3] * c;
      this.x[i] = at[0] + (o[0] * c - o[1] * s) * fx.k; this.y[i] = at[1] + (o[0] * s + o[1] * c) * fx.k; this.z[i] = at[4] || 0;
      this.vx[i] = dx * sp * fx.k + at[2] * (inherit || 0); this.vy[i] = dy * sp * fx.k + at[3] * (inherit || 0); }
    else { const o = this.shape(FX_SH), c = fx.cos, s = fx.sin; o[1] *= fx.f; o[3] *= fx.f;
      this.x[i] = fx.x + (o[0] * c - o[1] * s) * fx.k; this.y[i] = fx.y + (o[0] * s + o[1] * c) * fx.k; this.z[i] = fxVal(M.z0, tn, r3) * this.sk;
      this.vx[i] = (o[2] * c - o[3] * s) * sp * fx.k; this.vy[i] = (o[2] * s + o[3] * c) * sp * fx.k; }
    this.vz[i] = fxVal(M.lift, tn, r2) * this.sk;
    this.age[i] = 0; this.life[i] = Math.max(0.02, fxVal(M.life, tn, r0)); this.s0[i] = Math.max(0, fxVal(M.size, tn, r2)) * this.sk;
    this.rot[i] = fxVal(M.rot, tn, r3) * Math.PI / 180 + (M.alignRot ? Math.atan2(this.vy[i], this.vx[i]) : 0); this.spin[i] = fxVal(M.spin, tn, r1) * Math.PI / 180;
    const C = M.color || {}; let col;
    if (C.m === "r") { const a = fxHex(C.c), b = fxHex(C.c2); col = [a[0] + (b[0] - a[0]) * r3, a[1] + (b[1] - a[1]) * r3, a[2] + (b[2] - a[2]) * r3, (C.a == null ? 1 : C.a) + ((C.a2 == null ? 1 : C.a2) - (C.a == null ? 1 : C.a)) * r3]; }
    else if (C.m === "g") col = fxGrad(C.g, r3, [0, 0, 0, 0]); else { const a = fxHex(C.c || "#ffffff"); col = [a[0], a[1], a[2], C.a == null ? 1 : C.a]; }
    this.cr[i] = col[0]; this.cg[i] = col[1]; this.cb[i] = col[2]; this.ca[i] = col[3];
    this.subs("birth", i); return i;
  }
  kill(i) { this.subs("death", i); const j = --this.n; if (i !== j) for (const k of FX_KEYS) this[k][i] = this[k][j]; }
  subs(when, i) { const L = this.d.subs; if (!L || !L.length) return; for (const s of L) { if (s.when !== when) continue; const E = this.fx.ems[s.e]; if (!E || E === this) continue;
    if (s.p != null && s.p < 1 && this.rnd() > s.p) continue; const n = Math.max(1, Math.round(fxVal(s.n == null ? 1 : s.n, 0, this.rnd()))), at = FX_AT;
    at[0] = this.x[i]; at[1] = this.y[i]; at[2] = this.vx[i]; at[3] = this.vy[i]; at[4] = this.z[i]; for (let k = 0; k < n; k++) E.spawn(this.fx.tn, at, s.inherit || 0); } }
  // One fixed step: emit, then move every particle.
  step(dt, t) {
    const d = this.d, M = d.main, fx = this.fx, dur = fx.dur, et = t - (M.delay || 0);
    if (et >= 0 && (fx.loop || et <= dur) && !fx.stopped) { const cyc = fx.loop ? Math.floor(et / dur) : 0, ct = fx.loop ? et - cyc * dur : et, tn = fxClamp(ct / dur, 0, 1);
      if (cyc !== this.cyc) { this.cyc = cyc; this.burstN = []; }
      const E = d.emit || {}; if (E.rate) { this.acc += Math.max(0, fxVal(E.rate, tn, this.rnd())) * this.dm * dt; while (this.acc >= 1) { this.acc -= 1; this.spawn(tn); } }
      (E.bursts || []).forEach((b, k) => { const cycles = Math.max(1, b.cycles || 1), every = b.every || 0.1; let done = this.burstN[k] || 0;
        while (done < cycles && ct >= (b.t || 0) + done * every) { const n = Math.round(fxVal(b.n, tn, this.rnd()) * this.dm); this.phase = this.rnd() * 100; for (let q = 0; q < n; q++) this.spawn(tn); done++; } this.burstN[k] = done; }); }
    const G = M.gravity || 0, land = M.land || "bounce", bounce = M.bounce || 0, drag = d.drag && d.drag.on ? d.drag.v || 0 : 0, F = d.force && d.force.on ? d.force : null, N = d.noise && d.noise.on ? d.noise : null, V = d.vel && d.vel.on ? d.vel : null;
    const c = fx.cos, s = fx.sin, k = fx.k;
    for (let i = this.n - 1; i >= 0; i--) {
      const age = this.age[i] += dt, life = this.life[i]; if (age >= life) { this.kill(i); continue; } const tl = age / life;
      let vx = this.vx[i], vy = this.vy[i];
      if (F) { const fx_ = fxVal(F.x, tl, this.r1[i]), fy = fxVal(F.y, tl, this.r2[i]) * fx.f; vx += (fx_ * c - fy * s) * k * dt; vy += (fx_ * s + fy * c) * k * dt; }
      if (N) { const f = (N.freq || 1) / k, a = fxNoise(this.x[i] * f + this.r0[i] * 7, this.y[i] * f + this.r1[i] * 7, t * (N.speed == null ? 1 : N.speed)) * Math.PI, st = fxVal(N.str, tl, this.r3[i]) * k; vx += Math.cos(a) * st * dt; vy += Math.sin(a) * st * dt; }
      if (drag) { const m = Math.max(0, 1 - drag * dt); vx *= m; vy *= m; this.vz[i] *= Math.max(0, 1 - drag * 0.5 * dt); }
      this.vx[i] = vx; this.vy[i] = vy;
      let mx = vx, my = vy;
      if (V) { const ax = fxVal(V.x, tl, this.r1[i]), ay = fxVal(V.y, tl, this.r2[i]) * fx.f; mx += (ax * c - ay * s) * k; my += (ax * s + ay * c) * k;
        const orb = fxVal(V.orb, tl, this.r3[i]), rad = fxVal(V.rad, tl, this.r0[i]); if (orb || rad) { const rx = this.x[i] - fx.x, ry = this.y[i] - fx.y, l = Math.hypot(rx, ry) || 1, w = orb * fx.f * Math.PI / 180;
          mx += -ry * w + (rx / l) * rad * k; my += rx * w + (ry / l) * rad * k; } }
      this.x[i] += mx * dt; this.y[i] += my * dt;
      if (G) this.vz[i] -= G * k * dt; this.z[i] += this.vz[i] * dt;
      if (this.z[i] < 0) { if (land === "die") { this.kill(i); continue; } this.z[i] = 0;
        if (land === "stop") { this.vz[i] = 0; this.vx[i] *= 0.2; this.vy[i] *= 0.2; } else { this.vz[i] = -this.vz[i] * bounce; this.vx[i] *= 0.7; this.vy[i] *= 0.7; if (Math.abs(this.vz[i]) < 0.05 * k) this.vz[i] = 0; } }
      this.rot[i] += this.spin[i] * dt;
    }
  }
}
const FX_KEYS = ["x", "y", "z", "vx", "vy", "vz", "age", "life", "s0", "rot", "spin", "r0", "r1", "r2", "r3", "cr", "cg", "cb", "ca"], FX_SH = [0, 0, 0, 0], FX_AT = [0, 0, 0, 0, 0];

// ----- An effect, playing: fxPlay(def, { x, y, dir (degrees, 0 = east/right), scale (1 = as made), spread, seed }) -----
// scale makes all of it bigger (on a bigger token); spread stretches it over a bigger area, keeping its particles' size.
function fxPlay(def, o) {
  o = o || {}; const fx = { def, x: o.x || 0, y: o.y || 0, sp: o.spread || 1, k: (o.scale || 1) * (o.spread || 1), seed: o.seed == null ? Math.floor(Math.random() * 1e9) : o.seed, t: 0, acc: 0, tn: 0, dur: Math.max(0.05, def.dur || 1), loop: !!def.loop, stopped: false, done: false };
  // Each play can differ (from its seed, so every screen still agrees): bigger or smaller, turned, mirrored.
  const V = def.vary || {}, vr = fxRng(fx.seed ^ 0x5bd1e995); fx.k *= 1 + ((vr() * 2) - 1) * (V.size || 0); fx.f = V.flip && vr() < 0.5 ? -1 : 1;
  const a = ((o.dir || 0) + ((vr() * 2) - 1) * (V.turn || 0)) * Math.PI / 180; fx.cos = Math.cos(a); fx.sin = Math.sin(a);
  fx.ems = (def.em || []).map((d, i) => new FxEmitter(fx, fxNorm(JSON.parse(JSON.stringify(d))), i, fx.seed)); fx.delay = Math.max(0, ...fx.ems.map(E => E.d.main.delay || 0));
  fx.ems.forEach((E, i) => { if (def.em[i].off) E.off = true; });
  if (o.at) fxAdvance(fx, o.at); return fx;
}
// Fill in what an emitter leaves out.
function fxNorm(d) { d = d || {}; d.main = d.main || {}; const M = d.main; if (M.life == null) M.life = 1; if (M.speed == null) M.speed = 1; if (M.size == null) M.size = 0.2; d.shape = d.shape || { type: "point" }; d.emit = d.emit || { rate: 10 }; d.render = d.render || { sp: "glow", blend: "add" }; return d; }
function fxStep(fx) { fx.t += FX_DT; const et = fx.t; fx.tn = fx.loop ? (et % fx.dur) / fx.dur : fxClamp(et / fx.dur, 0, 1);
  fx.ems.forEach(E => { if (!E.off) E.step(FX_DT, et); });
  if (fx.stopped && fx.stopT == null) fx.stopT = fx.t;
  if ((!fx.loop || fx.stopped) && fx.t > (fx.stopped ? 0 : fx.dur + fx.delay) && fx.ems.every(E => !E.n) && !(fx.def.ground && fx.stopped && fx.t - fx.stopT < FX_GROUND_FADE)) fx.done = true; }
// A filled patch of ground under a lasting effect (burning ground, a cloud's footprint): a see-through shape of one
// colour with a slightly stronger rim. def.ground = { shape: circle | square | cone | line, r (squares: a circle's
// radius, a square's side, a cone's or line's length), w (a line's width), c (colour), a (opacity), rim (0..1) }.
// A cone or line starts where the effect is and points the way it faces. Fades in at the start and out when ended.
const FX_GROUND_FADE = 0.6;
function fxGroundDraw(ctx, fx, view) { const G = fx.def.ground; if (!G || !G.r) return;
  let a = (G.a == null ? 0.2 : G.a) * Math.min(1, fx.t / 0.4); if (fx.stopped) a *= Math.max(0, 1 - (fx.t - (fx.stopT || fx.t)) / FX_GROUND_FADE); if (a <= 0.003) return;
  const p = view.ppu, x = (fx.x - (view.ox || 0)) * p, y = (fx.y - (view.oy || 0)) * p, k = (fx.k || 1) * p, r = G.r * k; if (r < 1) return;
  const c = fx.cos == null ? 1 : fx.cos, s = fx.sin || 0, P = (u, v) => [x + u * c - v * s, y + u * s + v * c], sh = G.shape || "circle";
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = a; ctx.fillStyle = G.c || "#b3261e"; ctx.beginPath();
  if (sh === "square") { [[-r / 2, -r / 2], [r / 2, -r / 2], [r / 2, r / 2], [-r / 2, r / 2]].forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](...P(u, v))); ctx.closePath(); }
  else if (sh === "cone") { ctx.moveTo(x, y); ctx.lineTo(...P(r, -r / 2)); ctx.lineTo(...P(r, r / 2)); ctx.closePath(); }
  else if (sh === "line") { const h = (G.w || 1) * k / 2; [[0, -h], [r, -h], [r, h], [0, h]].forEach(([u, v], i) => ctx[i ? "lineTo" : "moveTo"](...P(u, v))); ctx.closePath(); }
  else ctx.arc(x, y, r, 0, FX_TAU);
  ctx.fill();
  if (G.rim !== 0) { ctx.globalAlpha = Math.min(1, a * 2.6 * (G.rim == null ? 1 : G.rim)); ctx.strokeStyle = G.c || "#b3261e"; ctx.lineWidth = Math.max(1, p * 0.06); ctx.stroke(); }
  ctx.globalAlpha = 1; }
// Move an effect on by some seconds (fixed steps; a long gap is capped, which only matters for a looping effect).
function fxAdvance(fx, secs) { let n = Math.min(Math.round(secs / FX_DT), 60 * 20); if (secs > 20 && fx.loop) fx.t += secs - 20; while (n-- > 0 && !fx.done) fxStep(fx); }
const fxCount = fx => fx.ems.reduce((n, E) => n + E.n, 0);
// How long one play lasts, at most (for previews that start again).
const fxLength = def => (def.dur || 1) + Math.max(0, ...(def.em || []).map(d => ((d.main && d.main.delay) || 0) + fxMaxOf(d.main && d.main.life)));

// ----- Drawing: sprites drawn by code once, tinted copies kept -----
const FX_SPRITES = { glow: "Glow", soft: "Soft circle", flame: "Flame", smoke: "Smoke puff", spark: "Spark", ember: "Ember", star: "Twinkle", flake: "Snowflake", ring: "Ring", droplet: "Droplet", square: "Chip", streak: "Streak", wisp: "Wisp" };
const FX_SP = new Map(), FX_TINT = new Map(), FX_SPN = 64;
function fxSprite(name) {
  if (FX_SP.has(name)) return FX_SP.get(name); const N = FX_SPN, cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d"), h = N / 2, R = fxRng(name.length * 7919 + 17);
  const rad = (stops, r) => { const gr = g.createRadialGradient(h, h, 0, h, h, r || h); stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = gr; g.fillRect(0, 0, N, N); };
  if (name === "glow") rad([[0, 1], [0.2, 0.75], [0.5, 0.25], [1, 0]]);
  else if (name === "soft") rad([[0, 1], [0.55, 0.85], [0.8, 0.3], [1, 0]]);
  else if (name === "ember") rad([[0, 1], [0.12, 1], [0.3, 0.4], [1, 0]]);
  else if (name === "spark") rad([[0, 1], [0.1, 1], [0.25, 0.5], [0.6, 0.08], [1, 0]]);
  else if (name === "flame") { g.translate(h, h * 1.05); // a soft tongue of flame: layered teardrops, smaller and brighter towards the middle
    for (let k = 0; k < 7; k++) { const f = 1 - k * 0.1; g.save(); g.scale(0.62 * f, 0.95 * f); g.fillStyle = `rgba(255,255,255,${0.13 + k * 0.02})`;
      g.beginPath(); g.moveTo(0, -h); g.bezierCurveTo(h * 0.5, -h * 0.3, h * 0.95, h * 0.3, 0, h * 0.85); g.bezierCurveTo(-h * 0.95, h * 0.3, -h * 0.5, -h * 0.3, 0, -h); g.fill(); g.restore(); } }
  else if (name === "smoke") { for (let k = 0; k < 9; k++) { const a = R() * FX_TAU, d = R() * h * 0.38, r = h * (0.35 + R() * 0.3), x = h + Math.cos(a) * d, y = h + Math.sin(a) * d, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,.42)"); gr.addColorStop(0.6, "rgba(255,255,255,.2)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N); } }
  else if (name === "wisp") { for (let k = 0; k < 5; k++) { const x = h + (R() - 0.5) * h * 0.9, y = h + (R() - 0.5) * h * 0.4, gr = g.createRadialGradient(x, y, 0, x, y, h * 0.5); gr.addColorStop(0, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N); } }
  else if (name === "star") { rad([[0, 1], [0.12, 0.6], [0.3, 0.1], [1, 0]]); g.fillStyle = "#fff"; g.translate(h, h); for (let k = 0; k < 2; k++) { g.rotate(Math.PI / 2 * k); g.beginPath(); g.moveTo(-h, 0); g.quadraticCurveTo(0, -2, h, 0); g.quadraticCurveTo(0, 2, -h, 0); g.fill(); } }
  else if (name === "flake") { g.translate(h, h); g.strokeStyle = "#fff"; g.lineWidth = N * 0.06; g.lineCap = "round"; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * 0.85); g.moveTo(0, -h * 0.5); g.lineTo(h * 0.2, -h * 0.68); g.moveTo(0, -h * 0.5); g.lineTo(-h * 0.2, -h * 0.68); g.stroke(); } }
  else if (name === "ring") { g.strokeStyle = "#fff"; const gr = g.createRadialGradient(h, h, h * 0.62, h, h, h * 0.98); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
  else if (name === "droplet") { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(h, h, h * 0.55, h * 0.42, 0, 0, FX_TAU); g.fill(); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(h + (R() - 0.5) * h * 1.4, h + (R() - 0.5) * h * 1.4, h * (0.08 + R() * 0.12), 0, FX_TAU); g.fill(); } }
  else if (name === "square") { g.fillStyle = "#fff"; g.translate(h, h); g.rotate(0.3); g.fillRect(-h * 0.55, -h * 0.45, h * 1.1, h * 0.9); }
  else if (name === "streak") { const gr = g.createLinearGradient(0, 0, N, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = gr; g.beginPath(); g.ellipse(h, h, h, h * 0.22, 0, 0, FX_TAU); g.fill(); }
  else rad([[0, 1], [1, 0]]);
  FX_SP.set(name, cv); return cv;
}
// A sprite in a colour (colours rounded to 32 steps a channel; kept, up to a limit).
function fxTinted(name, r, g, b) {
  const q = v => Math.min(31, Math.max(0, Math.round(v / 8.226))), key = name + ":" + q(r) + "," + q(g) + "," + q(b); let cv = FX_TINT.get(key); if (cv) return cv;
  if (FX_TINT.size > 900) FX_TINT.clear(); const src = fxSprite(name); cv = document.createElement("canvas"); cv.width = cv.height = FX_SPN; const c = cv.getContext("2d");
  c.drawImage(src, 0, 0); c.globalCompositeOperation = "source-in"; c.fillStyle = `rgb(${q(r) * 8.226 | 0},${q(g) * 8.226 | 0},${q(b) * 8.226 | 0})`; c.fillRect(0, 0, FX_SPN, FX_SPN); FX_TINT.set(key, cv); return cv;
}
// Draw an effect. view: { ox, oy (map position at the canvas's top-left), ppu (pixels per square), lift (how much height shows, default 0.8) }.
function fxDraw(ctx, fx, view) { if (fx.hidden) return; if (fx.def.ground && !view.noGround) fxGroundDraw(ctx, fx, view);
  const ppu = view.ppu, ox = view.ox || 0, oy = view.oy || 0, lift = view.lift == null ? 0.8 : view.lift, W = ctx.canvas.width, H = ctx.canvas.height, col = [0, 0, 0, 0];
  fx.ems.forEach(E => { if (E.off || !E.n) return; const d = E.d, Rn = d.render || {}, sp = Rn.sp || "glow", CL = d.col && d.col.on ? d.col.g : null, SZ = d.sizeL && d.sizeL.on ? d.sizeL : null;
    const stretch = Rn.stretch || 0, minPx = Rn.min == null ? 1 : Rn.min, rotates = Rn.rot !== false && (sp === "flake" || sp === "square" || sp === "star" || sp === "smoke" || sp === "wisp" || sp === "droplet" || sp === "streak");
    ctx.globalCompositeOperation = Rn.blend === "normal" ? "source-over" : "lighter";
    for (let i = 0; i < E.n; i++) {
      const tl = E.age[i] / E.life[i]; let a = E.ca[i], r = E.cr[i], g = E.cg[i], b = E.cb[i];
      if (CL) { fxGrad(CL, tl, col); r = r * col[0] / 255; g = g * col[1] / 255; b = b * col[2] / 255; a *= col[3]; }
      if (Rn.fadeIn) a *= Math.min(1, E.age[i] / Rn.fadeIn);
      if (a <= 0.004) continue;
      let size = E.s0[i] * (SZ ? fxVal(SZ.v, tl, E.r0[i]) : 1) * ppu; if (size < minPx) size = minPx; if (size > 4000) size = 4000;
      const sx = (E.x[i] - ox) * ppu, sy = (E.y[i] - oy - E.z[i] * lift) * ppu; if (sx < -size || sy < -size || sx > W + size || sy > H + size) continue;
      ctx.globalAlpha = a > 1 ? 1 : a; const img = fxTinted(sp, r, g, b);
      if (stretch) { const vx = E.vx[i], vy = E.vy[i] - E.vz[i] * lift, v = Math.hypot(vx, vy) * ppu, len = Math.max(size, size + v * stretch), ang = Math.atan2(vy, vx);
        ctx.setTransform(Math.cos(ang), Math.sin(ang), -Math.sin(ang), Math.cos(ang), sx, sy); ctx.drawImage(img, -len / 2, -size / 2, len, size); ctx.setTransform(1, 0, 0, 1, 0, 0); }
      else if (rotates && E.rot[i]) { const c = Math.cos(E.rot[i]), s = Math.sin(E.rot[i]); ctx.setTransform(c, s, -s, c, sx, sy); ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.setTransform(1, 0, 0, 1, 0, 0); }
      else ctx.drawImage(img, sx - size / 2, sy - size / 2, size, size);
    } });
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

// ----- Views: a canvas with effects playing in it; one animation loop for all of them -----
// fxView(canvas, { ppu, cx, cy (the map position at the centre), bg(ctx, view) to draw underneath, onFrame }) → view
const FXV = new Set(); let FX_RAF = 0, FX_LAST = 0;
function fxView(canvas, o) { const v = Object.assign({ canvas, fx: [], speed: 1, paused: false, ppu: 40, cx: 0, cy: 0 }, o || {}); FXV.add(v); fxKick(); return v; }
function fxKick() { if (!FX_RAF) { FX_LAST = performance.now(); FX_RAF = requestAnimationFrame(fxFrame); } }
function fxFrame(now) {
  FX_RAF = 0; const dt = Math.min(0.25, (now - FX_LAST) / 1000); FX_LAST = now; let busy = false;
  FXV.forEach(v => { if (!v.canvas.isConnected) { FXV.delete(v); return; } if (document.hidden) { busy = true; return; }
    const cv = v.canvas, dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (!w || !h) { busy = busy || v.fx.length > 0; return; } if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (!v.paused) v.fx.forEach(fx => { fx.acc += dt * v.speed; let n = 0; while (fx.acc >= FX_DT && n++ < 30) { fx.acc -= FX_DT; fxStep(fx); } if (n >= 30) fx.acc = 0; });
    v.fx = v.fx.filter(fx => !fx.done || (v.onDone && v.onDone(fx), false));
    const ctx = cv.getContext("2d"); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    if (v.pre) v.pre(v); const ppu = v.ppu * dpr, view = { ppu, ox: v.cx - w / 2 / ppu, oy: v.cy - h / 2 / ppu, lift: v.lift, noGround: v.noGround };
    if (v.bg) v.bg(ctx, view, v); v.fx.forEach(fx => fxDraw(ctx, fx, view)); if (v.onFrame) v.onFrame(ctx, view, v);
    if (v.fx.length || v.always) busy = true; });
  if (busy) FX_RAF = requestAnimationFrame(fxFrame);
}
