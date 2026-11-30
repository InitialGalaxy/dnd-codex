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
  const B = genBuilding(o); return Object.assign(g, { type: "custom", from: o.type, size: "custom", custom: gedFromB(B) });
}
// (What's kept of a live page's objects: the plan's own drawings aren't.)
function liveStrip(page) { (page.objs || []).forEach(o => { delete o._svg; }); return page; }
