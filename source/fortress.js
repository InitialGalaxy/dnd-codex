// ===== Castle grounds (Conquest): a whole castle as one building, after the Tower of London field notes =====
// Built on the same pieces as every other building (rooms on a grid of squares, doors, stairs, solid masonry, rooms open
// to the sky, round towers), so it draws, furnishes, saves and goes on the tabletop like the rest.
// One ring of walls or two. The rings are never plain boxes: corners cut back, stretches of wall pushed out, a tower
// every so often along each side, round, square or mixed. Two rings: a narrow lane on the water side, a wide strip on
// another (the mint), homes, stores, stables and the pub built into the outer wall. In at one corner of the front through
// the gatehouse, along the lane, then the inner gate; out by a postern (or the water gate) on another side. In the inner
// ward the keep stands off-centre towards the water, and ranges stand against the walls: the garrison (the jewel house in
// it), the palace between keep and water once the castle is established (the keep then turns armoury and records), the
// arsenal, the chapel with the governor's and officers' houses. Upstairs: the towers, the wall-walks, the keep's floors;
// below the keep the well, the stores, the dungeon and Little Ease.
const GEN_FORTRESS = { id: "fortress", name: "Castle grounds", icon: "🛡", group: "castle", build: (o, a) => genFortressTry(o, a), short: "A whole royal castle: two rings of walls and towers, the keep, its wards and everyone living in them.",
  blurb: "A whole castle: one or two rings of walls with corners cut, stretches pushed out and named towers along them; in at a corner through the gatehouse, out by a postern or the water gate; homes, stores, stables and the pub built into the outer wall, the mint in the wide strip; the keep off-centre in the inner ward with the garrison and jewel house, the palace, the arsenal and the chapel against the walls. Upstairs the towers, wall-walks and the keep's floors; under the keep the well, dungeon and Little Ease. Every seed is a different shape.",
  cellar: 1, porch: 0, floorsMax: 3, doorBonus: 3, sizes: ["small", "medium", "large", "huge"] };
GEN_BUILDINGS.push(GEN_FORTRESS);

function genFortressTry(o, attempt) {
  const T = genType(o.type), seed = Number(o.seed) || 1, r = genRng(attempt ? seed + attempt * 100003 : seed);
  // Sizes: small a modest royal castle, medium a great one, large half as big again, huge twice (the scale of everything else).
  const Z = { small: 0, medium: 1, large: 2, huge: 3 }[o.size] ?? 1, sm = false, big = Z >= 1, pickZ = a => a[Z];
  const nf = o.floors === "auto" ? 3 : Math.max(1, Math.min(3, Number(o.floors) || 2)); // the keep's storeys
  const tf = Math.min(2, Math.max(1, nf - 1)); // the towers' upper floors
  const rings = 2, t = pickZ([2, 2, 3, 3]), RD = pickZ([6, 6, 7, 8]), pad = 5; // always two rings, as the Tower: small and medium castles are smaller versions
  const est = rings === 2 ? r() < 0.75 : r() < 0.25; // established: a palace by the water, the keep turns armoury
  const pick = a => a[Math.floor(r() * a.length)], shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // The inner ward and the margins of the outer ward on each side.
  const KS0 = pickZ([10, 13, 15, 17]), minI = KS0 + 2 * (RD + 2) + 2;
  let IW = genInt(r, ...pickZ([[29, 35], [38, 46], [57, 66], [76, 88]])), IH = Math.max(minI, Math.round(IW * (0.62 + r() * 0.2))); if (r() < 0.35) { const q = IW; IW = Math.max(minI, IH + genInt(r, 0, 4)); IH = q; }
  const narrow = pick(["S", "S", "E", "W", "N"]), wide = pick(["N", "E", "W"].filter(s => s !== narrow));
  const m = { N: 0, E: 0, S: 0, W: 0 }; ["N", "E", "S", "W"].forEach(s => { m[s] = genInt(r, ...pickZ([[9, 11], [10, 12], [14, 17], [18, 21]])); }); m[narrow] = pickZ([7, 7, 8, 9]); m[wide] = genInt(r, ...pickZ([[13, 14], [14, 16], [20, 23], [26, 30]]));
  const bulgeRoom = pickZ([4, 4, 5, 6]); // room outside the outer ring for its pushed-out stretches
  const inner = { x0: pad + bulgeRoom + m.W, y0: pad + bulgeRoom + m.N }; inner.x1 = inner.x0 + IW + 2 * t; inner.y1 = inner.y0 + IH + 2 * t;
  const outer = rings === 2 ? { x0: inner.x0 - m.W, y0: inner.y0 - m.N, x1: inner.x1 + m.E, y1: inner.y1 + m.S } : Object.assign({}, inner);
  const W = outer.x1 + bulgeRoom + pad, H = outer.y1 + 3;
  // The front: the entry gatehouse on the south wall near a corner (the one by the water, if the water is east or west).
  const entryLeft = narrow === "W" ? true : narrow === "E" ? false : r() < 0.5;
  // Ring shapes, as true geometry (squares are only how the rooms sit on it): a corner cut back on the diagonal or rounded
  // off, stretches of wall pushed out (square bastions or round-fronted ones), a side running on the slant, an L-shaped
  // notch out of a corner. Never at the entry corner.
  const shape = (R, isOuter) => { const cut = {}, cutRound = {}, bul = [], slant = [], w = R.x1 - R.x0, h = R.y1 - R.y0, room = rings === 2 && isOuter ? m : null; let notch = null;
    const entryC = isOuter ? (entryLeft ? "SW" : "SE") : null;
    if (r() < (rings === 2 ? (isOuter ? 0.35 : 0) : 0.4)) { const c = pick(["NW", "NE", "SW", "SE"].filter(q => q !== entryC && q[0] === "N" || (q !== entryC && rings === 1)));
      const mx = room ? Math.max(0, (c[1] === "W" ? room.W : room.E) - 5) : Math.floor(w * 0.32), my = room ? Math.max(0, (c[0] === "N" ? room.N : room.S) - 5) : Math.floor(h * 0.32);
      if (mx >= 5 && my >= 5) notch = { c, w: genInt(r, 5, mx), h: genInt(r, 5, my) }; }
    ["NW", "NE", "SW", "SE"].forEach(c => { const on = c !== entryC && !(notch && notch.c === c) && r() < (isOuter ? 0.55 : 0.45); cut[c] = on ? genInt(r, 3, isOuter ? 7 + Z : 5 + Z) : 0; cutRound[c] = on && r() < 0.5; });
    ["N", "E", "W"].forEach(sd => { if (!isOuter && rings === 2) { if (r() < 0.25) { const len = sd === "N" ? w : h; bul.length < 1 && bul.push({ s: sd, a: Math.floor(len * 0.3), b: Math.floor(len * 0.7), d: 0, arc: genInt(r, 2, 3) }); } return; }
      const rr = r();
      if (rr < 0.3) { const d = genInt(r, 3, room ? Math.max(3, Math.min(6 + Z, room[sd] - 5)) : 7); slant.push({ s: sd, d, up: r() < 0.5 }); return; }
      if (rr < 0.85) { const len = sd === "N" ? w : h, a = genInt(r, Math.floor(len * 0.2), Math.floor(len * 0.5)), b = Math.min(len - 8, a + genInt(r, 8, Math.max(9, Math.floor(len * 0.35))));
        if (b - a >= 8) bul.push({ s: sd, a, b, d: genInt(r, 2, bulgeRoom), round: r() < 0.5 }); } });
    return { R, cut, cutRound, bul, slant, notch }; };
  const SO = shape(outer, true), SI = rings === 2 ? shape(inner, false) : SO;
  // Is a point (in squares, not a square) inside a ring's outline?
  const inShapeP = (S, px, py) => { const R = S.R;
    for (const b of S.bul) { if (b.arc) continue; const lo = (b.s === "N" ? R.x0 : R.y0) + b.a, hi = (b.s === "N" ? R.x0 : R.y0) + b.b, along = b.s === "N" ? px : py, out = b.s === "N" ? R.y0 - py : b.s === "W" ? R.x0 - px : px - R.x1;
      if (along >= lo && along <= hi && out >= 0 && out <= b.d) { if (!b.round) return true; const u = (along - (lo + hi) / 2) / ((hi - lo) / 2), v = out / b.d; if (u * u + v * v <= 1) return true; } }
    if (px < R.x0 || px > R.x1 || py < R.y0 || py > R.y1) return false;
    for (const b of S.bul) { if (!b.arc) continue; // a side bowed gently outwards... or here, in: an inner ring's side curving in a shallow arc
      const lo = (b.s === "N" ? R.x0 : R.y0) + b.a, hi = (b.s === "N" ? R.x0 : R.y0) + b.b, along = b.s === "N" ? px : py, inn = b.s === "N" ? py - R.y0 : b.s === "W" ? px - R.x0 : R.x1 - px;
      if (along > lo && along < hi) { const u = (along - (lo + hi) / 2) / ((hi - lo) / 2); if (inn < b.arc * (1 - u * u)) return false; } }
    const c = S.cut, cr = S.cutRound, corner = (k, dx, dy) => { const v = c[k]; if (!v) return true; if (!cr[k]) return dx + dy >= v; if (dx >= v || dy >= v) return true; return Math.hypot(v - dx, v - dy) <= v; };
    if (!corner("NW", px - R.x0, py - R.y0) || !corner("NE", R.x1 - px, py - R.y0) || !corner("SW", px - R.x0, R.y1 - py) || !corner("SE", R.x1 - px, R.y1 - py)) return false;
    const n = S.notch; if (n && (n.c[1] === "W" ? px < R.x0 + n.w : px > R.x1 - n.w) && (n.c[0] === "N" ? py < R.y0 + n.h : py > R.y1 - n.h)) return false;
    for (const sl of S.slant) { const fx = (px - R.x0) / Math.max(1, R.x1 - R.x0), fy = (py - R.y0) / Math.max(1, R.y1 - R.y0);
      if (sl.s === "N" && py - R.y0 < sl.d * (sl.up ? fx : 1 - fx)) return false;
      if (sl.s === "W" && px - R.x0 < sl.d * (sl.up ? fy : 1 - fy)) return false;
      if (sl.s === "E" && R.x1 - px < sl.d * (sl.up ? fy : 1 - fy)) return false; }
    return true; };
  const inShape = (S, x, y) => inShapeP(S, x + 0.5, y + 0.5);
  // Inside the ring and at least the wall's thickness in from its outline (sampled round a circle): the courtyard side.
  const ER = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * t, Math.sin(i * Math.PI / 8) * t]);
  const erodedP = (S, px, py) => inShapeP(S, px, py) && ER.every(([dx, dy]) => inShapeP(S, px + dx, py + dy));
  // Masks, worked out once: inside each ring, and its wall (inside, but not the wall's thickness in).
  const mk = S => { const a = new Uint8Array(W * H); for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) a[y * W + x] = inShape(S, x, y) ? 1 : 0; return a; };
  const mO = mk(SO), mI = rings === 2 ? mk(SI) : mO, at = (a, x, y) => x >= 0 && y >= 0 && x < W && y < H && a[y * W + x] === 1;
  const wl = (a, S) => { const b = new Uint8Array(W * H); for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { if (!at(a, x, y)) continue;
      let near = false; for (let dx = -t - 1; dx <= t + 1 && !near; dx++) for (let dy = -t - 1; dy <= t + 1; dy++) if (!at(a, x + dx, y + dy)) { near = true; break; }
      b[y * W + x] = near && !erodedP(S, x + 0.5, y + 0.5) ? 1 : 0; } return b; };
  const wO = wl(mO, SO), wI = rings === 2 ? wl(mI, SI) : wO;
  const isWall = (S, x, y) => at(S === SO ? wO : wI, x, y), inRing = (S, x, y) => at(S === SO ? mO : mI, x, y);
  const cells = new Map(), K = (x, y) => x + "," + y, rect = (x, y, w, h) => ({ x, y, w, h }), set = (x, y, tag) => cells.set(K(x, y), tag), take = (x, y, tag) => { if (!cells.has(K(x, y))) set(x, y, tag); };
  const fill = (R, tag) => { for (let x = R.x; x < R.x + R.w; x++) for (let y = R.y; y < R.y + R.h; y++) set(x, y, tag); };
  const free = (R, ok) => { for (let x = R.x; x < R.x + R.w; x++) for (let y = R.y; y < R.y + R.h; y++) { const c = cells.get(K(x, y)); if (c && !(ok && ok(c))) return false; } return true; };
  // Gates first: the entry gatehouse, the inner gate, the water gate, the postern.
  const GW = 7, rowY = outer.y1 - 1; let e0 = entryLeft ? outer.x0 : outer.x1 - 1; while (!inShape(SO, e0, rowY) && Math.abs(e0 - outer.x0) < 60) e0 += entryLeft ? 1 : -1;
  const gx = entryLeft ? e0 + 4 + genInt(r, 3, 6) : e0 - 4 - genInt(r, 3, 6) - GW + 1;
  const gIn = 3, gate = rect(gx, outer.y1 - t - gIn, GW, t + gIn + 1); fill(gate, "G");
  const front = { x: gate.x + 2, w: 3, y: gate.y + gate.h };
  const gates = []; let igate = null, wgate = null, postern = null;
  if (rings === 2) { const span = [inner.x0 + Math.max(6, SI.cut.SW + 4), inner.x1 - Math.max(6, SI.cut.SE + 4) - 3];
    let ix = gx + 2 + (entryLeft ? 1 : -1) * genInt(r, 10, 16); ix = Math.max(span[0], Math.min(span[1], ix)); igate = rect(ix, inner.y1 - t - 1, 3, t + 2); fill(igate, "I"); gates.push(igate); }
  if (rings === 2) { // the water gate through the narrow side's wall, lined up with the inner gate when that side is the front
    if (narrow === "S") { let wx = igate.x; if (Math.abs(wx - gate.x) < GW + 3) wx = entryLeft ? gate.x + GW + 4 : gate.x - 7; wgate = rect(wx, outer.y1 - t - 1, 3, t + 2); }
    else if (narrow === "N") wgate = rect(Math.round((outer.x0 + outer.x1) / 2) + genInt(r, -6, 6), outer.y0 - 1, 3, t + 2);
    else { const wy = Math.round((outer.y0 + outer.y1) / 2) + genInt(r, -4, 4); wgate = narrow === "W" ? rect(outer.x0 - 1, wy, t + 2, 3) : rect(outer.x1 - t - 1, wy, t + 2, 3); }
    if (wgate && free(wgate)) { fill(wgate, "Wg"); gates.push(wgate); } else wgate = null; }
  { const side = entryLeft ? "E" : "W"; if (!(wgate && narrow === side)) { const py = genInt(r, Math.round(outer.y0 + (outer.y1 - outer.y0) * 0.45), outer.y1 - 10);
      const P = side === "E" ? rect(outer.x1 - t - 1, py, t + 2, 3) : rect(outer.x0 - 1, py, t + 2, 3);
      if (free(P) && inShape(SO, side === "E" ? outer.x1 - 1 : outer.x0, py) && inShape(SO, side === "E" ? outer.x1 - 1 : outer.x0, py + 2)) { postern = P; fill(P, "P"); gates.push(P); } } }
  // Towers: the gatehouse's pair, the corners (on a cut corner, at its middle), the ends of each pushed-out stretch, then
  // every so often along each side. Round, square or mixed, by castle.
  const style = pick(["round", "round", "square", "mixed"]), towers = [];
  const tryTower = (cx, cy, ts, shp, role) => { const R = rect(cx - Math.floor(ts / 2), cy - Math.floor(ts / 2), ts, ts);
    if (R.x < 1 || R.y < 1 || R.x + R.w > W - 1 || R.y + R.h > H) return false;
    const near = rect(R.x - 1, R.y - 1, R.w + 2, R.h + 2); for (let x = near.x; x < near.x + near.w; x++) for (let y = near.y; y < near.y + near.h; y++) { const c = cells.get(K(x, y)), inR = x >= R.x && x < R.x + R.w && y >= R.y && y < R.y + R.h; if (c && (c[0] === "T" || (inR && (c === "G" || c === "I" || c === "Wg" || c === "P")))) return false; }
    const i = towers.length; towers.push({ R, cx, cy, ts, round: shp === "round", role }); fill(R, "T" + i); return true; };
  const shp = corner => style === "mixed" ? (corner ? "round" : "square") : style;
  tryTower(gate.x - 3, outer.y1 - 1, 5, "round", "gate"); tryTower(gate.x + GW + 2, outer.y1 - 1, 5, "round", "gate");
  if (igate) { tryTower(igate.x - 3, igate.y + 1, 5, shp(false), "inner gate"); tryTower(igate.x + 5, igate.y + 1, 5, shp(false), "inner gate"); }
  const ringTowers = (S, isOuter) => { const R = S.R, c = S.cut, ts = isOuter && big ? 7 : 5;
    // The corners: wherever the outline turns, found by walking in from each corner of the box along the diagonal.
    [["NW", R.x0, R.y0, 1, 1], ["NE", R.x1 - 1, R.y0, -1, 1], ["SW", R.x0, R.y1 - 1, 1, -1], ["SE", R.x1 - 1, R.y1 - 1, -1, -1]].forEach(([k, x, y, dx, dy]) => {
      let i = 0; while (i < 20 && !inShape(S, x + dx * i, y + dy * i)) i++; if (i >= 20) return; const h = Math.floor(c[k] / 2); tryTower(x + dx * (i + h + 1), y + dy * (i + h + 1), ts, shp(true), "corner"); });
    if (S.notch) { const n = S.notch, ix = n.c[1] === "W" ? R.x0 + n.w : R.x1 - 1 - n.w, iy = n.c[0] === "N" ? R.y0 + n.h : R.y1 - 1 - n.h, sx = n.c[1] === "W" ? 1 : -1, sy = n.c[0] === "N" ? 1 : -1;
      tryTower(ix + sx, iy + sy, ts, shp(true), "corner"); tryTower(ix + sx, n.c[0] === "N" ? R.y0 + 1 : R.y1 - 2, 5, shp(true), "corner"); tryTower(n.c[1] === "W" ? R.x0 + 1 : R.x1 - 2, iy + sy, 5, shp(true), "corner"); }
    S.bul.forEach(b => { if (b.s === "N") { tryTower(R.x0 + b.a + 1, R.y0 - b.d + 1, 5, shp(false), "bastion"); tryTower(R.x0 + b.b - 2, R.y0 - b.d + 1, 5, shp(false), "bastion"); }
      if (b.s === "W") { tryTower(R.x0 - b.d + 1, R.y0 + b.a + 1, 5, shp(false), "bastion"); tryTower(R.x0 - b.d + 1, R.y0 + b.b - 2, 5, shp(false), "bastion"); }
      if (b.s === "E") { tryTower(R.x1 + b.d - 2, R.y0 + b.a + 1, 5, shp(false), "bastion"); tryTower(R.x1 + b.d - 2, R.y0 + b.b - 2, 5, shp(false), "bastion"); } });
    // Along each side, every so often: on the outline wherever it runs (slants, notches and all).
    const step = isOuter ? genInt(r, 15, 21) : genInt(r, 13, 18), edgeY = (x, fromTop) => { if (fromTop) { for (let y = R.y0 - bulgeRoom; y < R.y1; y++) if (inShape(S, x, y)) return y; } else { for (let y = R.y1 - 1; y >= R.y0; y--) if (inShape(S, x, y)) return y; } return null; },
      edgeX = (y, fromLeft) => { if (fromLeft) { for (let x = R.x0 - bulgeRoom; x < R.x1; x++) if (inShape(S, x, y)) return x; } else { for (let x = R.x1 - 1 + bulgeRoom; x >= R.x0; x--) if (inShape(S, x, y)) return x; } return null; };
    for (let x = R.x0 + 8; x < R.x1 - 8; x += step) { const a = edgeY(x, true), b = edgeY(x, false); if (a != null) tryTower(x, a + 1, 5, shp(false), "wall"); if (b != null) tryTower(x, b - 1, 5, shp(false), "wall"); }
    for (let y = R.y0 + 8; y < R.y1 - 8; y += step) { const a = edgeX(y, true), b = edgeX(y, false); if (a != null) tryTower(a + 1, y, 5, shp(false), "wall"); if (b != null) tryTower(b - 1, y, 5, shp(false), "wall"); } };
  ringTowers(SO, true); if (rings === 2) ringTowers(SI, false);
  // The walls: the band round the inside of each ring's outline.
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { if (isWall(SO, x, y) || (rings === 2 && isWall(SI, x, y))) take(x, y, "B"); }
  const inInnerWard = (x, y) => inRing(SI, x, y) && !isWall(SI, x, y), inOuterWard = (x, y) => rings === 2 && inRing(SO, x, y) && !isWall(SO, x, y) && !inRing(SI, x, y);
  // The inner ward: the keep first (off-centre, towards the water, clear all round), then the ranges against the walls.
  const IR = { x: inner.x0 + t, y: inner.y0 + t, w: IW, h: IH }, KS = KS0 + (big ? genInt(r, 0, 1) : 0);
  const lean = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[narrow], sideX = r() < 0.5 ? -1 : 1;
  let keepR = null, best = -1e9;
  for (let x = IR.x + RD + 2; x <= IR.x + IR.w - RD - 2 - KS; x++) for (let y = IR.y + RD + 2; y <= IR.y + IR.h - RD - 2 - KS; y++) {
    const R = rect(x, y, KS, KS); if (!free(rect(x - 2, y - 2, KS + 4, KS + 4)) || !inInnerWard(x - 2, y - 2) || !inInnerWard(x + KS + 1, y - 2) || !inInnerWard(x - 2, y + KS + 1) || !inInnerWard(x + KS + 1, y + KS + 1)) continue;
    const cx = (x + KS / 2 - (IR.x + IR.w / 2)) / IR.w, cy = (y + KS / 2 - (IR.y + IR.h / 2)) / IR.h;
    const sc = (lean[0] ? cx * lean[0] : cy * lean[1]) * 3 + (lean[0] ? cy * sideX : cx * sideX) * 1.2 + r() * 0.6; if (sc > best) { best = sc; keepR = R; } }
  if (!keepR) keepR = rect(Math.round(IR.x + (IR.w - KS) / 2), Math.round(IR.y + (IR.h - KS) / 2), KS, KS);
  fill(keepR, "K");
  // The keep's shape, inside its square: plain, with round turrets at the corners, cut to eight sides, round (a shell keep),
  // with the chapel's apse bowed out of one side, or L, T or cross-shaped. Its walls are a square thick, drawn true.
  const kShape = pick(["turrets", "turrets", "square", "octagon", "round", "apse", "apse", "L", "T", "cross"]), kx0 = keepR.x, ky0 = keepR.y, kx1 = kx0 + KS, ky1 = ky0 + KS, kmid = (kx0 + kx1) / 2, kmy = (ky0 + ky1) / 2;
  const kSide = pick(["N", "E", "S", "W"]), kCut = pick(["NW", "NE", "SW", "SE"]), kq = Math.round(KS * 0.42), kArm = Math.round(KS * 0.26);
  const keepP = (px, py) => { if (px < kx0 || px > kx1 || py < ky0 || py > ky1) return false; const dx = px - kx0, dy = py - ky0, ex = kx1 - px, ey = ky1 - py;
    if (kShape === "octagon") { const c = KS * 0.3; return dx + dy >= c && ex + dy >= c && dx + ey >= c && ex + ey >= c; }
    if (kShape === "round") return Math.hypot(px - kmid, py - kmy) <= KS / 2;
    if (kShape === "apse") { const d = 3, inMain = kSide === "N" ? dy >= d : kSide === "S" ? ey >= d : kSide === "W" ? dx >= d : ex >= d; if (inMain) return true;
      const R = KS / 2 - 2, u = kSide === "N" || kSide === "S" ? px - kmid : py - kmy, v = d - (kSide === "N" ? dy : kSide === "S" ? ey : kSide === "W" ? dx : ex); return Math.abs(u) <= R && (u * u) / (R * R) + (v * v) / (d * d) <= 1; }
    if (kShape === "L") return !((kCut[1] === "W" ? dx < kq : ex < kq) && (kCut[0] === "N" ? dy < kq : ey < kq));
    if (kShape === "T") { const bar = kSide === "N" ? dy < kq : kSide === "S" ? ey < kq : kSide === "W" ? dx < kq : ex < kq, stem = kSide === "N" || kSide === "S" ? Math.abs(px - kmid) <= kArm : Math.abs(py - kmy) <= kArm; return bar || stem; }
    if (kShape === "cross") return Math.abs(px - kmid) <= kArm + 0.5 || Math.abs(py - kmy) <= kArm + 0.5;
    return true; };
  const KER = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]), keepInP = (px, py) => keepP(px, py) && KER.every(([dx, dy]) => keepP(px + dx, py + dy));
  const kIn = (x, y) => keepInP(x + 0.5, y + 0.5), kOn = (x, y) => keepP(x + 0.5, y + 0.5), kWall = (x, y) => kOn(x, y) && !kIn(x, y);
  for (let x = kx0; x < kx1; x++) for (let y = ky0; y < ky1; y++) if (!kOn(x, y)) cells.delete(K(x, y)); // outside the keep's shape: courtyard again
  const turrets = []; if (kShape === "turrets") [[kx0 - 1, ky0 - 1], [kx1 - 2, ky0 - 1], [kx0 - 1, ky1 - 2], [kx1 - 2, ky1 - 2]].forEach(([x, y], i) => { const R = rect(x, y, 3, 3); turrets.push(R); for (let a = R.x; a < R.x + 3; a++) for (let b = R.y; b < R.y + 3; b++) cells.set(K(a, b), "Kt"); });
  const inTurret = (x, y) => turrets.some(R => x >= R.x && y >= R.y && x < R.x + R.w && y < R.y + R.h);
  // Rooms laid out on the keep's square, then cut to its inside (a room the outline cuts across becomes two or three pieces
  // open to each other); the wall's squares are the keep's masonry.
  const kCarve = list => { const out = []; list.forEach((rm, ri) => { const keep = cellsOf(rm).filter(c => { const [x, y] = c.split(",").map(Number); return kIn(x, y) && !inTurret(x, y); });
      if (keep.length === rm.w * rm.h) { out.push(rm); return; } if (!keep.length) return; const parts = rects(keep).sort((a, b) => b.w * b.h - a.w * a.h), zone = rm.zone || "kp" + (kCarveN++);
      parts.forEach((R, i) => out.push(Object.assign({}, rm, R, { zone, hub: 1 }, i ? { nolabel: 1, fl: "-" } : {}))); }); return out; };
  let kCarveN = 0;
  const kWallRooms = (lvl) => rects(cellsOf(keepR).filter(c => { const [x, y] = c.split(",").map(Number); return kWall(x, y) && !inTurret(x, y) && !(lvl === 0 && kDoor && x === kDoor.x && y === kDoor.y); })).map(R => Object.assign({ n: "Keep wall", k: "masonry", solid: 1, band: 1, fl: "-", keep: 1 }, R));
  // The way in: a doorway through the keep's wall, on the side towards the gate when it can be.
  let kDoor = null; { const cand = []; for (let x = kx0; x < kx1; x++) for (let y = ky0; y < ky1; y++) { if (!kWall(x, y) || inTurret(x, y)) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (!kOn(x + dx, y + dy) && kIn(x - dx, y - dy) && kIn(x - dx + dy, y - dy + dx) && kIn(x - dx - dy, y - dy - dx)) cand.push({ x, y, sc: dy * 3 + (igate ? -Math.abs(x - igate.x) * 0.05 : 0) + r() * 0.5 }); }
    cand.sort((a, b) => b.sc - a.sc); if (cand.length) kDoor = cand[0]; }
  // Ranges: whose side is whose. The palace on the water side once established (between keep and water); the garrison
  // opposite; the arsenal and the chapel's range on the others.
  const opp = { N: "S", S: "N", E: "W", W: "E" }, sidesLeft = ["N", "E", "S", "W"].filter(s => s !== narrow && s !== opp[narrow]);
  const roles = {}; roles[opp[narrow]] = "garrison"; roles[narrow] = est ? "palace" : "service"; const rest = shuffle(sidesLeft); roles[rest[0]] = "chapel"; roles[rest[1]] = "arsenal";
  const ranges = {}, clearOf = R => { const g = rect(keepR.x - 2, keepR.y - 2, KS + 4, KS + 4); return !(R.x < g.x + g.w && g.x < R.x + R.w && R.y < g.y + g.h && g.y < R.y + R.h); };
  ["N", "E", "S", "W"].forEach(s => { const hz = s === "N" || s === "S", len = hz ? IR.w : IR.h;
    // Each place along the side where a whole range's depth is clear (between the towers, away from the keep and the inner gate).
    const colAt = p => hz ? rect(IR.x + p, s === "N" ? IR.y : IR.y + IR.h - RD, 1, RD) : rect(s === "W" ? IR.x : IR.x + IR.w - RD, IR.y + p, RD, 1);
    const okCol = p => { const R = colAt(p); for (let x = R.x; x < R.x + R.w; x++) for (let y = R.y; y < R.y + R.h; y++) if (cells.has(K(x, y)) || !inInnerWard(x, y)) return false;
      if (!clearOf(R)) return false; if (igate && s === "S" && IR.x + p >= igate.x - 3 && IR.x + p < igate.x + igate.w + 3) return false; return true; };
    const runs = []; let st = -1; for (let p = 0; p <= len; p++) { if (p < len && okCol(p)) { if (st < 0) st = p; } else if (st >= 0) { if (p - st >= 9) runs.push([st, p]); st = -1; } }
    if (!runs.length) return; const [a0, a1] = runs.sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0], run = a1 - a0;
    const L = Math.max(9, Math.min(run, genInt(r, Math.floor(run * (roles[s] === "garrison" || roles[s] === "palace" ? 0.7 : 0.5)), run))), a = a0 + genInt(r, 0, run - L);
    const R = hz ? rect(IR.x + a, s === "N" ? IR.y : IR.y + IR.h - RD, L, RD) : rect(s === "W" ? IR.x : IR.x + IR.w - RD, IR.y + a, RD, L); ranges[s] = R; fill(R, "R" + s); });
  // The outer ward: homes along the outer wall (not on the water lane), the mint in the wide strip.
  const homes = []; let mint = null;
  if (rings === 2) {
    { const s = wide, hz = s === "N" || s === "S", D = 5, L = genInt(r, 10, 14), lane = hz ? outer.x1 - outer.x0 : outer.y1 - outer.y0, a = genInt(r, Math.floor(lane * 0.3), Math.floor(lane * 0.6) - L);
      const R = hz ? rect(outer.x0 + a, s === "N" ? outer.y0 + t : outer.y1 - t - D, L, D) : rect(s === "W" ? outer.x0 + t : outer.x1 - t - D, outer.y0 + a, D, L);
      let ok = true; for (let x = R.x; x < R.x + R.w && ok; x++) for (let y = R.y; y < R.y + R.h; y++) if (cells.has(K(x, y)) || !inOuterWard(x, y)) { ok = false; break; }
      if (ok) { mint = R; fill(R, "M"); } }
    const names = ["Pub", "Home", "Home", "Store", "Home", "Home", "Stable", "Home", "Store", "Home", "Smithy", "Home", "Home", "Store"]; let ni = 0;
    ["N", "E", "S", "W"].filter(s => s !== narrow).forEach(s => { const hz = s === "N" || s === "S", D = 3;
      const lineAt = p => hz ? Array.from({ length: D }, (_, d) => [p, s === "N" ? outer.y0 + t + d : outer.y1 - t - 1 - d]) : Array.from({ length: D }, (_, d) => [s === "W" ? outer.x0 + t + d : outer.x1 - t - 1 - d, p]);
      const okAt = p => lineAt(p).every(([x, y]) => !cells.has(K(x, y)) && inOuterWard(x, y)) && (() => { const [x, y] = lineAt(p)[D - 1], nx = hz ? x : x + (s === "W" ? 1 : -1), ny = hz ? y + (s === "N" ? 1 : -1) : y; return inOuterWard(nx, ny) && !cells.has(K(nx, ny)); })();
      const lo = hz ? outer.x0 : outer.y0, hi = hz ? outer.x1 : outer.y1; let run = [];
      const flush = () => { let i = 0; while (run.length - i >= 3) { const w = run.length - i >= 7 ? genInt(r, 3, 4) : run.length - i; const ps = run.slice(i, i + w), p0 = ps[0];
          const R = hz ? rect(p0, s === "N" ? outer.y0 + t : outer.y1 - t - D, w, D) : rect(s === "W" ? outer.x0 + t : outer.x1 - t - D, p0, D, w);
          const nm = names[ni++ % names.length]; homes.push(Object.assign({ n: nm, k: { Home: "living", Store: "store", Pub: "tavern", Stable: "stall", Smithy: "forge" }[nm], home: 1 }, R)); fill(R, "H" + (homes.length - 1)); i += w; } run = []; };
      for (let p = lo; p < hi; p++) { if (okAt(p)) run.push(p); else flush(); } flush(); });
  }
  // A great castle's wards are not empty: freestanding buildings in the open ground, each with a lane all round it and kept
  // clear of the gates, the keep and each other (bigger castles, more of them; the inner ward's grander, the outer's busier).
  const blocks = [];
  const placeBlocks = (inWard, list, n, D, Lr, clr) => { let tries = 0; const xs = [], free2 = R => { for (let x = R.x - clr; x < R.x + R.w + clr; x++) for (let y = R.y - clr; y < R.y + R.h + clr; y++) if (cells.has(K(x, y)) || !inWard(x, y)) return false; return true; };
    const gatesNear = R => [gate, igate, wgate, postern].some(g => g && R.x < g.x + g.w + 5 && g.x - 5 < R.x + R.w && R.y < g.y + g.h + 5 && g.y - 5 < R.y + R.h);
    let i = 0; while (blocks.length < 200 && i < n && tries++ < n * 400) { const it = list[i % list.length], hz = r() < 0.5, L = genInt(r, Lr[0], Lr[1]), d = genInt(r, D[0], D[1]), w = hz ? L : d, h = hz ? d : L;
      const R = rect(genInt(r, 0, W - w), genInt(r, 0, H - h), w, h); if (!free2(R) || gatesNear(R)) continue;
      blocks.push(Object.assign({ list: it, hz }, R)); fill(R, "X" + (blocks.length - 1)); i++; } };
  const INNER_BLOCKS = [[["Great hall", "hall", 2.2], ["Great kitchen", "kitchen", 1.2], ["Buttery", "store", 0.6]], [["Barracks", "bed", 2], ["Guardroom", "office", 0.8]], [["Stables", "stall", 2], ["Harness room", "store", 0.6]],
      [["Lodgings", "bed", 1], ["Lodgings", "bed", 1], ["Hall", "living", 1]], [["Wardrobe", "store", 1.2], ["Clerk's office", "office", 0.8]], [["Mews", "stall", 1.2], ["Falconer's room", "living", 0.8]], [["Granary", "store", 1.4], ["Brewhouse", "bake", 1]], [["Treasury", "vault", 1, 1], ["Counting house", "office", 1]]],
    OUTER_BLOCKS = [[["Menagerie", "stall", 2], ["Keeper's lodge", "living", 0.7]], [["Stables", "stall", 2], ["Forge", "forge", 0.8]], [["Barracks", "bed", 2], ["Mess", "hall", 1]], [["Storehouse", "store", 1.5], ["Cooperage", "work", 0.8]],
      [["Workshops", "work", 1.5], ["Armourer", "forge", 1]], [["Inn", "tavern", 1.4], ["Rooms", "bed", 1]], [["Bakehouse", "bake", 1], ["Brewhouse", "bake", 1]], [["Chapel", "temple", 1.4], ["Priest's house", "living", 0.8]]];
  if (Z >= 1) placeBlocks((x, y) => inInnerWard(x, y), shuffle(INNER_BLOCKS), [0, 1, 4, 7][Z], [6, 8], [10, 16], 3);
  if (Z >= 2) placeBlocks((x, y) => inOuterWard(x, y), shuffle(OUTER_BLOCKS), [0, 0, 3, 7][Z], [5, 7], [9, 15], 2);
  // The courtyards: what's left inside each ward, reached from its gate; anything shut in becomes masonry.
  const flood = (x0, y0, okFn) => { const seen = new Set(); if (cells.has(K(x0, y0)) || !okFn(x0, y0)) return seen; const q = [[x0, y0]]; seen.add(K(x0, y0));
    while (q.length) { const [x, y] = q.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy, k = K(nx, ny); if (!seen.has(k) && !cells.has(k) && okFn(nx, ny)) { seen.add(k); q.push([nx, ny]); } }); } return seen; };
  const innerStart = igate ? [igate.x + 1, igate.y - 1] : [gate.x + 3, gate.y - 1], innerCourt = flood(innerStart[0], innerStart[1], inInnerWard);
  innerCourt.forEach(k => cells.set(k, "C"));
  let outerCourt = new Set(); if (rings === 2) { outerCourt = flood(gate.x + 3, gate.y - 1, inOuterWard); outerCourt.forEach(k => cells.set(k, "O")); }
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!cells.has(K(x, y)) && (inInnerWard(x, y) || inOuterWard(x, y))) set(x, y, "B");
  // Anything shut in (a tower whose only sides are the wall and the outside, a range behind a pocket of masonry) gets a
  // passage cut through the masonry to the nearest courtyard, or to something that opens onto one.
  { const grp = tg => tg && tg !== "B" && tg !== "C" && tg !== "O" ? (tg.startsWith("Pa") ? tg : tg) : null, N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const byGrp = new Map(); cells.forEach((tg, k) => { const g = grp(tg); if (!g) return; if (!byGrp.has(g)) byGrp.set(g, []); byGrp.get(g).push(k); });
    const reached = new Set(), touches = (g, okTag) => byGrp.get(g).some(k => { const [x, y] = k.split(",").map(Number); return N4.some(([dx, dy]) => okTag(cells.get(K(x + dx, y + dy)))); });
    const close = () => { let more = true; while (more) { more = false; for (const g of byGrp.keys()) if (!reached.has(g) && touches(g, tg => tg === "C" || tg === "O" || (tg && reached.has(grp(tg))))) { reached.add(g); more = true; } } };
    close(); let np = 0;
    for (const g of [...byGrp.keys()].sort()) { if (reached.has(g)) continue;
      const prev = new Map(), q = []; byGrp.get(g).forEach(k => { prev.set(k, null); q.push(k); }); let hit = null;
      while (q.length && !hit) { const k = q.shift(), [x, y] = k.split(",").map(Number); for (const [dx, dy] of N4) { const nk = K(x + dx, y + dy); if (prev.has(nk)) continue; const tg = cells.get(nk);
          if (tg === "C" || tg === "O" || (tg && reached.has(grp(tg)))) { hit = k; break; } if (tg !== "B") continue; prev.set(nk, k); q.push(nk); } }
      if (!hit) continue; const tag = "Pa" + np++; for (let k = hit; k && cells.get(k) === "B"; k = prev.get(k)) cells.set(k, tag);
      byGrp.set(tag, [...cells].filter(([, tg]) => tg === tag).map(([k]) => k)); close(); } }
  // Rectangles out of a set of squares (as genCastleTry).
  const rects = tagged => { const left = new Set(tagged), out = [], order = [...left].map(k => k.split(",").map(Number)).sort((a, b2) => a[1] - b2[1] || a[0] - b2[0]); let oi = 0;
    while (left.size) { while (!left.has(K(order[oi][0], order[oi][1]))) oi++; const [sx, sy] = order[oi]; let w = 1, h = 1;
      while (left.has(K(sx + w, sy))) w++; outer2: while (true) { for (let x = sx; x < sx + w; x++) if (!left.has(K(x, sy + h))) break outer2; h++; }
      for (let x = sx; x < sx + w; x++) for (let y = sy; y < sy + h; y++) left.delete(K(x, y)); out.push(rect(sx, sy, w, h)); } return out; };
  const tagCells = tag => [...cells].filter(([, tg]) => tg === tag).map(([k]) => k);
  // Room lists.
  const off = (n, k, e) => genR(n, k, Object.assign({ priv: 1 }, e || {}));
  const LISTS = { garrison: est ? [genR("Mess hall", "hall", { w: 1.6 }), genR("Guardroom", "office"), off("Jewel house", "vault", { w: 1.2 }), genR("Barracks", "bed", { w: 1.4 })] : [genR("Barracks", "bed", { w: 1.6 }), genR("Guardroom", "office"), genR("Armoury", "store")],
    palace: [genR("Great hall", "hall", { w: 2.4 }), off("Royal chambers", "bed", { w: 1.2 }), genR("Throne room", "meet", { w: 1.2 }), genR("Great kitchen", "kitchen", { w: 1.3 })],
    service: [genR("Kitchen", "kitchen", { w: 1.4 }), genR("Bakehouse", "bake"), genR("Stores", "store")],
    arsenal: [genR("Workshops", "work", { w: 1.3 }), genR("Weapon store", "store", { w: 1.2 }), off("Powder store", "store", { w: 0.8 })],
    chapel: [genR("Chapel", "temple", { w: 1.6 }), genR("Governor's house", "living", { w: 1.2 }), genR("Officers' quarters", "bed")] };
  const split = (R, list, along) => { const len = along ? R.w : R.h, n = Math.min(list.length, Math.max(1, Math.floor(len / 3))); list = list.slice(0, n); const tot = list.reduce((a, x) => a + (x.w || 1), 0); let pos = 0;
    return list.map((rm, i) => { const left = n - i - 1; let sz = i === n - 1 ? len - pos : Math.round(len * (rm.w || 1) / tot); sz = Math.max(3, Math.min(len - pos - left * 3, sz)); const o2 = Object.assign({}, rm, along ? { x: R.x + pos, y: R.y, w: sz, h: R.h } : { x: R.x, y: R.y + pos, w: R.w, h: sz }); pos += sz; return o2; }); };
  // Tower names (the inner ring's first, as the dossier lists them).
  const tNames = typeof cgTowerNames === "function" ? cgTowerNames(genRng(seed * 31 + 7), towers.length + 2) : towers.map((_, i) => "Tower " + (i + 1));
  const gNames = cgDraw(genRng(seed * 13 + 5), CG_GATE, 2); towers.forEach((tw, i) => { tw.nm = tw.role === "gate" ? gNames[i] || "Gate Tower" : tNames[i]; });
  // The ground floor.
  const levels = [], stairs = [], cellsOf = q => { const out = []; for (let x = q.x; x < q.x + q.w; x++) for (let y = q.y; y < q.y + q.h; y++) out.push(K(x, y)); return out; };
  const busyAt = lo => new Set(stairs.filter(q => Math.abs(q.lo - lo) <= 1).flatMap(cellsOf));
  const g0 = [];
  Object.entries(ranges).forEach(([s, R]) => { const rs = split(R, LISTS[roles[s]].map(x => Object.assign({}, x)), s === "N" || s === "S"); rs.forEach(rm => { rm.range = s; }); g0.push(...rs); });
  // The keep: the cross wall splits each floor into a big room and a smaller one.
  const kSplit = (list) => { const bigW = Math.round(KS * 0.58); return [Object.assign({}, list[0], rect(keepR.x, keepR.y, bigW, KS))].concat(split(rect(keepR.x + bigW, keepR.y, KS - bigW, KS), list.slice(1).map(x => Object.assign({}, x)), false)); };
  const keepG = kSplit(est ? [genR("Guard hall", "hall"), genR("Constable's lodging", "office"), genR("Stores", "store")] : [genR("Great hall", "hall"), genR("Chamber", "living"), genR("Chapel", "temple")]);
  const keepGc = kCarve(keepG); keepGc.forEach(rm => { rm.keep = 1; }); g0.push(...keepGc, ...kWallRooms(0));
  if (kDoor) g0.push({ n: "Keep door", k: "passage", fl: "-", keep: 1, nolabel: 1, x: kDoor.x, y: kDoor.y, w: 1, h: 1 });
  turrets.forEach((R, i) => g0.push(Object.assign({ n: "Turret", k: "tower", round: 1, keep: 1, fl: "-", nolabel: i > 0 }, R)));
  towers.forEach((tw, i) => g0.push(Object.assign({ n: tw.nm, k: "tower", tower: i, fl: "castle:Tower" }, tw.round ? { round: 1 } : {}, tw.R)));
  g0.push(Object.assign({ n: "Porter's lodge", k: "office" }, rect(gate.x, gate.y, 2, gate.h)), Object.assign({ n: "Gate passage", k: "passage", gate: 1, entry: 1, pass: 1 }, rect(gate.x + 2, gate.y, 3, gate.h)), Object.assign({ n: "Gatehouse guardroom", k: "office", fl: "keep:Guardroom" }, rect(gate.x + 5, gate.y, 2, gate.h)));
  if (igate) g0.push(Object.assign({ n: "Inner gate", k: "passage", gate: 1, pass: 1, gp: 1 }, igate));
  if (wgate) g0.push(Object.assign({ n: "Water gate", k: "passage", gate: 1, pass: 1, gp: 1 }, wgate));
  if (postern) g0.push(Object.assign({ n: "Postern", k: "passage", gate: 1, pass: 1, gp: 1 }, postern));
  homes.forEach(h => g0.push(Object.assign({}, h)));
  blocks.forEach(bk => g0.push(...split(bk, bk.list.map(([n, k, w, pv]) => genR(n, k, Object.assign({ w }, pv ? { priv: 1 } : {}))), bk.hz)));
  if (mint) { const hz = mint.w >= mint.h; g0.push(...split(mint, [genR("Coining hall", "work", { w: 1.3 }), genR("Melting house", "forge"), off("Strong room", "vault", { w: 0.8 })], hz)); }
  const courtRooms = (tag, name, zone) => { const cr = rects(tagCells(tag)), bi = cr.reduce((mx, R, i) => R.w * R.h > cr[mx].w * cr[mx].h ? i : mx, 0);
    cr.forEach((R, i) => g0.push(Object.assign({ n: name, k: "court", outdoor: 1, zone, hub: 1, fl: i === bi ? "castle:Courtyard" : "-", nolabel: i !== bi }, R))); };
  courtRooms("C", rings === 2 ? "Inner ward" : "Courtyard", "court"); if (rings === 2) courtRooms("O", "Outer ward", "court");
  [...new Set([...cells.values()].filter(tg => tg.startsWith("Pa")))].forEach(tag => rects(tagCells(tag)).forEach((R, i) => g0.push(Object.assign({ n: "Wall passage", k: "passage", fl: "-", zone: tag, hub: 1, nolabel: i > 0 }, R))));
  { const bc = tagCells("B"), isB = c => { const [x, y] = c.split(",").map(Number); return isWall(SO, x, y) || (rings === 2 && isWall(SI, x, y)); };
    g0.push(...rects(bc.filter(isB)).map(R => Object.assign({ n: "Wall", k: "masonry", solid: 1, band: 1, fl: "-" }, R)), ...rects(bc.filter(c => !isB(c))).map(R => Object.assign({ n: "Masonry", k: "masonry", solid: 1, fl: "-" }, R))); }
  levels.push({ level: 0, rooms: g0, name: "Ground floor" });
  // Upstairs: the keep's floors, the towers, the gatehouse, the prison room over the inner gate, the wall-walks.
  const kUp = [est ? [genR("Great hall", "hall"), genR("Great chamber", "living"), genR("Chapel", "temple")] : [genR("Great chamber", "living"), off("Lord's bedchamber", "bed"), off("Lady's bower", "bed"), genR("Chapel", "temple")],
    est ? [genR("Armoury hall", "store"), genR("Records room", "office"), genR("Chapel gallery", "temple")] : [off("Study", "office"), genR("Library", "library"), genR("Guest chamber", "bed")]];
  let kBelow = keepGc;
  for (let k = 1; k < Math.max(nf, tf + 1); k++) { const lv = [];
    if (k < nf && kBelow) { let st = null; const cand = kBelow.filter(x => x.circ).concat(kBelow.filter(x => !x.circ && !x.priv));
      for (const rm of cand) { for (const lx of [rm.w >= rm.h, rm.w < rm.h]) { st = genStairSpot(r, rm, { longX: lx, within: rect(keepR.x + 1, keepR.y + 1, KS - 2, KS - 2), avoid: busyAt(k - 1) }); if (st) break; } if (st) break; }
      if (st) { st.lo = k - 1; stairs.push(st); kBelow = kCarve(genUpper(r, keepR, st, kUp[k - 1].map(x => Object.assign({}, x)), 2, 2, "Gallery")); kBelow.forEach(x => { x.keep = 1; }); lv.push(...kBelow, ...kWallRooms(k));
        turrets.forEach(R => lv.push(Object.assign({ n: "Turret", k: "tower", round: 1, keep: 1, fl: "-", nolabel: 1 }, R))); } else kBelow = null; }
    if (k <= tf) towers.forEach((tw, i) => { const c = rect(tw.cx - 1, tw.cy - 2, 3, 5), st = genStairSpot(r, c, { longX: false, within: c, avoid: busyAt(k - 1) }); if (!st) return; st.lo = k - 1; st.spiral = 1; stairs.push(st);
      lv.push(Object.assign({ n: k === tf ? tw.nm + " (top)" : tw.nm, k: "tower", tower: i, fl: k === tf ? "castle:Ward chamber" : "castle:Tower room" }, tw.round ? { round: 1 } : {}, tw.R)); });
    if (k === 1) { const st = genStairSpot(r, rect(gate.x, gate.y, 2, gate.h), { longX: false, within: gate, avoid: busyAt(0) });
      if (st) { st.lo = 0; stairs.push(st); lv.push(Object.assign({ n: "Winch room", k: "office", fl: "castle:Winch room" }, rect(gate.x + 2, gate.y, 3, gate.h)), Object.assign({ n: "Constable's chamber", k: "bed", fl: "castle:Constable's chamber" }, rect(gate.x, gate.y, 2, gate.h)), Object.assign({ n: "Gatehouse store", k: "store", fl: "castle:Gatehouse store" }, rect(gate.x + 5, gate.y, 2, gate.h))); }
      if (igate) lv.push(Object.assign({ n: "Prison over the gate", k: "cell", fl: "-" }, igate));
      [wgate, postern].forEach(P => { if (P) lv.push(Object.assign({ n: "Wall-walk", k: "walk", walk: 1, outdoor: 1, fl: "-", zone: "walk", hub: 1, nolabel: 1 }, P)); });
      const used = new Set(lv.flatMap(cellsOf)); rects(tagCells("B").concat([...cells].filter(([, tg]) => tg.startsWith("Pa")).map(([k]) => k)).filter(c => !used.has(c) && (() => { const [x, y] = c.split(",").map(Number); return isWall(SO, x, y) || (rings === 2 && isWall(SI, x, y)); })()))
        .forEach((R, i) => lv.push(Object.assign({ n: "Wall-walk", k: "walk", walk: 1, outdoor: 1, fl: "-", zone: "walk", hub: 1, nolabel: i % 6 !== 0 }, R))); }
    if (lv.length) levels.push({ level: k, rooms: lv, name: ["", "First floor", "Second floor", "Third floor"][k] }); }
  // Below the keep: the well, the stores, the dungeon and Little Ease.
  let down = null;
  if (o.cellar !== "no") { for (const rm of keepGc.filter(q => !q.nolabel).slice().reverse()) { for (const lx of [rm.w >= rm.h, rm.w < rm.h]) { down = genStairSpot(r, rm, { longX: lx, within: rect(keepR.x + 1, keepR.y + 1, KS - 2, KS - 2), avoid: busyAt(-1) }); if (down) break; } if (down) break; }
    if (down) { down.lo = -1; down.placedUpper = 1; stairs.push(down);
      levels.unshift({ level: -1, rooms: kCarve(genUpper(r, keepR, down, [genR("Well chamber", "cellar", { w: 1 }), genR("Stores", "cellar", { w: 1.4 }), genR("Dungeon", "cell", { w: 1.2 }), off("Little Ease", "cell", { w: 0.35 })], 2, 1, "Cellar stairs")).concat(kWallRooms(-1)), name: "Keep basement" }); } }
  levels.sort((a, b2) => a.level - b2.level);
  // Outline and roofs: the ranges, homes, the keep, the gatehouses and the square towers are roofed (round towers get cones).
  const body = new Set(); levels.forEach(Lv => { if (Lv.level < 0) return; Lv.rooms.forEach(rm => { if (rm.solid || rm.outdoor || rm.round) return; cellsOf(rm).forEach(c => body.add(c)); }); });
  const main = rect(outer.x0, outer.y0, outer.x1 - outer.x0, outer.y1 - outer.y0);
  const F = { shape: "castle", shapeName: rings === 2 ? (big ? "Great castle, two rings" : "Castle, two rings") : "Castle, one ring", W, H, bodyH: H, main, wings: [main], porch: null, body };
  const setLevelStairs = () => levels.forEach(Lv => { Lv.stairs = stairs.filter(q => q.lo === Lv.level || q.lo + 1 === Lv.level).map(q => { const onPlaced = q.placedUpper ? Lv.level === q.lo + 1 : Lv.level === q.lo; return Object.assign({}, q, { dir: Lv.level === q.lo ? "up" : "down", toward: onPlaced ? q.toward : (q.toward === "a" ? "b" : "a") }); }); });
  setLevelStairs(); const stairsClear = () => levels.every(Lv => (Lv.stairs || []).every(q => genStairEntry(Lv, q).ok));
  stairs.forEach(q => { if (stairsClear()) return; const was = q.toward; q.toward = was === "a" ? "b" : "a"; setLevelStairs();
    if (!levels.every(Lv => (Lv.stairs || []).filter(z => z.x === q.x && z.y === q.y && z.lo === q.lo).every(z => genStairEntry(Lv, z).ok))) { q.toward = was; setLevelStairs(); } });
  levels.forEach(Lv => genOpenings(r, Lv, F, Lv.stairs, Lv.level === 0 ? front : null));
  // The gate passages open their whole width at both ends.
  const G = levels.find(Lv => Lv.level === 0); G.gates = new Set();
  const openEnds = rm => { const hz = rm.w <= rm.h; // a passage running north-south opens on its top and bottom edges
    if (hz) for (let i = 0; i < rm.w; i++) [[rm.y, rm.y - 1], [rm.y + rm.h, rm.y + rm.h]].forEach(([ey, oy]) => { const k = `h,${rm.x + i},${ey}`; if (oy < 0 || oy >= H || G.own(rm.x + i, oy) < 0 || !G.rooms[G.own(rm.x + i, oy)].solid) { G.doors.add(k); G.gates.add(k); } });
    else for (let i = 0; i < rm.h; i++) [[rm.x, rm.x - 1], [rm.x + rm.w, rm.x + rm.w]].forEach(([ex, ox]) => { const k = `v,${ex},${rm.y + i}`; if (ox < 0 || ox >= W || G.own(ox, rm.y + i) < 0 || !G.rooms[G.own(ox, rm.y + i)].solid) { G.doors.add(k); G.gates.add(k); } }); };
  G.rooms.forEach(rm => { if (rm.gp) openEnds(rm); });
  G.rooms.forEach(rm => { if (!rm.gate || rm.gp) return; [...G.doors].forEach(k => { const [d, x, y] = k.split(",").map((v, i) => i ? Number(v) : v); if (d === "h" && x >= rm.x && x < rm.x + rm.w && (y === rm.y || y === rm.y + rm.h)) G.gates.add(k); }); });
  const gp = G.rooms.find(x => x.gate && x.entry); for (let i = 0; i < gp.w; i++) { const k = `h,${gp.x + i},${gp.y}`; const ow = G.own(gp.x + i, gp.y - 1); if (ow >= 0 && !G.rooms[ow].solid) { G.doors.add(k); G.gates.add(k); } }
  const floors = levels.filter(Lv => Lv.level >= 0).length;
  const privOk = levels.every(Lv => Lv.rooms.every((rm, i) => !rm.priv || [...Lv.doors].filter(k => gedKeyCellsG(k).some(([x, y]) => Lv.own(x, y) === i)).length <= 1));
  const ok = privOk && levels.every(Lv => genReachable(Lv, F, Lv.level === 0 ? front : null)) && (o.cellar === "no" || !!down) && towers.length >= 4;
  // What the dossier needs: the castle's character, its towers' names and uses.
  const uses = { gate: "the gatehouse", "inner gate": "flanks the inner gate (prison above it)", corner: "a corner strongpoint", bastion: "the end of a pushed-out stretch of wall", wall: "a wall tower" };
  const dossier = { kind: rings === 2 ? (wgate ? "royal" : "trench") : "hill", age: est ? "established" : "young", rings, narrow, wide, est,
    towers: towers.filter(tw => tw.role !== "gate").slice(0, 10).map(tw => ({ name: tw.nm, use: uses[tw.role] || "a tower" })),
    notes: [`${rings === 2 ? "Two rings of walls" : "One ring of walls"}${SO.notch ? ", L-shaped (one corner stepped in)" : ""}${SO.slant.length ? ", " + SO.slant.length + " side" + (SO.slant.length > 1 ? "s" : "") + " on the slant" : ""}${Object.values(SO.cut).some(Boolean) ? ", corners cut back" : ""}${SO.bul.length ? ", " + SO.bul.length + " stretch" + (SO.bul.length > 1 ? "es" : "") + " of wall pushed out" : ""}; ${style === "mixed" ? "round towers at the corners, square ones along the walls" : style + " towers"}.`,
      `In at the ${entryLeft ? "south-west" : "south-east"} corner through the gatehouse${rings === 2 ? ", along the outer ward to the inner gate" : ""}; out by ${wgate ? "the water gate on the " + ({ N: "north", S: "south", E: "east", W: "west" })[narrow] + " side" : postern ? "the postern" : "the same gate"}.`,
      rings === 2 ? `The outer ward is a narrow lane on the ${({ N: "north", S: "south", E: "east", W: "west" })[narrow]} (the water side) and widest on the ${({ N: "north", S: "south", E: "east", W: "west" })[wide]}${mint ? ", where the mint stands" : ""}; ${homes.length} homes, stores, stables and the pub are built into the outer wall.` : "Everything stands round one courtyard."] };
  return { type: T.id, W, H, F, floors, cellar: !!down, stairs, levels, rare: [], doorTier: "grand", ok, attempt, plan: 1, castle: 1, fortress: dossier,
    walls: typeof genTrueWalls === "function" ? genTrueWalls({ W, H, band: (x, y) => isWall(SO, x, y) || (rings === 2 && isWall(SI, x, y)),
      rings: [SO].concat(rings === 2 ? [SI] : []).map(S => { const M = S === SO ? mO : mI, Wm = S === SO ? wO : wI; return { inP: (px, py) => inShapeP(S, px, py), inner: (px, py) => erodedP(S, px, py), cellIn: (x, y) => at(M, x, y), cellInner: (x, y) => at(M, x, y) && !at(Wm, x, y), levels: [0, 1], walk: 1 }; })
        .concat([{ inP: keepP, inner: keepInP, cellIn: kOn, cellInner: kIn, levels: Array.from({ length: nf }, (_, i) => i), keep: 1 }]) }) : null,
    _dgArea: i => i === 0 ? (x, y) => at(mI, x, y) : i === 1 ? (x, y) => at(mO, x, y) : (x, y) => x >= 2 && y >= 2 && x < W - 2 && y < H - 2,
    towers: towers.filter(tw => tw.round).map(tw => ({ cx: tw.R.x + tw.ts / 2, cy: tw.R.y + tw.ts / 2, r: tw.ts / 2 - 0.15, R: tw.R })).concat(turrets.map(R => ({ cx: R.x + 1.5, cy: R.y + 1.5, r: 1.35, R, turret: 1 }))), keepShape: kShape };
}
// The dossier under a castle's plans (GM only, like the generator).
function genFortressDossierHtml(o, B) { if (!B || !B.fortress || typeof cgDossier !== "function") return "";
  const f = B.fortress, r = genRng((Number(o.seed) || 1) * 7919 + 3), info = { kind: f.kind, age: f.age, name: o.name || "The castle", ruler: cgPick(r, CG_RULERS), towers: f.towers, notes: f.notes.slice() };
  cgDossier(r, Object.assign({ menagerie: "auto", regalia: "auto", dragon: "auto" }, o), info); return `<details class="cgdoss"><summary><h2 class="sect">Dossier <span class="muted small">GM only · tap to open</span></h2></summary>${cgDossierHtml(info)}</details>`; }
