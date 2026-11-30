// ===== Live maps: pictures drawn on this device from the map's plan, only for what's on screen =====
// A live map (a building from the generators, a player base) stores its plan (page.gen) and, for each of its pictures,
// which part of the plan it is: obj.rc (the yard, a floor, the roof) or obj.fa (a piece of furniture, by its id in the
// furniture library). Nothing is drawn ahead of time or uploaded: syncing moves only the plan.
//
// How it's drawn (the way tiled map engines and games do it):
// - Culling: the board only asks for pictures near the screen (vCull, vImgAttr); the rest have no picture at all.
// - Vector rasterising: each picture goes to the browser as an SVG, which its compositor rasterises in tiles on its own
//   threads at whatever zoom the board is at, so it's crisp zoomed in and costs nothing until it's seen.
// - Caching: a plan is turned into pictures once (genPage) and the SVGs kept, least recently used let go past a budget.
// - Players get a copy of the plan without room names or secret doors (server.js genPublic): it draws the same pictures.
const LIVE = { plans: new Map(), bytes: 0, furl: new Map(), lib: null, libMap: null };
const LIVE_SVG = "data:image/svg+xml;charset=utf-8,";
const liveBudget = () => ((navigator.deviceMemory || 8) <= 4 ? 24 : 80) * 1048576; // SVG text kept in memory
function liveHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ":" + s.length; }

// A plan's pictures, by rc: drawn once, kept while there's room.
function livePlan(gen) {
  const k = liveHash(JSON.stringify(gen)); let e = LIVE.plans.get(k);
  if (e) { LIVE.plans.delete(k); LIVE.plans.set(k, e); return e; }
  e = { k, svg: new Map(), url: new Map(), bytes: 0 };
  try { const { page } = genPage(gen, { live: true }); page.objs.forEach(o => { if (o.rc && o._svg) { e.svg.set(o.rc, o._svg); e.bytes += o._svg.length; } }); }
  catch (err) { console.warn("Couldn't draw the map's plan", err); }
  LIVE.plans.set(k, e); LIVE.bytes += e.bytes;
  for (const [ok, old] of LIVE.plans) { if (LIVE.bytes <= liveBudget() || LIVE.plans.size <= 2) break; if (ok === k) continue; old.url.forEach(u => URL.revokeObjectURL(u)); LIVE.bytes -= old.bytes; LIVE.plans.delete(ok); }
  return e;
}
// The furniture library by id (it changes rarely: looked up again when it does).
function liveFurn(id) {
  const lib = genFurnLib(); if (LIVE.lib !== lib) { LIVE.lib = lib; LIVE.libMap = new Map(lib.map(a => [a.id, a])); }
  const a = LIVE.libMap.get(id); if (!a) return "";
  if (!String(a.src).startsWith(LIVE_SVG)) return a.src || ""; // (an uploaded picture: as it is)
  const was = LIVE.furl.get(id); if (was && was.src === a.src) return was.url; if (was) URL.revokeObjectURL(was.url);
  const url = URL.createObjectURL(new Blob([decodeURIComponent(a.src.slice(LIVE_SVG.length))], { type: "image/svg+xml" })); LIVE.furl.set(id, { src: a.src, url }); return url;
}
// What an object on the board shows: its own picture, or one drawn from the plan.
function vObjSrc(o, p) {
  if (o.img) return o.img;
  if (liveIsTown(o)) { const cur = typeof vPageNow === "function" && vPageNow(); return (cur && liveTownGet(cur.id, o)) || ""; }
  if (o.fa) return liveFurn(o.fa);
  if (o.rc) { if (!p) { const cur = typeof vPageNow === "function" && vPageNow(); p = cur && cur.p; } if (!p || !p.gen) return "";
    const e = livePlan(p.gen); let u = e.url.get(o.rc); if (u) return u; const svg = e.svg.get(o.rc); if (!svg) return "";
    u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); e.url.set(o.rc, u); return u; }
  return "";
}
const vIsLive = p => !!(p && (p.objs || []).some(o => o.rc));
// A generated building as it's kept on a live map: its plan written out (so players can be given it without its secrets,
// and so it's the same however the generator changes later), from whatever the generator made.
function liveGen(o) {
  const g = genKeep(o); if (g.custom) return g;
  const B = genBuilding(o); return Object.assign(g, { type: "custom", from: o.type, size: "custom", custom: gedFromB(B, true) });
}
// (What's kept of a live page's objects: the plan's own drawings aren't.)
function liveStrip(page) { (page.objs || []).forEach(o => { delete o._svg; }); return page; }

// ----- Live towns and cities -----
// A town map keeps its finished layout (page.town.layout: the town's grid and everything drawn on it, gzipped) and each
// building's plan written out (page.town.plans). Nothing is regenerated: the town stays exactly as it was made.
// Its pictures: ground in 32-square tiles (rc "tt", obj.vb), each building's roof (rc "roof", obj.bld), the insides of
// buildings someone has gone into (obj.rcb + rc), and one simple picture of the whole town for far out (rc "far").
// These are drawn a few at a time between frames, nearest the middle of the screen first, so panning never stalls.
const LIVE_TA = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
async function liveGz(text) { const s = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")); const b = new Uint8Array(await new Response(s).arrayBuffer()); let out = ""; for (let i = 0; i < b.length; i += 32768) out += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(out); }
async function liveGunzip(b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
// The layout as text: typed arrays and sets kept as what they are; buildings without their own settings (those are the plans).
async function liveTownPack(T) {
  const skip = new Set(["reach2", "wagon", "_boats"]), o = {};
  for (const [k, v] of Object.entries(T)) if (!skip.has(k)) o[k] = k === "buildings" ? v.map(b => { const c = Object.assign({}, b); if (b.o) { const B = tnB(b.o); c.sh = { W: B.W, H: B.H, wings: B.F.wings && B.F.wings.length ? B.F.wings : null }; } delete c.o; return c; }) : v;
  const json = JSON.stringify(o, (k, v) => v instanceof Set ? { $set: [...v] } : v instanceof Map ? { $map: [...v] } : ArrayBuffer.isView(v) ? { $ta: v.constructor.name, a: Array.from(v) } : v);
  return { gz: await liveGz(json), v: 1 };
}
async function liveTownUnpack(L) {
  const json = await liveGunzip(L.gz);
  return JSON.parse(json, (k, v) => v && typeof v === "object" ? (v.$set ? new Set(v.$set) : v.$map ? new Map(v.$map) : v.$ta && LIVE_TA[v.$ta] ? LIVE_TA[v.$ta].from(v.a) : v) : v);
}
LIVE.towns = new Map(); // layout text → its town (a promise while it's unpacked)
function liveTown(p) { const L = p && p.town && p.town.layout; if (!L || !L.gz) return null; const k = L.gz.length + ":" + L.gz.slice(0, 64) + L.gz.slice(-64);
  let e = LIVE.towns.get(k); if (!e) { e = { T: null, p: liveTownUnpack(L).then(T => (e.T = T)).catch(err => { console.warn("Couldn't open the town's layout", err); }) }; LIVE.towns.set(k, e); if (LIVE.towns.size > 3) LIVE.towns.delete(LIVE.towns.keys().next().value); }
  return e; }
// A building's plan on a town map, as a generator plan.
const liveTownPlan = (p, bid) => p && p.town && p.town.plans && p.town.plans[bid];
LIVE.bld = new Map(); // plan → its building, for roofs
function liveBuilding(gen) { const k = liveHash(JSON.stringify(gen)); let B = LIVE.bld.get(k); if (!B) { B = genBuilding(gen); LIVE.bld.set(k, B); if (LIVE.bld.size > 400) LIVE.bld.delete(LIVE.bld.keys().next().value); } return B; }
// Pictures of a town that take a moment: drawn in the queue below.
const liveIsTown = o => o && (o.rc === "tt" || o.rc === "far" || (o.rc === "roof" && o.bld) || o.rcb);
// Each picture goes to the browser as an SVG: its compositor rasterises it in tiles at whatever zoom the board is at
// (measured: far fewer stalls than drawing bitmaps here, which costs an encode per tile and again at each zoom level).
const liveBucket = () => 1;
LIVE.turl = new Map(); LIVE.tbytes = 0; // page|object|level → { url, bytes }, least recently used first
const liveTKey = (pid, o, ppc) => pid + "|" + (o.rc === "tt" ? "tt" + o.vb.join(",") : o.rc === "far" ? "far" : o.rcb ? "b" + o.rcb + o.rc : "roof" + o.bld) + (o.rc === "far" ? "" : "@" + ppc);
function liveTownGet(pid, o, ppc) { if (ppc == null && o.rc !== "far") ppc = liveBucket();
  const k = liveTKey(pid, o, ppc), e = LIVE.turl.get(k); if (e) { LIVE.turl.delete(k); LIVE.turl.set(k, e); } return e ? e.url : null; }
function liveTownPut(pid, o, url, ppc, bytes) { const k = liveTKey(pid, o, ppc), was = LIVE.turl.get(k); if (was) LIVE.tbytes -= was.bytes; LIVE.turl.set(k, { url, bytes: bytes || 0 }); LIVE.tbytes += bytes || 0;
  const cap = ((navigator.deviceMemory || 8) <= 4 ? 40 : 120) * 1048576; // (SVG text) let guard = LIVE.turl.size;
  for (const [ok, oe] of LIVE.turl) { if (LIVE.tbytes <= cap || guard-- <= 0) break; if (ok === k || document.querySelector(`img.vobj[src="${oe.url}"]`)) continue; LIVE.turl.delete(ok); LIVE.tbytes -= oe.bytes; URL.revokeObjectURL(oe.url); } }
async function liveTownDraw(pid, p, o, ppc) {
  const ras = svg => svg ? { url: URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), bytes: svg.length * 2 } : null;
  if (o.rc === "roof") { const g = liveTownPlan(p, o.bld); if (!g) return null; return ras(genRoofSvg(liveBuilding(g), g.seed)); }
  if (o.rcb) { const g = liveTownPlan(p, o.rcb); if (!g) return null; return ras(livePlan(g).svg.get(o.rc)); }
  const e = liveTown(p); if (!e) return null; const T = e.T || await e.p; if (!T) return null;
  if (o.rc === "tt") return ras(tnTerrainSvg(T, GEN_PX, o.vb));
  if (o.rc === "far") { const url = await liveTownFar(T, url => { const old = liveTownGet(pid, o); liveTownPut(pid, o, url, 0, T.W * T.H * liveFarK() ** 2 * 4); document.querySelectorAll(`img.vobj[data-oid="${o.id}"]`).forEach(el => el.setAttribute("src", url)); if (old) setTimeout(() => URL.revokeObjectURL(old), 2000); });
    return url ? { url, bytes: T.W * T.H * liveFarK() ** 2 * 4 } : null; }
  return null;
}
// Far out: the whole town in one picture. First a quick one straight from the grid (ground by colour, each roof its shape),
// then, in the background, the real ground drawn small tile by tile over it (a coarse level of detail, like a map's
// zoomed-out tiles), swapped in when it's done.
const liveFarK = () => (navigator.deviceMemory || 8) <= 4 ? 4 : 8;
function liveFarRoofs(g, T, k) {
  const roofs = ["#7a3b2e", "#6b4a3a", "#55585f", "#6e5440", "#5e3a32"];
  (T.buildings || []).forEach((b, i) => { const sh = b.sh || { W: b.w, H: b.h, wings: null }, tf = vgTurn(b.k || 0, sh.W, sh.H);
    (sh.wings && sh.wings.length ? sh.wings : [{ x: 0, y: 0, w: sh.W, h: sh.H }]).forEach(wg => { const R = tnRectTurn(tf, wg), x = (b.x + R.x) * k, y = (b.y + R.y) * k, w = R.w * k, h = R.h * k;
      g.fillStyle = "rgba(20,25,10,.35)"; g.fillRect(x + k * 0.2, y + k * 0.3, w, h);
      g.fillStyle = roofs[i % roofs.length]; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,240,210,.10)"; if (w >= h) g.fillRect(x, y, w, h / 2); else g.fillRect(x, y, w / 2, h);
      g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = Math.max(1, k / 6); g.strokeRect(x, y, w, h); }); });
}
async function liveTownFar(T, done) {
  const k = liveFarK(), cv = document.createElement("canvas"); cv.width = T.W * k; cv.height = T.H * k; const g = cv.getContext("2d");
  const col = { [TNT.GRASS]: "#5d7a3a", [TNT.FIELD]: "#8a8a48", [TNT.STREET]: "#a89a80", [TNT.ROAD]: "#9c8c70", [TNT.LANE]: "#968872", [TNT.RING]: "#a89a80", [TNT.PLAZA]: "#b4a68a", [TNT.MARKET]: "#b9aa8a", [TNT.YARD]: "#6c7f45", [TNT.CROSS]: "#b4a68a",
    [TNT.WATER]: "#3f6f8f", [TNT.QUAY]: "#8d8a80", [TNT.BRIDGE]: "#8b7355", [TNT.WALL]: "#6f6a62", [TNT.TOWER]: "#5f5a52", [TNT.CWALL]: "#7a756c", [TNT.GATEB]: "#8c8478", [TNT.CHURCH]: "#9a9285", [TNT.HILL]: "#6b8445", [TNT.BAILEY]: "#8a8070", [TNT.PEN]: "#7d6b4a", [TNT.BUILD]: "#6c7f45" };
  const img = new ImageData(T.W, T.H), d = img.data, rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], cache = {};
  for (let i = 0; i < T.W * T.H; i++) { const c = cache[T.G[i]] || (cache[T.G[i]] = rgb(col[T.G[i]] || "#5d7a3a")); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; }
  const sm = document.createElement("canvas"); sm.width = T.W; sm.height = T.H; sm.getContext("2d").putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(sm, 0, 0, cv.width, cv.height); sm.width = sm.height = 0;
  liveFarRoofs(g, T, k);
  const blob = await new Promise(res => cv.toBlob(res, "image/png"));
  if (done) liveFarRefine(T, cv, g, k, done); else cv.width = cv.height = 0;
  return blob ? URL.createObjectURL(blob) : "";
}
// The background part: the real ground, a tile at a time when the page is idle, then the roofs again on top.
function liveFarRefine(T, cv, g, k, done) {
  const tiles = []; for (let y = 0; y < T.H; y += 32) for (let x = 0; x < T.W; x += 32) tiles.push([x, y, Math.min(32, T.W - x), Math.min(32, T.H - y)]);
  const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(() => f({ timeRemaining: () => 12 }), 30));
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const step = async dl => { while (tiles.length && dl.timeRemaining() > 6) { const vb = tiles.shift(); try { const u = URL.createObjectURL(new Blob([tnTerrainSvg(T, k, vb)], { type: "image/svg+xml" })); const im = await load(u); g.drawImage(im, vb[0] * k, vb[1] * k, vb[2] * k, vb[3] * k); URL.revokeObjectURL(u); } catch (e) { } }
    if (tiles.length) { idle(step); return; }
    liveFarRoofs(g, T, k); cv.toBlob(b => { cv.width = cv.height = 0; if (b) done(URL.createObjectURL(b)); }, "image/png"); };
  idle(step);
}
// The queue: pictures the board wants, drawn nearest the middle of the screen first, about 8 ms of work a frame.
LIVE.q = new Map(); LIVE.running = false;
function liveWant(el, o, pid, p, ppc) { if (!el) return; const was = LIVE.q.get(el); if (was && was.ppc === ppc) return; LIVE.q.set(el, { o, pid, p, ppc }); if (!LIVE.running) { LIVE.running = true; requestAnimationFrame(liveRun); } }
async function liveRun() {
  const t0 = performance.now(), R = typeof vViewRect === "function" && vViewRect(0); const mid = R ? [R[0] + R[2] / 2, R[1] + R[3] / 2] : [0, 0];
  while (LIVE.q.size && performance.now() - t0 < 8) {
    let best = null, bd = Infinity; for (const [el, j] of LIVE.q) { if (!el.isConnected) { LIVE.q.delete(el); continue; } const o = j.o, d = o.far ? -1 : Math.hypot(o.x + o.w / 2 - mid[0], o.y + o.h / 2 - mid[1]); if (d < bd) { bd = d; best = el; } }
    if (!best) break; const j = LIVE.q.get(best); LIVE.q.delete(best);
    let url = liveTownGet(j.pid, j.o, j.ppc); if (!url) { let r = null; try { r = await liveTownDraw(j.pid, j.p, j.o, j.ppc); } catch (e) { console.warn(e); } if (r && r.url) { url = r.url; liveTownPut(j.pid, j.o, url, j.ppc, r.bytes); } }
    if (url && best.isConnected) { best.setAttribute("src", url); best.dataset.ppc = j.ppc || ""; }
  }
  if (LIVE.q.size) requestAnimationFrame(liveRun); else LIVE.running = false;
}
