// ===== The deep: a castle's dungeon maze =====
// Under every castle (the Keep, the Castle, Castle grounds): the top level below ground stays as built, cut-stone vaults
// (the undercroft, the keep's basement); below it a maze of tight passages and small chambers, level under level, each wider
// than the one above, spreading out under the whole castle (Diablo's catacombs). Each level's way down is as far as the
// maze allows from where you came in, so you cross the whole of it to go deeper; the bottom holds a great chamber.
// The maze is made of the same pieces as every building: passages are rooms one square wide, all of one level's passages
// one open zone (no walls between them, a wall wherever they meet a chamber, which gets a door), the rock is no room at all.
// How many levels below ground in all (the vaults included), by size.
const GEN_DEEP = { small: 2, medium: 3, large: 4, huge: 5 };
// The chambers: what a level's rooms are, by how deep (0 the first maze level). [name, kind, how common]
const GEN_DEEP_ROOMS = [
  [["Ossuary", "vault", 3], ["Burial niches", "vault", 4], ["Catacomb", "vault", 3], ["Shrine", "temple", 2], ["Guard post", "office", 2], ["Cells", "cell", 3], ["Store", "cellar", 2], ["Cistern", "cellar", 1], ["Torture chamber", "cell", 1]],
  [["Catacomb", "vault", 4], ["Bone pit", "pit", 2], ["Flooded hall", "cellar", 2], ["Collapsed passage", "pit", 2], ["Altar room", "temple", 2], ["Ossuary", "vault", 3], ["Old cells", "cell", 2], ["Lair", "pit", 2]],
  [["Lair", "pit", 4], ["Bone pit", "pit", 3], ["Forgotten shrine", "temple", 2], ["Drowned crypt", "vault", 2], ["Collapsed passage", "pit", 2], ["Nest", "pit", 2], ["Sealed tomb", "vault", 2]]];
const GEN_DEEP_BOTTOM = ["The deep hall", "The bone throne", "The sealed tomb", "The pit", "The drowned temple", "The old god's shrine"];
const GEN_DEEP_HIDDEN = ["Hidden vault", "Sealed crypt", "Treasure hoard", "Forgotten armoury"];
Object.assign(GEN_KIND, { pit: GEN_KIND.pit || "earth" });

// A building moved within a bigger grid (a keep standing alone gets room round it below ground for its maze).
function genShiftB(B, dx, dy, W, H) {
  const mv = q => { if (q) { q.x += dx; q.y += dy; } }, key = k => { const p = k.split(","); return p.length === 3 ? `${p[0]},${Number(p[1]) + dx},${Number(p[2]) + dy}` : `${Number(p[0]) + dx},${Number(p[1]) + dy}`; };
  const F = B.F; [F.main, F.porch].forEach(mv); (F.wings || []).forEach(w => { if (w !== F.main) mv(w); }); if (F.porchSpan) F.porchSpan = F.porchSpan.map(v => v + dx);
  F.body = new Set([...F.body].map(key)); F.W = W; F.H = H; if (F.bodyH) F.bodyH += dy;
  B.stairs.forEach(mv); if (B.lift && typeof B.lift === "object") mv(B.lift); (B.towers || []).forEach(t => { t.cx += dx; t.cy += dy; if (t.R) mv(t.R); });
  B.levels.forEach(L => { L.rooms.forEach(mv); (L.stairs || []).forEach(mv); (L.hearths || []).forEach(mv); ["doors", "wins", "front", "secret", "gates"].forEach(k => { if (L[k]) L[k] = new Set([...L[k]].map(key)); }); genOwnFor(L, W, H); });
  B.W = W; B.H = H;
}
// Who owns a square of a level (the slow way, as genOpenings leaves it), for a level made or moved here.
function genOwnFor(L, W, H) { const f = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return -1; return L.rooms.findIndex(rm => x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h); }; f.std = 1; f.W = W; f.H = H; L.own = f; }

function genDungeon(o, B) {
  if (!B || !B.ok || o.dungeon === "no" || o.custom) return;
  const T = genType(o.type), depth = GEN_DEEP[o.size] || 3, r = genRng((Number(o.seed) || 1) * 4241 + 77);
  // A keep alone: more ground round it for the maze to spread into.
  if (T.id === "keep") { const M = { small: 8, medium: 12, large: 16 }[o.size] || 12; genShiftB(B, M, M, B.W + 2 * M, B.H + 2 * M); }
  const W = B.W, H = B.H, F = B.F;
  // Where each maze level may go: under the castle, wider each level down.
  const area = B._dgArea || (i => { const m = F.main, g = 3 + i * 4, x0 = Math.max(1, m.x - g), y0 = Math.max(1, m.y - g), x1 = Math.min(W - 1, m.x + m.w + g), y1 = Math.min(H - 1, m.y + m.h + g); return (x, y) => x >= x0 && y >= y0 && x < x1 && y < y1; });
  // The first maze level replaces the lower vaults the building had (its stair down is kept); its rooms join the maze.
  let lower = B.levels.find(L => L.level === -2), st = null, setPieces = [];
  if (lower) { st = B.stairs.find(q => q.lo === -2); setPieces = lower.rooms.filter(rm => !rm.circ && !/stair/i.test(rm.n)).map(rm => [rm.n, rm.k, rm.priv, rm.secret]); B.levels.splice(B.levels.indexOf(lower), 1); B.stairs = B.stairs.filter(q => q !== st); }
  const top = B.levels.find(L => L.level === -1); if (!top) return;
  if (!st) st = genDeepStairFrom(r, B, top); if (!st) return;
  const made = []; let upper = top, stair = st;
  for (let lv = -2; lv >= -depth; lv--) { const i = -2 - lv, bottom = lv === -depth;
    let L = null; for (let tryN = 0; tryN < 6 && !L; tryN++) L = genMazeLevel(r, B, lv, area(i), stair, bottom, i, i === 0 ? setPieces : []);
    if (!L) break; stair.lo = lv; stair.placedUpper = 1; B.stairs.push(stair); made.push(L); B.levels.push(L);
    if (bottom || !L.down) break; stair = L.down; delete L.down; }
  if (!made.length) { return; }
  // Every level's stairs again, from the list (as each building does), then doors on the new levels.
  B.levels.sort((a, b) => a.level - b.level);
  B.levels.forEach(L => { if (L.level > -1) return; L.stairs = B.stairs.filter(q => q.lo === L.level || q.lo + 1 === L.level).map(q => { const onPlaced = q.placedUpper ? L.level === q.lo + 1 : L.level === q.lo; return Object.assign({}, q, { dir: L.level === q.lo ? "up" : "down", toward: onPlaced ? q.toward : (q.toward === "a" ? "b" : "a") }); }); });
  made.forEach(L => { genOpenings(r, L, Object.assign({}, F, { W, H }), L.stairs, null); genOwnFor(L, W, H); });
  // A level that can't be walked end to end (it shouldn't happen) is cut off there, with everything below it.
  const bad = made.find(L => !genReachable(L, Object.assign({}, F, { W, H }), null));
  if (bad) { const cut = bad.level; B.levels = B.levels.filter(q => q.level > cut); B.stairs = B.stairs.filter(q => q.lo > cut);
    const nb = B.levels.find(q => q.level === cut + 1); if (nb) nb.stairs = (nb.stairs || []).filter(q => q.lo > cut);
    if (nb && nb.maze) { const dw = nb.rooms.findIndex(rm => rm.n === "Stair down"); if (dw >= 0) { nb.rooms[dw].n = "Dead end"; } } }
  B.deep = B.levels.filter(L => L.maze).length;
}
// The stair down from the vaults to the maze, where the vaults have none: in one of their rooms, clear of the doors and the
// stair that comes down into them.
function genDeepStairFrom(r, B, L) {
  const busy = new Set(); (B.stairs || []).filter(q => q.lo === -1 || q.lo === -2).forEach(q => { for (let x = q.x - 1; x <= q.x + q.w; x++) for (let y = q.y - 1; y <= q.y + q.h; y++) busy.add(x + "," + y); });
  [...(L.doors || [])].forEach(k => gedKeyCellsG(k).forEach(([x, y]) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) busy.add((x + a) + "," + (y + b)); }));
  const rooms = L.rooms.filter(rm => !rm.solid && !rm.circ && !rm.priv && rm.w >= 3 && rm.h >= 3).sort((a, b) => b.w * b.h - a.w * a.h);
  for (const rm of rooms) for (const lx of [rm.w >= rm.h, rm.w < rm.h]) { const s = genStairSpot(r, rm, { longX: lx, within: rm, avoid: busy }); if (s) { s.deep = 1; return s; } }
  return null;
}
// One maze level: passages on a lattice every four squares (a tree of them, from the stair coming down, with a few loops and
// the odd dead end left), small chambers over the lattice's crossings, the stair down at the far end of it.
function genMazeLevel(r, B, lv, allow, st, bottom, depthI, setPieces) {
  const W = B.W, H = B.H, S = 4, K = (x, y) => x + "," + y, rect = (x, y, w, h) => ({ x, y, w, h });
  // The stairwell the stair arrives in: the stair and a square all round it (whichever end you step off).
  const well = rect(st.x - 1, st.y - 1, st.w + 2, st.h + 2), inR = (R, x, y) => x >= R.x && y >= R.y && x < R.x + R.w && y < R.y + R.h;
  const okSq = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1 && allow(x, y);
  for (let x = well.x; x < well.x + well.w; x++) for (let y = well.y; y < well.y + well.h; y++) if (x < 0 || y < 0 || x >= W || y >= H) return null;
  // The lattice, lined up on the middle of the stairwell.
  const cx = well.x + Math.floor(well.w / 2), cy = well.y + Math.floor(well.h / 2), ox = ((cx % S) + S) % S, oy = ((cy % S) + S) % S;
  const nodes = new Map(); for (let x = ox; x < W; x += S) for (let y = oy; y < H; y += S) if (okSq(x, y) || (x === cx && y === cy)) nodes.set(K(x, y), [x, y]);
  if (nodes.size < 6) return null;
  const lineOk = (a, b) => { const [x0, y0] = a, [x1, y1] = b, dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0); for (let x = x0, y = y0; ; x += dx, y += dy) { if (!(okSq(x, y) || inR(well, x, y))) return false; if (x === x1 && y === y1) return true; } };
  const nbrs = k => { const [x, y] = nodes.get(k); return [[S, 0], [-S, 0], [0, S], [0, -S]].map(([dx, dy]) => K(x + dx, y + dy)).filter(q => nodes.has(q) && lineOk(nodes.get(k), nodes.get(q))); };
  // A winding tree: depth first from the stair, turning at random.
  const start = K(cx, cy), seen = new Set([start]), edges = new Set(), stack = [start], ek = (a, b) => a < b ? a + "|" + b : b + "|" + a, adj = new Map();
  const link = (a, b) => { edges.add(ek(a, b)); if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set()); adj.get(a).add(b); adj.get(b).add(a); };
  while (stack.length) { const k = stack[stack.length - 1], nx = nbrs(k).filter(q => !seen.has(q)); if (!nx.length) { stack.pop(); continue; }
    const q = nx[Math.floor(r() * nx.length)]; seen.add(q); link(k, q); stack.push(q); }
  if (seen.size < 6) return null;
  // Loops: a few more passages, and most dead ends joined on to a neighbour (some left, as dead ends should be).
  seen.forEach(k => nbrs(k).forEach(q => { if (seen.has(q) && !edges.has(ek(k, q)) && r() < 0.06) link(k, q); }));
  seen.forEach(k => { if ((adj.get(k) || new Set()).size === 1 && r() < 0.55) { const c = nbrs(k).filter(q => seen.has(q) && !edges.has(ek(k, q))); if (c.length) link(k, c[Math.floor(r() * c.length)]); } });
  // How far each crossing is from the stair, along the passages (for the way down and for what's where).
  const dist = new Map([[start, 0]]), q = [start]; while (q.length) { const k = q.shift(); (adj.get(k) || []).forEach(n => { if (!dist.has(n)) { dist.set(n, dist.get(k) + 1); q.push(n); } }); }
  const far = [...dist].sort((a, b) => b[1] - a[1]), maxD = far[0][1];
  // The chambers.
  const taken = new Set(); const mark = R => { for (let x = R.x; x < R.x + R.w; x++) for (let y = R.y; y < R.y + R.h; y++) taken.add(K(x, y)); };
  const fits = (R, gap) => { for (let x = R.x - gap; x < R.x + R.w + gap; x++) for (let y = R.y - gap; y < R.y + R.h + gap; y++) if (taken.has(K(x, y))) return false;
    for (let x = R.x; x < R.x + R.w; x++) for (let y = R.y; y < R.y + R.h; y++) if (!okSq(x, y)) return false; return true; };
  mark(rect(well.x - 1, well.y - 1, well.w + 2, well.h + 2));
  const rooms = [], room = (R, extra) => { mark(R); rooms.push(Object.assign({ dark: 1 }, extra, R)); };
  // The way down (or the great chamber at the bottom): at the far end, as far from the stair as the maze goes.
  let down = null, downWell = null;
  for (const [k] of far.slice(0, Math.max(3, Math.floor(far.length * 0.15)))) { const [x, y] = nodes.get(k);
    if (bottom) { const s = 7 + Math.min(4, depthI) + Math.floor(r() * 3), R = rect(x - Math.floor(s / 2), y - Math.floor(s / 2), s, s - 1); if (!fits(R, 1)) continue;
      room(R, { n: GEN_DEEP_BOTTOM[Math.floor(r() * GEN_DEEP_BOTTOM.length)], k: "vault", deepEnd: 1 }); down = "end"; break; }
    const vert = r() < 0.5, sw = vert ? 1 : 2, sh = vert ? 2 : 1, R = rect(x - 1, y - 1, sw + 2, sh + 2); if (!fits(R, 1)) continue;
    downWell = R; mark(R); down = { x: x, y: y, w: sw, h: sh, toward: r() < 0.5 ? "a" : "b", deep: 1 }; break; }
  if (!down) return null;
  // Then chambers over the crossings: dead ends first, a set number for the size of the level.
  const list = GEN_DEEP_ROOMS[Math.min(depthI, GEN_DEEP_ROOMS.length - 1)], tot = list.reduce((a, x) => a + x[2], 0), pick = () => { let v = r() * tot; for (const it of list) if ((v -= it[2]) <= 0) return it; return list[0]; };
  const ends = [...seen].filter(k => (adj.get(k) || new Set()).size === 1), cross = [...seen].filter(k => (adj.get(k) || new Set()).size >= 3), want = Math.max(4, Math.round(seen.size / 5));
  const order = ends.sort(() => r() - 0.5).concat(cross.sort(() => r() - 0.5), [...seen].sort(() => r() - 0.5));
  const pieces = setPieces.slice(); let hidden = depthI === 0 ? 1 : 1 + (r() < 0.5 ? 1 : 0);
  for (const k of order) { if (rooms.length >= want + (bottom ? 1 : 0)) break; const [x, y] = nodes.get(k);
    // Some chambers are round or eight-sided: square on the grid, centred on the crossing (so the passages meet them in the
    // middle of a side), their corners left as rock.
    const shaped = r() < 0.32 ? (r() < 0.55 ? "round" : "octagon") : null, s5 = r() < 0.6 ? 5 : 7;
    const w = shaped ? s5 : 3 + Math.floor(r() * 3), h = shaped ? s5 : 3 + Math.floor(r() * 3), R = shaped ? rect(x - (s5 - 1) / 2, y - (s5 - 1) / 2, s5, s5) : rect(x - Math.floor(r() * w), y - Math.floor(r() * h), w, h);
    if (!inR(R, x, y) || !fits(R, 1)) continue;
    if (shaped) { const it = pick(); room(R, { n: it[0], k: it[1], shape: shaped }); continue; }
    const sp = pieces.shift(); if (sp) { room(R, { n: sp[0], k: sp[1], ...(sp[2] ? { priv: 1 } : {}), ...(sp[3] ? { secret: 1 } : {}) }); continue; }
    if (hidden > 0 && (adj.get(k) || new Set()).size === 1 && dist.get(k) > maxD * 0.4) { hidden--; room(R, { n: GEN_DEEP_HIDDEN[Math.floor(r() * GEN_DEEP_HIDDEN.length)], k: "vault", secret: 1 }); continue; }
    const it = pick(); room(R, { n: it[0], k: it[1] }); }
  // The passages: every link's squares not under a chamber or a stairwell, one square wide; joined into runs.
  const pass = new Set(), inRoom = (x, y) => inR(well, x, y) || (downWell && inR(downWell, x, y)) || rooms.some(R => inR(R, x, y));
  edges.forEach(e => { const [a, b] = e.split("|").map(k => nodes.get(k)), dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]); for (let x = a[0], y = a[1]; ; x += dx, y += dy) { if (!inRoom(x, y)) pass.add(K(x, y)); if (x === b[0] && y === b[1]) break; } });
  // Passages that only ran into a secret chamber are walled off at its door (the secret door is the only way in): fine as is.
  const runs = genDeepRects(pass), zone = "deep" + lv, out = [];
  out.push(Object.assign({ n: lv === -2 ? "Stair foot" : "Stairwell", k: "passage", fl: "-", dark: 1, circ: 1 }, well));
  if (downWell) out.push(Object.assign({ n: "Stair down", k: "passage", fl: "-", dark: 1 }, downWell));
  rooms.forEach(rm => { if (!rm.shape) { out.push(rm); return; }
    // A shaped chamber: the squares inside its shape, as pieces open to each other; its true outline kept on each piece.
    const sh = { x: rm.x, y: rm.y, w: rm.w, h: rm.h, kind: rm.shape }, inS = (px, py) => genShapeIn(sh, px, py), keep = [];
    for (let x = rm.x; x < rm.x + rm.w; x++) for (let y = rm.y; y < rm.y + rm.h; y++) if (inS(x + 0.5, y + 0.5)) keep.push(x + "," + y);
    genDeepRects(new Set(keep)).sort((a, b) => b.w * b.h - a.w * a.h).forEach((R, i) => { const o = Object.assign({}, rm, R, { zone: "sh" + lv + "_" + rm.x + "_" + rm.y, hub: 1, shapeOf: sh }); delete o.shape; if (i) Object.assign(o, { nolabel: 1, fl: "-" }); out.push(o); }); });
  runs.forEach((R, i) => out.push(Object.assign({ n: "Passage", k: "passage", fl: "-", dark: 1, zone, hub: 1, nolabel: 1 }, R)));
  const L = { level: lv, rooms: out, name: bottom ? "The deep" : depthI === 0 ? "Lower vaults" : `Deep level ${depthI + 1}`, maze: 1 };
  if (down && down !== "end") L.down = down;
  return L;
}
// Squares into rectangles: runs along rows, then stacked where they line up (a passage one square wide stays one run).
function genDeepRects(set) { const left = new Set(set), out = [], order = [...left].map(k => k.split(",").map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]); let oi = 0;
  while (left.size) { while (!left.has(order[oi][0] + "," + order[oi][1])) oi++; const [sx, sy] = order[oi]; let w = 1, h = 1;
    while (left.has((sx + w) + "," + sy)) w++; if (w === 1) while (left.has(sx + "," + (sy + h))) h++;
    for (let x = sx; x < sx + w; x++) for (let y = sy; y < sy + h; y++) left.delete(x + "," + y); out.push({ x: sx, y: sy, w, h }); } return out; }

// A keep standing alone gets turrets clasping its corners (or some of them): round, a storey for every storey of the keep,
// each opening off the room in that corner. Where a door or a stair is in the corner square, that corner goes without.
function genKeepDress(o, B) { if (!B || !B.ok || !B.F.main) return; const r = genRng((Number(o.seed) || 1) * 977 + 5), M = B.F.main, W = B.W, H = B.H;
  r(); r(); const style = ["all", "all", "all", "all", "all", "three", "three", "three", "pair", "none"][Math.floor(r() * 10)]; if (style === "none") return;
  // Every outside corner of the keep's outline (its wings' too), the main block's first.
  const body = B.F.body, inB = (x, y) => body.has(x + "," + y), cand = [];
  body.forEach(k => { const [x, y] = k.split(",").map(Number); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => { if (!inB(x + dx, y) && !inB(x, y + dy) && !inB(x + dx, y + dy)) cand.push([x, y, dx, dy, x >= M.x && x < M.x + M.w && y >= M.y && y < M.y + M.h ? 0 : 1]); }); });
  cand.sort((a, b) => a[4] - b[4] || a[1] - b[1] || a[0] - b[0]);
  let corners = cand.slice(0, 4).concat(cand.slice(4).sort(() => r() - 0.5)), want = style === "all" ? 6 : style === "three" ? 3 : 2;
  if (style !== "all") corners = corners.sort(() => r() - 0.5); corners = corners.slice(0, 12);
  B.towers = B.towers || []; const ups = B.levels.filter(L => L.level >= 0);
  let placed = 0; corners.forEach(([cx, cy, dx, dy]) => { if (placed >= want) return; const T = { x: dx < 0 ? cx - 2 : cx, y: dy < 0 ? cy - 2 : cy, w: 3, h: 3 }; if (T.x < 0 || T.y < 0 || T.x + 3 > W || T.y + 3 > H) return;
    const k = cx + "," + cy, ok = ups.every(L => { const i = L.own(cx, cy); if (i < 0) return true; const rm = L.rooms[i]; if (rm.solid || rm.porch || rm.w < 2 || rm.h < 2 || rm.w * rm.h < 6) return false;
      if ((L.stairs || []).some(t => cx >= t.x - 1 && cx <= t.x + t.w && cy >= t.y - 1 && cy <= t.y + t.h)) return false;
      if ([...(L.doors || [])].some(dk => gedKeyCellsG(dk).some(([x, y]) => x === cx && y === cy))) return false;
      for (let x = T.x; x < T.x + 3; x++) for (let y = T.y; y < T.y + 3; y++) { if (x === cx && y === cy) continue; if (L.own(x, y) >= 0) return false; } return true; });
    if (!ok) return;
    let any = false;
    ups.forEach(L => { const i = L.own(cx, cy); if (i < 0) return; const rm = L.rooms[i]; any = true;
      // The corner square goes to the turret: the room keeps the rest of itself (two pieces, open to each other).
      const keep = []; for (let x = rm.x; x < rm.x + rm.w; x++) for (let y = rm.y; y < rm.y + rm.h; y++) if (!(x === cx && y === cy)) keep.push([x, y]);
      const a = { x: rm.x, y: rm.y + (cy === rm.y ? 1 : 0), w: rm.w, h: rm.h - 1 }, b = { x: rm.x + (cx === rm.x ? 1 : 0), y: cy, w: rm.w - 1, h: 1 }, zone = rm.zone || "kd" + cx + "_" + cy;
      L.rooms.splice(i, 1, Object.assign({}, rm, a, { zone, hub: 1 }), Object.assign({}, rm, b, { zone, hub: 1, nolabel: 1, fl: "-" }));
      L.rooms.push(Object.assign({ n: "Turret", k: "tower", round: 1, fl: "-", nolabel: 1 }, T)); genOwnFor(L, W, H);
      // Its door: from the turret's corner square into the room beside it.
      const nx = cx - dx, ny = cy - dy, dk = L.own(nx, cy) >= 0 && !L.rooms[L.own(nx, cy)].solid ? (dx < 0 ? `v,${cx + 1},${cy}` : `v,${cx},${cy}`) : (dy < 0 ? `h,${cx},${cy + 1}` : `h,${cx},${cy}`); L.doors.add(dk); });
    if (any) { placed++; B.towers.push({ cx: T.x + 1.5, cy: T.y + 1.5, r: 1.35, R: T, turret: 1 }); } });
}
