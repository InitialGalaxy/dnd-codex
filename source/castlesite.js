// ===== Castle grounds (Conquest): a whole castle site from the Tower of London field notes =====
// #gen-<camp>/castle. A seeded site plan drawn as a parchment map: the rings of walls (lopsided, never square), named
// towers, the way in at a corner and a separate way out, the housing built into the outer wall, the inner ward's buildings
// with their rooms, the moat or its stand-ins (water, grass, trenches, a rock-cut ditch, a garden), the wharf and water
// gate, and outside the liberties, the scaffold hill and the town. Beside it, the GM's dossier: the tower names, the
// garrison and its locking ceremony, the treasury (and its true dragon), the menagerie (from the bestiary's Beast and
// Behemoth tags), the regalia, the prisoners and the hooks. GM only, like every generator.

const CG = { o: null, big: false };
const CG_KINDS = [
  ["royal", "Royal river castle", "Two rings of walls on a river at the city's corner. Moat on the land sides, wharf on the water."],
  ["harbour", "Harbour castle", "Two rings, a moat all the way round, the wharf a strip of quay between moat and harbour."],
  ["trench", "Trench fortress", "Two rings, no moat: a staked dry ditch, a covered way, zig-zag trenches, a ravelin before the gate."],
  ["sea", "Sea castle", "One curtain on a headland at a harbour mouth, a rock-cut ditch across the neck, a boom chain."],
  ["hill", "Lord's hill castle", "One ward following a hilltop above a market town, a garden moat, a court yard below the gate."],
  ["frontier", "Frontier stronghold", "Still being built on a contested border: palisade and ditch, half a stone ring, a scaffolded keep."]
];
const CG_AGES = [["young", "Young"], ["established", "Established"], ["old", "Old"]];
const cgDefaults = () => ({ kind: "royal", age: "established", rooms: true, menagerie: "auto", regalia: "auto", dragon: "auto", seed: genSeed(), name: "" });

// ----- colours and the little drawing kit -----
const CGC = { paper: "#f1e6c8", grass: "#d3dba7", grass2: "#c2cd8f", water: "#9fc0cf", waterD: "#6f97ab", stone: "#6b5f50", stoneL: "#bcae92", bldg: "#e3d3ad", roof: "#cdb98d", ink: "#3b2f22", ink2: "#6a5640", gravel: "#ddd0b0", cobble: "#cfc2a2", red: "#9b3b2a", timber: "#9a7448", store: "#b8a073", house: "#c99a72", dirt: "#c7b48a", trench: "#8f7a55" };
function cgCanvas(W, H) {
  const L = { water: [], ground: [], earth: [], floor: [], bldg: [], wall: [], tower: [], label: [] }; let grp = null;
  const add = (k, s) => (grp ? grp[k] : L[k]).push(s), f = n => Math.round(n * 10) / 10;
  const K = {
    W, H, add, f,
    rect: (k, x, y, w, h, fill, stroke = "none", sw = 0, extra = "") => add(k, `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`),
    poly: (k, pts, fill, stroke = "none", sw = 0, extra = "") => add(k, `<polygon points="${pts.map(p => f(p[0]) + "," + f(p[1])).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`),
    path: (k, d, fill = "none", stroke = CGC.ink, sw = 1, extra = "") => add(k, `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`),
    circ: (k, x, y, r, fill, stroke = "none", sw = 0, extra = "") => add(k, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`),
    text: (x, y, t, size = 10, o = {}) => add(o.layer || "label", `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${o.anchor || "middle"}" dominant-baseline="central" fill="${o.color || CGC.ink}"${o.italic ? ' font-style="italic"' : ""}${o.bold ? ' font-weight="bold"' : ""}${o.halo === false ? "" : ` paint-order="stroke" stroke="${CGC.paper}" stroke-width="2.6" stroke-linejoin="round"`}>${esc(t)}</text>`),
    // Everything drawn inside fn turns about (cx, cy), layer by layer.
    rot: (deg, cx, cy, fn) => { const prev = grp; grp = { water: [], ground: [], earth: [], floor: [], bldg: [], wall: [], tower: [], label: [] }; fn(); const g = grp; grp = prev;
      Object.keys(g).forEach(k => { if (g[k].length) add(k, `<g transform="rotate(${f(deg)} ${f(cx)} ${f(cy)})">${g[k].join("")}</g>`); }); },
    svg: title => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Georgia, 'Times New Roman', serif" role="img"><title>${esc(title)}</title><defs>
<pattern id="cgwv" width="18" height="10" patternUnits="userSpaceOnUse"><path d="M0 6 Q4.5 2 9 6 T18 6" fill="none" stroke="${CGC.waterD}" stroke-width="0.7" opacity="0.6"/></pattern>
<pattern id="cggr" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.7" fill="${CGC.ink2}" opacity="0.35"/><circle cx="6" cy="5" r="0.6" fill="${CGC.ink2}" opacity="0.3"/></pattern>
<pattern id="cgsc" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0 L10 10 M10 0 L0 10" stroke="${CGC.timber}" stroke-width="0.8"/></pattern>
</defs><rect width="${W}" height="${H}" fill="${CGC.paper}"/>${Object.values(L).map(a => a.join("")).join("")}<rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="none" stroke="${CGC.ink}" stroke-width="1.5"/><rect x="9" y="9" width="${W - 18}" height="${H - 18}" fill="none" stroke="${CGC.ink}" stroke-width="0.5"/></svg>`
  };
  return K;
}
const cgD = (pts, closed = true) => "M" + pts.map(p => Math.round(p[0] * 10) / 10 + " " + Math.round(p[1] * 10) / 10).join(" L") + (closed ? " Z" : "");
// A smooth closed curve through the points (Catmull-Rom as cubic Béziers).
function cgSmooth(pts) { const n = pts.length, P = i => pts[(i + n) % n], r = v => Math.round(v * 10) / 10; let d = `M${r(P(0)[0])} ${r(P(0)[1])}`;
  for (let i = 0; i < n; i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    d += ` C${r(p1[0] + (p2[0] - p0[0]) / 6)} ${r(p1[1] + (p2[1] - p0[1]) / 6)} ${r(p2[0] - (p3[0] - p1[0]) / 6)} ${r(p2[1] - (p3[1] - p1[1]) / 6)} ${r(p2[0])} ${r(p2[1])}`; }
  return d + " Z"; }
function cgFit(K, cx, cy, lab, maxw, maxh, size) { if (!lab) return; const lines = String(lab).split("|"), longest = Math.max(...lines.map(l => l.length));
  const s = Math.max(5.5, Math.min(size, maxw / (longest * 0.52 + 0.1), maxh / (lines.length * 1.15)));
  lines.forEach((l, i) => K.text(cx, cy + (i - (lines.length - 1) / 2) * s * 1.1, l, Math.round(s * 10) / 10, { halo: false })); }
function cgWater(K, d, k = "water") { K.path(k, d, CGC.water, "none", 0); K.path(k, d, "url(#cgwv)", "none", 0); }
function cgWall(K, d, t = 10) { K.path("wall", d, "none", CGC.stone, t, 'stroke-linejoin="round"'); K.path("wall", d, "none", CGC.stoneL, 1.2, 'stroke-dasharray="2 4" stroke-linejoin="round"'); }
function cgTower(K, x, y, r = 13, shape = "round", name = null, nx = 0, ny = -22, fill = CGC.stoneL) {
  if (shape === "round") K.circ("tower", x, y, r, fill, CGC.stone, 2.5); else K.rect("tower", x - r, y - r, 2 * r, 2 * r, fill, CGC.stone, 2.5);
  if (name) K.text(x + nx, y + ny, name, 8.5, { italic: true }); }
function cgGate(K, x, y, horiz = true, pc = true) {
  if (horiz) { cgTower(K, x - 15, y, 11); cgTower(K, x + 15, y, 11); K.rect("tower", x - 6, y - 9, 12, 18, CGC.paper, CGC.stone, 1); if (pc) K.path("tower", `M${x - 6} ${y} L${x + 6} ${y}`, "none", CGC.ink, 1.4, 'stroke-dasharray="2 1.5"'); }
  else { cgTower(K, x, y - 15, 11); cgTower(K, x, y + 15, 11); K.rect("tower", x - 9, y - 6, 18, 12, CGC.paper, CGC.stone, 1); if (pc) K.path("tower", `M${x} ${y - 6} L${x} ${y + 6}`, "none", CGC.ink, 1.4, 'stroke-dasharray="2 1.5"'); } }
// A building with its rooms: rooms [[label, weight]], split along its length (or down it when vertical).
function cgBldg(K, x, y, w, h, rooms, o = {}) {
  const draw = () => { K.rect("bldg", x, y, w, h, o.fill || CGC.bldg, CGC.ink, 1.2); const tot = rooms.reduce((a, r) => a + r[1], 0); let pos = 0;
    rooms.forEach(([lab, wt], i) => { if (o.vertical) { const seg = h * wt / tot, ry = y + pos; if (i) K.path("bldg", `M${x} ${ry} L${x + w} ${ry}`, "none", CGC.ink, 0.8); if (o.rooms !== false) cgFit(K, x + w / 2, ry + seg / 2, lab, w - 4, seg - 2, 8.5); pos += seg; }
      else { const seg = w * wt / tot, rx = x + pos; if (i) K.path("bldg", `M${rx} ${y} L${rx} ${y + h}`, "none", CGC.ink, 0.8); if (o.rooms !== false) cgFit(K, rx + seg / 2, y + h / 2, lab, seg - 4, h - 2, 8.5); pos += seg; } });
    if (o.rooms === false && o.title) cgFit(K, x + w / 2, y + h / 2, o.title, w - 4, h - 2, 9);
    if (o.title && o.rooms !== false) { const tp = o.tpos || "above"; if (tp === "above") K.text(x + w / 2, y - 7, o.title, 9.5, { bold: true }); else K.text(x + w / 2, y + h + 8, o.title, 9.5, { bold: true }); } };
  if (o.deg) K.rot(o.deg, x + w / 2, y + h / 2, draw); else draw(); }
// The keep: a cross wall, the hall and chamber, the chapel with its rounded end, three square turrets and the round stair turret
// in the corner farthest from the door, the wooden stair up to the door.
function cgKeep(K, x, y, s, o = {}) {
  const fill = o.white === false ? CGC.bldg : "#f4efe2", ink = CGC.ink; K.rect("bldg", x, y, s, s, fill, ink, 2.2);
  const cw = x + s * 0.58; K.path("bldg", `M${cw} ${y} L${cw} ${y + s}`, "none", ink, 3);
  const cx0 = x + s * 0.62, cy0 = y + s * 0.62, cs = s * 0.34; K.rect("bldg", cx0, cy0, cs, cs * 0.8, "#e9dcc0", ink, 1);
  K.path("bldg", `M${cx0} ${cy0 + cs * 0.8} A${cs / 2} ${cs / 2} 0 0 0 ${cx0 + cs} ${cy0 + cs * 0.8}`, "#e9dcc0", ink, 1);
  if (o.rooms !== false) cgFit(K, cx0 + cs / 2, cy0 + cs * 0.5, "Chapel", cs - 2, cs * 0.6, 8);
  const t = s * 0.1; [[x, y], [x + s, y], [x + s, y + s]].forEach(([tx, ty]) => K.rect("tower", tx - t, ty - t, 2 * t, 2 * t, fill, ink, 1.5));
  K.circ("tower", x, y + s, t * 1.2, fill, ink, 1.5); if (o.rooms !== false) cgFit(K, x, y + s, "Stair", t * 2, t * 2, 7);
  const rm = o.roomNames || ["Great hall", "Chamber"]; if (o.rooms !== false) { cgFit(K, x + s * 0.29, y + s * 0.45, rm[0], s * 0.5, s * 0.3, 9); cgFit(K, x + s * 0.79, y + s * 0.3, rm[1], s * 0.38, s * 0.3, 9); }
  K.rect("bldg", x + 5, y + 5, s - 10, s - 10, "none", CGC.ink2, 0.5, 'stroke-dasharray="1.5 3"');
  if (o.scaffold) K.rect("tower", x - 8, y - 8, s + 16, s + 16, "url(#cgsc)", CGC.timber, 1);
  K.rect("tower", x + s * 0.2, y + s, 12, 16, CGC.timber, ink, 0.8);
  K.text(x + s / 2, y - 14, o.label || "Keep", 11, { bold: true }); }
// A row of homes built into a wall from p1 to p2, on its inner side; some bays are stores, stables, the pub.
function cgHomes(K, p1, p2, kinds, o = {}) {
  let a = p1, b = p2, flip = false, ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (Math.abs(ang) > 95) { a = p2; b = p1; flip = true; ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
  const t1 = o.trim == null ? 22 : o.trim, t2 = o.trim2 == null ? t1 : o.trim2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) - t1 - t2, n = Math.max(1, Math.floor(L / (o.bay || 28))), dep = o.depth || 18, off = flip ? -6 - dep : 6;
  if (L < 30) return;
  K.rot(ang, a[0], a[1], () => { const x0 = a[0] + (flip ? t2 : t1), y0 = a[1] + off; K.rect("bldg", x0, y0, L, dep, CGC.roof, CGC.ink, 0.8);
    for (let i = 0; i < n; i++) { const cx = x0 + L * i / n, seg = L / n, lab = kinds(i, n); if (i) K.path("bldg", `M${cx} ${y0} L${cx} ${y0 + dep}`, "none", CGC.ink, 0.5);
      if (lab) { K.rect("bldg", cx, y0, seg, dep, CGC.store, CGC.ink, 0.5); if (o.rooms !== false) cgFit(K, cx + seg / 2, y0 + dep / 2, lab, seg - 1, dep - 2, 6.5); } } }); }
function cgTrees(K, r, x, y, w, h, n = 8, rad = 6) { for (let i = 0; i < n; i++) K.circ("floor", x + r() * w, y + r() * h, rad, CGC.grass2, "#7b8a4e", 0.8); }
function cgHouses(K, r, x, y, w, h, n = 20) { for (let i = 0; i < n; i++) { const bw = genInt(r, 14, 26), bh = genInt(r, 10, 18); K.rect("floor", x + r() * Math.max(1, w - bw), y + r() * Math.max(1, h - bh), bw, bh, CGC.house, CGC.ink, 0.6); } }
function cgRoad(K, d, w = 12) { K.path("earth", d, "none", "#d9c69b", w, 'stroke-linecap="round" stroke-linejoin="round"'); K.path("earth", d, "none", "#b39c6c", 0.6, 'stroke-dasharray="3 3"'); }
function cgFoot(K, d) { K.path("floor", d, "none", "#e9dfc4", 4, 'stroke-linecap="round"'); K.path("floor", d, "none", "#b39c6c", 0.5, 'stroke-dasharray="2 3"'); }
function cgShip(K, x, y, s = 1) { K.path("label", `M${x - 14 * s} ${y} L${x + 14 * s} ${y} L${x + 9 * s} ${y + 7 * s} L${x - 9 * s} ${y + 7 * s} Z`, "#8a6a45", CGC.ink, 0.7); K.path("label", `M${x} ${y} L${x} ${y - 18 * s} L${x + 10 * s} ${y - 4 * s} Z`, "#efe6d0", CGC.ink, 0.6); }
function cgCart(K, x, y, deg = 0) { K.rot(deg, x, y, () => { K.rect("label", x - 7, y - 4, 14, 8, CGC.timber, CGC.ink, 0.6); K.circ("label", x - 4, y + 5, 2, CGC.ink); K.circ("label", x + 4, y + 5, 2, CGC.ink); }); }
function cgRock(K, r, x, y, rad = 8) { const pts = []; for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7, d = rad * (0.7 + 0.5 * r()); pts.push([x + d * Math.cos(a), y + d * Math.sin(a)]); } K.poly("floor", pts, "#b7ab92", CGC.ink2, 0.6); }
function cgCompass(K, x, y) { K.path("label", `M${x} ${y - 18} L${x + 5} ${y} L${x} ${y + 18} L${x - 5} ${y} Z`, CGC.ink, CGC.ink, 0.5); K.text(x, y - 26, "N", 10, { bold: true }); }
function cgCartouche(K, title, sub) { K.rect("label", 20, 18, 330, 44, CGC.paper, CGC.ink, 1); K.text(30, 34, title, 15, { anchor: "start", bold: true, halo: false }); K.text(30, 52, sub, 9.5, { anchor: "start", italic: true, halo: false }); }
// A polygon around a rectangle: corners and side midpoints pushed out by a little, so no castle comes out square.
function cgRing(r, R, push) { const { x, y, w, h } = R, j = m => r() * m;
  return [[x - j(push), y - j(push)], [x + w * (0.4 + r() * 0.2), y - j(push * 1.4)], [x + w + j(push), y - j(push)], [x + w + j(push * 1.4), y + h * (0.4 + r() * 0.2)],
    [x + w + j(push), y + h + j(push)], [x + w * (0.4 + r() * 0.2), y + h + j(push * 0.6)], [x - j(push), y + h + j(push)], [x - j(push * 1.4), y + h * (0.4 + r() * 0.2)]]; }
const cgLerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const cgAng = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
// The inside of a polygon pushed out by d (from its centre; fine for these near-convex rings).
function cgGrow(pts, d) { const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + (x - cx) / l * d, y + (y - cy) / l * d]; }); }

// ----- names -----
const CG_PEOPLE = ["Varrow", "Hale", "Marten", "Corwin", "Devrel", "Aldane", "Brisk", "Osmund", "Telric", "Hawberk", "Quillon", "Seward", "Ravelle", "Thorne", "Wymark", "Ingold"];
const CG_THINGS = ["Salt", "Flint", "Brick", "Lantern", "Bell", "Well", "Cradle", "Wardrobe", "Bowyer", "Mint", "Constable", "Broad Arrow", "Iron", "Develin", "Martin", "Wakeful"];
const CG_DARK = ["Bloody", "Weeping", "Hollow", "Raven", "Traitor's", "Gallows", "Silent", "Widow's"];
const CG_RULERS = ["King Aldric", "Queen Ysolde", "King Berengar", "Queen Maelis", "King Oswin", "Queen Elspeth", "King Torvald", "Queen Aurelle"];
const CG_REALMS = ["the Marches of Kesh", "Valdemere", "the Isle of Ost", "Harrowfell", "the Southern Reach", "Corthane", "the Free City of Lisk", "Brennmark"];
const CG_FIRST = ["Edric", "Mara", "Tobin", "Ansel", "Wynne", "Garrick", "Hester", "Rowan", "Cedric", "Isolde", "Pell", "Agna", "Bram", "Lettice", "Osric", "Joan"];
const CG_LAST = ["Fletcher", "Moor", "Ashby", "Crane", "Holt", "Wyatt", "Pike", "Carrow", "Dunmore", "Teague", "Fenn", "Larke"];
const cgPick = (r, a) => a[Math.floor(r() * a.length)];
const cgPerson = r => cgPick(r, CG_FIRST) + " " + cgPick(r, CG_LAST);
function cgTowerNames(r, n) { const used = new Set(), out = [];
  while (out.length < n) { const roll = r(), nm = roll < 0.4 ? cgPick(r, CG_PEOPLE) : roll < 0.88 ? cgPick(r, CG_THINGS) : cgPick(r, CG_DARK); if (used.has(nm)) continue; used.add(nm); out.push(nm + " Tower"); }
  return out; }

// ----- the bestiary: Beasts, Behemoths, True Dragons from the library -----
function cgFromTag(slug) { const out = []; if (typeof S === "undefined" || !S.entries) return out;
  S.entries.forEach((e, id) => { if (!e || e.type !== "creature" || /^(extras|behemoth|basic creature|true dragon presence)$/i.test(e.title || "")) return;
    if (typeof entryHasTagDeep === "function" ? entryHasTagDeep(e, slug) : (e.tags || []).includes(slug)) out.push({ id, title: e.title }); });
  return out.sort((a, b) => a.title.localeCompare(b.title)); }
function cgDraw(r, arr, n) { const a = arr.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; }

// ===== The castle: geometry plus everything the GM needs to run it =====
function genCastleSite(o) {
  const r = genRng(Number(o.seed) || 1), K = cgCanvas(900, 640), kind = o.kind, age = (kind === "hill" || kind === "frontier") ? "young" : o.age, two = ["royal", "harbour", "trench"].includes(kind), rooms = o.rooms !== false;
  const towers = cgTowerNames(r, 16), ruler = cgPick(r, CG_RULERS), name = o.name || (cgPick(r, CG_PEOPLE) + (kind === "frontier" ? " Hold" : kind === "sea" ? " Head" : kind === "hill" ? " Castle" : " Castle"));
  const info = { kind, age, name, ruler, towers: [], notes: [] };
  const K_ = CG_KINDS.find(k => k[0] === kind) || CG_KINDS[0];
  cgCartouche(K, name, K_[1] + (two || kind === "sea" ? ` · ${age}` : ""));
  if (two) (info.menagerie = o.menagerie !== "no", cgTwoRing(K, r, kind, age, towers, info, rooms)); else if (kind === "sea") cgSea(K, r, age, towers, info, rooms); else if (kind === "hill") cgHill(K, r, towers, info, rooms); else cgFrontier(K, r, towers, info, rooms);
  cgCompass(K, 870, kind === "sea" ? 600 : 300);
  info.svg = K.svg(name); cgDossier(r, o, info); return info;
}

function cgTwoRing(K, r, kind, age, names, info, rooms) {
  const water = kind === "royal" || kind === "harbour", est = age !== "young", old = age === "old";
  // The inner ward: a rectangle that the inner ring is built round, lopsided outward.
  const IR = { x: 290 + genInt(r, -14, 14), y: 210 + genInt(r, -6, 8), w: genInt(r, 392, 430), h: genInt(r, 226, 246) };
  const I = cgRing(r, IR, 14);
  // The outer ring: wide on the land sides (north, west: the mint's strip), narrow along the water (south).
  const OR = { x: IR.x - genInt(r, 88, 108), y: IR.y - genInt(r, 70, 86), w: 0, h: 0 }; OR.w = IR.x + IR.w + genInt(r, 64, 82) - OR.x; OR.h = IR.y + IR.h + genInt(r, 48, 58) - OR.y;
  const O = cgRing(r, OR, 12); O[5][1] = OR.y + OR.h + r() * 4; O[4][1] = Math.max(O[4][1], OR.y + OR.h); O[6][1] = Math.max(O[6][1], OR.y + OR.h);
  const south = Math.max(O[4][1], O[5][1], O[6][1]);
  // The city and the land round it.
  cgHouses(K, r, 360, 14, 510, 56, 34); K.text(620, 42, "The city", 14, { bold: true, italic: true });
  if (water) {
    const wy = south + (kind === "harbour" ? 64 : 34);
    cgWater(K, `M0 ${wy + 26} C220 ${wy - 4} 380 ${wy + 40} 560 ${wy + 16} S790 ${wy - 20} 900 ${wy} L900 640 L0 640 Z`); K.text(430, Math.min(620, wy + 56), kind === "harbour" ? "The harbour" : "The river", 13, { italic: true, color: "#2f5566", halo: false });
    cgShip(K, 150, Math.min(626, wy + 52)); cgShip(K, 660, Math.min(626, wy + 46), 1.2); cgShip(K, 840, Math.min(626, wy + 36));
  } else { cgHouses(K, r, 20, 560, 300, 70, 24); cgHouses(K, r, 600, 560, 280, 70, 22); K.text(150, 600, "Town", 13, { bold: true, italic: true }); K.text(740, 600, "Town", 13, { bold: true, italic: true }); }
  // The moat or its stand-in.
  const M = cgGrow(O, 34);
  if (kind === "royal") { const wet = r() < 0.5; if (wet) cgWater(K, cgSmooth(M), "ground"); else K.path("ground", cgSmooth(M), CGC.grass2); K.text(M[0][0] + 40, M[0][1] + 4, wet ? "Moat" : "Dry moat (grass)", 8, { italic: true, color: wet ? "#2f5566" : CGC.ink }); }
  if (kind === "harbour") { cgWater(K, cgSmooth(M), "ground"); K.text(M[0][0] + 36, M[0][1] + 6, "Moat", 9, { italic: true, color: "#2f5566", halo: false }); }
  if (kind === "trench") {
    const G = cgGrow(O, 74); K.path("ground", cgSmooth(G), CGC.grass2); K.text(G[2][0] - 10, G[2][1] + 8, "Glacis", 9, { italic: true, anchor: "end" });
    const CW = cgGrow(O, 50); K.path("earth", cgD(CW), "none", CGC.trench, 5, 'stroke-linejoin="round"'); K.text(CW[6][0] + 10, CW[6][1] + 14, "Covered way", 8, { italic: true, anchor: "start" });
    [CW[7], CW[3], CW[1]].forEach(([x, y], i) => { const dx = i === 1 ? 1 : -1, dy = i === 2 ? -1 : 0, pts = []; for (let k = 0; k < 5; k++) pts.push([x + (dy ? (k % 2) * 14 : dx * (14 + k * 14)), y + (dy ? dy * (14 + k * 14) : (k % 2) * 14)]); K.path("earth", cgD([[x, y], ...pts], false), "none", CGC.trench, 4); });
    const D = cgGrow(O, 24); K.path("earth", cgD(D), "none", CGC.dirt, 26, 'stroke-linejoin="round"'); K.path("earth", cgD(D), "none", CGC.ink2, 0.8, 'stroke-dasharray="1 5" stroke-linejoin="round"');
    K.text((D[1][0] + D[2][0]) / 2 + 40, D[1][1] - 2, "Dry ditch, stakes", 8, { italic: true });
  }
  // Liberties, scaffold hill.
  K.path("label", "M22 84 L882 78 L888 566 L22 572 Z", "none", CGC.red, 1, 'stroke-dasharray="6 5"'); K.text(846, 92, "Liberties", 8.5, { anchor: "end", italic: true, color: CGC.red });
  K.path("ground", "M20 300 Q48 262 92 276 Q114 314 86 346 Q42 356 20 326 Z", CGC.grass2, "#7b8a4e", 1); K.rect("floor", 48, 300, 20, 14, CGC.timber, CGC.ink, 0.8); K.text(56, 364, "Scaffold hill", 8.5, { italic: true });
  // The wharf (royal: under the river wall; harbour: beyond the moat).
  if (water) { const wy0 = kind === "harbour" ? south + 34 : south + 4, wy1 = wy0 + 34;
    K.poly("floor", [[O[6][0] - 30, wy0], [O[4][0] + 50, wy0 - 6], [O[4][0] + 70, wy1 - 2], [O[6][0] - 40, wy1 + 4]], CGC.cobble, CGC.ink2, 0.8); K.text((O[6][0] + O[4][0]) / 2 + 40, wy0 + 17, "Wharf", 10, { bold: true, italic: true });
    K.circ("floor", O[4][0] - 200, wy0 + 18, 5, CGC.timber, CGC.ink); K.path("floor", `M${O[4][0] - 200} ${wy0 + 18} l20 -8`, "none", CGC.ink, 1.5); K.text(O[4][0] - 172, wy0 + 14, "Crane", 7.5, { anchor: "start", italic: true });
    cgCart(K, O[6][0] + 150, wy0 + 20, 4);
    if (kind === "harbour") { cgBldg(K, O[6][0] - 20, wy0 + 4, 76, 24, [["Warehouse", 1]], { rooms }); cgBldg(K, O[6][0] + 64, wy0 + 6, 66, 24, [["Customs|toll", 1]], { rooms }); K.rect("tower", O[6][0] - 2, south + 18, 24, 10, CGC.stoneL, CGC.stone, 1.5); K.text(O[6][0] + 10, south + 12, "Sluice", 7.5, { italic: true }); }
    K.rect("floor", O[4][0] - 60, wy1, 18, 34, CGC.timber, CGC.ink, 0.7); }
  // Wards.
  K.poly("ground", O, CGC.cobble); K.poly("ground", I, CGC.gravel); K.poly("ground", I, "url(#cggr)");
  // The way in: at the south-west corner (barbican, causeway, two gate towers); out at the east, onto the wharf or the town.
  const sw = O[6], inX = sw[0] - (kind === "trench" ? 44 : 60), inY = sw[1] + 8;
  cgRoad(K, `M14 470 Q${inX - 50} ${inY - 10} ${inX} ${inY}`);
  if (kind === "trench") { K.poly("earth", [[sw[0] - 70, sw[1] - 10], [sw[0] - 10, sw[1] + 46], [sw[0] - 86, sw[1] + 52]], CGC.dirt, CGC.ink, 1.5); K.text(sw[0] - 58, sw[1] + 36, "Ravelin", 8.5, { bold: true }); }
  else { K.circ("earth", inX, inY, 30, CGC.gravel); if (kind === "royal" && info.menagerie !== false) { for (let a = 0; a < 360; a += 36) { const q = a * Math.PI / 180; K.path("bldg", `M${inX + 11 * Math.cos(q)} ${inY + 11 * Math.sin(q)} L${inX + 24 * Math.cos(q)} ${inY + 24 * Math.sin(q)}`, "none", CGC.ink2, 0.8); } K.circ("bldg", inX, inY, 11, CGC.grass, CGC.ink, 0.8); }
    K.circ("wall", inX, inY, 30, "none", CGC.stone, 6); K.text(inX, inY + 44, kind === "royal" ? "Barbican (beasts)" : "Barbican", 8.5, { bold: true }); }
  K.poly("floor", [[inX + 24, inY - 8], [sw[0] + 6, sw[1] - 6], [sw[0] + 8, sw[1] + 8], [inX + 26, inY + 8]], CGC.cobble, CGC.ink2, 0.8);
  cgTower(K, sw[0] - 10, sw[1] + 2, 10); cgTower(K, sw[0] + 14, sw[1] - 2, 10); K.text(sw[0] - 2, sw[1] + 24, "In", 9, { bold: true, color: CGC.red });
  info.notes.push("The way in is at the south-west corner: " + (kind === "trench" ? "past the ravelin" : "through the barbican") + ", over the causeway and between two gate towers, then along the outer lane. The way out is a separate gate in the east.");
  // Housing in the outer wall, clockwise. The south side breaks for the water gate.
  const wgx = IR.x + IR.w * 0.24, wg = [wgx, O[5][1] + (O[6][1] - O[5][1]) * ((wgx - O[5][0]) / (O[6][0] - O[5][0] || 1))];
  let bay = 0; const kinds = () => { const i = bay++; return i === 0 ? "Pub" : i % 6 === 3 ? "Store" : i % 11 === 7 ? (r() < 0.5 ? "Stable" : "Smith") : null; };
  const segs = [[O[0], O[1]], [O[1], O[2]], [O[2], O[3]], [O[3], O[4]], [O[4], O[5]], [O[5], wg, 22, 30], [O[7], O[0], 26, 22]];
  segs.forEach(([a, b, t1, t2]) => cgHomes(K, a, b, kinds, { rooms, trim: t1, trim2: t2 }));
  // The west strip between the walls: the mint (or the ordnance yard in a trench fortress, warehouses at a port).
  const wx = (Math.min(O[6][0], O[7][0]) + Math.min(I[6][0], I[7][0])) / 2 - 26, wyT = IR.y + IR.h * 0.44;
  cgBldg(K, wx, wyT, 52, Math.min(120, IR.h * 0.46), kind === "trench" ? [["Ordnance|store", 1.4], ["Powder", 1], ["Gun|carriages", 1]] : [["Coining|hall", 1.3], ["Melting|house", 1], ["Assay", 0.7], ["Strong|room", 0.8]], { vertical: true, rooms, title: kind === "trench" ? "Ordnance yard" : "Mint", deg: cgAng(O[7], O[0]) + 90 > 20 ? 2 : -2 });
  K.text(IR.x + 30, (O[6][1] + I[6][1]) / 2 + 2, water ? "Water lane (narrow)" : "Outer lane", 8, { italic: true });
  cgCart(K, IR.x + IR.w * 0.6, (O[5][1] + I[5][1]) / 2, 1);
  cgWall(K, cgD(O), 10);
  O.forEach((p, i) => { if (i === 6) return; const big = i === 0 || i === 2; cgTower(K, p[0], p[1], big ? 20 : 14, i === 1 || i === 3 ? "square" : "round", big ? (kind === "trench" ? null : "Battery") : null, 0, -28); });
  // Way out: the east wall, low down.
  const ex = cgLerp(O[3], O[4], 0.6); cgGate(K, ex[0], ex[1], false, false); K.text(ex[0] + 22, ex[1], "Out", 9, { bold: true, color: CGC.red, anchor: "start" });
  if (water) { // the water gate lines up with the inner gate; the ruler's own stair near the palace
    const wgy = wg[1], top = kind === "harbour" ? south + 34 : south + 4;
    cgWater(K, `M${wgx - 11} ${wgy + 10} L${wgx + 11} ${wgy + 10} L${wgx + 14} ${top + 40} L${wgx - 14} ${top + 42} Z`, "bldg");
    K.rect("tower", wgx - 23, wgy - 11, 46, 22, CGC.stoneL, CGC.stone, 2.5); if (rooms) K.text(wgx, wgy, "Water gate", 7, { halo: false });
    const rs = cgLerp(O[4], O[5], 0.35); K.rect("tower", rs[0] - 11, rs[1] - 10, 22, 20, CGC.stoneL, CGC.stone, 2.5); K.rect("floor", rs[0] - 7, rs[1] + 10, 14, (top + 34) - rs[1], CGC.timber, CGC.ink, 0.6); K.text(rs[0] + 16, rs[1] + 28, "Ruler's stair", 8, { italic: true, anchor: "start" });
  }
  // The inner ward. Open ground in the north-west (chapel, green, scaffold), the garrison along the north, the keep off-centre
  // towards the water, the palace between keep and water once the castle's established.
  const X = f => IR.x + IR.w * f, Y = f => IR.y + IR.h * f;
  cgFoot(K, `M${X(0.24)} ${Y(1)} Q${X(0.3)} ${Y(0.8)} ${X(0.44)} ${Y(0.72)}`); cgFoot(K, `M${X(0.24)} ${Y(1)} Q${X(0.12)} ${Y(0.7)} ${X(0.18)} ${Y(0.5)}`);
  cgBldg(K, X(0.04), Y(0.07), IR.w * 0.21, 30, [["Nave", 2], ["Chancel", 1]], { rooms, title: "Chapel", tpos: "below", deg: -2 });
  K.path("floor", `M${X(0.03)} ${Y(0.3)} Q${X(0.15)} ${Y(0.25)} ${X(0.29)} ${Y(0.31)} L${X(0.3)} ${Y(0.66)} Q${X(0.15)} ${Y(0.71)} ${X(0.03)} ${Y(0.65)} Z`, CGC.grass); cgTrees(K, r, X(0.04), Y(0.33), IR.w * 0.06, IR.h * 0.28, 3, 5);
  K.rect("floor", X(0.17) - 8, Y(0.4), 16, 12, CGC.timber, CGC.ink, 0.8); K.text(X(0.17), Y(0.4) + 22, "Scaffold site", 7.5, { italic: true }); K.text(X(0.18), Y(0.58), "Green", 10, { bold: true });
  cgBldg(K, X(0.03), Y(0.7), IR.w * 0.19, 32, old ? [["Tudor|house", 1], ["Tudor|house", 1], ["Gov.", 1]] : [["Governor", 1], ["Officers", 1]], { rooms });
  cgBldg(K, X(0.33), Y(0.06), IR.w * 0.47, 30, est ? [["Mess", 2], ["Guard", 1.5], ["Jewel vault|(doors)", 2.2], ["Dorms", 1.3]] : [["Mess", 2], ["Guardroom", 2], ["Dorms", 2]], { rooms, title: est ? "Garrison block (vault beneath)" : "Barracks", deg: 2 });
  const ks = Math.min(88, IR.w * 0.2), kx = X(0.53), ky = Y(0.36);
  cgKeep(K, kx, ky, ks, { rooms, label: est ? (old ? "Keep (armoury, records, observatory)" : "Keep (armoury, stores)") : "Keep (the lord's home)", roomNames: est ? ["Armoury", "Records"] : ["Great hall", "Chamber"] });
  K.text(X(0.4), Y(0.42), "Parade (gravel)", 9, { bold: true, italic: true });
  K.rect("floor", X(0.38), Y(0.52), 40, 28, "none", CGC.ink2, 0.8, 'stroke-dasharray="3 2"'); cgRock(K, r, X(0.38) + 12, Y(0.52) + 12, 5); cgRock(K, r, X(0.38) + 28, Y(0.52) + 18, 4); K.text(X(0.38) + 20, Y(0.52) + 38, "Ruins, ravens", 7.5, { italic: true });
  cgBldg(K, X(0.83), Y(0.24), IR.w * 0.14, 92, est ? [["Workshops", 1], ["Weapon|racks", 1], ["Powder", 0.8]] : [["Stores", 1], ["Armoury", 1]], { vertical: true, rooms, title: "Arsenal", deg: 3 });
  if (old) cgBldg(K, X(0.83), Y(0.67), IR.w * 0.13, 30, [["Hospital", 1]], { rooms, deg: 2 });
  else cgTrees(K, r, X(0.84), Y(0.66), IR.w * 0.1, 30, 4, 5);
  if (est) { cgBldg(K, X(0.33), Y(0.8), IR.w * 0.17, 28, [["Great|kitchen", 1]], { rooms }); cgBldg(K, X(0.55), Y(0.8), IR.w * 0.32, 28, [["Great hall", 1.4], ["Royal|rooms", 1], ["Throne|room", 0.9]], { rooms, title: "Palace", tpos: "below" }); }
  else { cgBldg(K, X(0.33), Y(0.8), IR.w * 0.2, 28, [["Kitchen", 1], ["Bakehouse", 1]], { rooms }); cgTrees(K, r, X(0.58), Y(0.78), IR.w * 0.25, 30, 6, 6); K.text(X(0.7), Y(0.92), "Orchard", 8, { italic: true }); }
  cgWall(K, cgD(I), 13);
  const iNames = names.slice(0, 8); info.towers = iNames.map((n, i) => ({ name: n, use: ["Strongpoint", "Prison", "Palace lodging", "Strongpoint", "Prison (the graffiti room)", "Gate", "Treasure, once", "Stores"][i] }));
  I.forEach((p, i) => { if (i === 5) return; const nx = [0, 0, 32, 36, 30, 0, -40, 0][i], ny = [-22, -22, -16, 0, 16, 0, 14, 24][i]; cgTower(K, p[0], p[1], i % 2 ? 13 : 15, i % 2 ? "square" : "round", iNames[i], nx, ny); });
  // Inner gate, straight above the water gate: prison above, torture below.
  const ig = [wgx, I[5][1] + (I[6][1] - I[5][1]) * ((wgx - I[5][0]) / (I[6][0] - I[5][0] || 1))];
  cgGate(K, ig[0], ig[1], true); K.text(ig[0] + 30, ig[1] + 20, "Inner gate (prison, torture)", 7.5, { anchor: "start", italic: true });
  if (water) K.path("label", `M${wgx - 4} ${wg[1] - 12} L${ig[0] - 2} ${ig[1] + 12}`, "none", CGC.red, 1.2, 'stroke-dasharray="3 2"');
  K.path("label", `M${sw[0] + 20} ${sw[1] - 6} Q${(sw[0] + ex[0]) / 2} ${(O[5][1] + I[5][1]) / 2 + 6} ${ex[0] - 14} ${ex[1]}`, "none", CGC.red, 1, 'stroke-dasharray="5 4"');
  info.layout = { towersInner: iNames, gateTower: names[5] };
}

function cgSea(K, r, age, names, info, rooms) {
  const j = m => (r() - 0.5) * 2 * m, est = age !== "young";
  K.rect("water", 0, 0, 900, 640, CGC.water); K.rect("water", 0, 0, 900, 640, "url(#cgwv)");
  const hx = j(30);
  K.poly("ground", [[0, 0], [900, 0], [900, 130], [560 + hx, 150], [480 + hx, 196], [470 + hx, 300], [468 + hx, 470], [410 + hx, 572], [250 + hx, 604], [146 + hx, 548], [136 + hx, 400], [168 + hx, 250], [220 + hx, 170], [0, 140]], CGC.grass);
  K.poly("ground", [[900, 130], [900, 640], [760, 640], [700, 500], [680, 360], [720, 230], [800, 160]], CGC.grass2);
  for (let i = 0; i < 6; i++) cgRock(K, r, [150, 430, 470, 140, 700, 690][i] + (i < 4 ? hx : 0), [560, 560, 200, 420, 520, 380][i], 9);
  K.text(800, 420, "Far headland", 11, { italic: true, bold: true }); K.rect("tower", 760, 250, 24, 24, CGC.stoneL, CGC.stone, 2.5); K.text(772, 238, "Beacon tower", 8.5, { italic: true });
  K.text(580, 480, "Harbour mouth", 12, { italic: true, color: "#2f5566", halo: false }); K.path("label", `M${452 + hx} 430 Q570 462 690 424`, "none", CGC.ink, 1.5, 'stroke-dasharray="4 3"'); K.text(570, 436, "boom chain", 8, { italic: true });
  cgShip(K, 590, 560, 1.2); cgShip(K, 70, 320); cgHouses(K, r, 560, 20, 320, 90, 30); K.text(720, 70, "Harbour town", 13, { bold: true, italic: true }); cgRoad(K, `M330 20 Q350 90 ${306 + hx} 150`); K.text(60, 100, "Land", 12, { italic: true, bold: true });
  K.path("earth", `M${196 + hx} 192 Q${320 + hx} 168 ${456 + hx} 208`, "none", CGC.trench, 16); K.text(236 + hx, 172, "Rock-cut ditch", 8.5, { italic: true });
  const pts = [[205, 232], [330, 222], [420, 238], [432, 452], [362, 522], [240, 520], [188, 420]].map(([x, y]) => [x + hx + j(8), y + j(8)]);
  K.poly("ground", pts, CGC.cobble); cgWall(K, cgD(pts), 10); K.path("wall", `M${pts[5][0]} ${pts[5][1]} L${pts[4][0]} ${pts[4][1]}`, "none", CGC.timber, 6, 'stroke-dasharray="6 3"');
  K.text((pts[5][0] + pts[4][0]) / 2, pts[5][1] + 20, "timber gallery (storm repair)", 7.5, { italic: true });
  pts.forEach((p, i) => { if (i !== 1) cgTower(K, p[0], p[1], 15, "round", names[i], i < 3 ? 0 : i === 3 ? 44 : -40, i < 3 ? -24 : 0); });
  cgGate(K, pts[1][0] - 12, pts[1][1] + 4, true); K.text(pts[1][0] - 12, pts[1][1] - 18, "Gate", 9, { bold: true });
  cgFoot(K, `M${pts[1][0] - 12} ${pts[1][1] + 18} Q${pts[1][0] - 30} 300 ${pts[1][0]} 380 Q${pts[1][0]} 440 ${pts[1][0] - 30} 505`);
  K.rot(4 + j(4), 370 + hx, 310, () => cgKeep(K, 332 + hx, 270, 78, { rooms, label: est ? "Keep (stores, cistern below)" : "Keep (on the rock)", roomNames: est ? ["Stores", "Records"] : ["Great hall", "Chamber"] }));
  cgBldg(K, 214 + hx, 252, 88, 68, est ? [["Hall", 1.4], ["Governor", 1]] : [["Garrison", 1.4], ["Captain", 1]], { vertical: true, rooms, deg: -5 });
  cgBldg(K, 208 + hx, 340, 70, 70, [["Toll vault", 1], ["Stores", 1]], { vertical: true, rooms, deg: 3 });
  cgBldg(K, 296 + hx, 402, 110, 32, [["Barracks", 1], ["Kitchen", 0.8]], { rooms, deg: -8 });
  K.rot(45, pts[3][0] - 10, pts[3][1] - 6, () => { K.rect("tower", pts[3][0] - 27, pts[3][1] - 21, 34, 30, CGC.stoneL, CGC.stone, 2.5); if (rooms) K.text(pts[3][0] - 10, pts[3][1] - 6, "Battery", 7, { halo: false }); });
  K.text(pts[3][0] + 44, pts[3][1] - 50, "boom windlass", 7.5, { italic: true, anchor: "start" });
  const sg = cgLerp(pts[5], pts[4], 0.45); K.rect("tower", sg[0] - 12, sg[1] - 10, 24, 22, CGC.stoneL, CGC.stone, 2.5); K.rect("floor", sg[0] - 8, sg[1] + 12, 16, 54, CGC.timber, CGC.ink, 0.7); K.text(sg[0] + 40, sg[1] + 74, "Sea gate & jetty", 8.5, { italic: true });
  info.towers = names.slice(0, 7).map((n, i) => ({ name: n, use: ["Lookout", "Gate", "Prison", "Battery (boom windlass)", "Storm side", "Sea gate", "Landward strongpoint"][i] }));
  info.notes.push("Sea on three sides; the only way in by land is across the rock-cut ditch. The battery works the boom chain across the harbour mouth; the beacon tower answers it from the far headland.");
}

function cgHill(K, r, names, info, rooms) {
  const j = m => (r() - 0.5) * 2 * m, cx = 450 + j(20), tilt = j(10);
  [[330, 250], [290, 215], [250, 182]].forEach(([rx, ry], i) => K.add("ground", `<ellipse cx="${cx}" cy="270" rx="${rx}" ry="${ry}" transform="rotate(${tilt.toFixed(1)} ${cx.toFixed(1)} 270)" fill="${i ? "none" : CGC.grass}" stroke="#9aa66a" stroke-width="1"${i ? ' stroke-dasharray="4 4"' : ""}/>`));
  cgHouses(K, r, 60, 548, 780, 74, 48); K.text(450, 604, "Market town", 13, { bold: true, italic: true }); cgRoad(K, `M440 640 Q420 580 520 540 Q640 500 600 462 Q560 432 ${cx + 20} 444`);
  const ring = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rx = 182 + j(18), ry = 136 + j(14); ring.push([cx + Math.cos(a) * rx, 262 + Math.sin(a) * ry]); }
  const moat = cgGrow(ring, 34); K.path("ground", cgSmooth(moat), CGC.grass2); cgTrees(K, r, cx - 200, 96, 400, 22, 16, 6); cgTrees(K, r, cx - 200, 400, 160, 22, 7, 6); cgTrees(K, r, cx + 50, 400, 150, 22, 6, 6);
  K.text(moat[8][0] - 14, moat[8][1] - 6, "Garden moat", 8.5, { anchor: "end", italic: true }); K.text(moat[8][0] - 14, moat[8][1] + 6, "(sluices to flood)", 7.5, { anchor: "end", italic: true });
  const wd = cgSmooth(ring); K.path("ground", wd, CGC.gravel); K.path("ground", wd, "url(#cggr)");
  const gate = ring[5], keepX = cx - 45 + j(30);
  cgFoot(K, `M${gate[0]} ${gate[1]} Q${gate[0] - 10} 340 ${keepX + 45} 250`);
  K.rot(j(4), keepX + 45, 195, () => cgKeep(K, keepX, 150, 90, { rooms, label: "Keep (the lord's home)" }));
  cgBldg(K, cx - 160, 160, 96, 88, [["Great hall", 2], ["Chapel", 1]], { vertical: true, rooms, title: "Hall range", tpos: "below", deg: -6 + j(3) });
  K.rect("tower", cx - 162, 282, 44, 44, CGC.stoneL, CGC.stone, 2.5); if (rooms) { K.text(cx - 140, 298, "Lord's", 7.5, { halo: false }); K.text(cx - 140, 310, "tower", 7.5, { halo: false }); }
  cgBldg(K, cx + 80, 160, 92, 96, [["Kitchen", 1.4], ["Larder", 1], ["Buttery", 1]], { vertical: true, rooms, deg: 7 + j(3) });
  cgBldg(K, cx + 58, 272, 104, 56, [["Stables", 1.6], ["Smithy", 1]], { rooms, deg: 4 + j(3) });
  K.rot(j(5), cx - 44, 318, () => { K.rect("floor", cx - 100, 282, 112, 72, CGC.grass); K.circ("floor", cx - 44, 318, 8, CGC.water, CGC.ink); K.rect("floor", cx - 100, 282, 112, 72, "none", CGC.ink, 1.5); K.text(cx - 44, 344, "Walled garden", 8, { italic: true }); });
  K.path("wall", wd, "none", CGC.stone, 11); K.path("wall", wd, "none", CGC.stoneL, 1.2, 'stroke-dasharray="2 4"');
  ring.forEach((p, i) => { if (i === 5) return; if (i % 3 === 0) cgTower(K, p[0], p[1], 14, "round", names[i / 3], 0, -22); });
  const sp = ring[2]; cgTower(K, sp[0], sp[1], 15, "square", "Strongpoint", 48, 0);
  cgGate(K, gate[0], gate[1], true); K.text(gate[0], gate[1] - 22, "Gatehouse", 9, { bold: true }); K.rect("floor", gate[0] - 8, gate[1] + 10, 16, 30, CGC.timber, CGC.ink, 0.8);
  K.poly("floor", [[gate[0] - 62, gate[1] + 42], [gate[0] + 66, gate[1] + 38], [gate[0] + 86, gate[1] + 96], [gate[0] - 74, gate[1] + 102]], "#e8dcbc", CGC.ink, 1);
  K.text(gate[0], gate[1] + 62, "Court yard", 10, { bold: true }); K.text(gate[0], gate[1] + 78, "carts, baggage, alms", 8, { italic: true }); cgCart(K, gate[0] - 44, gate[1] + 90, -5); cgCart(K, gate[0] + 56, gate[1] + 84, 12);
  info.towers = names.slice(0, 4).map((n, i) => ({ name: n, use: ["Watch", "Lord's private stair", "Stores", "Prison"][i] })); info.towers.push({ name: "Strongpoint", use: "Faces the road" });
  info.notes.push("The lord is often away; a small keeping staff holds the castle and the rooms stay shut until the travelling court arrives. The garden moat can be flooded through sluices, and doing so is a sign that war is coming.");
}

function cgFrontier(K, r, names, info, rooms) {
  const j = m => (r() - 0.5) * 2 * m;
  K.rect("ground", 0, 70, 900, 480, CGC.grass); K.rect("label", 330, 18, 240, 26, "#e9cfc4", CGC.red, 1); K.text(450, 31, "Enemy side", 12, { bold: true, color: CGC.red, halo: false });
  const fx = 600 + j(60); cgWater(K, "M0 556 C200 530 400 590 600 560 S820 540 900 560 L900 640 L0 640 Z"); K.text(300, 610, "The river", 13, { italic: true, color: "#2f5566", halo: false });
  K.poly("floor", [[fx, 552], [fx + 72, 548], [fx + 90, 640], [fx + 20, 640]], "#cfc29f"); K.text(fx + 50, 600, "Ford", 10, { bold: true, italic: true }); cgRoad(K, `M${fx + 50} 552 Q${fx + 20} 500 540 476`);
  const pal = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 - Math.PI / 2; pal.push([450 + Math.cos(a) * (290 + j(20)), 280 + Math.sin(a) * (180 + j(14))]); }
  const pd = cgSmooth(pal); K.path("earth", pd, "none", CGC.trench, 16); K.path("wall", pd, "none", CGC.timber, 5, 'stroke-dasharray="3 2"'); K.text(150, 88, "Palisade & ditch", 9, { anchor: "start", italic: true });
  const ring = cgRing(r, { x: 300, y: 160, w: 300, h: 190 }, 10); K.poly("ground", ring, CGC.gravel);
  const done = genInt(r, 3, 5); for (let i = 0; i < 8; i++) { const a = ring[i], b = ring[(i + 1) % 8], d = `M${a[0]} ${a[1]} L${b[0]} ${b[1]}`; if (i < done) cgWall(K, d, 10); else K.path("wall", d, "none", "#a99a80", 10, 'stroke-dasharray="14 8"'); }
  const un = ring[done]; K.rect("floor", un[0] - 18, un[1] - 10, 36, 80, "url(#cgsc)", CGC.timber, 0.8); K.text(un[0] + 24, un[1] + 80, "unfinished", 7.5, { italic: true, anchor: "start" });
  ring.forEach((p, i) => { if (i <= done && i % 2 === 0) cgTower(K, p[0], p[1], 15, "round"); });
  cgTower(K, 452, 118, 16, "square", "Strongpoint", 0, -24);
  K.rot(j(5), 450, 245, () => cgKeep(K, 410, 205, 80, { scaffold: true, rooms, label: "Keep (scaffolded)", roomNames: ["Garrison", "Captain"] }));
  cgBldg(K, 318, 182, 70, 70, [["Barracks", 1], ["Armoury", 0.8]], { vertical: true, rooms, deg: -4 + j(3) });
  cgBldg(K, 516, 178, 64, 48, [["Master|mason", 1]], { rooms, deg: 3 + j(3) });
  K.rect("floor", 512, 240, 74, 52, "#d9cbaa", CGC.ink, 0.6); for (let i = 0; i < 7; i++) K.rect("floor", 516 + genInt(r, 0, 56), 246 + genInt(r, 0, 34), 14, 10, CGC.stoneL, CGC.ink, 0.5); K.text(550, 302, "Masons' yard", 8, { italic: true });
  K.path("floor", "M470 372 Q540 362 610 378 Q616 424 580 436 Q500 440 474 420 Z", CGC.grass2); K.text(542, 404, "Muster field", 9, { bold: true });
  for (let i = 0; i < 6; i++) { const x = 340 + genInt(r, 0, 70), y = 300 + genInt(r, 0, 26); K.poly("floor", [[x, y + 14], [x + 9, y], [x + 18, y + 14]], "#efe6d0", CGC.ink, 0.7); } K.text(360, 348, "Tents", 7.5, { italic: true });
  const gp = pal[Math.round(9 / 2)]; cgGate(K, gp[0], gp[1], true, false); K.text(gp[0], gp[1] + 22, "Gate (trophies)", 9, { bold: true });
  cgHouses(K, r, 110, 486, 440, 50, 26); K.text(300, 520, "Camp town: smithies, traders", 11, { bold: true, italic: true }); cgCart(K, 560, 500, 20);
  info.towers = [{ name: "Strongpoint", use: "Faces the enemy" }, ...names.slice(0, 2).map((n, i) => ({ name: n, use: i ? "Finished, garrisoned" : "Half-built" }))];
  info.notes.push(`The stone ring is ${done} sides of 8 complete; the rest is a marked line and scaffolding. Timber is the weak point: it burns. The keep is caged in scaffolding but already garrisoned.`);
}

// ----- the dossier -----
const CG_SWORDS = [["Sword of State", "carried before the ruler; whoever bears it cannot be lied to in the ruler's presence"], ["Sword of Temporal Justice", "compels the truth of the law: a sworn witness touched by its flat cannot lie"], ["Sword of Spiritual Justice", "lays bare curses, possession and false faith"], ["Sword of Mercy", "point cut square; its blows subdue but never kill, and it can stay one execution a reign"]];
const CG_MACES = ["a ward against charm and fear for the bearer's company", "rings like a bell when the gates are threatened", "strikes as if blessed against the undead", "lets the ruler's bodyguard hear an order spoken anywhere in the castle"];
const CG_PRISONERS = [["a hostage king of a beaten realm", "lives in comfort with servants and hounds; may ride within a day's distance while a pledge-man stays as surety"], ["an accused sorcerer", "denies everything, says the books were burned; an astrological chart is carved into the cell wall"], ["a priest of a forbidden faith", "kept in solitary; carved prayers that later comfort another prisoner"], ["a foreign duke and poet", "held for years, writing; his verses are traded in the city"], ["a disgraced explorer", "has turned his rooms into a study and workshop, with his family"], ["a plotter caught with powder under the hall of government", "kept for questioning in the keep's basement"], ["two vanished children of the old royal line", "officially never held here at all"]];
const CG_HOOKS = ["The uprising: commoners gather at the gates, and a guard who won't fight opens them.", "The travelling court arrives: hundreds of followers, carts in the court yard, the poor at the gate for alms.", "Execution day: a procession out of the gates to the scaffold hill, and a rescue planned in the crowd.", "A menagerie beast is loose on the wall walk.", "Someone has learned tonight's answer to the locking ceremony.", "The moat is being flooded again. Everyone knows what that means.", "The scaffolding on one tower gives a way up the wall after dark.", "A prisoner has gone, down a rope smuggled in inside a barrel of wine.", "The treasury keeper charges a fee to see the regalia, and a visitor came back twice.", "A warder died in post, and the governor has kept the price of his place."];
function cgDossier(r, o, info) {
  const kind = info.kind, royal = kind === "royal" || kind === "harbour", est = info.age !== "young";
  const D = info.dossier = [];
  D.push(["The castle", [`${info.name}, held for ${info.ruler}. ${est ? "The keep was the royal home once; now the palace stands between it and the water, and the keep is the armoury, storehouse, treasury and state prison." : "The keep is still the lord's home: hall, chamber and chapel, with the kitchen outside it."}`, ...info.notes]]);
  D.push(["Towers", info.towers.map(t => `${t.name}: ${t.use}.`)]);
  const chief = cgPerson(r), n = kind === "frontier" ? genInt(r, 60, 120) : kind === "hill" ? genInt(r, 8, 16) : genInt(r, 24, 40);
  const pw = cgPick(r, ["the keys", "the lantern", "the bell", "the seal"]);
  D.push(["Garrison and ceremony", [`${kind === "frontier" ? "Soldiers" : "Warders"}: about ${n}, under ${kind === "frontier" ? "a captain" : "the chief warder"} ${chief}. ${kind === "frontier" || kind === "hill" ? "" : "Veterans only, with their families in the homes built into the outer wall. Posts were once bought: the money came back on retirement, but the governor kept it if the holder died in post. Their toast: \"May you never die a warder.\""}`,
    `Locking the gates each night: "Halt! Who comes there?" "${pw[0].toUpperCase() + pw.slice(1)}." "Whose ${pw.slice(4)}?" "${info.ruler}'s ${pw.slice(4)}." "Pass, ${info.ruler}'s ${pw.slice(4)}. All's well." Anyone who knows it can bluff a gate.`]]);
  if (kind !== "hill" && kind !== "frontier") {
    const keeper = cgPerson(r), lax = r() < 0.4, drag = o.dragon === "yes" || (o.dragon !== "no" && royal && est), dr = drag ? cgDraw(r, cgFromTag("true-dragon"), 1)[0] : null;
    const tr = [`The vault sits ${kind === "sea" ? "in the toll vault by the hall" : "under the garrison block, behind massive doors, with a sentry at the door"}. Keeper: ${keeper}${lax ? ", who lets visitors see (even touch) the treasure for a fee" : ""}.`];
    if (dr) tr.push(`Guardian: the true dragon ${dr.title}, bound to the crown, laired below the vault. The realm shows it in its arms.`);
    else if (drag) tr.push("Guardian: a true dragon bound to the crown (tag one True Dragon in the bestiary to name it).");
    tr.push(`Past theft: ${cgPerson(r)} talked their way in, grabbed the crown and ran; caught at the gate, then pardoned by ${info.ruler} and given lands.`);
    D.push(["Treasury", tr]);
  }
  if (royal && (o.regalia === "yes" || (o.regalia !== "no" && est))) {
    const swords = CG_SWORDS.map(([n2, p]) => `${n2}: ${p}.`); if (r() < 0.5) swords.splice(1, 0, `Sword of State of ${cgPick(r, CG_REALMS)}: carried for the kingdom this crown absorbed.`);
    D.push(["Regalia", [...swords, `The maces of the bodyguard: ${cgPick(r, CG_MACES)}.`, "They come out for coronations and great ceremonies: the moment they can be seen, stolen or used. Losing one is a crisis for the realm."]]);
  }
  if ((o.menagerie === "yes" || (o.menagerie !== "no" && royal && est))) {
    const beasts = cgDraw(r, cgFromTag("beast"), genInt(r, 1, 3)), beh = cgDraw(r, cgFromTag("behemoth"), 1), m = [];
    [...beasts, ...beh].forEach((b, i) => { const giver = `${cgPick(r, ["the king", "the queen", "the prince", "the merchant council"])} of ${cgPick(r, CG_REALMS)}`;
      m.push(`${b.title}${i >= beasts.length ? " (behemoth)" : ""}: a gift from ${giver}, named ${cgPick(r, CG_FIRST)} after ${r() < 0.5 ? "the old queen" : "a great lord"}; if it dies, they say its namesake follows. ${cgPick(r, ["The keepers feed it wrong.", "It once got out onto the wall walk.", "Visitors pay a penny to see it.", "An artist's drawing of its arrival hangs in the hall.", "It mauled a visitor who reached through the bars."])}`); });
    if (!m.length) m.push("No Beast or Behemoth creatures in the bestiary yet: tag some and roll again.");
    D.push(["Menagerie (in the barbican)", m]);
  }
  if (kind !== "frontier") D.push(["Prisoners", cgDraw(r, CG_PRISONERS, kind === "hill" ? 1 : genInt(r, 2, 3)).map(([who, how], i) => `${who}, in ${(info.towers[i + 1] || info.towers[0]).name}: ${how}.`).concat([`Graffiti to find: ${cgPick(r, ["a name and a date, and under it a map of the drains", "a carved prayer that works as a minor ward", "a star chart that is really a cipher", "a cluster of names round a window, marking a shared faith"])}.`, `The castle's first prisoner escaped down a rope smuggled in inside a wine barrel.`])]);
  if (royal || kind === "trench") D.push(["Law and the city", [`The liberties: the castle's own land outside the walls, beaten round every year by children with sticks. Crimes just over the line come to the castle's court.`, kind === "harbour" || kind === "royal" ? `The governor's toll: a share of the cargo of every ship entering the city, now a ceremonial barrel. A living for smugglers.` : `The governor takes a toll on every cart through the gates.`, `Executions are public on the scaffold hill outside the moat; the highest ranks die privately on the green by the chapel.`]]);
  D.push(["Hooks", cgDraw(r, CG_HOOKS, 3)]);
}
function cgDossierHtml(info) { return info.dossier.map(([h, items]) => `<h3>${esc(h)}</h3><ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`).join(""); }
function cgDossierMd(info) { return info.dossier.map(([h, items]) => `## ${h}\n\n${items.map(x => "- " + x).join("\n")}`).join("\n\n"); }

// ----- the page -----
function viewCastleSiteGen(camp) {
  if (!CG.o) CG.o = cgDefaults(); const o = CG.o;
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${String(o[k]) === String(v) ? "on" : ""}" data-act="cgopt" data-k="${k}" data-v="${v}" aria-pressed="${String(o[k]) === String(v)}">${l}</button>`).join("")}</div>`;
  const fixedAge = o.kind === "hill" || o.kind === "frontier";
  return `<section class="page genpage"><a href="${genH(camp)}" class="vback">← Generator</a><h1>🏯 Castle grounds</h1>
    <p class="muted">A whole castle site, built from the Tower of London notes: lopsided rings of walls, named towers, in at one corner and out at another, homes built into the outer wall, every building with its rooms, and the moat or what stands in for it. Beside it, the GM's dossier: towers, garrison and password, treasury, menagerie, regalia, prisoners and hooks.</p>
    <div class="genlayout"><div class="genopts">
      <label><span>Kind</span><select id="cg-kind">${CG_KINDS.map(([v, l]) => `<option value="${v}"${o.kind === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select><small class="muted">${esc((CG_KINDS.find(k => k[0] === o.kind) || CG_KINDS[0])[2])}</small></label>
      <label><span>Age <small class="muted">${fixedAge ? "young only: the keep is still the home" : "young: the keep is the home; established: a palace by the water, the keep turns armoury"}</small></span>${fixedAge ? "" : seg("age", CG_AGES)}</label>
      <label><span>Menagerie <small class="muted">1 to 3 Beasts and a Behemoth from your bestiary</small></span>${seg("menagerie", [["auto", "Auto"], ["yes", "Yes"], ["no", "No"]])}</label>
      <label><span>Regalia <small class="muted">the swords and maces as magic items</small></span>${seg("regalia", [["auto", "Auto"], ["yes", "Yes"], ["no", "No"]])}</label>
      <label><span>True dragon <small class="muted">guarding the vault</small></span>${seg("dragon", [["auto", "Auto"], ["yes", "Yes"], ["no", "No"]])}</label>
      <label class="genchk"><input type="checkbox" data-act="cgchk" data-k="rooms"${o.rooms !== false ? " checked" : ""}> <span>Room names <small class="muted">inside every building</small></span></label>
      <button class="btn" data-act="cgroll">🎲 New castle</button>
      <label><span>Seed</span><input id="cg-seed" type="number" value="${o.seed}"></label><hr>
      <label><span>Name</span><input id="cg-name" type="text" value="${esc(o.name || "")}" placeholder="Rolled with the seed"></label>
      <button class="btn" data-act="cgsave">Save as a hidden location</button>
      <button class="btn ghost" data-act="cgcopy">Copy the dossier</button>
      <p class="muted small">The location is hidden from players; it keeps the map and the dossier together in the library.</p>
    </div><div class="genpreview"><div class="cgmap${CG.big ? " big" : ""}" id="cg-map"></div><div class="acts"><button class="btn ghost small" data-act="cgbig">${CG.big ? "Fit to the page" : "Bigger"}</button></div><div class="cgdoss" id="cg-doss"></div></div></div></section>`;
}
function cgRender() { const m = document.getElementById("cg-map"), d = document.getElementById("cg-doss"); if (!m || !CG.o) return;
  try { CG.info = genCastleSite(CG.o); m.innerHTML = CG.info.svg; if (d) d.innerHTML = `<h2 class="sect">Dossier <span class="muted small">GM only</span></h2>${cgDossierHtml(CG.info)}`; }
  catch (e) { console.error(e); m.innerHTML = `<p class="muted">That castle didn't draw. Try another seed.</p>`; } }
document.addEventListener("click", async ev => {
  const el = ev.target.closest && ev.target.closest("[data-act^=cg]"); if (!el || !CG.o) return; const a = el.dataset.act, o = CG.o;
  if (a === "cgopt") { o[el.dataset.k] = el.dataset.v; el.parentElement.querySelectorAll("button").forEach(x => { x.classList.toggle("on", x === el); x.setAttribute("aria-pressed", x === el); }); cgRender(); return; }
  if (a === "cgchk") { o[el.dataset.k] = el.checked; cgRender(); return; }
  if (a === "cgroll") { o.seed = genSeed(); const s = document.getElementById("cg-seed"); if (s) s.value = o.seed; cgRender(); return; }
  if (a === "cgbig") { CG.big = !CG.big; const m = document.getElementById("cg-map"); if (m) m.classList.toggle("big", CG.big); el.textContent = CG.big ? "Fit to the page" : "Bigger"; return; }
  if (a === "cgcopy") { if (!CG.info) return; try { await navigator.clipboard.writeText(`# ${CG.info.name}\n\n${cgDossierMd(CG.info)}`); toast("Dossier copied"); } catch (e) { toast("Couldn't copy here.", "bad"); } return; }
  if (a === "cgsave") { if (!CG.info || !S.db) return; const id = newId(), now = new Date().toISOString(), info = CG.info;
    const doc = { title: info.name, type: "location", tags: [], hidden: true, image: genUrl(info.svg), body: `*${(CG_KINDS.find(k => k[0] === info.kind) || CG_KINDS[0])[1]}${info.kind === "hill" || info.kind === "frontier" ? "" : ", " + info.age}. Castle grounds seed ${CG.o.seed}.*\n\n${cgDossierMd(info)}`, townId: null, created: now, updated: now };
    el.disabled = true; const ok = await safeWrite(async () => { await S.db.doc("entries/" + id).set(doc); }, "Saved as a hidden location"); el.disabled = false; if (ok) { S.entries.set(id, doc); location.hash = "entry-" + id; } return; }
});
document.addEventListener("change", ev => { if (!CG.o || !ev.target) return; const t = ev.target;
  if (t.id === "cg-seed") { CG.o.seed = Math.max(1, Math.round(Number(t.value)) || 1); cgRender(); }
  if (t.id === "cg-kind") { CG.o.kind = t.value; const p = t.closest(".genpage"); if (p) { const box = document.createElement("div"); box.innerHTML = viewCastleSiteGen(location.hash.startsWith("#gen-") ? location.hash.slice(5).split("/")[0] : ""); const no = box.querySelector(".genopts"), oo = p.querySelector(".genopts"); if (no && oo) oo.replaceWith(no); } cgRender(); }
  if (t.id === "cg-name") { CG.o.name = t.value.trim(); cgRender(); } });
new MutationObserver(() => { const m = document.getElementById("cg-map"); if (m && !m.firstChild) cgRender(); }).observe(document.documentElement, { childList: true, subtree: true });
