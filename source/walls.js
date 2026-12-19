// ===== True walls: curves and diagonals, not stair-steps =====
// A castle's rooms sit on the grid of squares like every building's, but its curtain walls follow their real outline: a
// diagonal is a straight line, a rounded corner or bastion a curve. The outline comes from the castle's own geometry (a test
// "is this point inside the ring?"), traced with marching squares at a quarter of a square and refined along each crossing,
// then smoothed. The walls are drawn as that shape (the wall's band between the outer face and the inner one), the tabletop's
// walls follow both faces (so sight is blocked along the real curve), and round towers are round for sight as well.
// What a building carries: B.walls = { rings: [{ outer: [loops], inner: [loops] }], band: (x, y) => is this square the wall }.

// The outline of { (x, y) : fn(x, y) } as closed loops of points. near(cx, cy): could the outline pass through this square
// (anything else is taken as all in or all out, from known(cx, cy)), so only the squares along it are sampled finely.
function genContours(fn, W, H, near, known) {
  const h = 0.25, NX = Math.round(W / h), NY = Math.round(H / h), val = new Int8Array((NX + 1) * (NY + 1)).fill(-1);
  const cl = (v, n) => Math.max(0, Math.min(n - 1, v));
  const sv = (i, j) => { const k = j * (NX + 1) + i; let v = val[k]; if (v >= 0) return v; const px = i * h, py = j * h, xs = [cl(Math.floor(px - 1e-9), W), cl(Math.floor(px), W)], ys = [cl(Math.floor(py - 1e-9), H), cl(Math.floor(py), H)];
    const isNear = xs.some(x => ys.some(y => near(x, y))); v = isNear ? (fn(px, py) ? 1 : 0) : (known(xs[1], ys[1]) ? 1 : 0); val[k] = v; return v; };
  // The crossing on an edge between two samples, found by halving.
  const pts = new Map(), cross = (key, x0, y0, x1, y1, in0) => { let p = pts.get(key); if (p) return p; let a = 0, b = 1;
    for (let it = 0; it < 7; it++) { const m = (a + b) / 2; if ((fn(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m) ? 1 : 0) === in0) a = m; else b = m; }
    const m = (a + b) / 2; p = [x0 + (x1 - x0) * m, y0 + (y1 - y0) * m]; pts.set(key, p); return p; };
  const links = new Map(), link = (a, b) => { (links.get(a) || links.set(a, []).get(a)).push(b); (links.get(b) || links.set(b, []).get(b)).push(a); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const cx = Math.floor(i * h), cy = Math.floor(j * h); if (!near(Math.min(W - 1, cx), Math.min(H - 1, cy))) continue;
    const a = sv(i, j), b = sv(i + 1, j), c = sv(i + 1, j + 1), d = sv(i, j + 1), code = a * 8 + b * 4 + c * 2 + d; if (code === 0 || code === 15) continue;
    const T = `h${i},${j}`, R = `v${i + 1},${j}`, Bk = `h${i},${j + 1}`, L = `v${i},${j}`;
    const E = { [T]: [i * h, j * h, (i + 1) * h, j * h, a], [R]: [(i + 1) * h, j * h, (i + 1) * h, (j + 1) * h, b], [Bk]: [i * h, (j + 1) * h, (i + 1) * h, (j + 1) * h, d], [L]: [i * h, j * h, i * h, (j + 1) * h, a] };
    const on = []; if (a !== b) on.push(T); if (b !== c) on.push(R); if (d !== c) on.push(Bk); if (a !== d) on.push(L);
    on.forEach(k => { const e = E[k]; cross(k, e[0], e[1], e[2], e[3], e[4]); });
    if (on.length === 2) link(on[0], on[1]);
    else if (on.length === 4) { const mid = fn((i + 0.5) * h, (j + 0.5) * h) ? 1 : 0; if (mid === a) { link(T, R); link(Bk, L); } else { link(T, L); link(R, Bk); } } }
  // Join the pieces into loops.
  const used = new Set(), loops = [];
  links.forEach((_, k0) => { if (used.has(k0)) return; const loop = []; let prev = null, k = k0;
    for (let guard = 0; guard < 200000; guard++) { used.add(k); loop.push(pts.get(k)); const nx = (links.get(k) || []).find(q => q !== prev && !used.has(q)); if (!nx) break; prev = k; k = nx; }
    if (loop.length > 3) loops.push(genSimplify(loop, 0.06)); });
  return loops;
}
// Fewer points, the same shape (Douglas–Peucker on a closed loop): straight runs become one line, curves keep their curve.
function genSimplify(loop, tol) {
  const n = loop.length; if (n < 8) return loop; let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1]); if (d > fd) { fd = d; far = i; } }
  const dp = (pts) => { if (pts.length < 3) return pts; const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1e-9; let im = 0, dm = -1;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > dm) { dm = d; im = i; } }
    if (dm <= tol) return [pts[0], pts[pts.length - 1]]; const l = dp(pts.slice(0, im + 1)), r = dp(pts.slice(im)); return l.slice(0, -1).concat(r); };
  const a = dp(loop.slice(0, far + 1)), b = dp(loop.slice(far).concat([loop[0]])); return a.slice(0, -1).concat(b.slice(0, -1));
}
// A building's true walls from its rings: each ring's outline (the outer face) and the outline a wall's thickness in (the
// inner face). spec: { W, H, rings: [{ inP, inner, cellIn, cellInner }], band }.
function genTrueWalls(spec) {
  const { W, H } = spec, rings = spec.rings.map(rg => {
    const nearOf = cellFn => { const memo = new Uint8Array(W * H).fill(2); return (cx, cy) => { const k = cy * W + cx; if (memo[k] !== 2) return memo[k] === 1; const v = cellFn(cx, cy); let nr = false;
      for (let a = -1; a <= 1 && !nr; a++) for (let b = -1; b <= 1; b++) { const x = cx + a, y = cy + b; if ((x < 0 || y < 0 || x >= W || y >= H ? false : cellFn(x, y)) !== v) { nr = true; break; } } memo[k] = nr ? 1 : 0; return nr; }; };
    return { outer: genContours(rg.inP, W, H, nearOf(rg.cellIn), rg.cellIn), inner: genContours(rg.inner, W, H, nearOf(rg.cellInner), rg.cellInner), levels: rg.levels || [0], walk: rg.walk, keep: rg.keep, cellIn: rg.cellIn, cellInner: rg.cellInner }; });
  return { rings, band: spec.band, W, H };
}
// Loops as one SVG path (P pixels a square).
const genLoopsD = (loops, P) => loops.map(l => "M" + l.map(([x, y]) => (x * P).toFixed(1) + " " + (y * P).toFixed(1)).join("L") + "Z").join("");
const genRingOn = (rg, lvl) => lvl == null || (rg.levels || [0]).includes(lvl);
const genAllLoops = (B, lvl, which) => B.walls.rings.filter(rg => genRingOn(rg, lvl) && (!which || (which === "keep" ? rg.keep : !rg.keep))).flatMap(rg => rg.outer.concat(rg.inner));
const genTrueOn = (B, L) => !!(B.walls && L.level >= 0 && B.walls.rings.some(rg => genRingOn(rg, L.level)));
// Is a square one where the true wall stands in for the grid's walls: the wall's own masonry, a wall-walk, a courtyard, or
// nothing at all (outside)? Between two such squares, the grid's wall isn't drawn or used: the true outline is.
function genSoftSq(L, i) { if (i < 0) return true; const rm = L.rooms[i]; return !!(rm.outdoor || rm.walk || (rm.solid && rm.band)); }
function genTrueSkip(B, L, e) { const own = L.own, [a, b] = e.y1 === e.y2 ? [own(e.x1, e.y1 - 1), own(e.x1, e.y1)] : [own(e.x1 - 1, e.y1), own(e.x1, e.y1)];
  const shp = i => i >= 0 && L.rooms[i].shapeOf; if ((shp(a) && b < 0) || (shp(b) && a < 0)) return !(L.doors && L.doors.has(e.k)); // a shaped room's outline stands in
  const rnd = i => i >= 0 && L.rooms[i].round; if ((rnd(a) || rnd(b)) && !(L.doors && L.doors.has(e.k))) return true; // a round tower's wall is its circle
  const bw = i => i >= 0 && (L.rooms[i].walk || (L.rooms[i].solid && L.rooms[i].band)); if (genSoftSq(L, a) && genSoftSq(L, b) && (bw(a) || bw(b))) return true;
  // Inside a shaped keep: between its wall and its rooms, the wall's true inner face stands in (not at a door, nor the doorway's sides).
  const kw = i => i >= 0 && L.rooms[i].keep && L.rooms[i].solid && L.rooms[i].band, kr = i => i >= 0 && L.rooms[i].keep && !L.rooms[i].solid && !L.rooms[i].round && L.rooms[i].n !== "Keep door";
  return ((kw(a) && kr(b)) || (kw(b) && kr(a))) && !(L.doors && L.doors.has(e.k)); }
// A round tower's circle (the middle of its wall), as points, and the strips through it to each door.
function genTowerRing(L, rm) { const cx = rm.x + rm.w / 2, cy = rm.y + rm.h / 2, R = rm.w / 2 - 0.16, strips = [];
  [...(L.doors || [])].forEach(k => { const [d, x, y] = k.split(",").map((v, i) => i ? Number(v) : v), inR = (a, b) => a >= rm.x && a < rm.x + rm.w && b >= rm.y && b < rm.y + rm.h;
    if (d === "v" && (inR(x, y) || inR(x - 1, y)) && (x === rm.x || x === rm.x + rm.w)) strips.push({ v: 1, e: x, a: y + 0.1, b: y + 0.9 });
    if (d === "h" && (inR(x, y) || inR(x, y - 1)) && (y === rm.y || y === rm.y + rm.h)) strips.push({ v: 0, e: y, a: x + 0.1, b: x + 0.9 }); });
  return { cx, cy, R, strips }; }
// The tabletop's walls for the true outline on this level: both faces of every wall, cut where a building stands across them
// (a gatehouse, a tower, a home against the wall: those keep their own walls), and each round tower's circle, open at its doors.
function genTrueVtt(B, L, withLoops) {
  withLoops = withLoops && !!B.walls; const out = [], own = L.own, W = B.W, H = B.H, rounds = L.rooms.filter(rm => rm.round).map(rm => genTowerRing(L, rm));
  const inCircle = (x, y) => rounds.some(t => Math.hypot(x - t.cx, y - t.cy) < t.R + 0.02);
  const keep = (x, y) => { const cx = Math.floor(x), cy = Math.floor(y); if (cx < 0 || cy < 0 || cx >= W || cy >= H) return true; const i = own(cx, cy); if (i >= 0 && L.rooms[i].round) return !inCircle(x, y);
    return genSoftSq(L, i) || (i >= 0 && L.rooms[i].keep && !L.rooms[i].solid && L.rooms[i].n !== "Keep door"); };
  (withLoops ? genAllLoops(B, L.level) : []).forEach(loop => { for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length];
    // Split the line where it crosses the grid (and every half square, for the round towers), keep the pieces over open ground.
    const ts = [0, 1]; const add = (a0, a1, axis) => { const lo = Math.min(a0, a1), hi = Math.max(a0, a1); for (let g = Math.ceil(lo * 2) / 2; g < hi; g += 0.5) if (a1 !== a0) ts.push((g - a0) / (a1 - a0)); };
    add(p[0], q[0]); add(p[1], q[1]); ts.sort((a, b) => a - b); let run = null;
    for (let k = 0; k < ts.length - 1; k++) { const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-6) continue; const mx = p[0] + (q[0] - p[0]) * (t0 + t1) / 2, my = p[1] + (q[1] - p[1]) * (t0 + t1) / 2;
      const a = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0], b = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
      if (keep(mx, my)) { if (run) run[1] = b; else run = [a, b]; } else if (run) { out.push(run); run = null; } }
    if (run) out.push(run); } });
  // Round towers: the circle in 24 pieces, open where a strip runs through it to a door, the strip's sides walled to the door.
  rounds.forEach(t => { const n = 24, P = k => [t.cx + Math.cos(k * 2 * Math.PI / n) * t.R, t.cy + Math.sin(k * 2 * Math.PI / n) * t.R];
    const inStrip = (x, y) => t.strips.some(s => s.v ? (y > s.a && y < s.b && (s.e < t.cx ? x < t.cx : x > t.cx)) : (x > s.a && x < s.b && (s.e < t.cy ? y < t.cy : y > t.cy)));
    for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!inStrip(m[0], m[1])) out.push([a, b]); }
    t.strips.forEach(s => [s.a, s.b].forEach(o => { if (s.v) { const dx = Math.sqrt(Math.max(0, t.R * t.R - (o - t.cy) ** 2)), x = s.e < t.cx ? t.cx - dx : t.cx + dx; out.push([[s.e, o], [x, o]]); }
      else { const dy = Math.sqrt(Math.max(0, t.R * t.R - (o - t.cx) ** 2)), y = s.e < t.cy ? t.cy - dy : t.cy + dy; out.push([[o, s.e], [o, y]]); } })); });
  return out.map(([a, b]) => [a[0], a[1], b[0], b[1]]).concat(genShapesOf(L).flatMap(sh => genShapeSegs(L, sh)));
}
// Merlons along a loop, on the side away from the band's middle (dir +1: to the loop's left as walked, -1: to its right).
function genLoopMerlons(loop, P, side, th, sp) { let out = "", acc = 0, on = true; const F = v => v.toFixed(1);
  for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1e-6) continue;
    const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, nx = -uy * side, ny = ux * side; let s = 0;
    while (s < L) { const step = Math.min(L - s, sp - acc); if (on && step > 0.05) { const a = [p[0] + ux * s, p[1] + uy * s], b = [p[0] + ux * (s + step), p[1] + uy * (s + step)];
        out += `M${F(a[0] * P)} ${F(a[1] * P)}L${F(b[0] * P)} ${F(b[1] * P)}L${F((b[0] + nx * th) * P)} ${F((b[1] + ny * th) * P)}L${F((a[0] + nx * th) * P)} ${F((a[1] + ny * th) * P)}Z`; }
      s += step; acc += step; if (acc >= sp - 1e-6) { acc = 0; on = !on; } } }
  return out; }
// Which way is "into the band" from a loop: the outer face's band is inside it, the inner face's outside it. Loops come out
// of the tracer either way round, so this asks: is the point a little to the loop's left inside the ring?
function genLoopSide(loop, inside) { for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.3) continue;
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, lx = mx - (q[1] - p[1]) / L * 0.1, ly = my + (q[0] - p[0]) / L * 0.1; return inside(lx, ly) ? 1 : -1; } return 1; }
// The walls on a floor plan: on the ground, the wards paved inside the outer face and the band of the wall in blocks of
// stone; on a floor above, the wall-walk along the top with its parapets, merlons on the outward face.
function genTrueFloorSvg(B, L, P, r) { const WL = B.walls; if (!WL) return { under: "", band: "", keep: "" };
  const id = "tw" + (L.level + 9), on = WL.rings.filter(rg => genRingOn(rg, L.level)), curt = on.filter(rg => !rg.keep), kp = on.filter(rg => rg.keep); let under = "", top = "", keep = "";
  if (L.level === 0 && curt.length) { const outerFace = curt[0].outer, innerWard = curt.length > 1 ? curt[1].outer : null;
    under += `<clipPath id="gc${id}o"><path d="${genLoopsD(outerFace, P)}"/></clipPath>` + genFloorDetail(r, { x: 0, y: 0, w: B.W, h: B.H, _i: id + "o" }, "cobble", P);
    if (innerWard) under += `<clipPath id="gc${id}i"><path d="${genLoopsD(innerWard, P)}"/></clipPath>` + genFloorDetail(r, { x: 0, y: 0, w: B.W, h: B.H, _i: id + "i" }, "stone", P); }
  const bandOf = (rgs, sfx, kind) => { if (!rgs.length) return ""; const d = genLoopsD(rgs.flatMap(rg => rg.outer.concat(rg.inner)), P);
    return `<clipPath id="gc${id}${sfx}"><path d="${d}" clip-rule="evenodd"/></clipPath><g clip-path="url(#gc${id}${sfx})">${genBandTex(B, rgs, r, id + sfx, kind, P)}</g>`; };
  const walkLvl = curt.filter(rg => rg.walk && L.level === 1), lowLvl = curt.filter(rg => !(rg.walk && L.level === 1));
  top += bandOf(lowLvl, "b", "masonry") + bandOf(walkLvl, "w", "walk");
  walkLvl.forEach(rg => { // parapets: merlons on the outer face, a low wall along the inner
    rg.outer.forEach(lp => { const sd = genLoopSide(lp, (x, y) => rg.outer.some(q => genPtIn(q, x, y))); top += `<path d="${genLoopMerlons(lp, P, sd, 0.34, 0.5)}" fill="#a39b8c" stroke="#2b2520" stroke-width="1.6"/>`; });
    rg.inner.forEach(lp => { const sd = -genLoopSide(lp, (x, y) => rg.inner.some(q => genPtIn(q, x, y))); top += `<path d="${genLoopMerlons(lp, P, sd, 0.18, 100)}" fill="#968e80" stroke="#2b2520" stroke-width="1.2"/>`; }); });
  if (curt.length) top += `<path d="${genLoopsD(curt.flatMap(rg => rg.outer.concat(rg.inner)), P)}" fill="none" stroke="#2b2520" stroke-width="${L.level === 0 ? 5 : 4}" stroke-linejoin="round"/>`;
  // A shaped keep's walls go over its rooms' floors (so the inside follows the curve too), then their outline.
  if (kp.length) keep = bandOf(kp, "k", "masonry") + `<path d="${genLoopsD(kp.flatMap(rg => rg.outer.concat(rg.inner)), P)}" fill="none" stroke="#2b2520" stroke-width="5" stroke-linejoin="round"/>`;
  return { under, band: top, keep }; }
// The band's texture only where the band is (the squares of the wall and one round them), in runs along each row: a castle's
// walls are long and thin, and texturing the whole map under them was most of the drawing.
function genBandTex(B, rgs, r, id, kind, P) { const key = rgs.map(rg => B.walls.rings.indexOf(rg)).join("|"), WL = B.walls; WL.runsBy = WL.runsBy || {};
  if (!WL.runsBy[key]) { const W = B.W, H = B.H, on = new Uint8Array(W * H), isBand = (x, y) => rgs.some(rg => rg.cellIn(x, y) && !rg.cellInner(x, y));
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (isBand(x, y)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) on[Y * W + X] = 1; }
    const runs = []; for (let y = 0; y < H; y++) { let s = -1; for (let x = 0; x <= W; x++) { const v = x < W && on[y * W + x]; if (v && s < 0) s = x; else if (!v && s >= 0) { runs.push({ x: s, y, w: x - s, h: 1 }); s = -1; } } } WL.runsBy[key] = runs; }
  return WL.runsBy[key].map(R => genFloorDetail(r, Object.assign({ _i: id }, R), kind, P).replace(/^<g clip-path="url\(#gc[^"]*\)">|<\/g>$/g, "")).join(""); }
// Is a point inside a loop (even-odd)?
function genPtIn(loop, x, y) { let c = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const [xi, yi] = loop[i], [xj, yj] = loop[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// The roof view's walls: paving inside, the walk along the top of each wall, battlements on the outward face.
function genTrueWallTop(B, P, r) { const WL = B.walls, curt = WL.rings.filter(rg => !rg.keep); if (!curt.length) return ""; let out = ""; const band = genLoopsD(curt.flatMap(rg => rg.outer.concat(rg.inner)), P);
  out += `<path d="${genLoopsD(curt[0].outer, P)}" fill="#9a9282"/>`; if (curt[1]) out += `<path d="${genLoopsD(curt[1].outer, P)}" fill="#a29a8b"/>`;
  out += `<clipPath id="gctwr"><path d="${band}" clip-rule="evenodd"/></clipPath><g clip-path="url(#gctwr)">${genBandTex(B, curt, r, "twr", "walk", P)}</g>`;
  curt.forEach(rg => { rg.outer.forEach(lp => { const sd = genLoopSide(lp, (x, y) => rg.outer.some(q => genPtIn(q, x, y))); out += `<path d="${genLoopMerlons(lp, P, sd, 0.34, 0.5)}" fill="#b3ab9c" stroke="#2b2520" stroke-width="1.6"/>`; });
    rg.inner.forEach(lp => { const sd = -genLoopSide(lp, (x, y) => rg.inner.some(q => genPtIn(q, x, y))); out += `<path d="${genLoopMerlons(lp, P, sd, 0.18, 100)}" fill="#9a9284" stroke="#2b2520" stroke-width="1.2"/>`; }); });
  return out + `<path d="${band}" fill="none" stroke="#2b2520" stroke-width="4" stroke-linejoin="round"/>`; }
// A shaped keep from above: its shadow, a flat lead roof inside the walls, the walk on top of them and the battlements.
function genTrueKeepTop(B, P, r) { const kp = B.walls.rings.filter(rg => rg.keep); if (!kp.length) return ""; let out = ""; const F = v => v.toFixed(1);
  kp.forEach((rg, i) => { const outer = genLoopsD(rg.outer, P), inner = genLoopsD(rg.inner, P), band = outer + inner, id = "tk" + i;
    out += `<path d="${outer}" fill="rgba(0,0,0,.35)" transform="translate(9 13)"/><path d="${inner}" fill="hsl(205 6% 50%)"/>`;
    let seam = ""; rg.inner.forEach(lp => { const xs = lp.map(p => p[0]), ys = lp.map(p => p[1]); for (let x = Math.ceil(Math.min(...xs)); x < Math.max(...xs); x += 1) seam += `M${x * P} ${Math.min(...ys) * P}V${Math.max(...ys) * P}`; });
    out += `<clipPath id="gc${id}l"><path d="${inner}"/></clipPath><path clip-path="url(#gc${id}l)" d="${seam}" stroke="rgba(30,34,38,.35)" stroke-width="2.5"/>`;
    out += `<clipPath id="gc${id}"><path d="${band}" clip-rule="evenodd"/></clipPath><g clip-path="url(#gc${id})">${genBandTex(B, [rg], r, id, "walk", P)}</g>`;
    rg.outer.forEach(lp => { const sd = genLoopSide(lp, (x, y) => rg.outer.some(q => genPtIn(q, x, y))); out += `<path d="${genLoopMerlons(lp, P, sd, 0.34, 0.5)}" fill="#b3ab9c" stroke="#2b2520" stroke-width="1.6"/>`; });
    out += `<path d="${band}" fill="none" stroke="#2b2520" stroke-width="4" stroke-linejoin="round"/>`; });
  return out; }

// ----- Rooms that aren't rectangles: round and eight-sided chambers -----
// The room's square on the grid (sh: x, y, w, h, kind); is a point inside its shape?
function genShapeIn(sh, px, py) { const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2;
  if (sh.kind === "round") return Math.hypot((px - cx) / (sh.w / 2), (py - cy) / (sh.h / 2)) <= 1.0001;
  const c = Math.min(sh.w, sh.h) * 0.3, dx = Math.min(px - sh.x, sh.x + sh.w - px), dy = Math.min(py - sh.y, sh.y + sh.h - py); return dx >= 0 && dy >= 0 && dx + dy >= c - 1e-6; }
function genShapePts(sh) { const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2;
  if (sh.kind === "round") return Array.from({ length: 32 }, (_, i) => { const a = i * Math.PI / 16; return [cx + Math.cos(a) * sh.w / 2, cy + Math.sin(a) * sh.h / 2]; });
  const c = Math.min(sh.w, sh.h) * 0.3, x0 = sh.x, y0 = sh.y, x1 = sh.x + sh.w, y1 = sh.y + sh.h; return [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]]; }
// The shape's outline as wall pieces: open across each door in it, with a short jamb from the outline out to the door's ends.
function genShapeSegs(L, sh) { const pts = genShapePts(sh), out = [], doors = [];
  [...(L.doors || [])].forEach(k => { const [d, x, y] = k.split(",").map((v, i) => i ? Number(v) : v);
    if (d === "v" && y >= sh.y && y < sh.y + sh.h && (x === sh.x || x === sh.x + sh.w)) doors.push({ v: 1, e: x, a: y, b: y + 1 });
    if (d === "h" && x >= sh.x && x < sh.x + sh.w && (y === sh.y || y === sh.y + sh.h)) doors.push({ v: 0, e: y, a: x, b: x + 1 }); });
  const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2, inDoor = (x, y) => doors.some(s => s.v ? (y > s.a && y < s.b && Math.abs(x - s.e) < 1.2 && (s.e < cx) === (x < cx)) : (x > s.a && x < s.b && Math.abs(y - s.e) < 1.2 && (s.e < cy) === (y < cy)));
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25));
    for (let k = 0; k < n; k++) { const a = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], b = [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n];
      if (!inDoor((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) out.push([a[0], a[1], b[0], b[1]]); } }
  // Jambs: from each end of a door straight in until the outline.
  const hitIn = (x0, y0, dx, dy) => { let best = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], sx = q[0] - p[0], sy = q[1] - p[1], den = dx * sy - dy * sx; if (Math.abs(den) < 1e-12) continue;
      const t = ((p[0] - x0) * sy - (p[1] - y0) * sx) / den, u = ((p[0] - x0) * dy - (p[1] - y0) * dx) / den; if (t >= 0 && t <= 1.3 && u >= 0 && u <= 1 && (!best || t < best)) best = t || 1e-9; } return best; };
  doors.forEach(s => [s.a, s.b].forEach(o => { const [x0, y0, dx, dy] = s.v ? [s.e, o, s.e < cx ? 1 : -1, 0] : [o, s.e, 0, s.e < cy ? 1 : -1], t = hitIn(x0, y0, dx, dy); if (t > 0.02) out.push([x0, y0, x0 + dx * t, y0 + dy * t]); }));
  return out; }
const genShapesOf = L => [...new Set(L.rooms.filter(rm => rm.shapeOf).map(rm => rm.shapeOf))];
