// DnD Codex server: run with "node server.js" (or double-click "Start DnD Codex.bat").
// Serves the codex to this computer and to any phone or computer on the same network, and keeps them in sync.
// Everything is saved in this folder: library.json (same format as an exported library file), images/, backups/.
// No installs needed beyond Node.js itself.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { exec } = require("child_process");

const DIR = __dirname;
const LIB = path.join(DIR, "library.json"), IMG = path.join(DIR, "images"), BAK = path.join(DIR, "backups");
const PAGE = path.join(DIR, "DnD Codex.html");
const START_PORT = Number(process.env.PORT || process.argv[2]) || 3210;
// A second door, only reachable from this computer, that Tailscale Funnel points at. Everything that comes in
// through it is treated as coming from the internet: never the GM by default, and passwords are always needed.
const PUBLIC_PORT = Number(process.env.PUBLIC_PORT) || 3290;
const USE_FUNNEL = !/^(0|no|off|false)$/i.test(String(process.env.FUNNEL || "on"));
const KEEP_BACKUPS = 14;
const CONF = path.join(DIR, "codex-config.json");

// ---------- who is connecting: the GM (this computer, or anyone with the GM password) or a player ----------
// Players see everything except entries and books marked hidden, and can only change characters.
let conf = { pinHash: "", playerHash: "", sessions: {} };
try { conf = Object.assign(conf, JSON.parse(fs.readFileSync(CONF, "utf8"))); } catch (e) {}
const saveConf = () => { try { fs.writeFileSync(CONF, JSON.stringify(conf, null, 1)); } catch (e) { console.error("  Couldn't save codex-config.json: " + e.message); } };
const hashPin = pin => crypto.createHash("sha256").update("dnd-codex:" + String(pin)).digest("hex");
// From the internet: anything through the Funnel door. This computer: loopback on the main door only.
const isPublic = req => req.socket.localPort === PUBLIC_PORT;
const isLocal = req => !isPublic(req) && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
// Who's knocking, for counting wrong passwords. Through Funnel the connection comes from Tailscale on this computer,
// which passes the visitor's address along; that header is only trusted on the Funnel door.
const clientAddr = req => isPublic(req) ? (String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "internet") : req.socket.remoteAddress;
// Players need the player password from the internet always, and on the home network once one is set.
const playerPwNeeded = req => isPublic(req) || !!conf.playerHash;
const cookie = (req, k) => { const m = String(req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + k + "=([^;]+)")); return m ? decodeURIComponent(m[1]) : ""; };
function roleOf(req) {
  if (isLocal(req)) return "gm";
  const t = cookie(req, "codex_session"), sess = t && conf.sessions[t];
  return sess ? sess.role : "";
}
const PLAYER_SETTINGS = new Set(["harvest", "dictionary", "vttconds", "vttlights", "spellfx", "mashers"]);
function playerSees(p, doc) {
  const [col, id] = p.split("/");
  if (col === "entries" || col === "books") return !!doc && !doc.hidden;
  if (col === "characters") return !!doc && !doc.hidden;
  if (col === "tags" || col === "map" || col === "maptowns") return true;
  if (col === "settings") return PLAYER_SETTINGS.has(id);
  if (col === "arcade") return id === "game" || id === "mm"; // the arcade: everyone sees the game; only the GM sees what each phone sent
  if (col === "vttcamps") return !!doc;
  // Maps: only the one the party is on, and any the GM has opened to players.
  if (col === "vttpages") return !!doc && vttVisible(id, doc);
  if (col === "vttfog") return !!doc && vttVisible(id);
  if (col === "vtttokens") return !!doc && doc.layer !== "gm" && vttVisible(doc.page);
  if (col === "vttlive") return !!doc && vttVisible(doc.page);
  if (col === "vttdraw") return !!doc && vttVisible(doc.page);
  return false;
}
function vttVisible(pageId, pageDoc) {
  const pg = pageDoc || docs["vttpages/" + pageId]; if (!pg) return false;
  if (pg.open) return true;
  const camp = docs["vttcamps/" + pg.camp]; return !!camp && camp.playerPage === pageId;
}
const vttVisibleSig = () => Object.keys(docs).filter(k => k.startsWith("vttpages/") && vttVisible(k.slice(9))).sort().join(",");
// What a player receives of a doc they may see: tabletop pages lose their GM-layer pictures.
// A shapeshifted token takes its form's size; players may not be able to see the form's entry, so send the size.
const SIZE_SQ = { large: 2, huge: 3, gargantuan: 4 };
function entrySquares(e) { const m = String((e && e.lootSize) || (e && e.statblock && e.statblock.subtitle) || "").match(/\b(tiny|small|medium|large|huge|gargantuan)\b/i); return (m && SIZE_SQ[m[1].toLowerCase()]) || 1; }
function tokenFormId(t) {
  if (typeof t.ref === "string" && t.ref.startsWith("s:")) { const [, cid, sid] = t.ref.split(":"), c = docs["characters/" + cid], sm = c && Array.isArray(c.summons) && c.summons.find(x => x && x.id === sid); return (sm && sm.form) || ""; }
  return typeof t.form === "string" ? t.form : "";
}
function playerCopy(p, doc) {
  if (doc && p.startsWith("vtttokens/")) { const f = tokenFormId(doc), e = f && docs["entries/" + f]; if (e) doc = Object.assign({}, doc, { formSz: entrySquares(e) }); }
  if (doc && p.startsWith("vttcamps/") && Array.isArray(doc.quests) && doc.quests.some(q => q && q.hidden)) doc = Object.assign({}, doc, { quests: doc.quests.filter(q => q && !q.hidden) });
  if (doc && p.startsWith("vttcamps/") && doc.init && Array.isArray(doc.init.list)) {
    // Turn order: leave out GM-only tokens, so hidden monsters don't give themselves away.
    const hide = e => e && e.tok && (!docs["vtttokens/" + e.tok] || docs["vtttokens/" + e.tok].layer === "gm");
    const list = doc.init.list.filter(e => !hide(e)), cur = list.some(e => e.id === doc.init.cur) ? doc.init.cur : "";
    return Object.assign({}, doc, { init: Object.assign({}, doc.init, { list, cur }) });
  }
  // A token for a hidden character sheet (an NPC): players get its picture and hit points, never the sheet.
  if (doc && p.startsWith("vtttokens/") && typeof doc.ref === "string" && doc.ref.startsWith("c:")) {
    const c = docs["characters/" + doc.ref.slice(2)];
    if (!c || c.hidden) { const hp = c && c.hp || {}; return Object.assign({}, doc, { npc: c ? { img: c.token || c.image || "", hp: { cur: Number(hp.cur) || 0, max: Number(hp.max) || 0, temp: Number(hp.temp) || 0 } } : { img: "", hp: null } }); }
  }
  // A summon's token, when players can't see where its picture comes from (an NPC's summon: the NPC's sheet is hidden; or
  // a creature or form from a hidden bestiary entry): its picture, hit points and size line, never the sheet or entry.
  if (doc && p.startsWith("vtttokens/") && typeof doc.ref === "string" && doc.ref.startsWith("s:")) {
    const [, cid, sid] = doc.ref.split(":"), c = docs["characters/" + cid], sm = c && Array.isArray(c.summons) && c.summons.find(x => x && x.id === sid);
    const f = sm && sm.form && docs["entries/" + sm.form], e = sm && sm.ref && docs["entries/" + sm.ref], src = f || (sm && sm.token ? null : e);
    if (!c || c.hidden || (src && src.hidden)) { const num = v => parseInt(String(v || "").match(/\d+/) || [0], 10) || 0;
      const max = f ? num((f.statblock || {}).hp) : num((sm && sm.sb || {}).hp), cur = f ? (sm.fhp == null ? max : Number(sm.fhp) || 0) : (sm && sm.hp != null ? Number(sm.hp) || 0 : max);
      const img = f ? f.token || f.image || "" : (sm && sm.token) || (e ? e.token || e.image || "" : "");
      // (The picture goes on the token itself too, so it shows even on a page loaded before this server was updated.)
      return Object.assign({}, doc, doc.img ? {} : { img }, { npc: { img, hp: sm ? { cur, max, temp: Number(sm.temp) || 0 } : null, sb: { subtitle: String((sm && sm.sb && sm.sb.subtitle) || (e && e.statblock && e.statblock.subtitle) || "").split(/[,(]/)[0].trim() } } }); }
  }
  // A token for a hidden bestiary entry (a secret monster, or an NPC's own entry): just its picture, and the size and
  // Constitution its Exhaust Meter is worked out from.
  if (doc && p.startsWith("vtttokens/") && typeof doc.ref === "string" && doc.ref.startsWith("e:")) {
    const e = docs["entries/" + doc.ref.slice(2)];
    if (!e || e.hidden) { const sb = e && e.statblock || {}, it = e && e.type === "item" && e.item; return Object.assign({}, doc, { npc: Object.assign({ img: e ? e.token || e.image || "" : "", sb: { subtitle: String(sb.subtitle || "").split(/[,(]/)[0].trim(), con: sb.con || "", exhaust: sb.exhaust || "" } }, it && it.vehicle ? { veh: { v: it.vehicle, cat: it.category || "" } } : {}) }); }
  }
  if (doc && p.startsWith("vtttokens/") && doc.int && typeof doc.int === "object") doc = Object.assign({}, doc, { int: Object.assign({}, doc.int, { objs: (doc.int.objs || []).filter(o => o && o.layer !== "gm"), walls: (doc.int.walls || []).map(w => Array.isArray(w) && w[5] && w[5].secret ? w.slice(0, 5) : w) }) });
  if (!doc || !p.startsWith("vttpages/")) return doc;
  // (A generated building's plan names every room and marks its secret doors: players only get it on a map they may edit.)
  const out = Object.assign({}, doc, { objs: (doc.objs || []).filter(o => o && o.layer !== "gm"), walls: (doc.walls || []).map(w => Array.isArray(w) && w[5] && w[5].secret ? w.slice(0, 5) : w) });
  if (!doc.playerEdit) { const pub = genPublic(doc.gen); if (pub) out.gen = pub; else delete out.gen; }
  // A town: its buildings' settings (each one's seed) stay with the GM, and their plans go without their secrets.
  if (doc.town && typeof doc.town === "object") { const t = Object.assign({}, doc.town); delete t.flib;
    if (Array.isArray(t.bld)) t.bld = t.bld.map(b => { const c = Object.assign({}, b); delete c.o; delete c.name; return c; });
    if (t.plans && typeof t.plans === "object") { const pl = {}; for (const [k, g] of Object.entries(t.plans)) { const pub = genPublic(g); if (pub) pl[k] = pub; } t.plans = pl; }
    out.town = t; }
  return out;
}
const PLAYER_COLS = ["entries", "books", "tags", "characters", "map", "maptowns", "settings", "vttcamps", "vttpages", "vtttokens", "vttfog", "vttlive", "vttdraw", "arcade"];
// Doodles: players may add drawings on a map they can see, and rub any of them out.
function playerDraw(p, doc) {
  if (!/^vttdraw\/[A-Za-z0-9_-]{1,40}$/.test(p)) return false;
  const old = docs[p];
  if (!doc) return !!old && vttVisible(old.page);
  if (old) return false;
  return typeof doc.page === "string" && vttVisible(doc.page) && Array.isArray(doc.pts) && doc.pts.length <= 4000 && JSON.stringify(doc).length < 120000 && !doc.gm;
}
// Live measurements and pings: one small doc per device, never saved to the library. Players can't pull the view.
function playerLive(p, doc) {
  if (!/^vttlive\/[A-Za-z0-9_-]{1,40}$/.test(p)) return false;
  if (!doc) return true;
  if (JSON.stringify(doc).length > 3000 || doc.gm || (doc.ping && doc.ping.pull) || typeof doc.page !== "string" || !vttVisible(doc.page)) return false;
  return true;
}
// Players may move a token that a character controls (only its position changes) and add to what's been explored.
// A token a player controls (its character is one they can see), standing on map: tid's token aboard vehicle id.
const playerAboard = (tid, id) => { const t = typeof tid === "string" && docs["vtttokens/" + tid]; return !!(t && t.mount === id && t.layer !== "gm" && t.owner && docs["characters/" + t.owner] && !docs["characters/" + t.owner].hidden); };
// A vehicle: its pilot's player may drive it (move it) and anyone aboard may take the controls (change the pilot to their own token).
function playerVehicleWrite(p, old, doc) {
  const id = p.slice(10), keys = new Set([...Object.keys(old), ...Object.keys(doc)]);
  let moved = false;
  let res = false;
  for (const k of keys) { if (JSON.stringify(old[k]) === JSON.stringify(doc[k])) continue; if (k === "x" || k === "y" || k === "fly" || k === "lvl" || k === "rot" || k === "mv") moved = true; else if (k === "vres") res = true; else if (k === "int") { if (!old.int || JSON.stringify(shipDoorMerge(old.int, doc.int)) !== JSON.stringify(doc.int)) return false; } else if (k !== "pilot") return false; }
  if (moved && old.int) return playerAtHelm(id) && typeof doc.x === "number" && typeof doc.y === "number" && isFinite(doc.x) && isFinite(doc.y) && isFinite(Number(doc.rot) || 0) && vttVisible(old.page);
  // Its resources (charges and pools on the vehicle): anyone with a token aboard.
  if (res && !(Array.isArray(doc.vres) && doc.vres.length <= 50 && doc.vres.every(v => v == null || (Number.isFinite(v) && v >= 0 && v < 1e6)) && Object.entries(docs).some(([k, q]) => k.startsWith("vtttokens/") && q && q.mount === id && playerAboard(k.slice(10), id)))) return false;
  if (moved && !playerAboard(old.pilot, id)) return false;
  if (doc.pilot !== old.pilot && !playerAboard(doc.pilot, id)) return false;
  return typeof doc.x === "number" && typeof doc.y === "number" && isFinite(doc.x) && isFinite(doc.y) && vttVisible(old.page);
}
const PLAYER_TOKEN_KEYS = ["harvest", "x", "y", "fly", "lvl", "conds", "light", "mount", "mountAt", "pilot", "vres", "ship", "sx", "sy", "deck", "rot", "mv"];
// A ship's doors: players open and close the ones that aren't locked or secret; nothing else in its map changes.
function shipDoorMerge(oldInt, newInt) {
  if (!oldInt || !newInt || !Array.isArray(newInt.walls)) return oldInt;
  const want = new Map(); newInt.walls.forEach(w => { if (Array.isArray(w) && w[5] && typeof w[5].id === "string") want.set(w[5].id, !!w[5].open); });
  const walls = (oldInt.walls || []).map(w => { const m = Array.isArray(w) && w[5]; if (!m || m.k !== "door" || m.locked || m.secret || !want.has(m.id) || want.get(m.id) === !!m.open) return w; return w.slice(0, 5).concat([Object.assign({}, m, { open: want.get(m.id) })], w.slice(6)); });
  return Object.assign({}, oldInt, { walls });
}
// A ship (complex vehicle): whoever stands on one of its helm squares steers it.
function playerAtHelm(id) {
  const sh = docs["vtttokens/" + id], helm = sh && sh.int && Array.isArray(sh.int.helm) ? sh.int.helm : []; if (!helm.length) return false;
  return Object.entries(docs).some(([k, q]) => { if (!k.startsWith("vtttokens/") || !q || q.ship !== id || !q.owner || !docs["characters/" + q.owner] || docs["characters/" + q.owner].hidden) return false;
    const s = Math.max(1, Number(q.size) || 1) / 2, cx = Math.floor((Number(q.sx) || 0) + s), cy = Math.floor((Number(q.sy) || 0) + s); return helm.some(h => h[0] === cx && h[1] === cy && (Number(h[2]) || 0) === (Number(q.deck) || 0)); });
}
// Players butchering a dead creature: only its harvest record (mutilation and what's been taken) changes.
function playerHarvest(old, doc) {
  if (old.owner || !(Number(old.hpMax) > 0) || !(Number(old.hp) <= 0) || !vttVisible(old.page)) return false;
  const keys = new Set([...Object.keys(old), ...Object.keys(doc)]);
  for (const k of keys) if (k !== "harvest" && JSON.stringify(old[k]) !== JSON.stringify(doc[k])) return false;
  const h = doc.harvest; if (!h || typeof h !== "object" || Array.isArray(h) || JSON.stringify(h).length > 4000) return false;
  if (!(Number.isInteger(h.mut) && h.mut >= -10 && h.mut <= 100)) return false;
  const t = h.took; if (!t || typeof t !== "object" || Array.isArray(t) || Object.keys(t).length > 60) return false;
  return Object.entries(t).every(([k, v]) => k.length < 120 && Number.isInteger(v) && v >= 0 && v < 10000);
}
function playerTokenMove(p, doc) {
  if (!/^vtttokens\/[A-Za-z0-9_.-]+$/.test(p)) return false;
  const old = docs[p]; if (!old || old.layer === "gm" || !doc) return false;
  if (doc.harvest !== undefined && JSON.stringify(doc.harvest) !== JSON.stringify(old.harvest)) return playerHarvest(old, doc);
  if (!old.owner || !docs["characters/" + old.owner] || docs["characters/" + old.owner].hidden) return playerVehicleWrite(p, old, doc);
  const keys = new Set([...Object.keys(old), ...Object.keys(doc)]);
  for (const k of keys) if (k !== "x" && k !== "y" && k !== "fly" && k !== "lvl" && k !== "conds" && k !== "light" && k !== "mount" && k !== "mountAt" && k !== "pilot" && k !== "vres" && k !== "ship" && k !== "sx" && k !== "sy" && k !== "deck" && JSON.stringify(old[k]) !== JSON.stringify(doc[k])) return false;
  // Climbing onto a mount: one the player can see, on this map, not riding anything itself, and nobody riding this token.
  if (doc.mountAt != null && !Number.isFinite(doc.mountAt)) return false;
  if (doc.pilot !== old.pilot && doc.pilot != null && !playerAboard(doc.pilot, p.slice(10))) return false;
  // Boarding a ship: one the player can see, on this map.
  if (doc.ship != null && doc.ship !== old.ship) { const sp = "vtttokens/" + doc.ship, sh = typeof doc.ship === "string" && docs[sp]; if (!sh || !sh.int || sh.page !== old.page || sh.layer === "gm" || !playerSees(sp, sh)) return false; }
  if (["sx", "sy", "deck"].some(k => doc[k] != null && !Number.isFinite(doc[k]))) return false;
  if (doc.mount != null && doc.mount !== old.mount) {
    const id = p.slice(10), mp = "vtttokens/" + doc.mount, m = typeof doc.mount === "string" && doc.mount !== id && docs[mp];
    if (!m || m.page !== old.page || m.layer === "gm" || m.mount || !playerSees(mp, m)) return false;
    if (Object.entries(docs).some(([k, q]) => k.startsWith("vtttokens/") && q && q.mount === id)) return false;
  }
  if (doc.conds !== undefined && !(Array.isArray(doc.conds) && doc.conds.length <= 200 && doc.conds.every(c => c && typeof c.c === "string" && c.c.length < 60 && Number.isFinite(c.n) && Object.keys(c).length <= 2))) return false;
  if (doc.light != null && !(typeof doc.light === "object" && JSON.stringify(doc.light).length < 300 && Number.isFinite(doc.light.bright) && Number.isFinite(doc.light.dim) && doc.light.bright <= 600 && doc.light.dim <= 600)) return false;
  return typeof doc.x === "number" && typeof doc.y === "number" && isFinite(doc.x) && isFinite(doc.y) && vttVisible(old.page);
}
// Players may place and remove their own character's summons ("s:<character>:<summon>") on a map they can see.
function playerSummonToken(p, doc) {
  if (!/^vtttokens\/[A-Za-z0-9_.-]+$/.test(p)) return false;
  const old = docs[p];
  const ok = t => t && typeof t.ref === "string" && t.ref.startsWith("s:") && t.owner && t.ref.split(":")[1] === t.owner && t.layer !== "gm" && vttVisible(t.page) && docs["characters/" + t.owner] && !docs["characters/" + t.owner].hidden;
  if (!doc) return ok(old);
  if (!old) return ok(doc) && typeof doc.x === "number" && typeof doc.y === "number";
  return false;
}
// Players open and close doors: only the open flag of doors that aren't locked or secret changes; everything else stays as the GM has it.
// Players plan journeys on a travel map: the route, pace, how each travels. Starting, moving on a day and stopping are the GM's.
function playerJourney(old, j) {
  const o = old.journey || {};
  if (JSON.stringify(o) === JSON.stringify(j)) return null;
  if (o.started || !j || typeof j !== "object" || Array.isArray(j) || j.started || j.day || j.path || j.hrs || JSON.stringify(j).length > 40000) return null;
  if (j.stops != null && !(Array.isArray(j.stops) && j.stops.length <= 200 && j.stops.every(s => Array.isArray(s) && s.length === 2 && s.every(Number.isInteger)))) return null;
  return { stops: j.stops || [], pace: ["slow", "normal", "fast"].includes(j.pace) ? j.pace : "normal", veh: typeof j.veh === "string" ? j.veh.slice(0, 80) : "",
    party: j.party && typeof j.party === "object" ? j.party : {}, mph: j.mph && typeof j.mph === "object" ? j.mph : {},
    ...(Array.isArray(j.who) ? { who: j.who.filter(x => typeof x === "string").slice(0, 60) } : {}) };
}
// A live map's plan as players get it: what draws the same pictures, without room names, secret rooms or secret doors
// (a secret door is drawn as the wall it looks like). Only a plan written out (custom) can be cleaned: others aren't sent.
function genPublic(gen) {
  if (!gen || typeof gen !== "object" || !gen.custom || !Array.isArray(gen.custom.levels)) return null;
  const g = JSON.parse(JSON.stringify(gen)); delete g.name; delete g.tags; delete g.from;
  g.custom.levels.forEach(L => { const sec = new Set(L.secret || []); L.doors = (L.doors || []).filter(k => !sec.has(k)); L.secret = []; delete L.name;
    (L.rooms || []).forEach(r => { r.n = ""; delete r.secret; delete r.rt; }); });
  return g;
}
// Players rebuilding a map the GM lets them edit (a base, a bag of holding): the building's plan and what it makes (pictures,
// walls, raised floors, stairs). The GM's own GM-layer pictures stay; nothing else about the page changes.
const MAP_EDIT_KEYS = ["objs", "walls", "areas", "links", "levelNames", "minLevel", "maxLevel", "w", "h", "gen", "genMarked"];
function playerMapEdit(p, doc) {
  if (!/^vttpages\/[A-Za-z0-9_.-]+$/.test(p) || !doc) return null;
  const old = docs[p]; if (!old || !old.playerEdit || !old.gen || !vttVisible(p.slice(9), old)) return null;
  if (!doc.gen || typeof doc.gen !== "object" || !doc.gen.custom || JSON.stringify(doc.gen) === JSON.stringify(old.gen)) return null;
  if (!Array.isArray(doc.objs) || doc.objs.length > 6000 || !Array.isArray(doc.walls) || doc.walls.length > 20000 || JSON.stringify(doc).length > 20e6) return null;
  const next = Object.assign({}, old);
  for (const k of MAP_EDIT_KEYS) if (k in doc) next[k] = doc[k];
  next.w = Math.max(1, Math.min(200, Math.round(Number(doc.w) || old.w))); next.h = Math.max(1, Math.min(200, Math.round(Number(doc.h) || old.h)));
  next.objs = (old.objs || []).filter(o => o && o.layer === "gm" && !o.gb).concat(doc.objs.filter(o => o && typeof o === "object" && (o.layer !== "gm" || o.gb)));
  return unpackImages(next, "maps");
}
function playerDoorWrite(p, doc) {
  if (!/^vttpages\/[A-Za-z0-9_.-]+$/.test(p) || !doc) return null;
  const old = docs[p]; if (!old || !vttVisible(p.slice(9), old)) return null;
  const jn = doc.journey !== undefined ? playerJourney(old, doc.journey) : null;
  if (!Array.isArray(doc.walls)) return jn ? Object.assign({}, old, { journey: jn }) : null;
  const want = new Map(); doc.walls.forEach(w => { if (Array.isArray(w) && w[5] && typeof w[5].id === "string") want.set(w[5].id, !!w[5].open); });
  let changed = false;
  const walls = (old.walls || []).map(w => { const m = Array.isArray(w) && w[5]; if (!m || m.k !== "door" || m.locked || m.secret || !want.has(m.id) || want.get(m.id) === !!m.open) return w; changed = true; return w.slice(0, 5).concat([Object.assign({}, m, { open: want.get(m.id) })]); });
  return changed || jn ? Object.assign({}, old, changed ? { walls } : {}, jn ? { journey: jn } : {}) : null;
}
// The arcade: each phone sends its own moves (arcade/p-<device>), small; the game itself is the GM's laptop's.
const playerArcade = (p, doc) => /^arcade\/[pq]-[A-Za-z0-9_-]{1,40}$/.test(p) && (!doc || JSON.stringify(doc).length < 3000);
const playerMayWrite = (p, doc) => /^characters\/[A-Za-z0-9_.-]+$/.test(p) || (/^vttfog\/[A-Za-z0-9_.-]+$/.test(p) && !!doc && typeof doc.bits === "string" && doc.bits.length < 400000) || playerTokenMove(p, doc) || playerSummonToken(p, doc) || playerLive(p, doc) || playerDraw(p, doc) || playerArcade(p, doc);
// Wrong passwords: 5 in 15 minutes locks that address out for 15 minutes; 30 from the internet in total
// in 15 minutes turns internet sign-ins off for 15 minutes (in case someone keeps changing address).
const tries = new Map(), WINDOW = 15 * 60000;
let publicFails = [], publicLockUntil = 0;
function lockedOut(req) {
  const now = Date.now(), t = tries.get(clientAddr(req));
  if (t && t.until > now) return Math.ceil((t.until - now) / 60000);
  if (isPublic(req) && publicLockUntil > now) return Math.ceil((publicLockUntil - now) / 60000);
  return 0;
}
function failed(req) {
  const now = Date.now(), k = clientAddr(req), t = tries.get(k) || { fails: [], until: 0 };
  t.fails = t.fails.filter(x => now - x < WINDOW); t.fails.push(now);
  if (t.fails.length >= 5) { t.until = now + WINDOW; t.fails = []; console.log("  Too many wrong passwords from " + k + ": locked out for 15 minutes."); }
  tries.set(k, t);
  if (isPublic(req)) {
    publicFails = publicFails.filter(x => now - x < WINDOW); publicFails.push(now);
    if (publicFails.length >= 30) { publicLockUntil = now + WINDOW; publicFails = []; console.log("  Lots of wrong passwords from the internet: internet sign-ins paused for 15 minutes."); }
  }
}
setInterval(() => { const now = Date.now(); for (const [k, t] of tries) if (t.until < now && !t.fails.some(x => now - x < WINDOW)) tries.delete(k); }, WINDOW).unref();

// ---------- the library: kept in memory as { "entries/abc": {...} }, saved to library.json ----------
let docs = {};
// Every collection in the file is kept, even ones this version doesn't know yet (made by a newer version on another
// device): a sync must never quietly drop something just because this copy of the codex is older.
const FILE_COLS = ["entries", "tags", "books", "characters", "encounters", "vttcamps", "vttpages", "vtttokens", "vttfog", "vttdraw", "devlist", "effects", "settings"], FILE_SKIP = new Set(["kind", "version", "at", "map", "maptowns", "vttlive"]);
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
function fromFile(data) {
  const out = {};
  for (const [col, obj] of Object.entries(data || {})) if (!FILE_SKIP.has(col) && isObj(obj)) for (const [id, v] of Object.entries(obj)) if (isObj(v)) out[col + "/" + id] = v;
  if (data && data.map && data.map.meta && Array.isArray(data.map.towns)) {
    const importId = data.map.meta.importId || "local", per = 300, chunks = Math.ceil(data.map.towns.length / per);
    for (let k = 0; k < chunks; k++) out["maptowns/c" + k] = { importId, idx: k, towns: data.map.towns.slice(k * per, (k + 1) * per) };
    out["map/meta"] = Object.assign({}, data.map.meta, { importId, chunks });
  }
  return out;
}
function toFile() {
  const pick = col => { const o = {}; for (const [k, v] of Object.entries(docs)) { const p = k.split("/"); if (p.length === 2 && p[0] === col) o[p[1]] = v; } return o; };
  const meta = docs["map/meta"]; let towns = [];
  if (meta) for (let k = 0; k < (meta.chunks || 0); k++) { const c = docs["maptowns/c" + k]; if (c && c.importId === meta.importId) towns = towns.concat(c.towns); }
  const out = { kind: "lore-codex-backup", version: 2, at: new Date().toISOString() }, cols = new Set(FILE_COLS);
  for (const k of Object.keys(docs)) { const p = k.split("/"); if (p.length === 2 && !FILE_SKIP.has(p[0])) cols.add(p[0]); }
  for (const c of cols) out[c] = pick(c); out.map = meta ? { meta, towns } : null; return out;
}
function load() {
  if (!fs.existsSync(LIB)) { docs = {}; return; }
  const raw = fs.readFileSync(LIB, "utf8");
  try { docs = fromFile(JSON.parse(raw)); }
  catch (e) {
    console.error("\n  library.json couldn't be read (" + e.message + ").");
    console.error("  It has been left as it is. Restore one from the backups folder, or remove it to start fresh.\n");
    process.exit(1);
  }
}
// One dated copy per day, the newest 14 kept.
function dailyBackup() {
  if (!fs.existsSync(LIB)) return;
  fs.mkdirSync(BAK, { recursive: true });
  const name = path.join(BAK, "library-" + new Date().toISOString().slice(0, 10) + ".json");
  if (!fs.existsSync(name)) fs.copyFileSync(LIB, name);
  const all = fs.readdirSync(BAK).filter(f => /^library-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  all.slice(0, Math.max(0, all.length - KEEP_BACKUPS)).forEach(f => { try { fs.unlinkSync(path.join(BAK, f)); } catch (e) {} });
}
// Measurements left up by a device that went away disappear after an hour.
setInterval(() => { const now = Date.now(); for (const k of Object.keys(docs)) if (k.startsWith("vttlive/") && now - (docs[k]._at || 0) > 3600000) { delete docs[k]; broadcast({ path: k, doc: null }); } }, 300000).unref();
let saveTimer = null, saving = false, again = false;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); ghSoon(); }
function save() {
  if (saving) { again = true; return; }
  saving = true;
  const text = JSON.stringify(toFile(), null, 1), tmp = LIB + ".tmp";
  try {
    fs.writeFileSync(tmp, text);
    try { fs.renameSync(tmp, LIB); }
    catch (e) { fs.writeFileSync(LIB, text); try { fs.unlinkSync(tmp); } catch (e2) {} } // OneDrive sometimes holds the file open
  } catch (e) { console.error("  Couldn't save library.json: " + e.message + " (will try again)"); setTimeout(scheduleSave, 3000); }
  saving = false;
  if (again) { again = false; scheduleSave(); }
}

// ---------- GitHub sync: the library and its pictures, kept in a private repository ----------
// conf.github = { repo: "owner/name", token, branch, lastSync, lastError, lastSha }. The token stays in codex-config.json
// on this computer and is only ever sent to GitHub. github-base.json is the library as it was at the last sync, so
// changes made here and elsewhere can be combined entry by entry: if both sides changed the same entry, this computer wins.
const GH_BASE = path.join(DIR, "github-base.json"), GH_API = (process.env.GH_API || "https://api.github.com").replace(/\/$/, "");
const ghConf = () => conf.github && conf.github.token && conf.github.repo ? conf.github : null;
let ghTimer = null, ghBusy = null, ghDirty = false, ghRate = { remaining: 5000, reset: 0 };
const GH_GAP = Number(process.env.GH_GAP || 900); // (between pictures sent: GitHub limits saves a minute)
const ghWait = ms => new Promise(r => setTimeout(r, ms));
const ghAt = t => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function ghStatus() { const g = conf.github || {}; return { connected: !!ghConf(), repo: g.repo || "", lastSync: g.lastSync || "", lastError: g.lastError || "", note: g.note || "", busy: !!ghBusy, syncMaps: !!g.syncMaps }; }
// After changes settle for a minute, and no more than every five minutes while a game is running (fog of war changes a lot).
function ghSoon(now) {
  if (!ghConf()) return; ghDirty = true; clearTimeout(ghTimer);
  const since = Date.now() - (Date.parse((conf.github || {}).lastSync || "") || 0);
  ghTimer = setTimeout(() => ghSync("after changes"), now ? 1500 : Math.max(60000, 300000 - since));
}
// Same library, whatever order the entries are in.
function ghSame(a, b) { const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false; for (const k of ka) if (!(k in b) || ghJ(a[k]) !== ghJ(b[k])) return false; return true; }
async function ghReq(method, url, body, token) {
  if (typeof fetch !== "function") throw new Error("GitHub sync needs Node.js 18 or newer: update it from nodejs.org");
  const r = await fetch(GH_API + url, { method, headers: { Authorization: "Bearer " + (token || conf.github.token), Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "dnd-codex", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  // GitHub allows so many requests an hour (and only so many saves a minute): keep count of what's left.
  const rem = r.headers.get("x-ratelimit-remaining"), rst = r.headers.get("x-ratelimit-reset");
  if (rem != null) ghRate = { remaining: Number(rem), reset: Number(rst) * 1000 || Date.now() + 3600000 };
  const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) { const err = new Error((data && data.message) || ("GitHub said " + r.status)); err.status = r.status;
    if ((r.status === 403 || r.status === 429) && /rate limit/i.test(err.message)) { const ra = Number(r.headers.get("retry-after")) || 0; err.rate = true; err.retryAt = ra ? Date.now() + ra * 1000 : /secondary/i.test(err.message) ? Date.now() + 120000 : (ghRate.reset || Date.now() + 3600000); }
    throw err; }
  return data;
}
async function ghConnect(repo, token) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return { ok: false, error: "Write the repository as owner/name, e.g. InitialGalaxy/dnd-codex-library." };
  if (!token) return { ok: false, error: "Paste the key (token) from GitHub." };
  let info;
  try { info = await ghReq("GET", "/repos/" + repo, null, token); }
  catch (e) { return { ok: false, error: e.status === 401 ? "GitHub didn't accept that key. Check it was copied in full and hasn't expired." : e.status === 404 ? "Couldn't find that repository with this key. Check the name, and that the key was given access to it." : e.message }; }
  if (!info.private) return { ok: false, error: "That repository is public, so anyone could read your library. Make it private on GitHub first." };
  if (info.permissions && !info.permissions.push) return { ok: false, error: "That key can read the repository but not save to it. Give it Contents: Read and write." };
  conf.github = { repo, token, branch: info.default_branch || "main" }; saveConf();
  try { fs.unlinkSync(GH_BASE); } catch (e) {}
  const r = await ghSync("first link");
  return r.ok ? { ok: true, note: r.note } : r;
}
const ghJ = v => v === undefined ? undefined : JSON.stringify(v);
// Entry-by-entry merge of three versions of the library ({ "entries/abc": {...} } maps).
function ghMerge(base, local, remote) {
  const out = {}; let fromRemote = 0, clashes = 0;
  for (const k of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const b = ghJ(base[k]), l = ghJ(local[k]), r = ghJ(remote[k]);
    let pick = l;
    if (l === r) pick = l; else if (l === b) { pick = r; fromRemote++; } else if (r === b) pick = l;
    else {
      // Changed in both places: the more recently edited version wins (by its "updated" time); otherwise this side's.
      clashes++; const tl = Date.parse((local[k] || {}).updated || ""), tr = Date.parse((remote[k] || {}).updated || "");
      if (tr > tl) { pick = r; fromRemote++; }
    }
    if (pick !== undefined) out[k] = pick === l ? local[k] : remote[k];
  }
  return { out, fromRemote, clashes };
}
// Safety: what's about to go to GitHub must not lose anything GitHub has that wasn't deleted here on purpose (deleted
// here = it was in the last synced copy, unchanged on GitHub since). If it would, the sync stops and nothing is sent.
function ghLosses(up, base, remote) { return Object.keys(remote).filter(k => !(k in up) && ghJ(remote[k]) !== ghJ(base[k])); }
// The codex updated while it was running (Update Codex.bat with the window still open): this older copy in memory
// mustn't sync until it's started again, so an old version can't overwrite what a newer one saved.
const SELF_MTIME = (() => { try { return fs.statSync(__filename).mtimeMs; } catch (e) { return 0; } })();
const selfUpdated = () => { try { return SELF_MTIME && fs.statSync(__filename).mtimeMs !== SELF_MTIME; } catch (e) { return false; } };
function ghSync(why) {
  if (!ghConf()) return Promise.resolve({ ok: false, error: "GitHub sync isn't set up." });
  if (selfUpdated()) { const g = conf.github; const error = "DnD Codex was updated while it was running. Close it and start it again: it won't sync with GitHub until then, so nothing gets overwritten."; if (g) { g.lastError = error; saveConf(); } return Promise.resolve({ ok: false, error }); }
  if (ghBusy) { ghDirty = true; return ghBusy; }
  ghBusy = ghSyncOnce(why).catch(e => e.rate ? { ok: false, error: `GitHub only allows so many requests an hour, and that's used up for now. It carries on by itself at ${ghAt(e.retryAt)}.`, retryAt: e.retryAt } : { ok: false, error: e.message }).then(r => {
    ghBusy = null; const g = conf.github; if (!g) return r;
    if (r.ok) { g.lastSync = new Date().toISOString(); g.lastError = ""; g.note = r.note; } else g.lastError = r.error;
    saveConf(); const st = "event: github\ndata: " + JSON.stringify(ghStatus()) + "\n\n"; for (const c of clients) if (c.role === "gm") c.write(st);
    // More to do once GitHub lets us (pictures still to send or fetch, or the hourly limit hit): try again then.
    if (r.retryAt) { clearTimeout(ghTimer); ghTimer = setTimeout(() => ghSync("carrying on"), Math.max(30000, r.retryAt - Date.now() + 5000)); }
    else if (r.ok && ghDirty) ghSoon();
    return r;
  });
  return ghBusy;
}
async function ghSyncOnce(why, retry) {
  const g = conf.github, R = "/repos/" + g.repo, br = g.branch || "main";
  ghDirty = false;
  // 1. What's on GitHub now.
  let head;
  try { head = await ghReq("GET", R + "/git/ref/heads/" + br); }
  catch (e) { if (e.status === 404 || e.status === 409) throw new Error("The repository is empty. On GitHub, add a README to it first, then sync again."); throw e; }
  const headSha = head.object.sha, commit = await ghReq("GET", R + "/git/commits/" + headSha);
  const tree = await ghReq("GET", R + "/git/trees/" + commit.tree.sha + "?recursive=1");
  const files = new Map((tree.tree || []).filter(t => t.type === "blob").map(t => [t.path, t.sha]));
  let remote = {}, remoteFile = null;
  // (Unchanged since the last sync: the copy kept then is the same, no need to fetch it again.)
  let baseFile = null; try { baseFile = JSON.parse(fs.readFileSync(GH_BASE, "utf8")); } catch (e) {}
  if (files.has("library.json")) {
    if (g.libSha && g.libSha === files.get("library.json") && baseFile) remoteFile = baseFile;
    else { const blob = await ghReq("GET", R + "/git/blobs/" + files.get("library.json")); remoteFile = JSON.parse(Buffer.from(blob.content, "base64").toString("utf8")); }
    // Pictures packed into the file (from an export or the web version) become files in images/, named as they'd be here.
    remote = unpackDocs(fromFile(remoteFile));
  }
  // 2. Combine with what's here.
  let base = {}; try { base = fromFile(baseFile || {}); } catch (e) {}
  const local = fromFile(toFile());
  const { out, fromRemote, clashes } = ghMerge(base, local, remote);
  const live = Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith("vttlive/") || k.startsWith("arcade/"))); // (live things and a game in progress: kept through a sync)
  const changedHere = !ghSame(out, local);
  if (changedHere) {
    if (fs.existsSync(LIB)) { fs.mkdirSync(BAK, { recursive: true }); fs.copyFileSync(LIB, path.join(BAK, "library-before-sync-" + new Date().toISOString().slice(0, 10) + ".json")); }
    docs = Object.assign({}, out, live); clearTimeout(saveTimer); save(); broadcast({}, "reload");
  }
  // Pictures: fetch ones only GitHub has, send ones only this computer has.
  fs.mkdirSync(path.join(IMG, "maps"), { recursive: true });
  const localImgs = new Set(imgList()), gone = new Set(conf.imgGone || []);
  // Map pictures (images/maps/) made here stay on this computer unless "Sync map pictures" is on: they're most of the
  // pictures, and players get them from this computer anyway. Ones made on another device (the phone) still come down.
  // Pictures inside a vehicle (its interior's objects and floor) always go up, so a vehicle's decks show on the phone.
  const vehPics = new Set();
  for (const [k, d] of Object.entries(docs)) {
    const ints = k.startsWith("vttpages/") && d && d.vehicle ? [d] : k.startsWith("vtttokens/") && d && d.int ? [d.int] : [];
    for (const I of ints) { if (typeof I.bg === "string" && I.bg.startsWith("images/")) vehPics.add(I.bg.slice(7)); for (const o of I.objs || []) if (o && typeof o.img === "string" && o.img.startsWith("images/")) vehPics.add(o.img.slice(7)); }
  }
  const withMaps = !!g.syncMaps, skipMap = n => !withMaps && n.startsWith("maps/") && !vehPics.has(n);
  // (GitHub's limits: about 5,000 requests an hour, and only so many saves a minute. Pictures go a few at a time, saved
  // to GitHub every 50, so nothing is lost if a limit is hit; whatever's left goes on the next try, when GitHub allows.)
  const KEEP = 40, budget = () => ghRate.remaining > KEEP;
  let got = 0, getLeft = 0;
  for (const [pth, sha] of files) {
    if (!pth.startsWith("images/")) continue;
    const name = pth.slice(7); if (localImgs.has(name) || !IMG_NAME.test(name)) continue; // (map pictures made on another device do come down: there are few)
    // (Moved into maps/ here: the old copy on GitHub isn't needed.)
    if (!name.includes("/") && localImgs.has("maps/" + name)) continue;
    if (gone.has(name)) continue; // (tidied away here: taken off GitHub below, not fetched back)
    if (!budget()) { getLeft++; continue; }
    const b = await ghReq("GET", R + "/git/blobs/" + sha); fs.writeFileSync(path.join(IMG, ...name.split("/")), Buffer.from(b.content, "base64")); localImgs.add(name); got++;
  }
  const newImgs = [...localImgs].filter(n => !files.has("images/" + n) && IMG_NAME.test(n) && !skipMap(n));
  // Pictures moved into maps/: GitHub already has them under their old name, so they're moved there too (no upload), and
  // the old name taken away once nothing here still uses it.
  const moved = newImgs.filter(n => n.startsWith("maps/") && files.has("images/" + n.slice(5)));
  const needLib = !remoteFile || !ghSame(fromFile(toFile()), remote);
  const goneHere = [...gone].filter(n => files.has("images/" + n) && !localImgs.has(n));
  let sent = 0, sendLeft = 0, libSha = files.get("library.json") || "";
  if (needLib || newImgs.length || goneHere.length) {
    let parent = headSha, baseTree = commit.tree.sha, first = true; const entries = [];
    const flush = async () => {
      if (!entries.length) return;
      const t = await ghReq("POST", R + "/git/trees", { base_tree: baseTree, tree: entries });
      const c = await ghReq("POST", R + "/git/commits", { message: "Codex sync (" + why + ")" + (sent ? ", " + sent + " picture" + (sent === 1 ? "" : "s") + " so far" : ""), tree: t.sha, parents: [parent] });
      await ghReq("PATCH", R + "/git/refs/heads/" + br, { sha: c.sha, force: false });
      parent = c.sha; baseTree = t.sha; entries.length = 0; first = false;
    };
    try {
      const upFile = needLib ? toFile() : null;
      if (needLib && remoteFile) { const lost = ghLosses(fromFile(upFile), base, remote); if (lost.length) {
        console.log("  GitHub sync stopped: it would have lost " + lost.length + " things GitHub has (" + lost.slice(0, 5).join(", ") + ")");
        throw new Error(`Sync stopped to keep your library safe: it would have removed ${lost.length} thing${lost.length === 1 ? "" : "s"} that are on GitHub (${[...new Set(lost.map(k => k.split("/")[0]))].join(", ")}). Nothing was sent. Update the codex (and start it again), then sync.`); } }
      if (needLib) { const b = await ghReq("POST", R + "/git/blobs", { content: Buffer.from(JSON.stringify(upFile, null, 1)).toString("base64"), encoding: "base64" }); entries.push({ path: "library.json", mode: "100644", type: "blob", sha: b.sha }); libSha = b.sha; }
      // The library first, on its own, so it's saved even if the pictures take a while.
      if (needLib) await flush();
      for (const n of moved) { const old = "images/" + n.slice(5); entries.push({ path: "images/" + n, mode: "100644", type: "blob", sha: files.get(old) }); if (!localImgs.has(n.slice(5))) entries.push({ path: old, mode: "100644", type: "blob", sha: null }); if (entries.length >= 300) await flush(); }
      for (const n of goneHere) { entries.push({ path: "images/" + n, mode: "100644", type: "blob", sha: null }); if (entries.length >= 300) await flush(); }
      await flush();
      if (gone.size) { conf.imgGone = []; saveConf(); }
      for (const n of newImgs) { if (moved.includes(n)) continue;
        if (!budget()) { sendLeft = newImgs.length - moved.length - sent; break; }
        const b = await ghReq("POST", R + "/git/blobs", { content: fs.readFileSync(path.join(IMG, ...n.split("/"))).toString("base64"), encoding: "base64" }); entries.push({ path: "images/" + n, mode: "100644", type: "blob", sha: b.sha }); sent++;
        if (entries.length >= 50) await flush();
        await ghWait(GH_GAP);
      }
      await flush();
    } catch (e) {
      // Someone else saved in the meantime: start again from their version (once).
      if (first && (e.status === 422 || e.status === 409) && !retry) return ghSyncOnce(why, true);
      if (e.rate) { if (first) throw e; sendLeft = newImgs.length - moved.length - sent + entries.length; sent -= entries.length;
        const r2 = await ghSyncDone(needLib, libSha, got, sent, fromRemote, clashes); return Object.assign(r2, { note: r2.note + `; ${sendLeft} picture${sendLeft === 1 ? "" : "s"} still to send (GitHub's limit for now), carrying on at ${ghAt(e.retryAt)}`, retryAt: e.retryAt }); }
      throw e;
    }
  }
  const r = await ghSyncDone(needLib, libSha, got, sent, fromRemote, clashes);
  if (sendLeft || getLeft) { const at = Math.max(ghRate.reset || 0, Date.now() + 60000);
    r.note += `; ${[sendLeft ? sendLeft + " picture" + (sendLeft === 1 ? "" : "s") + " still to send" : "", getLeft ? getLeft + " still to download" : ""].filter(Boolean).join(" and ")} (GitHub's hourly limit), carrying on at ${ghAt(at)}`; r.retryAt = at; }
  return r;
}
async function ghSyncDone(needLib, libSha, got, sent, fromRemote, clashes) {
  fs.writeFileSync(GH_BASE, JSON.stringify(toFile())); if (conf.github) { conf.github.libSha = libSha; saveConf(); }
  const bits = [];
  if (fromRemote) bits.push(fromRemote + " change" + (fromRemote === 1 ? "" : "s") + " from GitHub");
  if (needLib) bits.push("saved to GitHub");
  if (got) bits.push(got + " picture" + (got === 1 ? "" : "s") + " downloaded");
  if (sent) bits.push(sent + " picture" + (sent === 1 ? "" : "s") + " uploaded");
  if (clashes) bits.push(clashes + " entr" + (clashes === 1 ? "y" : "ies") + " changed in both places (kept the newer edit)");
  return { ok: true, note: bits.length ? bits.join(", ") : "already up to date", fromRemote, clashes };
}

// ---------- pictures: data: URLs inside saved documents are written to images/ and replaced by a link ----------
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/gif": "gif" };
// Map pictures (map images, and the generated towns' and buildings' pictures) go in images/maps/, the rest in images/.
function saveImage(buf, ext, hint, folder) {
  const sub = folder === "maps" ? "maps/" : ""; fs.mkdirSync(path.join(IMG, sub), { recursive: true });
  const name = (hint ? hint.replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 40).toLowerCase() + "-" : "") + crypto.createHash("sha1").update(buf).digest("hex").slice(0, 12) + "." + ext;
  const file = path.join(IMG, sub, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, buf);
  return "images/" + sub + name;
}
// Every picture in images/ and images/maps/, as "name" or "maps/name".
function imgList() { const out = []; for (const sub of ["", "maps/"]) { let l = []; try { l = fs.readdirSync(path.join(IMG, sub), { withFileTypes: true }); } catch (e) {} for (const d of l) if (d.isFile() && !d.name.startsWith(".")) out.push(sub + d.name); } return out; }
const IMG_NAME = /^(maps\/)?[A-Za-z0-9._-]+$/;
// Pictures nothing in the library uses any more (a map deleted, a portrait replaced). Ones added in the last 10 minutes
// are left alone: they may be about to be used.
function imgUnused() {
  const used = new Set(), RE = /images\/((?:maps\/)?[A-Za-z0-9._-]+)/g, j = JSON.stringify(docs); let m;
  while ((m = RE.exec(j))) used.add(m[1]);
  const out = [], fresh = Date.now() - 10 * 60000;
  for (const n of imgList()) { if (used.has(n)) continue; let st; try { st = fs.statSync(path.join(IMG, ...n.split("/"))); } catch (e) { continue; } if (st.mtimeMs > fresh) continue; out.push({ n, size: st.size }); }
  return out;
}
// Pictures packed into a map page's document go in images/maps/.
const imgFolderOf = p => String(p).startsWith("vttpages/") ? "maps" : "";
function unpackDocs(map) { const o = {}; for (const [k, v] of Object.entries(map)) o[k] = unpackImages(v, imgFolderOf(k)); return o; }
const DATA_URL = /data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)/g;
function unpackImages(v, folder) {
  if (typeof v === "string") return v.length > 200 && v.includes("data:image/") ? v.replace(DATA_URL, (m, t, b64) => saveImage(Buffer.from(b64, "base64"), EXT["image/" + t] || "png", "", folder)) : v;
  if (Array.isArray(v)) return v.map(x => unpackImages(x, folder));
  if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = unpackImages(x, folder); return o; }
  return v;
}

// ---------- live updates (server-sent events) ----------
const clients = new Set();
// Players only hear about what they're allowed to see; something hidden after they loaded it is removed from their screen.
let SEQ = 0; // every change sent out gets the next number, so a device can tell which of two arrived last
function broadcast(msg, event) {
  const line = (event ? "event: " + event + "\n" : "") + "data: " + JSON.stringify(msg) + "\n\n";
  let pline = null;
  for (const c of clients) {
    if (c.role !== "player" || event) { c.write(line); continue; }
    if (pline === null) { const [col] = String(msg.path || "").split("/"); pline = PLAYER_COLS.includes(col) ? "data: " + JSON.stringify(playerSees(msg.path, msg.doc) ? Object.assign({}, msg, { doc: playerCopy(msg.path, msg.doc) }) : { path: msg.path, doc: null, from: msg.from }) + "\n\n" : ""; }
    if (pline) c.write(pline);
  }
}
setInterval(() => { for (const c of clients) c.write(": ping\n\n"); }, 25000);
// Tokens for a hidden sheet or entry carry what players may see of it, so they're sent again when it changes.
function npcTokensChanged(ref) {
  if (![...clients].some(c => c.role === "player")) return;
  const sm = ref.startsWith("c:") ? "s:" + ref.slice(2) + ":" : null; // and the character's summons, whose form may have changed
  for (const [k, t] of Object.entries(docs)) if (k.startsWith("vtttokens/") && t && (t.ref === ref || (sm && typeof t.ref === "string" && t.ref.startsWith(sm))) && playerSees(k, t)) {
    const line = "data: " + JSON.stringify({ path: k, doc: playerCopy(k, t) }) + "\n\n";
    for (const c of clients) if (c.role === "player") c.write(line);
  }
}

// ---------- http ----------
function addresses(port) {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === "IPv4" && !a.internal && !/^169\.254\./.test(a.address)) out.push("http://" + a.address + ":" + port + "/");
  return out;
}
function readBody(req, limit) {
  return new Promise((res, rej) => {
    const chunks = []; let n = 0;
    req.on("data", c => { n += c.length; if (n > limit) { rej(Object.assign(new Error("too large"), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => res(Buffer.concat(chunks))); req.on("error", rej);
  });
}
const send = (res, code, body, type) => { res.writeHead(code, { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const MIME = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".json": "application/json", ".ico": "image/x-icon" };
let PORT = START_PORT;

async function handle(req, res) {
  const url = new URL(req.url, "http://x"), p = decodeURIComponent(url.pathname);
  try {
    if (p === "/" || p === "/index.html") {
      // (DnD Codex.exe carries the page inside itself; otherwise it's the file in the folder.)
      const packed = global.CODEX_ASSET && global.CODEX_ASSET("DnD Codex.html");
      if (!packed && !fs.existsSync(PAGE)) return send(res, 500, "DnD Codex.html is missing from the folder.", "text/plain");
      let html = packed ? packed.toString("utf8") : fs.readFileSync(PAGE, "utf8");
      const flags = `window.__CODEX_SERVER = true; window.__CODEX_ROLE = ${JSON.stringify(roleOf(req) || "ask")}; window.__CODEX_HOST = ${isLocal(req)}; window.__CODEX_PIN_SET = ${!!conf.pinHash}; window.__CODEX_PLAYER_PW = ${playerPwNeeded(req)}; window.__CODEX_PLAYER_PW_SET = ${!!conf.playerHash};`;
      html = html.replace(/<script id="codex-local">[^<]*<\/script>/, '<script id="codex-local">' + flags + '</script>');
      if (!html.includes("__CODEX_SERVER")) html = html.replace("<title>", '<script id="codex-local">' + flags + '</script><title>');
      return send(res, 200, html, MIME[".html"]);
    }
    if (p === "/api/login" && req.method === "POST") {
      const b = JSON.parse((await readBody(req, 10000)).toString("utf8") || "{}");
      const role = b.role === "gm" ? "gm" : "player";
      const wait = lockedOut(req); if (wait) return send(res, 429, { error: "wait", minutes: wait });
      if (role === "gm") {
        if (!conf.pinHash) return send(res, 403, { error: "nopin" });
        if (hashPin(b.pin) !== conf.pinHash) { failed(req); return send(res, 403, { error: "wrong" }); }
      } else if (playerPwNeeded(req)) {
        if (!conf.playerHash) return send(res, 403, { error: "noplayerpw" });
        if (hashPin("player:" + String(b.pin || "")) !== conf.playerHash) { failed(req); return send(res, 403, { error: "wrong" }); }
      }
      const token = crypto.randomBytes(24).toString("hex");
      conf.sessions[token] = { role, at: new Date().toISOString(), from: isPublic(req) ? "internet" : "home" }; saveConf();
      res.setHeader("Set-Cookie", "codex_session=" + token + "; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax" + (isPublic(req) ? "; Secure" : ""));
      console.log("  " + (role === "gm" ? "GM" : "A player") + " signed in" + (isPublic(req) ? " from the internet" : "") + ".");
      return send(res, 200, { ok: true, role });
    }
    if (p === "/api/logout" && req.method === "POST") {
      const t = cookie(req, "codex_session"); if (t && conf.sessions[t]) { delete conf.sessions[t]; saveConf(); }
      res.setHeader("Set-Cookie", "codex_session=; Path=/; Max-Age=0"); return send(res, 200, { ok: true });
    }
    const role = roleOf(req);
    if (p.startsWith("/api/") && !role) return send(res, 401, { error: "choose a role first" });
    if (p === "/api/gmpin" && req.method === "POST") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      const b = JSON.parse((await readBody(req, 10000)).toString("utf8") || "{}"), pin = String(b.pin || "");
      if (pin.length < 4) return send(res, 400, { error: "short" });
      conf.pinHash = hashPin(pin);
      // A new password signs out every GM on other devices; players stay signed in.
      for (const [t, sess] of Object.entries(conf.sessions)) if (sess.role === "gm") delete conf.sessions[t];
      saveConf(); return send(res, 200, { ok: true });
    }
    if (p === "/api/playerpw" && req.method === "POST") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      const b = JSON.parse((await readBody(req, 10000)).toString("utf8") || "{}"), pw = String(b.pin || "");
      if (pw.length < 4) return send(res, 400, { error: "short" });
      conf.playerHash = hashPin("player:" + pw);
      // A new player password signs every player out; they sign in again with the new one.
      for (const [t, sess] of Object.entries(conf.sessions)) if (sess.role === "player") delete conf.sessions[t];
      saveConf(); for (const c of clients) if (c.role === "player") c.write("event: reload\ndata: {}\n\n");
      return send(res, 200, { ok: true });
    }
    if (p === "/api/github") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      if (req.method === "GET") return send(res, 200, ghStatus());
      const body = req.method === "POST" ? JSON.parse((await readBody(req, 64 * 1024)).toString("utf8") || "{}") : {};
      if (body.action === "maps") { if (conf.github) { conf.github.syncMaps = !!body.on; saveConf(); if (body.on) ghSoon(true); } return send(res, 200, ghStatus()); }
      if (body.action === "sync") { const r = await ghSync("by hand"); return send(res, r.ok ? 200 : 400, Object.assign(ghStatus(), r)); }
      // Connecting and disconnecting only from this computer itself: the key never travels over the network.
      if (!isLocal(req)) return send(res, 403, { error: "Set up GitHub sync on the computer that runs the codex." });
      if (body.action === "disconnect") { delete conf.github; saveConf(); try { fs.unlinkSync(GH_BASE); } catch (e) {} return send(res, 200, ghStatus()); }
      if (body.action === "connect") { const r = await ghConnect(String(body.repo || "").trim(), String(body.token || "").trim()); return send(res, r.ok ? 200 : 400, Object.assign(ghStatus(), r)); }
      return send(res, 400, { error: "unknown action" });
    }
    // Updates (GM): the "Codex updates" box on the Library file page. DnD Codex.exe can download and restart itself;
    // the folder version updates as it starts, so it just says whether there's one.
    if (p === "/api/update") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      let Up = global.CODEX_UPDATER; if (!Up) try { Up = require("./codex-update.js"); } catch (e) { Up = null; }
      const info = () => Up && Up.exe ? Object.assign({ exe: true }, Up.info()) : { exe: false, state: updateReady.length ? "available" : (updateChecked ? "uptodate" : "idle"), error: updateErr };
      if (req.method === "GET") return send(res, 200, info());
      const body = JSON.parse((await readBody(req, 4096)).toString("utf8") || "{}");
      if (!Up || (Up.skip && Up.skip())) return send(res, 400, { error: "Updates are turned off (no-auto-update.txt is in the codex's folder)." });
      if (body.action === "check") {
        if (Up.exe) { await Up.checkNow(); return send(res, 200, info()); }
        try { updateReady = (await Up.check()).map(f => f.name || f); updateChecked = true; updateErr = ""; } catch (e) { updateErr = e.message; }
        return send(res, 200, info());
      }
      if (body.action === "install" && Up.exe) return send(res, 200, Object.assign({ exe: true }, Up.install()));
      if (body.action === "restart" && Up.exe) {
        const r = Up.restart(() => {
          clearTimeout(saveTimer); save(); stopFunnel();
          try { fs.unlinkSync(path.join(DIR, "codex-port.txt")); } catch (e) {}
          for (const c of clients) { try { c.write("event: restarting\ndata: {}\n\n"); c.end(); } catch (e) {} }
          server.close(); publicServer.close(); if (server.closeAllConnections) { server.closeAllConnections(); publicServer.closeAllConnections(); }
          console.log("  Restarting with the new version.");
        });
        return send(res, 200, Object.assign({ exe: true }, r));
      }
      return send(res, 400, { error: "unknown action" });
    }
    // Tidying pictures (GM): what nothing uses, and taking those away, here and (on the next sync) on GitHub.
    if (p === "/api/images/unused" && req.method === "GET") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      const l = imgUnused(); return send(res, 200, { count: l.length, bytes: l.reduce((a, x) => a + x.size, 0), maps: l.filter(x => x.n.startsWith("maps/")).length, total: imgList().length });
    }
    if (p === "/api/images/clean" && req.method === "POST") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      // First catch up with GitHub, so a picture another device has just started using isn't taken away.
      if (ghConf()) { const r = await ghSync("before tidying pictures"); if (!r.ok) return send(res, 400, { error: "Couldn't sync with GitHub first, so nothing was removed. " + (r.error || "") }); }
      const l = imgUnused(), gone = new Set(conf.imgGone || []); let bytes = 0, n = 0;
      for (const x of l) { try { fs.unlinkSync(path.join(IMG, ...x.n.split("/"))); bytes += x.size; n++; gone.add(x.n); if (x.n.startsWith("maps/")) gone.add(x.n.slice(5)); } catch (e) {} }
      conf.imgGone = [...gone]; saveConf(); if (n) ghSoon(true);
      console.log("  Removed " + n + " unused picture" + (n === 1 ? "" : "s") + ".");
      return send(res, 200, { removed: n, bytes });
    }
    if (p === "/api/all" && req.method === "GET") {
      const out = role === "gm" ? docs : Object.fromEntries(Object.entries(docs).filter(([k, d]) => playerSees(k, d)).map(([k, d]) => [k, playerCopy(k, d)]));
      return send(res, 200, { docs: out, info: { urls: addresses(PORT), role, pinSet: !!conf.pinHash, playerPwSet: !!conf.playerHash, publicUrl: role === "gm" ? publicUrl : "", funnel: role === "gm" ? funnelNote : "", github: role === "gm" ? ghStatus() : null, update: role === "gm" ? updateInfo() : null } });
    }
    if (p === "/api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      res.role = role; res.write("retry: 2000\n\n"); clients.add(res); req.on("close", () => clients.delete(res)); return;
    }
    if (p === "/api/ops" && req.method === "POST") {
      // saved: each write's place in the order of changes (seq), and the doc as stored when the server changed it.
      const body = JSON.parse((await readBody(req, 80 * 1024 * 1024)).toString("utf8")), rejected = [], saved = {};
      const visBefore = role === "gm" && (body.ops || []).some(o => /^vtt(camps|pages)\//.test(String(o.path))) ? vttVisibleSig() : null;
      for (const op of body.ops || []) {
        if (typeof op.path !== "string" || !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(op.path)) continue;
        // Players may only touch characters they can see, and can't hide or unhide one.
        if (role !== "gm" && op.path.startsWith("vttpages/")) { const merged = playerMapEdit(op.path, op.doc) || playerDoorWrite(op.path, op.doc); if (!merged) { rejected.push(op.path); continue; } docs[op.path] = merged; const sq = ++SEQ; broadcast({ path: op.path, doc: merged, from: body.from, seq: sq }); saved[op.path] = { seq: sq }; continue; }
        // What the server adds to tokens for players (a form's size, an NPC's picture) comes back with their writes: drop it.
        if (role !== "gm" && op.doc && op.path.startsWith("vtttokens/")) { op.doc = Object.assign({}, op.doc); delete op.doc.formSz; delete op.doc.npc; }
        // A player moving a token sends its whole doc, which can be a moment out of date (the GM changed its fuel or HP
        // while the move was on its way). Take only what a player may change from it, on top of what's stored.
        let merged = false;
        if (role !== "gm" && op.doc && op.path.startsWith("vtttokens/") && docs[op.path]) {
          const pick = {}; for (const k of PLAYER_TOKEN_KEYS) if (k in op.doc) pick[k] = op.doc[k];
          const next = Object.assign({}, docs[op.path], pick);
          if (docs[op.path].int && op.doc.int) next.int = shipDoorMerge(docs[op.path].int, op.doc.int);
          merged = JSON.stringify(next) !== JSON.stringify(op.doc); op.doc = next;
        }
        if (role !== "gm" && (!playerMayWrite(op.path, op.doc) || (docs[op.path] && docs[op.path].hidden))) { rejected.push(op.path); continue; }
        if (role !== "gm" && op.doc) { op.doc = Object.assign({}, op.doc); delete op.doc.hidden; }
        if (op.doc && op.path.startsWith("vttlive/")) op.doc = Object.assign({}, op.doc, { _at: Date.now() });
        const sq = ++SEQ; saved[op.path] = { seq: sq };
        if (op.doc) { const d = unpackImages(op.doc, imgFolderOf(op.path)); docs[op.path] = d; broadcast({ path: op.path, doc: d, from: body.from, seq: sq }); if (merged) saved[op.path].doc = playerCopy(op.path, d); if (op.path.startsWith("characters/")) npcTokensChanged("c:" + op.path.slice(11)); else if (op.path.startsWith("entries/")) npcTokensChanged("e:" + op.path.slice(8)); }
        else { delete docs[op.path]; broadcast({ path: op.path, doc: null, from: body.from, seq: sq }); }
      }
      // Opening or closing maps to players: their devices reload what they're allowed to see.
      if (visBefore !== null && visBefore !== vttVisibleSig()) for (const c of clients) if (c.role === "player") c.write("event: reload\ndata: {}\n\n");
      if ((body.ops || []).some(o => !/^(vttlive|arcade)\//.test(String(o.path)))) scheduleSave();
      return send(res, 200, { ok: true, rejected, saved });
    }
    if (p === "/api/import" && req.method === "POST") {
      if (role !== "gm") return send(res, 403, { error: "gm only" });
      const data = JSON.parse((await readBody(req, 300 * 1024 * 1024)).toString("utf8"));
      if (!data || data.kind !== "lore-codex-backup") return send(res, 400, { error: "not a library file" });
      if (fs.existsSync(LIB)) { fs.mkdirSync(BAK, { recursive: true }); fs.copyFileSync(LIB, path.join(BAK, "library-before-import-" + Date.now() + ".json")); }
      docs = unpackDocs(fromFile(data)); save(); broadcast({}, "reload"); ghSoon(true);
      console.log("  Library loaded: " + Object.keys(docs).filter(k => k.startsWith("entries/")).length + " entries.");
      return send(res, 200, { ok: true });
    }
    if (p === "/api/upload" && req.method === "POST") {
      const type = String(url.searchParams.get("type") || "").toLowerCase(), name = String(url.searchParams.get("name") || "image");
      const ext = EXT[type] || ((name.match(/\.(png|jpe?g|webp|gif)$/i) || [])[1] || "").toLowerCase().replace("jpeg", "jpg");
      if (!ext) return send(res, 415, { error: "unsupported" });
      const buf = await readBody(req, 20 * 1024 * 1024);
      const u = saveImage(buf, ext, name.replace(/\.[^.]+$/, ""), url.searchParams.get("folder") === "maps" ? "maps" : "");
      return send(res, 200, { id: u.slice(7), url: u, sizeBytes: buf.length, contentType: type });
    }
    // Plain files from the folder: pictures and the spelling dictionary. Nothing outside the folder.
    // The codex's icon (for its window and taskbar button), from inside DnD Codex.exe or the folder.
    const ICONS = { "/favicon.ico": "DnD Codex.ico", "/icon-192.png": "icon-192.png", "/icon-512.png": "icon-512.png", "/manifest.webmanifest": "manifest.webmanifest" };
    if (req.method === "GET" && ICONS[p]) { const n = ICONS[p], f = path.join(DIR, n), buf = (global.CODEX_ASSET && global.CODEX_ASSET(n)) || (fs.existsSync(f) ? fs.readFileSync(f) : null);
      if (!buf) return send(res, 404, "Not found", "text/plain");
      res.writeHead(200, { "Content-Type": { ".ico": "image/x-icon", ".png": "image/png", ".webmanifest": "application/manifest+json" }[path.extname(n)], "Cache-Control": "public, max-age=86400" }); return res.end(buf); }
    if (req.method === "GET" && (/^\/images\/(maps\/)?[^/\\]+$/.test(p) || p === "/dict-en.txt")) {
      const file = path.join(DIR, p), packed = p === "/dict-en.txt" && global.CODEX_ASSET && global.CODEX_ASSET("dict-en.txt");
      if (packed) { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" }); return res.end(packed); }
      if (!file.startsWith(DIR) || !fs.existsSync(file)) return send(res, 404, "Not found", "text/plain");
      res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "public, max-age=86400" });
      return fs.createReadStream(file).pipe(res);
    }
    send(res, 404, "Not found", "text/plain");
  } catch (e) { send(res, e.status || 500, { error: e.message }); }
}

load(); dailyBackup(); mapsFolder();
// Once: the pictures map pages use move into images/maps/ (copied, if something else uses the same picture too), and the
// map pages are pointed at them there.
function mapsFolder() {
  if (conf.mapsFolder) return;
  try {
    const onMaps = new Set(), elsewhere = new Set(), RE = /images\/([A-Za-z0-9._-]+)/g;
    for (const [k, d] of Object.entries(docs)) { const j = JSON.stringify(d); let m; RE.lastIndex = 0; while ((m = RE.exec(j))) (k.startsWith("vttpages/") ? onMaps : elsewhere).add(m[1]); }
    const move = [...onMaps].filter(n => { try { return fs.statSync(path.join(IMG, n)).isFile(); } catch (e) { return false; } });
    if (move.length) {
      fs.mkdirSync(path.join(IMG, "maps"), { recursive: true });
      for (const n of move) { const a = path.join(IMG, n), b = path.join(IMG, "maps", n); if (!fs.existsSync(b)) { if (elsewhere.has(n)) fs.copyFileSync(a, b); else fs.renameSync(a, b); } else if (!elsewhere.has(n)) fs.unlinkSync(a); }
      const set = new Set(move);
      for (const k of Object.keys(docs)) if (k.startsWith("vttpages/")) docs[k] = JSON.parse(JSON.stringify(docs[k]).replace(RE, (m, n) => set.has(n) ? "images/maps/" + n : m));
      save(); console.log("  Moved " + move.length + " map picture" + (move.length === 1 ? "" : "s") + " into images/maps.");
    }
    conf.mapsFolder = new Date().toISOString(); saveConf();
  } catch (e) { console.log("  Couldn't sort map pictures into images/maps: " + e.message); }
}

// ---------- Tailscale Funnel: a public https link to the Funnel door ----------
let publicUrl = "", funnelNote = "";
function tailscaleExe() {
  if (process.platform !== "win32") return "tailscale";
  const pf = path.join(process.env.ProgramFiles || "C:\\Program Files", "Tailscale", "tailscale.exe");
  return fs.existsSync(pf) ? '"' + pf + '"' : "tailscale";
}
function ts(args, timeout) { return new Promise(resolve => exec(tailscaleExe() + " " + args, { timeout: timeout || 20000, windowsHide: true }, (err, out, errOut) => resolve({ err, out: String(out || ""), errOut: String(errOut || "") }))); }
async function startFunnel() {
  if (!USE_FUNNEL) { funnelNote = "Funnel is turned off (FUNNEL=off)."; return; }
  const st = await ts("status --json", 10000);
  if (st.err) { funnelNote = "Tailscale isn't installed or isn't running, so there's no internet link. Home Wi-Fi links still work."; console.log("  " + funnelNote + "\n"); return; }
  let dns = ""; try { dns = String((JSON.parse(st.out).Self || {}).DNSName || "").replace(/\.$/, ""); } catch (e) {}
  console.log("  Turning on the internet link (Tailscale Funnel)...");
  // The first time, Tailscale asks you to approve Funnel in the browser and waits; it carries on by itself once approved.
  const r = await new Promise(resolve => {
    const exe = tailscaleExe().replace(/^"|"$/g, "");
    let out = "", asked = false, done = false;
    const finish = (err) => { if (!done) { done = true; resolve({ err, out, errOut: "" }); } };
    let child;
    try { child = require("child_process").spawn(exe, ["funnel", "--bg", "http://127.0.0.1:" + PUBLIC_PORT], { windowsHide: true }); }
    catch (e) { return finish(e); }
    const onData = d => {
      out += String(d);
      const consent = !asked && (out.match(/https:\/\/login\.tailscale\.com\/\S+/) || [])[0];
      if (consent) {
        asked = true; funnelNote = "Waiting for you to approve Funnel in the page that opened.";
        console.log("\n  Funnel isn't turned on for your Tailscale account yet. A page is opening to turn it on:\n  " + consent + "\n  Approve it there; the codex carries on by itself.\n");
        exec((process.platform === "win32" ? 'start "" ' : process.platform === "darwin" ? "open " : "xdg-open ") + '"' + consent + '"', () => {});
      }
    };
    child.stdout.on("data", onData); child.stderr.on("data", onData);
    child.on("error", e => finish(e));
    child.on("close", code => finish(code ? new Error((out.trim().split("\n").pop() || "exit " + code)) : null));
    const giveUp = msg => { if (done) return; try { child.kill(); } catch (e) {} finish(new Error(msg)); };
    setTimeout(() => { if (!asked) giveUp("Tailscale didn't answer."); else setTimeout(() => giveUp("Funnel wasn't approved within 10 minutes. Restart the codex to try again."), 540000).unref(); }, 60000).unref();
  });
  const text = r.out;
  if (r.err) { funnelNote = "Tailscale couldn't turn on Funnel: " + String(r.err.message || "").trim().split("\n")[0]; console.log("  " + funnelNote + "\n"); return; }
  publicUrl = (text.match(/https:\/\/[a-z0-9.-]+\.ts\.net\S*/i) || [])[0] || (dns ? "https://" + dns + "/" : "");
  if (publicUrl && !publicUrl.endsWith("/")) publicUrl += "/";
  funnelNote = conf.playerHash ? "" : "Set a player password (Library file page) so players can sign in from the internet.";
  console.log("  From anywhere (players need the player password):\n                      " + publicUrl + "\n");
  if (!conf.pinHash || !conf.playerHash) console.log("  Set " + [!conf.playerHash && "a player password", !conf.pinHash && "a GM password"].filter(Boolean).join(" and ") + " on the Library file page before sharing it.\n");
}
let funnelStopped = false;
function stopFunnel() {
  if (!publicUrl || funnelStopped) return; funnelStopped = true;
  try { require("child_process").execSync(tailscaleExe() + " funnel --https=443 off", { timeout: 8000, windowsHide: true, stdio: "ignore" }); } catch (e) {}
}

const server = http.createServer(handle);
server.on("error", e => {
  if (e.code === "EADDRINUSE" && PORT < START_PORT + 10) { PORT++; server.listen(PORT, "0.0.0.0"); }
  else { console.error("  Couldn't start: " + e.message); process.exit(1); }
});
// The Funnel door listens on this computer only, so nobody on the network can reach it directly.
const publicServer = http.createServer(handle);
publicServer.on("error", e => { console.error("  The internet door (port " + PUBLIC_PORT + ") couldn't open: " + e.message + ". Home Wi-Fi still works."); });
server.listen(PORT, "0.0.0.0", () => {
  const n = Object.keys(docs).filter(k => k.startsWith("entries/")).length;
  console.log("\n  DnD Codex is running" + (n ? " (" + n + " entries)" : " (no library yet: load one in the browser)") + ".\n");
  console.log("  On this computer:   http://localhost:" + PORT + "/");
  const lan = addresses(PORT);
  if (lan.length) { console.log("  On your phone or other devices on the same Wi-Fi:"); lan.forEach(u => console.log("                      " + u)); }
  console.log(process.env.CODEX_AUTOSTOP ? "\n  It stops by itself a few seconds after every codex window is closed.\n" : "\n  Keep this window open while you use the codex. Close it (or press Ctrl+C) to stop.\n");
  if (!process.env.NO_BROWSER) exec((process.platform === "win32" ? 'start "" ' : process.platform === "darwin" ? "open " : "xdg-open ") + "http://localhost:" + PORT + "/", () => {});
  publicServer.listen(PUBLIC_PORT, "127.0.0.1", () => { startFunnel(); });
  if (ghConf()) ghSync("on start").then(r => console.log(r.ok ? "  GitHub: " + r.note : "  GitHub sync didn't work: " + r.error));
  // The taskbar launcher reads this to find the server (the port can move up if 3210 is busy).
  try { fs.writeFileSync(path.join(DIR, "codex-port.txt"), String(PORT)); } catch (e) {}
});
// ---------- updates: the Start files update the codex before it starts (codex-update.js); while it runs, it checks
// every few hours and tells the GM when a newer version is out (it installs next time the codex starts).
let updateReady = [], updateChecked = false, updateErr = "";
let justUpdated = (() => { try { const t = Date.parse(fs.readFileSync(path.join(DIR, "codex-updated.txt"), "utf8")); fs.unlinkSync(path.join(DIR, "codex-updated.txt")); return Date.now() - t < 10 * 60000; } catch (e) { return false; } })();
function updateInfo() { const r = { ready: updateReady.length > 0, justUpdated }; return r; }
function updateCheck() {
  let U = global.CODEX_UPDATER; if (!U) try { U = require("./codex-update.js"); } catch (e) { return; } if (U.skip()) return;
  U.check().then(todo => { const was = updateReady.length; updateReady = todo.map(f => f.name);
    if (updateReady.length && !was) { console.log("  A DnD Codex update is out: close the codex and start it again to get it.");
      const st = "event: update\ndata: " + JSON.stringify(updateInfo()) + "\n\n"; for (const c of clients) if (c.role === "gm") c.write(st); } }).catch(() => {});
}
setTimeout(updateCheck, 20000).unref(); setInterval(updateCheck, 4 * 3600 * 1000).unref();
// Started from the taskbar launcher (no console window): stop by ourselves once every codex window,
// ours and the players', has been closed for a couple of minutes.
if (process.env.CODEX_AUTOSTOP) {
  // A few seconds' grace, so reloading a window (or a phone briefly dropping off Wi-Fi) doesn't stop it. At start it
  // waits longer, for the first window to open.
  let idleSince = Date.now(), seen = false, tick = Date.now();
  setInterval(() => {
    // Waking from sleep (a laptop lid closed on a plane): the clock jumped, so the windows haven't had time to reconnect yet.
    const now = Date.now(); if (now - tick > 8000) idleSince = now; tick = now;
    if (clients.size) { idleSince = Date.now(); seen = true; return; }
    if (Date.now() - idleSince > (seen ? 10 : 90) * 1000) { console.log("  Every window is closed, so the codex is stopping."); shutdown(); }
  }, 2000).unref();
}
function shutdown() {
  clearTimeout(saveTimer); try { save(); } catch (e) {} stopFunnel();
  try { fs.unlinkSync(path.join(DIR, "codex-port.txt")); } catch (e) {}
  // Give GitHub a few seconds to take the last changes (Windows allows about five when the window is closed).
  if (ghConf() && ghDirty) { const done = () => process.exit(0); ghSync("on close").then(done, done); setTimeout(done, process.env.CODEX_AUTOSTOP ? 30000 : 4000); return; }
  process.exit(0);
}
process.on("SIGINT", shutdown); process.on("SIGTERM", shutdown); process.on("SIGHUP", shutdown); process.on("SIGBREAK", shutdown);
