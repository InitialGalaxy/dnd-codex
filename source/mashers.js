// ===== Monster Mashers (the Arcade) =====
// A two-player tile game from "A Merchant's Guide to Deadly Monsters". Each side lays carved monster tiles ("mashers")
// into a 3x3 Pit; a laid masher flips ("mashes") any touching enemy tile whose facing edge has fewer fangs. When the
// ninth square fills, whoever controls more tiles wins (the second player adds one: "the last bite").
//
// Data:
//   settings/mashers   { list: [masher], starter: [id] }   the GM's mashers (players can read it). Until the GM saves,
//                      the starter ten below are used.
//   masher             { id, name, entry (bestiary id, for the portrait), kin, rar: "c"|"u"|"r"|"l", f: [top, right, bottom, left], trait }
//   characters/<id>.mm { own: { mashId: count }, deck: [mashId x10] }   a character's collection and deck. Missing: the starter ten.
//   arcade/mm          a match on the TV (the GM's laptop runs it). Phones send their moves as arcade/q-<device>.
// Practice games against an NPC run on the device alone and are never saved.
const MM_KIN = ["Beast", "Dragon", "Undead", "Fiend", "Aberration", "Construct", "Elemental", "Fey", "Giant", "Monstrosity"];
// [name, most fangs in total, most per deck]
const MM_RAR = { c: ["Common", 4, 99], u: ["Uncommon", 6, 4], r: ["Rare", 8, 2], e: ["Epic", 10, 1], l: ["Legendary", 12, 1] };
const MM_RANK = { c: 0, u: 1, r: 2, e: 3, l: 4 };
const MM_SKILL = { novice: "Novice", experienced: "Experienced", veteran: "Veteran" };
const MM_STARTER = [
  { id: "worg", name: "Worg", entry: "cworg", kin: "Monstrosity", rar: "c", f: [1, 2, 0, 1] },
  { id: "harpy", name: "Harpy", entry: "emwj44onxb3jah", kin: "Monstrosity", rar: "c", f: [2, 0, 1, 1] },
  { id: "axebeak", name: "Axe Beak", entry: "caxe-beak", kin: "Beast", rar: "c", f: [0, 2, 1, 1] },
  { id: "firehound", name: "Fire Hound", entry: "cfirehound", kin: "Elemental", rar: "c", f: [1, 1, 2, 0] },
  { id: "tadpole", name: "Slaad Tadpole", entry: "cslaad-tadpole", kin: "Aberration", rar: "c", f: [0, 1, 1, 2] },
  { id: "ogre", name: "Ogre", entry: "cogre", kin: "Giant", rar: "c", f: [2, 1, 0, 1] },
  { id: "owlbear", name: "Owlbear", entry: "cowlbear", kin: "Monstrosity", rar: "u", f: [3, 1, 0, 2] },
  { id: "griffon", name: "Griffon", entry: "cgriffon", kin: "Monstrosity", rar: "u", f: [2, 0, 1, 3] },
  { id: "troll", name: "Troll", entry: "ctroll", kin: "Giant", rar: "u", f: [1, 3, 2, 0] },
  { id: "manticore", name: "Manticore", entry: "cmanticore", kin: "Monstrosity", rar: "r", f: [2, 2, 1, 3] }
];
const MM = { local: null, mine: null, sel: null, gmFor: null, prac: null, edit: null, deckFor: "", deckSel: null, timer: 0 };
const MM_ME_KEY = "codex.mmme";

const mmDefs = () => { const s = S.mashers; return s && Array.isArray(s.list) && s.list.length ? s.list : MM_STARTER; };
const mmStarter = () => { const s = S.mashers, ids = s && Array.isArray(s.starter) && s.starter.length ? s.starter : MM_STARTER.map(m => m.id); return ids.filter(id => mmDef(id)); };
const mmDef = id => mmDefs().find(m => m.id === id) || null;
const mmFangs = m => (m.f || []).reduce((a, n) => a + (Number(n) || 0), 0);
const mmCrooked = m => mmFangs(m) > (MM_RAR[m.rar] || MM_RAR.c)[1] || (m.f || []).some(n => n < 0 || n > 5);
// A character's collection and deck (the starter ten until the GM or the player changes it).
function mmColl(cid) { const c = S.chars && S.chars.get(cid), mm = c && c.mm;
  const own = mm && mm.own && typeof mm.own === "object" ? Object.assign({}, mm.own) : Object.fromEntries(mmStarter().map(id => [id, 1]));
  Object.keys(own).forEach(id => { if (!mmDef(id) || !(own[id] > 0)) delete own[id]; });
  const deck = (mm && Array.isArray(mm.deck) ? mm.deck : Object.keys(own).flatMap(id => Array(own[id]).fill(id)).slice(0, 10)).filter(id => mmDef(id));
  return { own, deck }; }
// Why a deck isn't legal yet (empty when it is).
function mmDeckProblems(deck, own) {
  const out = [], n = {}; deck.forEach(id => n[id] = (n[id] || 0) + 1);
  if (deck.length !== 10) out.push(`A deck is exactly ten mashers (this one has ${deck.length}).`);
  Object.entries(n).forEach(([id, k]) => { const m = mmDef(id); if (!m) return;
    if (own && k > (own[id] || 0)) out.push(`Only ${own[id] || 0} ${m.name} in the collection.`);
    if (m.rar !== "c" && k > 1) out.push(`Only one ${m.name}: two alike is for Commons.`);
    if (m.rar === "c" && k > 2) out.push(`At most two ${m.name}.`); });
  ["u", "r", "e", "l"].forEach(r => { const k = deck.filter(id => (mmDef(id) || {}).rar === r).length; if (k > MM_RAR[r][2]) out.push(`At most ${MM_RAR[r][2]} ${MM_RAR[r][0]} in a deck (this has ${k}).`); });
  deck.forEach(id => { const m = mmDef(id); if (m && mmCrooked(m)) out.push(`${m.name} is crooked (too many fangs for its rarity).`); });
  return [...new Set(out)]; }
// An NPC's ten, drawn from every masher: novices lean on Commons, veterans on the rarest tiles (all within the deck rules).
// An NPC's ten: Novices only carry Rare and below, Experienced NPCs bring an Epic, Veterans a Legendary (when any have
// been carved). The rest is drawn at random within the deck rules, leaning rarer for the higher ranks.
function mmNpcDeck(skill) {
  const allow = { novice: ["c", "u", "r"], experienced: ["c", "u", "r", "e"], veteran: ["c", "u", "r", "e", "l"] }[skill] || ["c", "u", "r"];
  const w = { novice: { c: 6, u: 2, r: 1 }, experienced: { c: 3, u: 4, r: 3, e: 2 }, veteran: { c: 1, u: 4, r: 6, e: 4, l: 4 } }[skill] || { c: 3, u: 3, r: 2 };
  const pool = mmDefs().filter(m => !mmCrooked(m) && allow.includes(m.rar)).flatMap(m => m.rar === "c" ? [m, m] : [m]), deck = [];
  const must = { experienced: "e", veteran: "l" }[skill], top = must && pool.filter(m => m.rar === must);
  if (top && top.length) { const m = top[Math.floor(Math.random() * top.length)]; deck.push(m); pool.splice(pool.indexOf(m), 1); }
  while (deck.length < 10 && pool.length) {
    const ok = pool.filter(m => { const k = deck.filter(x => x.rar === m.rar).length; return m.rar === "c" || k < MM_RAR[m.rar][2]; });
    if (!ok.length) break;
    let t = ok.reduce((a, m) => a + (w[m.rar] || 1), 0) * Math.random(), pick = ok[0];
    for (const m of ok) { t -= w[m.rar] || 1; if (t <= 0) { pick = m; break; } }
    deck.push(pick); pool.splice(pool.indexOf(pick), 1);
  }
  const fill = mmDefs().filter(m => m.rar === "c" && !mmCrooked(m)); let k = 0;
  while (deck.length < 10) deck.push(fill.length ? fill[k++ % fill.length] : mmDefs()[deck.length % mmDefs().length]); // (not enough mashers carved yet)
  return deck.map(m => m.id); }
const mmShuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ----- the rules -----
// Squares 0-8, left to right, top to bottom. Edges: 0 top, 1 right, 2 bottom, 3 left.
const MM_NB = sq => [[sq - 3, 0, 2], [sq % 3 < 2 ? sq + 1 : -1, 1, 3], [sq + 3, 2, 0], [sq % 3 > 0 ? sq - 1 : -1, 3, 1]].filter(([n]) => n >= 0 && n < 9);
// seats: [{ kind: "char"|"npc", cid, name, img, skill, deck: [ids], claw: [ids], stake }]
function mmNew(o) {
  const g = { gid: "m" + Date.now().toString(36), kind: "mm", board: Array(9).fill(null), turn: 0, first: null, phase: "roll", log: [], last: null, high: !!o.high, prac: !!o.prac,
    seats: o.seats.map(s => { const pile = mmShuffle(s.deck); return Object.assign({}, s, { pile: pile.slice(5), claw: pile.slice(0, 5), n: 0 }); }), grudge: o.grudge || 0, grudgeChooser: o.grudgeChooser || 0 };
  if (o.rolls) g.rolls = o.rolls;
  mmRoll(g); return g; }
function mmRoll(g) {
  let a, b; do { a = 1 + Math.floor(Math.random() * 6); b = 1 + Math.floor(Math.random() * 6); } while (a === b);
  if (g.grudge && g.rolls) [a, b] = g.rolls; g.rolls = [a, b]; g.chooser = g.grudge ? g.grudgeChooser : a > b ? 0 : 1; g.phase = "choose";
  g.log.unshift(g.grudge ? `Grudge Match: ${g.seats[g.chooser].name} lost the opening roll last time, and chooses who lays first.` : `Opening roll: ${g.seats[0].name} ${a}, ${g.seats[1].name} ${b}. ${g.seats[g.chooser].name} chooses who lays first.`);
  if (g.seats[g.chooser].kind === "npc") mmChoose(g, g.chooser === 0 ? 1 : 0); // old hands go second (the last bite)
}
function mmChoose(g, firstSeat) { g.first = firstSeat; g.turn = firstSeat; g.phase = "play"; g.log.unshift(`${g.seats[firstSeat].name} lays first. ${g.seats[1 - firstSeat].name} gets the last bite.`); }
// Lay masher i of the claw on square sq. Returns the squares it mashed.
function mmLay(g, seat, i, sq) {
  const s = g.seats[seat], id = s.claw[i], m = mmDef(id); if (!m || g.board[sq] || g.phase !== "play" || g.turn !== seat) return null;
  g.board[sq] = { id, o: seat }; s.claw.splice(i, 1); if (s.pile.length) s.claw.push(s.pile.shift());
  const mashed = [];
  MM_NB(sq).forEach(([n, e, opp]) => { const t = g.board[n]; if (!t || t.o === seat) return; const tm = mmDef(t.id); if (!tm) return;
    if ((m.f[e] || 0) > (tm.f[opp] || 0)) { t.o = seat; mashed.push(n); } });
  g.last = { sq, seat, mashed, at: Date.now() };
  g.log.unshift(`${s.name} laid the ${m.name}${mashed.length ? ` and mashed ${mashed.map(n => "the " + (mmDef(g.board[n].id) || {}).name).join(", ")}` : ""}.`);
  if (g.board.every(Boolean)) mmEnd(g); else g.turn = 1 - seat;
  return mashed; }
const mmCount = (g, seat) => g.board.filter(t => t && t.o === seat).length + (g.first != null && seat !== g.first ? 1 : 0);
function mmEnd(g) {
  const a = mmCount(g, 0), b = mmCount(g, 1); g.score = [a, b];
  if (a === b) { g.phase = "draw"; g.result = null; g.log.unshift(`Stalemate, ${a} apiece.`); return; }
  g.result = a > b ? 0 : 1; g.phase = g.high && !g.prac ? "take" : "end";
  g.log.unshift(`${g.seats[g.result].name} wins ${Math.max(a, b)} to ${Math.min(a, b)}${g.prac ? "" : " and claims the Stake"}.`);
  if (g.phase === "take" && g.seats[g.result].kind === "npc") { const L = g.seats[1 - g.result], best = mmBestTile(L.deck); mmTake(g, L.deck.indexOf(best)); }
}
// Surrender: the other side wins at once and claims the Stake (and a masher, at High Stakes).
function mmSurrender(g, seat) {
  if (!(g.phase === "play" || g.phase === "choose") || !g.seats[seat]) return;
  g.result = 1 - seat; g.surrendered = seat; g.score = [mmCount(g, 0), mmCount(g, 1)]; g.phase = g.high && !g.prac ? "take" : "end";
  g.log.unshift(`${g.seats[seat].name} surrendered. ${g.seats[g.result].name} wins${g.prac ? "" : " and claims the Stake"}.`);
  if (g.phase === "take" && g.seats[g.result].kind === "npc") { const L = g.seats[seat]; mmTake(g, L.deck.indexOf(mmBestTile(L.deck))); }
}
const mmBestTile = ids => ids.slice().sort((x, y) => (MM_RANK[(mmDef(y) || {}).rar] - MM_RANK[(mmDef(x) || {}).rar]) || (mmFangs(mmDef(y) || {}) - mmFangs(mmDef(x) || {})))[0];
// High Stakes: the winner takes one masher from the loser's deck. For characters it moves between their collections.
function mmTake(g, i) {
  const W = g.seats[g.result], L = g.seats[1 - g.result], id = L.deck[i], m = mmDef(id); if (!m || g.phase !== "take") return;
  g.taken = id; g.phase = "end"; g.log.unshift(`High Stakes: ${W.name} takes ${L.name}'s ${m.name}.`);
  const move = (cid, d) => { const c = S.chars && S.chars.get(cid); if (!c) return; const col = mmColl(cid); col.own[id] = Math.max(0, (col.own[id] || 0) + d);
    if (!col.own[id]) delete col.own[id]; if (d < 0) { const k = col.deck.indexOf(id); if (k >= 0) col.deck.splice(k, 1); }
    const mm = { own: col.own, deck: col.deck }; c.mm = mm; safeWrite(() => S.db.doc("characters/" + cid).set(Object.assign({}, c, { mm }))); };
  if (W.kind === "char") move(W.cid, 1); if (L.kind === "char") move(L.cid, -1);
}
// ----- the NPC -----
// Every legal play: which tile, where, how many it mashes, and how exposed it leaves things.
function mmMoves(g, seat) {
  const s = g.seats[seat], out = [];
  s.claw.forEach((id, i) => { const m = mmDef(id); if (!m) return;
    g.board.forEach((t, sq) => { if (t) return; let mash = 0, zero = 0, weak = 0;
      MM_NB(sq).forEach(([n, e, opp]) => { const u = g.board[n];
        if (!u) { if (!(m.f[e] > 0)) zero++; weak += Math.max(0, 4 - (m.f[e] || 0)); return; }
        if (u.o !== seat) { const um = mmDef(u.id); if (um && (m.f[e] || 0) > (um.f[opp] || 0)) mash++; } });
      out.push({ i, sq, mash, zero, weak, fangs: mmFangs(m), rank: MM_RANK[m.rar] || 0 }); }); });
  return out; }
// Novice: the play that mashes the most; ties go to the tile with the most fangs.
// Experienced: the same, but never leaves a 0-fang edge facing an empty square if it can help it.
// Veteran: also keeps its weak edges away from empty squares and saves its rarest tiles for when they mash.
function mmNpcMove(g, seat) {
  const sk = g.seats[seat].skill || "novice", me = g.seats[seat], op = g.seats[1 - seat];
  const own = g.board.map(t => t ? t.o : -1), fang = g.board.map(t => t ? (mmDef(t.id) || { f: [0, 0, 0, 0] }).f.slice() : null);
  const hand = me.claw.map((id, i) => ({ k: i, f: (mmDef(id) || { f: [0, 0, 0, 0] }).f })), empty = own.map((o, i) => o === -1 ? i : -1).filter(i => i >= 0);
  if (!hand.length || !empty.length) return null;
  if (sk === "novice") { if (Math.random() < .2) return { i: Math.floor(Math.random() * hand.length), sq: empty[Math.floor(Math.random() * empty.length)] }; // a fumble
    const m = mmaiGreedy(own, fang, hand, seat, false); return m && { i: m.k, sq: m.sq }; }
  // counting cards: the opponent's unplayed mashers (their claw and what's left of their deck); never which ones are in the claw
  const theirs = op.claw.concat(op.pile).map((id, i) => ({ k: i, f: (mmDef(id) || { f: [0, 0, 0, 0] }).f })), H = []; H[seat] = hand; H[1 - seat] = theirs;
  const m = sk === "experienced" ? mmaiSearch(own, fang, H, seat, g.first, { depth: 2, ms: 300, weights: [1, 0, 0, 0, 0] })
    : mmaiSearch(own, fang, H, seat, g.first, { depth: 9, ms: 450 });
  return m ? { i: m.k, sq: m.sq } : null; }

// ----- a match on the TV (GM's laptop), with phones as controllers -----
const mmLive = () => !!window.__CODEX_SERVER;
const mmGame = () => { const srv = S.arcade && S.arcade.get("mm"); if (READONLY) return srv && srv.gid ? srv : null; if (!mmLive()) return MM.local;
  const m = MM.mine; if (!m) return srv && srv.gid ? srv : null; if (!srv || !srv.gid) return m.gid ? m : null; return (m.at || 0) >= (srv.at || 0) ? m : srv; };
function mmSave(g) {
  g.at = Date.now();
  if (mmLive()) { MM.mine = JSON.parse(JSON.stringify(g)); if (!S.arcade) S.arcade = new Map(); S.arcade.set("mm", g); safeWrite(() => S.db.doc("arcade/mm").set(g)); }
  else MM.local = g;
  mmPaint(); mmNpcSoon(g);
}
function mmQuit() { MM.local = null; MM.mine = { at: Date.now() }; if (mmLive()) { if (S.arcade) S.arcade.set("mm", { at: Date.now() }); safeWrite(() => S.db.doc("arcade/mm").set({ at: Date.now() })); } }
// The NPC moves itself after a short pause (on the device that runs the game).
function mmNpcSoon(g) {
  clearTimeout(MM.timer); if (!g || READONLY && !g.prac) return;
  const s = g.seats[g.turn]; if (g.phase !== "play" || !s || s.kind !== "npc") return;
  const show = g.last ? Math.max(0, g.last.at + mmAnimMs(g.last) - Date.now()) : 0, think = { novice: 800, experienced: 1100, veteran: 1400 }[s.skill] || 1000;
  MM.timer = setTimeout(() => { const cur = g.prac ? MM.prac : mmGame(); if (!cur || cur.gid !== g.gid || cur.phase !== "play" || cur.turn !== g.turn) return;
    const m = mmNpcMove(cur, cur.turn); if (m) mmLay(cur, cur.turn, m.i, m.sq); if (cur.prac) { MM.prac = cur; mmPaint(); mmNpcSoon(cur); } else mmSave(cur); }, show + think + Math.random() * 500);
}
// Phones: arcade/q-<device> = { gid, cid, n, act: { k: "lay", i, sq } | { k: "first", seat } | { k: "take", i } }.
function mmHostTick() {
  const g = mmGame(); if (!g || READONLY || g.prac) return; let ch = false;
  (S.arcade || new Map()).forEach((d, id) => { if (!id.startsWith("q-") || !d || d.gid !== g.gid || !d.act) return;
    const seat = g.seats.findIndex(s => s.kind === "char" && s.cid === d.cid); if (seat < 0) return; const s = g.seats[seat];
    if (!(d.n > (s.n || 0))) return; s.n = d.n; const a = d.act;
    if (a.k === "lay" && g.phase === "play" && g.turn === seat) { if (mmLay(g, seat, a.i, a.sq)) ch = true; }
    else if (a.k === "first" && g.phase === "choose" && g.chooser === seat && (a.seat === 0 || a.seat === 1)) { mmChoose(g, a.seat); ch = true; }
    else if (a.k === "take" && g.phase === "take" && g.result === seat) { mmTake(g, a.i); ch = true; }
    else if (a.k === "yield") { mmSurrender(g, seat); ch = true; }
    else ch = true; });
  if (ch) mmSave(g); else mmNpcSoon(g);
}
const mmMe = g => { let id = ""; try { id = localStorage.getItem(MM_ME_KEY) || ""; } catch (e) {} return g.seats.findIndex(s => s.kind === "char" && s.cid === id); };
function mmSend(g, act) { const seat = mmMe(g); if (seat < 0) return; const s = g.seats[seat]; MM.n = Math.max(MM.n || 0, s.n || 0) + 1;
  const d = { gid: g.gid, cid: s.cid, n: MM.n, act, t: Date.now() }; if (!S.arcade) S.arcade = new Map(); S.arcade.set("q-" + VLIVE_ID, d); safeWrite(() => S.db.doc("arcade/q-" + VLIVE_ID).set(d)); }

// ----- drawing -----
const mmPortrait = m => { const e = m && m.entry && S.entries && S.entries.get(m.entry), src = e && (entryTokens(e)[0] || e.image);
  return src && /^(https?:\/\/|\/_blob\/|images\/|blob:|data:image\/)/i.test(src) ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<b>${esc((m && m.name || "?").charAt(0))}</b>`; };
// One tile. own: "" | "a" (blue, seat 0) | "b" (red, seat 1).
function mmTileHtml(m, own, extra) {
  if (!m) return `<div class="mmt back${extra && extra.cls ? " " + extra.cls : ""}"></div>`;
  const fang = (n, side) => `<span class="mmf ${side}">${"<i></i>".repeat(Math.max(0, Math.min(5, n || 0)))}<u>${n || 0}</u></span>`;
  const x = extra || {};
  return `<${x.tag || "div"} class="mmt r-${m.rar}${own ? " own-" + own : ""}${x.cls ? " " + x.cls : ""}"${x.attrs || ""}>
    <span class="mmgem" title="${MM_RAR[m.rar] ? MM_RAR[m.rar][0] : ""}"></span>${fang(m.f[0], "t")}${fang(m.f[1], "r")}${fang(m.f[2], "b")}${fang(m.f[3], "l")}
    <span class="mmface">${mmPortrait(m)}</span><span class="mmnm">${esc(m.name)}</span><span class="mmkin">${esc(m.kin || "")}</span>${x.badge || ""}</${x.tag || "div"}>`; }
const mmSeatCls = i => i === 0 ? "a" : "b";
// A laid masher drops into the Pit (0.45s), then each tile it mashes flips over in turn.
const MM_DROP = 450, MM_FLIP = 260;
const mmAnimMs = l => MM_DROP + (l && l.mashed ? l.mashed.length : 0) * MM_FLIP + (l && l.mashed && l.mashed.length ? 450 : 100);
function mmBoardHtml(g, o) {
  o = o || {}; const key = g.last ? g.gid + ":" + g.last.at : "", fresh = g.last && !(MM.seen || (MM.seen = new Set())).has(key) && Date.now() - g.last.at < 6000 ? g.last : null;
  if (fresh) MM.seen.add(key);
  return `<div class="mmpit${o.small ? " small" : ""}">${g.board.map((t, sq) => {
    if (!t) return `<div class="mmsq${o.tap ? " tap" : ""}${o.sel === sq ? " sel" : ""}" data-act="mmsq" data-v="${sq}"></div>`;
    const m = mmDef(t.id), mi = fresh ? fresh.mashed.indexOf(sq) : -1, laid = fresh && fresh.sq === sq, last = g.last && g.last.sq === sq;
    const d = (MM_DROP + Math.max(0, mi) * MM_FLIP) / 1000;
    return mmTileHtml(m, mmSeatCls(t.o), { cls: (mi >= 0 ? "mashed to-" + mmSeatCls(t.o) : "") + (laid ? " drop" : "") + (last ? " laid" : ""), attrs: mi >= 0 ? ` style="--d:${d}s"` : "",
      badge: mi >= 0 ? `<span class="mmburst" style="--d:${d + .3}s">Mashed!</span>` : "" }); }).join("")}</div>`; }
function mmSeatHtml(g, i, o) {
  const s = g.seats[i], n = g.board.filter(t => t && t.o === i).length, bite = g.first != null && i !== g.first;
  const now = g.phase === "play" && g.turn === i, img = s.img ? `<img src="${esc(s.img)}" alt="">` : `<b>${esc(s.name.charAt(0))}</b>`;
  return `<div class="mmseat s-${mmSeatCls(i)}${now ? " now" : ""}"><div class="mmav">${img}</div><div class="mmwho"><h3>${esc(s.name)}</h3>
    <small>${s.kind === "npc" ? `${MM_SKILL[s.skill] || "NPC"} NPC` : "Player"}${g.first === i ? " · lays first" : bite ? " · the last bite" : ""}</small></div>
    <div class="mmscore">${n}${bite ? `<small>+1</small>` : ""}</div>
    ${o && o.claw ? `<div class="mmclaw">${o.claw}</div>` : `<div class="mmbacks">${s.claw.map(() => "<i></i>").join("")}</div>`}
    ${!g.prac && s.stake ? `<div class="mmstake"><b>Stake</b>${esc(s.stake)}</div>` : ""}</div>`; }
function mmPhaseText(g, meSeat) {
  const S0 = g.seats[0], S1 = g.seats[1], who = i => i === meSeat ? "You" : esc(g.seats[i].name);
  if (g.phase === "choose") return `${who(g.chooser)} won the roll (${g.rolls[0]} to ${g.rolls[1]}) and ${g.chooser === meSeat ? "choose" : "chooses"} who lays first`;
  if (g.phase === "play") return g.seats[g.turn].kind === "npc" && g.turn !== meSeat ? `${esc(g.seats[g.turn].name)} is thinking<span class="mmdots"><i>.</i><i>.</i><i>.</i></span>` : `${g.turn === meSeat ? "Your" : esc(g.seats[g.turn].name) + "'s"} turn · ${g.board.filter(Boolean).length} of 9 laid`;
  if (g.phase === "take") return `${who(g.result)} won! High Stakes: ${g.result === meSeat ? "pick" : "picking"} a masher from ${esc(g.seats[1 - g.result].name)}'s deck`;
  if (g.phase === "end" && g.surrendered != null) return `${who(g.surrendered)} surrendered. ${who(g.result)} ${g.result === meSeat ? "win" : "wins"}${g.prac ? "" : " the Stake"}${g.taken && mmDef(g.taken) ? `, and ${g.result === meSeat ? "take" : "takes"} the ${esc(mmDef(g.taken).name)}` : ""}`;
  if (g.phase === "end") return `${who(g.result)} ${g.result === meSeat ? "win" : "wins"} ${Math.max(...g.score)} to ${Math.min(...g.score)}${g.prac ? "" : " and claims the Stake"}${g.taken && mmDef(g.taken) ? `, and takes the ${esc(mmDef(g.taken).name)}` : ""}`;
  if (g.phase === "draw") return `Stalemate, ${g.score[0]} apiece${g.prac ? "" : ". Each takes back their own Stake, or play a Grudge Match"}`;
  return ""; }
function mmLastText(g) { const l = g.last; if (!l) return ""; const m = mmDef(g.board[l.sq] && g.board[l.sq].id); if (!m) return "";
  if (!l.mashed.length) return `${esc(g.seats[l.seat].name)} laid the ${esc(m.name)}. Nothing mashed.`;
  return `${esc(g.seats[l.seat].name)} laid the ${esc(m.name)}: ${l.mashed.map(n => { const t = mmDef(g.board[n].id), e = MM_NB(l.sq).find(x => x[0] === n); return `${m.f[e[1]]} fangs beat the ${esc(t.name)}'s ${t.f[e[2]]}`; }).join(", ")}. <b>Mashed!</b>`; }

// The TV (the GM's laptop).
function mmTvHtml(g) {
  const gmClaw = i => { const s = g.seats[i]; if (s.kind !== "char" || MM.gmFor !== i) return null;
    return s.claw.map((id, k) => mmTileHtml(mmDef(id), mmSeatCls(i), { tag: "button", attrs: ` type="button" data-act="mmpick" data-v="${k}"`, cls: "mini" + (MM.sel === k ? " sel" : "") })).join(""); };
  const acts = [];
  if (g.phase === "choose" && g.seats[g.chooser].kind === "char") acts.push(`<span class="mmgmnote">${esc(g.seats[g.chooser].name)} chooses on their phone, or here:</span><button class="jbtn small" data-act="mmfirst" data-v="${g.chooser}">${esc(g.seats[g.chooser].name)} first</button><button class="jbtn small ghost" data-act="mmfirst" data-v="${1 - g.chooser}">${esc(g.seats[1 - g.chooser].name)} first</button>`);
  if (g.phase === "play" && g.seats[g.turn].kind === "char") acts.push(`<button class="jbtn small ghost" data-act="mmgmfor" data-v="${g.turn}">${MM.gmFor === g.turn ? "Hide" : "Lay for"} ${esc(g.seats[g.turn].name)} here</button>`);
  if (g.phase === "take" && g.seats[g.result].kind === "char") acts.push(`<span class="mmgmnote">${esc(g.seats[g.result].name)} picks on their phone, or here:</span>${g.seats[1 - g.result].deck.map((id, k) => mmTileHtml(mmDef(id), "", { tag: "button", attrs: ` type="button" data-act="mmtake" data-v="${k}"`, cls: "mini" })).join("")}`);
  if (g.phase === "draw") acts.push(`<button class="jbtn" data-act="mmgrudge">Grudge Match</button>`);
  if (g.phase === "end" || g.phase === "draw") acts.push(`<button class="jbtn ghost" data-act="mmagain">New match</button>`);
  if (g.phase === "play" || g.phase === "choose") g.seats.forEach((s, i) => { if (s.kind === "char") acts.push(`<button class="jbtn small ghost" data-act="mmyield" data-v="${i}">🏳 ${esc(s.name)} surrenders</button>`); });
  acts.push(`<button class="jbtn small ghost" data-act="mmquit">${g.phase === "end" || g.phase === "draw" ? "Back to the Arcade" : "End the match"}</button>`, `<button class="jbtn small ghost" data-act="arcfull">⛶ Full screen</button>`);
  return `<section class="mmtv tavern" id="mmtv">
    <header class="mmhead"><div class="mmsign"><b>Monster Mashers</b><small>${g.high ? "High Stakes · " : ""}${g.grudge ? "Grudge Match · " : ""}${esc(g.seats[0].name)} versus ${esc(g.seats[1].name)}</small></div><div class="mmturn">${mmPhaseText(g, -1)}</div></header>
    <div class="mmmain">${mmSeatHtml(g, 0, { claw: gmClaw(0) })}<div class="mmcenter">${mmBoardHtml(g, { tap: MM.gmFor === g.turn && MM.sel != null })}<p class="mmlast">${mmLastText(g)}</p></div>${mmSeatHtml(g, 1, { claw: gmClaw(1) })}</div>
    <div class="mmgm">${acts.join("")}</div></section>`; }
// A phone (or the practice table): your claw, the Pit, and what to do.
function mmPhoneHtml(g, meSeat) {
  if (meSeat < 0) { const seats = g.seats.map((s, i) => s.kind === "char" ? `<button class="jbtn big" data-act="mmme" data-v="${esc(s.cid)}">${esc(s.name)}</button>` : "").join("");
    return `<section class="mmphone tavern"><div class="mmptop"><b>Monster Mashers</b><small>${esc(g.seats[0].name)} versus ${esc(g.seats[1].name)}</small></div>
      <div class="mmpphase">Which seat is yours?</div><div class="mmwho2">${seats || `<p class="jhint">Both seats are NPCs.</p>`}</div><p class="jhint" style="text-align:center">Watching? The TV shows the whole Pit.</p></section>`; }
  const me = g.seats[meSeat], myTurn = g.phase === "play" && g.turn === meSeat, mine = mmSeatCls(meSeat);
  const claw = me.claw.map((id, k) => mmTileHtml(mmDef(id), mine, { tag: "button", attrs: ` type="button" data-act="mmpick" data-v="${k}"${myTurn ? "" : " disabled"}`, cls: MM.sel === k ? "sel" : "" })).join("");
  let act = "";
  if (myTurn) act = `<p class="mmhint">${MM.sel == null ? "Tap a masher in your claw" : `Now tap a square for the ${esc(mmDef(me.claw[MM.sel]).name)}`}</p>`;
  if (g.phase === "choose" && g.chooser === meSeat) act = `<div class="mmrow2"><button class="jbtn big" data-act="mmfirst" data-v="${meSeat}">I'll lay first</button><button class="jbtn big ghost" data-act="mmfirst" data-v="${1 - meSeat}">You go first<small>(I get the last bite)</small></button></div>`;
  if (g.phase === "take" && g.result === meSeat) act = `<p class="mmhint">Pick one masher to take from ${esc(g.seats[1 - meSeat].name)}'s deck</p><div class="mmclaw wrap">${g.seats[1 - meSeat].deck.map((id, k) => mmTileHtml(mmDef(id), "", { tag: "button", attrs: ` type="button" data-act="mmtake" data-v="${k}"` })).join("")}</div>`;
  if (g.prac && (g.phase === "end" || g.phase === "draw")) act = `<div class="mmrow2"><button class="jbtn big" data-act="mmpracagain">Play again</button><button class="jbtn big ghost" data-act="mmpracquit">Leave the table</button></div>`;
  const opp = g.seats[1 - meSeat];
  return `<section class="mmphone tavern${g.prac ? " prac" : ""}">
    <div class="mmptop"><b>${g.prac ? "Practice" : "Monster Mashers"}</b><small>You (${esc(me.name)}) versus ${esc(opp.name)}${opp.kind === "npc" ? ` · ${MM_SKILL[opp.skill]}` : ""}</small>
      <span class="mmpsc"><i class="s-${mine}">${mmCount(g, meSeat)}</i> – <i class="s-${mmSeatCls(1 - meSeat)}">${mmCount(g, 1 - meSeat)}</i></span></div>
    <div class="mmpphase${myTurn || (g.phase === "choose" && g.chooser === meSeat) || (g.phase === "take" && g.result === meSeat) ? " hot" : ""}">${mmPhaseText(g, meSeat)}</div>
    ${mmBoardHtml(g, { small: true, tap: myTurn && MM.sel != null })}
    <p class="mmlast small">${mmLastText(g)}</p>
    ${g.phase === "play" || g.phase === "choose" ? `<p class="mmlab">Your claw</p><div class="mmclaw">${claw || `<p class="jhint">Empty</p>`}</div>` : ""}
    ${act}${g.phase === "play" || g.phase === "choose" ? `<button class="jbtn ghost mmyield" data-act="mmyield" data-v="${meSeat}">🏳 Surrender</button>` : ""}${g.prac ? "" : `<p class="mmlab" style="margin-top:14px"><a href="#arcade">← The Arcade</a></p>`}</section>`; }

// ----- the pages -----
function mmCabArt() { return `<span class="mmcab"><span class="mmminip">${["a", "b", "", "b", "a", "a", "", "b", ""].map(o => `<i class="${o ? "o" + o : "e"}"></i>`).join("")}</span></span>`; }
// The hub: your deck, practice, and (GM) a match and the workshop.
function viewMmHome() {
  const g = mmGame(), chars = mmPlayable();
  return `<section class="arcset tavernbg mmhome"><a class="arcback" href="#arcade">← The Arcade</a><h1 class="mmtitle">Monster Mashers</h1><p class="jsub">Lay your mashers. Crush your rival. Win the Stake.</p>
    <div class="arcsplit mmsplit"><div class="mmhub">
      ${g ? `<a class="mmcard live" href="#arcade-mm"><b>A match is on</b><span>${esc(g.seats[0].name)} versus ${esc(g.seats[1].name)}. ${READONLY ? "Take your seat" : "Open the TV"}.</span></a>` : ""}
      ${!READONLY ? `<a class="mmcard" href="#arcade-mmnew"><b>Set up a match</b><span>Player against player, or against an NPC, on the TV. Stakes and all.</span></a>` : ""}
      <a class="mmcard" href="#arcade-mmprac"><b>Practise against an NPC</b><span>Just you and the table, on this screen. No Stake.</span></a>
      <a class="mmcard" href="#arcade-mmdeck"><b>${READONLY ? "Your deck" : "Decks"}</b><span>Pick the ten mashers ${READONLY ? "you bring" : "each character brings"} to the Pit.</span></a>
      ${!READONLY ? `<a class="mmcard" href="#arcade-mmedit"><b>The carver's bench</b><span>Make and edit mashers, and give them to characters.</span></a>` : ""}
    </div>
    ${mmLeafletHtml()}</div></section>`; }
const mmPlayable = () => [...(S.chars || new Map())].filter(([, c]) => !c.hidden).sort((a, b) => String(a[1].name).localeCompare(b[1].name));
function mmRulesHtml() { return `<ol><li>Each player draws five mashers into their <b>claw</b>. The opening roll decides who chooses to lay first.</li>
  <li>On your turn, lay one masher on any empty square. Compare its edges with any touching enemy tile: where your fangs are <b>higher</b>, the enemy tile is <b>mashed</b> and becomes yours. Equal fangs do nothing. Then draw a masher.</li>
  <li>Only the masher just laid can mash. Tiles in the Pit can change hands many times.</li>
  <li>When the ninth square fills, count the tiles pointing toward you. The player who did not lay the last masher adds one: <b>the last bite</b>. More wins; five apiece is a stalemate.</li></ol>`; }
// Versus (the GM, on the PC).
function viewMmNew() {
  if (READONLY) return viewMmHome();
  const chars = mmPlayable(), opt = sel => chars.map(([id, c]) => `<option value="${esc(id)}"${id === sel ? " selected" : ""}>${esc(c.name)}</option>`).join("");
  const seat = (k, def) => `<div class="mmvs"><label class="fl"><span>${k === 0 ? "Player one" : "Player two"}</span><select class="mm-kind" data-k="${k}"><option value="char"${def === "char" ? " selected" : ""}>A character</option><option value="npc"${def === "npc" ? " selected" : ""}>An NPC (the codex plays)</option></select></label>
    <label class="fl mm-charw"${def === "npc" ? " hidden" : ""}><span>Character</span><select class="mm-cid">${opt(chars[k] ? chars[k][0] : "")}</select></label>
    <label class="fl mm-npcw"${def === "npc" ? "" : " hidden"}><span>NPC name</span><input class="mm-npc" value="${k === 0 ? "Old Brannoc" : "Grizelda the merchant"}" maxlength="40"></label>
    <label class="fl mm-npcw"${def === "npc" ? "" : " hidden"}><span>Skill</span><select class="mm-skill">${Object.entries(MM_SKILL).map(([v, t]) => `<option value="${v}"${v === "experienced" ? " selected" : ""}>${t}</option>`).join("")}</select></label>
    <label class="fl"><span>Their Stake</span><input class="mm-stake" placeholder="${k === 0 ? "Basilisk eye" : "Wyvern stinger + 20 gp"}" maxlength="80"></label></div>`;
  return `<section class="arcset tavernbg"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">Set up a match</h1><p class="jsub">Every proper game is played for a monster part.</p>
    <div class="arcsplit mmsplit"><form id="mmnew" class="mmform">${seat(0, "char")}<div class="mmvsword">versus</div>${seat(1, "npc")}
      <label class="mmcheck"><input type="checkbox" id="mm-high"> <span><b>High Stakes</b>: the winner also takes one masher of their choice from the loser's deck</span></label>
      <p class="jhint">NPCs bring ten random mashers: novices mostly Commons, veterans the rarest tiles they can. They lay the masher that mashes the most (ties: the most fangs); experienced and veteran NPCs also avoid leaving a 0-fang edge facing an empty square.</p>
      <button class="jbtn big" type="submit">Swear the Stake and roll</button><p class="mmoath">“Mashed fair, paid fair.”</p></form>${mmLeafletHtml()}</div></section>`; }
function mmNewSeats(f) { return [0, 1].map(k => { const w = f.querySelectorAll(".mmvs")[k], kind = w.querySelector(".mm-kind").value, stake = w.querySelector(".mm-stake").value.trim();
  if (kind === "npc") { const skill = w.querySelector(".mm-skill").value; return { kind, name: w.querySelector(".mm-npc").value.trim() || "NPC", skill, deck: mmNpcDeck(skill), stake, img: "" }; }
  const cid = w.querySelector(".mm-cid").value, c = S.chars.get(cid) || {}; return { kind, cid, name: c.name || "Player", img: c.token || c.image || "", deck: mmColl(cid).deck, stake }; }); }
function mmKindPaint() { document.querySelectorAll("#mmnew .mmvs").forEach(w => { const npc = w.querySelector(".mm-kind").value === "npc"; w.querySelectorAll(".mm-npcw").forEach(x => x.hidden = !npc); w.querySelector(".mm-charw").hidden = npc; }); }
// The match: the TV for the GM, a controller for a player.
function viewMmGame() {
  const g = mmGame();
  if (!g) return `<section class="arcset tavernbg"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">Monster Mashers</h1><p class="jsub">No match is on.${READONLY ? " Waiting for the GM to set one up." : ""}</p>${READONLY ? "" : `<a class="jbtn" href="#arcade-mmnew">Set up a match</a>`}</section>`;
  return READONLY ? mmPhoneHtml(g, mmMe(g)) : mmTvHtml(g); }
// Practice: on this device, against an NPC.
function viewMmPrac() {
  const g = MM.prac; if (g) return mmPhoneHtml(g, 0);
  const chars = mmPlayable(); let me = ""; try { me = localStorage.getItem(MM_ME_KEY) || ""; } catch (e) {}
  return `<section class="arcset tavernbg"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">Practice</h1><p class="jsub">A friendly game at the back table. Nothing is staked.</p>
    <form id="mmprac" class="mmform small"><label class="fl"><span>Play as</span><select id="mp-cid">${chars.map(([id, c]) => `<option value="${esc(id)}"${id === me ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label class="fl"><span>Your deck</span><select id="mp-deck"><option value="own">Their own deck</option><option value="novice">A random deck: Rare and below</option><option value="experienced">A random deck: with an Epic</option><option value="veteran">A random deck: with a Legendary</option></select></label>
      <label class="fl"><span>Against</span><select id="mp-skill">${Object.entries(MM_SKILL).map(([v, t]) => `<option value="${v}">${t} NPC</option>`).join("")}</select></label>
      <button class="jbtn big" type="submit">Sit down and roll</button></form><div style="margin-top:14px">${mmLeafletHtml()}</div></section>`; }
// Decks: pick ten from a character's collection.
function viewMmDeck() {
  const chars = mmPlayable(); let me = MM.deckFor; if (!me) { try { me = localStorage.getItem(MM_ME_KEY) || ""; } catch (e) {} }
  if (!chars.some(([id]) => id === me)) me = chars[0] ? chars[0][0] : ""; MM.deckFor = me;
  if (!me) return `<section class="arcset tavernbg"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">Decks</h1><p class="jsub">No characters yet.</p></section>`;
  const col = mmColl(me), deck = MM.deckSel && MM.deckSel.cid === me ? MM.deckSel.deck : col.deck, probs = mmDeckProblems(deck, col.own);
  const inDeck = id => deck.filter(x => x === id).length;
  const coll = Object.keys(col.own).sort((a, b) => (MM_RANK[(mmDef(b) || {}).rar] - MM_RANK[(mmDef(a) || {}).rar]) || String(mmDef(a).name).localeCompare(mmDef(b).name))
    .map(id => { const n = col.own[id], k = inDeck(id); return `<div class="mmcoll${k >= n ? " used" : ""}">${mmTileHtml(mmDef(id), "", { tag: "button", attrs: ` type="button" data-act="mmdadd" data-v="${esc(id)}"${k >= n ? " disabled" : ""}` })}<small>${n > 1 ? `×${n} · ` : ""}${k ? `${k} in deck` : "Tap to add"}</small></div>`; }).join("");
  const slots = Array.from({ length: 10 }, (_, i) => deck[i] ? mmTileHtml(mmDef(deck[i]), "a", { tag: "button", attrs: ` type="button" data-act="mmdrm" data-v="${i}" title="Take out"`, cls: "mini" }) : `<div class="mmt slot mini"></div>`).join("");
  const dirty = JSON.stringify(deck) !== JSON.stringify(col.deck);
  return `<section class="arcset tavernbg mmdeckpg"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">Decks</h1>
    <div class="mmdhead"><label class="fl"><span>${READONLY ? "Your character" : "Character"}</span><select id="md-cid">${chars.map(([id, c]) => `<option value="${esc(id)}"${id === me ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <div class="mmdstat ${probs.length ? "bad" : "ok"}">${probs.length ? probs.map(p => `<span>${esc(p)}</span>`).join("") : `<span>A legal deck of ten.</span>`}</div>
      <button class="jbtn" data-act="mmdsave"${dirty && !probs.length ? "" : " disabled"}>Save deck</button></div>
    <p class="mmlab">The deck · tap a masher to take it out</p><div class="mmslots">${slots}</div>
    <p class="mmlab">The collection · ${Object.values(col.own).reduce((a, n) => a + n, 0)} mashers</p><div class="mmcolls">${coll || `<p class="jhint">No mashers yet.</p>`}</div>
    <p class="jhint">Rules: ten mashers; no two alike except Commons (up to two); at most 4 Uncommon, 2 Rare and 1 Legendary.</p></section>`; }
// The carver's bench (GM): make and edit mashers, and give them out.
function viewMmEdit() {
  if (READONLY) return viewMmHome();
  const list = mmDefs(), ed = MM.edit, starter = mmStarter();
  const dupes = mmDupes(list);
  const tiles = list.map(m => `<div class="mmcoll${dupes.has(m.id) ? " dupe" : ""}">${mmTileHtml(m, "", { tag: "button", attrs: ` type="button" data-act="mmedit" data-v="${esc(m.id)}"`, cls: (ed && ed.id === m.id ? "sel" : "") + (mmCrooked(m) ? " crooked" : "") })}${dupes.has(m.id) ? `<span class="mmdupetag">Same fangs as ${esc(dupes.get(m.id))}</span><button type="button" class="jbtn small mmreroll" data-act="mmreroll" data-v="${esc(m.id)}">🎲 Re-roll fangs</button>` : ""}<small>${starter.includes(m.id) ? "Starter · " : ""}${MM_RAR[m.rar][0]} · ${mmFangs(m)}/${MM_RAR[m.rar][1]}</small></div>`);
  return `<section class="arcset tavernbg mmbench"><a class="arcback" href="#arcade-mmhome">← Monster Mashers</a><h1 class="mmtitle">The carver's bench</h1><p class="jsub">Honest carvers never cut more fangs than the rarity allows.</p>
    ${(() => { const bad = list.filter(mmCrooked); return bad.length ? `<div class="mmcrook"><b>${bad.length} crooked masher${bad.length === 1 ? "" : "s"}</b><span>Carved with more fangs than their rarity allows (Common ${MM_RAR.c[1]}, Uncommon ${MM_RAR.u[1]}, Rare ${MM_RAR.r[1]}, Legendary ${MM_RAR.l[1]}). Crooked tiles can't go in a deck.</span><button type="button" class="jbtn small" data-act="mmrecarve">Re-carve them all</button></div>` : ""; })()}
    ${mmComboHtml(list)}
    ${ed ? mmEditorHtml(ed) : ""}
    ${Object.entries(MM_RAR).map(([k, r]) => { const grp = tiles.filter((_, i) => list[i].rar === k); return `<div class="mmrargrp"><h3><i class="rgem r-${k}"></i>${r[0]} <small>${grp.length} masher${grp.length === 1 ? "" : "s"} · up to ${r[1]} fangs</small></h3><div class="mmcolls">${grp.join("")}${k === "c" ? `<button type="button" class="mmt newt" data-act="mmedit" data-v="">＋<small>Carve a masher</small></button>` : ""}</div></div>`; }).join("")}</section>`; }
function mmEditorHtml(m) {
  const creatures = [...S.entries].filter(([, e]) => e.type === "creature").sort((a, b) => String(a[1].title).localeCompare(b[1].title));
  const starter = mmStarter().includes(m.id), owners = mmPlayable();
  const fin = (k, lab) => `<label class="fl mmfang"><span>${lab}</span><input type="number" min="0" max="5" id="me-f${k}" value="${Number(m.f[k]) || 0}"></label>`;
  return `<form id="mmedit" class="mmform wide" data-id="${esc(m.id || "")}"><div class="mmedgrid"><div>
    <div class="jrow"><label class="fl"><span>From the bestiary</span><select id="me-entry"><option value=""${m.entry ? "" : " selected"}>✎ Custom name</option>${creatures.map(([id, e]) => `<option value="${esc(id)}"${id === m.entry ? " selected" : ""}>${esc(e.title)}</option>`).join("")}</select></label>
      <label class="fl"><span>Name on the tile</span><input id="me-name" value="${esc(m.name || "")}" maxlength="30" placeholder="Basilisk"></label></div>
    <div class="jrow"><label class="fl"><span>Kin</span><select id="me-kin">${MM_KIN.map(k => `<option${k === m.kin ? " selected" : ""}>${k}</option>`).join("")}</select></label>
      <label class="fl"><span>Rarity</span><select id="me-rar">${Object.entries(MM_RAR).map(([k, r]) => `<option value="${k}"${k === m.rar ? " selected" : ""}>${r[0]} (up to ${r[1]} fangs)</option>`).join("")}</select></label></div>
    <div class="jrow mmfangrow">${fin(0, "Top fangs")}${fin(1, "Right")}${fin(2, "Bottom")}${fin(3, "Left")}<button type="button" class="jbtn small" data-act="mmauto" title="Spread this rarity's fangs across the edges (again for a new roll)">🎲 Auto-carve fangs</button></div>
    <p class="mmfangsum" id="me-sum"></p>
    <label class="fl"><span>Trait <small>(Uncommon and better; rules to come)</small></span><input id="me-trait" value="${esc(m.trait || "")}" maxlength="120"></label>
    <label class="mmcheck"><input type="checkbox" id="me-starter"${starter ? " checked" : ""}> <span>Part of the starter set (every character without a collection gets these)</span></label>
    ${m.id ? `<details class="mmgive"><summary>Give to characters</summary><div class="mmgivel">${owners.map(([cid, c]) => `<label><input type="number" min="0" max="9" class="me-own" data-cid="${esc(cid)}" value="${mmColl(cid).own[m.id] || 0}"> ${esc(c.name)}</label>`).join("")}</div></details>` : ""}
    <div class="jacts"><button class="jbtn" type="submit">${m.id ? "Save masher" : "Carve it"}</button> <button class="jbtn ghost" type="button" data-act="mmedcancel">Cancel</button>${m.id ? ` <button class="jbtn ghost" type="button" data-act="mmeddel">Delete</button>` : ""}</div>
    </div><div class="mmedprev" id="me-prev"></div></div></form>`; }
function mmEdRead() { const v = id => (document.getElementById(id) || {}).value || "", ed = MM.edit || {};
  return { id: ed.id || "", name: v("me-name").trim() || "Masher", entry: v("me-entry"), kin: v("me-kin") || "Monstrosity", rar: v("me-rar") || "c", f: [0, 1, 2, 3].map(k => Math.max(0, Math.min(5, Math.round(Number(v("me-f" + k)) || 0)))), trait: v("me-trait").trim() }; }
function mmEdPaint() { const f = document.getElementById("mmedit"); if (!f) return; const m = mmEdRead(), r = MM_RAR[m.rar], sum = mmFangs(m), el = document.getElementById("me-sum");
  if (el) { el.textContent = `${sum} of ${r[1]} fangs for a ${r[0]}${sum > r[1] ? ": crooked! Cut some fangs or raise the rarity." : "."}`; el.classList.toggle("bad", sum > r[1]); }
  document.getElementById("me-prev").innerHTML = `<small>Preview</small>${mmTileHtml(m, "", { cls: "big" })}`; }
function mmSaveDefs(list, starter) { const doc = { list, starter }; S.mashers = doc; return safeWrite(() => S.db.doc("settings/mashers").set(doc)); }

function mmPaint() {
  const r = route(), g = r.v === "mmprac" ? MM.prac : mmGame(), host = document.querySelector(".mmtv, .mmphone");
  if (!host || (r.v !== "mmgame" && r.v !== "mmprac") || !g) { if (r.v === "mmgame" || r.v === "arcade") render(); return; }
  host.outerHTML = r.v === "mmprac" ? mmPhoneHtml(g, 0) : READONLY ? mmPhoneHtml(g, mmMe(g)) : mmTvHtml(g);
}
function mmSnap() { if (!READONLY) mmHostTick(); const r = route(); if (r.v === "mmgame") mmPaint(); else if (r.v === "arcade") render(); }
function mmBanner() { const g = mmGame(), r = route(); if (!g || !READONLY || r.v === "mmgame") return ""; return `<a class="banner arcban mmban" href="#arcade-mm">🃏 Monster Mashers is on: ${esc(g.seats[0].name)} versus ${esc(g.seats[1].name)}. Tap to take your seat</a>`; }

// ----- clicks and forms -----
document.addEventListener("click", ev => {
  const el = ev.target.closest && ev.target.closest("[data-act^=mm]"); if (!el) return;
  const a = el.dataset.act, v = el.dataset.v, r = route(), prac = r.v === "mmprac", g = prac ? MM.prac : mmGame();
  const me = prac ? 0 : READONLY ? (g ? mmMe(g) : -1) : MM.gmFor;
  const act = o => { if (prac || !READONLY) { // this device runs the game
      if (o.k === "lay") mmLay(g, me, o.i, o.sq); else if (o.k === "first") mmChoose(g, o.seat); else if (o.k === "take") mmTake(g, o.i);
      if (prac) { MM.prac = g; mmPaint(); mmNpcSoon(g); } else mmSave(g); }
    else mmSend(g, o); };
  if (a === "mmme") { try { localStorage.setItem(MM_ME_KEY, v); } catch (e) {} mmPaint(); return; }
  if (a === "mmpick" && g) { MM.sel = MM.sel === Number(v) ? null : Number(v); mmPaint(); return; }
  if (a === "mmsq" && g) { const sq = Number(v); if (g.board[sq]) return;
    if (!READONLY && !prac && MM.gmFor != null && MM.sel != null) { act({ k: "lay", i: MM.sel, sq }); MM.sel = null; MM.gmFor = null; return; }
    const ok = prac ? g.phase === "play" && g.turn === 0 : READONLY && g.phase === "play" && g.turn === mmMe(g);
    if (ok && MM.sel != null) { act({ k: "lay", i: MM.sel, sq }); MM.sel = null; MM.sq = null; if (READONLY && !prac) mmPaint(); }
    return; }
  if (a === "mmlay" && g && MM.sel != null && MM.sq != null) { act({ k: "lay", i: MM.sel, sq: MM.sq }); MM.sel = null; MM.sq = null; if (READONLY && !prac) mmPaint(); return; }
  if (a === "mmyield" && g) { const seat = Number(v), s = g.seats[seat]; if (!s) return;
    if (!confirm(prac ? "Surrender this game?" : `${READONLY ? "Surrender" : s.name + " surrenders"}? ${g.seats[1 - seat].name} wins${g.high ? ", claims the Stake and takes a masher" : " and claims the Stake"}.`)) return;
    if (prac || !READONLY) { mmSurrender(g, seat); clearTimeout(MM.timer); if (prac) { MM.prac = g; mmPaint(); } else mmSave(g); } else mmSend(g, { k: "yield" }); return; }
  if (a === "mmfirst" && g) { act({ k: "first", seat: Number(v) }); return; }
  if (a === "mmtake" && g) { act({ k: "take", i: Number(v) }); return; }
  if (a === "mmgmfor") { MM.gmFor = MM.gmFor === Number(v) ? null : Number(v); MM.sel = null; mmPaint(); return; }
  if (a === "mmgrudge" && g) { // same seats and Stake; whoever lost the opening roll chooses who lays first
    mmSave(mmNew({ seats: g.seats.map(s => ({ kind: s.kind, cid: s.cid, name: s.name, img: s.img, skill: s.skill, stake: s.stake, deck: s.deck })), high: g.high, grudge: (g.grudge || 0) + 1, grudgeChooser: g.rolls[0] > g.rolls[1] ? 1 : 0, rolls: g.rolls })); return; }
  if (a === "mmagain") { location.hash = "#arcade-mmnew"; return; }
  if (a === "mmquit") { if (g && g.phase !== "end" && g.phase !== "draw" && !confirm("End this match? Nobody wins the Stake.")) return; mmQuit(); location.hash = "#arcade"; return; }
  if (a === "mmpracagain" && g) { const ng = mmNew({ seats: g.seats.map(s => Object.assign({}, s, { deck: s.kind === "npc" ? mmNpcDeck(s.skill) : s.rand ? mmNpcDeck(s.rand) : s.deck })), prac: true }); MM.prac = ng; mmPaint(); mmNpcSoon(ng); return; }
  if (a === "mmpracquit") { MM.prac = null; render(); return; }
  // decks
  if (a === "mmdadd" || a === "mmdrm") { const col = mmColl(MM.deckFor), cur = MM.deckSel && MM.deckSel.cid === MM.deckFor ? MM.deckSel.deck.slice() : col.deck.slice();
    if (a === "mmdadd") { if (cur.length >= 10) { toast("The deck is full: take one out first."); return; } cur.push(v); } else cur.splice(Number(v), 1);
    MM.deckSel = { cid: MM.deckFor, deck: cur }; render(); return; }
  if (a === "mmdsave") { const cid = MM.deckFor, c = S.chars.get(cid), col = mmColl(cid), deck = MM.deckSel ? MM.deckSel.deck : col.deck; if (!c || mmDeckProblems(deck, col.own).length) return;
    const mm = { own: col.own, deck }; c.mm = mm; safeWrite(() => S.db.doc("characters/" + cid).set(Object.assign({}, c, { mm }))); MM.deckSel = null; toast("Deck saved"); render(); return; }
  // the bench
  if (a === "mmedit") { MM.edit = v ? JSON.parse(JSON.stringify(mmDef(v))) : { id: "", name: "", entry: "", kin: "Monstrosity", rar: "c", f: [2, 2, 2, 2], trait: "" }; render(); setTimeout(() => { mmEdPaint(); const f = document.getElementById("mmedit"); if (f) f.scrollIntoView({ block: "start", behavior: "smooth" }); }, 0); return; }
  if (a === "mmedcancel") { MM.edit = null; render(); return; }
  if (a === "mmeddel" && MM.edit && MM.edit.id) { const m = mmDef(MM.edit.id); if (!m || !confirm(`Delete the ${m.name}? Characters who own it lose it.`)) return;
    mmSaveDefs(mmDefs().filter(x => x.id !== m.id), mmStarter().filter(id => id !== m.id)); MM.edit = null; render(); return; }
});
document.addEventListener("submit", ev => {
  const f = ev.target; if (!f || !/^(mmnew|mmprac|mmedit)$/.test(f.id)) return; ev.preventDefault();
  if (f.id === "mmnew") { const seats = mmNewSeats(f); if (seats[0].kind === "char" && seats[1].kind === "char" && seats[0].cid === seats[1].cid) { toast("Pick two different characters."); return; }
    const bad = seats.find(s => s.kind === "char" && mmDeckProblems(s.deck).length); if (bad) { toast(`${bad.name}'s deck isn't legal yet: fix it under Decks.`); return; }
    MM.gmFor = null; MM.sel = null; mmSave(mmNew({ seats, high: f.querySelector("#mm-high").checked })); location.hash = "#arcade-mm"; return; }
  if (f.id === "mmprac") { const cid = f.querySelector("#mp-cid").value, c = S.chars.get(cid); if (!c) return; try { localStorage.setItem(MM_ME_KEY, cid); } catch (e) {}
    const dk = f.querySelector("#mp-deck").value, deck = dk === "own" ? mmColl(cid).deck : mmNpcDeck(dk);
    if (dk === "own" && mmDeckProblems(deck).length) { toast("That deck isn't legal yet: fix it under Decks, or pick a random deck."); return; }
    const skill = f.querySelector("#mp-skill").value, names = { novice: "A nervous apprentice", experienced: "A travelling merchant", veteran: "An old card shark" };
    MM.prac = mmNew({ seats: [{ kind: "char", cid, name: c.name, img: c.token || c.image || "", deck, rand: dk === "own" ? "" : dk }, { kind: "npc", name: names[skill], skill, deck: mmNpcDeck(skill), img: "" }], prac: true }); MM.sel = null; MM.sq = null;
    render(); mmNpcSoon(MM.prac); return; }
  if (f.id === "mmedit") { const m = mmEdRead(); if (mmCrooked(m)) { toast("That masher is crooked: too many fangs for its rarity."); return; }
    const list = mmDefs().map(x => Object.assign({}, x)); if (!m.id) { m.id = "m" + Date.now().toString(36); list.push(m); } else { const i = list.findIndex(x => x.id === m.id); if (i >= 0) list[i] = m; else list.push(m); }
    let starter = mmStarter().filter(id => id !== m.id); if (f.querySelector("#me-starter").checked) starter.push(m.id);
    // characters keep their collections when the starter set changes: write theirs down first
    f.querySelectorAll(".me-own").forEach(inp => { const cid = inp.dataset.cid, c = S.chars.get(cid), n = Math.max(0, Math.round(Number(inp.value) || 0)), col = mmColl(cid); if (!c || (col.own[m.id] || 0) === n && c.mm) return;
      if (n) col.own[m.id] = n; else delete col.own[m.id]; const deck = col.deck.filter(id => id !== m.id || n > 0); const mm = { own: col.own, deck }; c.mm = mm; safeWrite(() => S.db.doc("characters/" + cid).set(Object.assign({}, c, { mm }))); });
    mmSaveDefs(list, starter); MM.edit = null; toast("Masher saved"); render(); }
});
document.addEventListener("input", ev => { if (ev.target.closest && ev.target.closest("#mmedit")) mmEdPaint(); });
document.addEventListener("change", ev => { if (ev.target.closest && ev.target.closest("#mmedit")) mmEdPaint(); if (ev.target.classList && ev.target.classList.contains("mm-kind")) mmKindPaint();
  if (ev.target.id === "md-cid") { MM.deckFor = ev.target.value; MM.deckSel = null; try { if (READONLY) localStorage.setItem(MM_ME_KEY, ev.target.value); } catch (e) {} render(); } });

// ----- the rules leaflet (same retro board-game style as Behemoth Bounty's) -----
function mmLeafletHtml() {
  const n = k => `<b class="rnum">${k}</b>`;
  const owl = { name: "Owlbear", kin: "Monstrosity", rar: "u", f: [3, 1, 0, 2] }, wolf = { name: "Dire Wolf", kin: "Beast", rar: "c", f: [1, 1, 2, 0] };
  return `<div class="jrulesw"><button type="button" class="jbtn ghost jrulesbtn" data-act="arcrulestog">📜 How to play</button>
  <article class="jrules mmleaf" aria-label="Rules of play">
    <div class="rstripe" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <header class="rhead"><span class="rage">For 2 players<br>Ages 10 &amp; up</span>
      <h2 class="rtitle">Monster<br>Mashers</h2><p class="rsub">The Tavern Tile Game · Rules of Play</p></header>
    <div class="rcols">
      <section><h3>Object of the Game</h3>
        <p>Lay your carved monster tiles into the Pit and <b>mash</b> your rival's. When the Pit is full, <b>control more mashers than your opponent</b> and the Stake is yours!</p></section>
      <section><h3>Equipment</h3>
        <ul class="requip"><li><b>1 Pit</b>: a board of nine squares, three by three</li><li><b>2 decks of 10 mashers</b>, one per player</li><li><b>1 die</b> for the opening roll</li><li><b>The Stake</b>: a harvested monster part from each player</li></ul>
        <p>Each masher has <b>fangs</b> notched into its four edges, from 0 to 5, plus its <b>kin</b> and <b>rarity</b>.</p>
        <table class="rtable"><thead><tr><th>Rarity</th><th>Most fangs</th><th>Per deck</th></tr></thead>
          <tbody>${Object.entries(MM_RAR).map(([k, r]) => `<tr><td><i class="rgem r-${k}"></i> ${r[0]}</td><td>${r[1]}</td><td>${r[2] > 10 ? "No limit" : r[2]}</td></tr>`).join("")}</tbody></table>
        <p>A deck is exactly <b>ten</b> mashers, with no two alike (except Commons, up to two). Any tile carved over its limit is <b>crooked</b> and thrown in the fire!</p></section>
      <section><h3>The Stake</h3>
        <ol class="rsteps"><li>${n(1)}<b>OFFER.</b> Each player puts a monster part beside the Pit.</li>
          <li>${n(2)}<b>WEIGH.</b> Both agree the parts are of fair and equal worth. Add coin if one is lesser.</li>
          <li>${n(3)}<b>SWEAR.</b> Touch the other's part and say <i>"Mashed fair, paid fair."</i></li>
          <li>${n(4)}<b>CLAIM.</b> The winner takes both parts. A draw returns them.</li></ol>
        <p><b>High Stakes:</b> if both agree, the winner also takes <b>one masher of their choice</b> from the loser's deck.</p></section>
      <section><h3>Starting the Game</h3>
        <ol class="rsteps"><li>${n(1)}Each player shuffles their deck and draws <b>five</b> mashers: their <b>claw</b>. Keep it hidden!</li>
          <li>${n(2)}Each player rolls a die. The higher roll chooses who lays first.</li></ol></section>
      <section><h3>How to Play</h3><p>Players take turns. On your turn:</p>
        <ol class="rsteps"><li>${n(1)}<b>LAY.</b> Place one masher from your claw on any empty square.</li>
          <li>${n(2)}<b>MASH.</b> Compare each edge with the touching edge of any <b>enemy</b> masher beside it (never diagonal). Where your fangs are <b>higher</b>, the enemy is mashed and becomes yours. Equal fangs do nothing.</li>
          <li>${n(3)}<b>DRAW.</b> Draw one masher into your claw, if any remain.</li></ol>
        <div class="rexample"><b>Example</b><div class="rexrow">${mmTileHtml(wolf, "b", { cls: "mini" })}<span class="rvs">1 vs 2</span>${mmTileHtml(owl, "a", { cls: "mini" })}</div>
          <p>You lay your <b>Owlbear</b> beside your rival's <b>Dire Wolf</b>. Its left edge shows <b>2</b> fangs against the Wolf's <b>1</b>: the Wolf is mashed and becomes yours!</p></div>
        <p>Only the masher just laid can mash. Tiles already in the Pit can change hands many times!</p></section>
      <section class="rwin"><h3>Winning the Game</h3>
        <p>The game ends the moment the <b>ninth square</b> is filled. Count the mashers that are yours.</p>
        <p><b>The last bite:</b> the player who did <b>not</b> lay the final masher adds <b>one</b> to their count.</p>
        <p><b>More mashers wins</b> and claims the Stake. A tie at five apiece is a <b>stalemate</b>: take back your Stakes, or play a <b>Grudge Match</b>, where the loser of the opening roll chooses who goes first.</p>
        <p>All mashers return to their owners afterwards.</p></section>
      <aside class="rhint"><b>Gambler's Hint</b><p>Old hands often choose to go <b>second</b>: they lay one fewer masher, but they get the last bite. Never leave a 0-fang edge facing an empty square!</p></aside>
      <aside class="rhint rwarn"><b>Beware the Welcher!</b><p>A player who won't pay their Stake will find no seat at any Pit, and few fair prices, for a very, very long time.</p></aside>
    </div>
    <footer class="rfoot"><span>Conquest Game Co.</span><span>Rules of Play · No. 2</span></footer>
  </article></div>`;
}

// Auto-carve: spread the rarity's whole fang budget over the four edges (each 0-5). The creature shapes the spread when
// it has a stat block: a hard hitter (high STR) carves one fierce edge, a quick one (high DEX) evens out, otherwise random.
function mmAutoFangs(rar, entryId, avoid) {
  const total = Math.min(20, (MM_RAR[rar] || MM_RAR.c)[1]), e = entryId && S.entries.get(entryId), sb = e && e.statblock, n = x => Number(x) || 10;
  const brute = sb ? (n(sb.str) - n(sb.dex)) / 6 : 0; // >0 spiky, <0 even
  for (let tries = 0; tries < 200; tries++) {
    const w = [0, 1, 2, 3].map(() => Math.pow(Math.random() + .15, 1 + Math.max(-.7, Math.min(1.5, brute)) * 1.2));
    const sum = w.reduce((a, b) => a + b, 0); let f = w.map(x => Math.floor(x / sum * total)), left = total - f.reduce((a, b) => a + b, 0);
    while (left > 0) { const i = Math.floor(Math.random() * 4); if (f[i] < 5) { f[i]++; left--; } }
    if (f.every(x => x <= 5) && (total < 6 || f.filter(x => x === 0).length <= 1) && !(avoid && avoid.has(f.join(",")) && tries < 180)) return f;
  }
  const b = Math.floor(total / 4); return [0, 1, 2, 3].map(i => Math.min(5, b + (i < total % 4 ? 1 : 0)));
}
// Kin from a bestiary entry's subtitle ("Large monstrosity, unaligned") or tags.
function mmKinOf(e) { const t = ((e.statblock && e.statblock.subtitle) || "") + " " + (e.tags || []).map(x => typeof tagName === "function" ? tagName(x) : x).join(" ");
  return MM_KIN.find(k => new RegExp("\\b" + k, "i").test(t)) || ""; }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=mmauto]"); if (!b) return;
  const id = (MM.edit || {}).id, f = mmAutoFangs(document.getElementById("me-rar").value, document.getElementById("me-entry").value, new Set(mmDefs().filter(m => m.id !== id).map(m => m.f.join(","))));
  f.forEach((x, k) => document.getElementById("me-f" + k).value = x); mmEdPaint(); });
document.addEventListener("change", ev => { if (ev.target.id !== "me-entry") return; const e = S.entries.get(ev.target.value), nm = document.getElementById("me-name");
  if (!e) { nm.value = ""; nm.focus(); mmEdPaint(); return; }
  nm.value = e.title.slice(0, 30); const k = mmKinOf(e); if (k) document.getElementById("me-kin").value = k; mmEdPaint(); });

// Re-carve a crooked masher to fit its rarity: scale every edge down in proportion (largest remainders get the spare
// fangs), so its strongest edge stays its strongest.
function mmRecarve(m) { const total = MM_RAR[m.rar][1], sum = mmFangs(m); if (sum <= total && !m.f.some(n => n > 5)) return m;
  const raw = m.f.map(n => Math.min(5, n) * total / Math.max(1, sum)), f = raw.map(Math.floor);
  let left = total - f.reduce((a, b) => a + b, 0); raw.map((x, i) => [x - f[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0 && f[i] < 5) { f[i]++; left--; } });
  return Object.assign({}, m, { f }); }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=mmrecarve]"); if (!b || READONLY) return;
  const bad = mmDefs().filter(mmCrooked); if (!bad.length || !confirm(`Re-carve ${bad.length} masher${bad.length === 1 ? "" : "s"} to the new fang limits? Each keeps its shape, scaled down.`)) return;
  mmSaveDefs(mmDefs().map(mmRecarve), mmStarter()); toast(`Re-carved ${bad.length}`); render(); });

// Duplicates: mashers with exactly the same fangs on the same edges. Map of id -> the name of one it matches.
function mmDupes(list) { const by = new Map(), out = new Map();
  list.forEach(m => { const k = m.f.join(","); if (!by.has(k)) by.set(k, []); by.get(k).push(m); });
  by.forEach(g => { if (g.length > 1) g.forEach(m => out.set(m.id, g.filter(x => x !== m).map(x => x.name).join(", "))); }); return out; }
// How many different fang patterns a rarity allows: every way to spend its whole budget over four edges of 0-5.
function mmCombos(total) { let n = 0; for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) for (let c = 0; c <= 5; c++) { const d = total - a - b - c; if (d >= 0 && d <= 5) n++; } return n; }
function mmComboHtml(list) {
  return `<div class="mmcombos">${Object.entries(MM_RAR).map(([k, r]) => { const used = new Set(list.filter(m => m.rar === k && mmFangs(m) === r[1]).map(m => m.f.join(","))).size, all = mmCombos(r[1]);
    return `<span class="r-${k}"><i class="rgem r-${k}"></i><b>${r[0]}</b> ${used} of ${all}</span>`; }).join("")}<small>Different fang patterns carved, of every way to spend the rarity's full fangs (each edge 0 to 5).</small></div>`; }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=mmreroll]"); if (!b || READONLY) return;
  const list = mmDefs().map(x => Object.assign({}, x)), m = list.find(x => x.id === b.dataset.v); if (!m) return;
  const used = new Set(list.filter(x => x !== m).map(x => x.f.join(","))), f = mmAutoFangs(m.rar, m.entry, used);
  if (used.has(f.join(","))) { toast(`Every ${MM_RAR[m.rar][0]} pattern is taken.`); return; }
  m.f = f; mmSaveDefs(list, mmStarter()); toast(`${m.name} re-carved: ${f.join("-")}`); render(); });
