// ===== The Arcade: party mini-games played Jackbox-style =====
// The GM's laptop shows the game on the TV; each player plays on their own phone, as their character. The game lives
// in arcade/game (the GM's device runs it and is the only one that writes it); each phone sends what its player does
// to arcade/p-<device> and the laptop takes it from there. It needs the codex running on the laptop (the app) so
// phones can connect; nothing about a game is saved to the library.
//
// Behemoth Bounty (Practical Handbooks in Felling Giants, Tracking Behemoths). Each round:
//   1. Move: everyone secretly picks any Area (hex); the picks are shown together.
//   2. Cards: in initiative order, each player may play cards.
//   3. Collect and forage: every occupied Area's tokens are collected (once, however many share it) and change the
//      party's trail score; then every Area rolls a d6 for a new token (1-2 herbivorous, 3-4 carnivorous, 5-6 piscivorous).
//   4. Draw: everyone draws a card, holding at most their Survival modifier (at least 1).
// The behemoth's diet decides the tokens: its own kind +1, its recession kind -1 (herbivore → carnivorous, carnivore →
// piscivorous, piscivore → herbivorous), the third (untouched ground) nothing. Found at the tracking score, lost at the
// recession score (a negative number).

const ARC = { local: null, seen: {}, timer: 0, sel: null, pick: null, card: null, cardHex: null, cardKind: "", cardWho: "", gmFor: "" };
const ARC_ME_KEY = "codex.arcme";
const ARC_FOOD = { h: ["Herbivorous", "🌿", "#4f9a4a"], c: ["Carnivorous", "🥩", "#c8463c"], o: ["Piscivorous", "🐟", "#3a8fc8"] };
const ARC_REC = { h: "c", c: "o", o: "h" };
const ARC_CARDS = {
  lure: ["Lure", "Every {f} token in the Areas next to yours moves into your Area.", true],
  repel: ["Repel", "Every {f} token in your Area moves one Area away, each to a random neighbour.", true],
  trap: ["Trap", "Place one {f} token in any Area.", true],
  alarm: ["Alarm", "Destroy one food token of any type in any Area.", false],
  transmog: ["Transmog", "Choose a player: this round, the untouched food they collect counts as positive.", false]
};
// (On the laptop, the copy it last wrote wins over an older one still on its way back from the server.)
const arcGame = () => { const srv = S.arcade && S.arcade.get("game"); if (READONLY) return srv || null; if (!arcLive()) return ARC.local;
  const m = ARC.mine; if (!m) return srv || null; if (!srv) return m; return (m.at || 0) >= (srv.at || 0) ? m : srv; };
const arcLive = () => !!window.__CODEX_SERVER;
async function arcSave(g) {
  g.at = Date.now();
  if (arcLive()) { ARC.mine = JSON.parse(JSON.stringify(g)); if (!S.arcade) S.arcade = new Map(); S.arcade.set("game", g); safeWrite(() => S.db.doc("arcade/game").set(g)); }
  else ARC.local = g;
  arcPaint();
}
function arcEnd() { ARC.mine = null; if (arcLive()) { if (S.arcade) S.arcade.delete("game"); safeWrite(() => S.db.doc("arcade/game").delete()); } ARC.local = null; location.hash = "#arcade"; render(); }

// ----- the board -----
const ARC_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function arcHexes(R) { const out = []; for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) out.push({ q, r, t: [], k: [] }); return out; }
// Known tokens: h.k lists the food types in an Area that everyone has seen even while tokens are hidden (ones placed by
// a Trap, or moved by a Lure or Repel). It never holds more of a food than the Area has.
const arcK = h => h.k || (h.k = []);
function arcKnownFix(h) { const k = arcK(h); ["h", "c", "o"].forEach(f => { let over = k.filter(x => x === f).length - h.t.filter(x => x === f).length; while (over-- > 0) k.splice(k.indexOf(f), 1); }); }
const arcDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
const arcNb = (g, i) => { const h = g.hexes[i]; return ARC_DIRS.map(([dq, dr]) => g.hexes.findIndex(x => x.q === h.q + dq && x.r === h.r + dr)).filter(j => j >= 0); };
const arcRoll = () => { const d = 1 + Math.floor(Math.random() * 6); return d <= 2 ? "h" : d <= 4 ? "c" : "o"; };
const arcPick = a => a[Math.floor(Math.random() * a.length)];
// The deck: how many copies of each built-in card, plus the GM's own cards (settings/arcdeck).
// A custom card is { id, name, text, eff, food: "r" (random) | "h" | "c" | "o", amt, copies }.
const ARC_EFF = {
  lure: ["Lure", true, "Every {f} token within {n} Area{s} of the player moves into their Area."],
  repel: ["Repel", true, "Every {f} token in the player's Area moves {n} Area{s} away."],
  trap: ["Trap", true, "Place {n} {f} token{s} in any Area."],
  alarm: ["Alarm", "any", "Destroy up to {n} {f} token{s} in one Area."],
  transmog: ["Transmog", false, "Choose a player: this round, the untouched food they collect counts as positive."],
  trail: ["Trail", false, "The shared trail moves {n} straight away."],
  none: ["Read aloud", false, "No automatic effect: the GM resolves it."]
};
// The standard deck: Lure, Repel and Trap once for each food type, then Alarm and Transmog. Keys "lure-h" etc.
const ARC_BASE = Object.keys(ARC_CARDS).flatMap(k => ARC_CARDS[k][2] ? ["h", "c", "o"].map(f => k + "-" + f) : [k]);
const arcDeck = () => { const d = S.arcDeck || {}, old = d.base || {}, base = {};
  ARC_BASE.forEach(id => { const k = id.split("-")[0]; base[id] = id in old ? old[id] : k in old ? old[k] : 1; });
  return { base, custom: Array.isArray(d.custom) ? d.custom : [] }; };
const arcBaseCard = id => { const [k, f] = id.split("-"); return f ? { k, f } : { k }; };
const arcFoodNeed = eff => (ARC_EFF[eff] || [])[1];
function arcDraw() {
  const D = arcDeck(), pool = [];
  ARC_BASE.forEach(id => { for (let i = 0; i < Math.max(0, Number(D.base[id]) || 0); i++) pool.push({ id }); });
  D.custom.forEach(c => { if (!ARC_EFF[c.eff]) return; for (let i = 0; i < Math.max(0, Number(c.copies) || 0); i++) pool.push({ cu: c }); });
  if (!pool.length) ARC_BASE.forEach(id => pool.push({ id }));
  const x = arcPick(pool);
  if (x.id) return arcBaseCard(x.id);
  const c = x.cu, need = arcFoodNeed(c.eff), out = { k: "cu", id: c.id, name: c.name || ARC_EFF[c.eff][0], text: c.text || "", eff: c.eff, amt: Number(c.amt) || 1 };
  if (need === true) out.f = c.food && c.food !== "r" ? c.food : arcPick(["h", "c", "o"]);
  else if (need === "any" && c.food && c.food !== "r") out.f = c.food;
  return out;
}
const arcEffText = (eff, f, n) => { const a = Math.abs(Number(n) || 1);
  return ARC_EFF[eff][2].replace("{f}", f ? ARC_FOOD[f][0].toLowerCase() : "food").replace("{n}", eff === "trail" ? (n > 0 ? "+" : "") + n : a).replace("{s}", a === 1 ? "" : "s").replace(/\s+/g, " "); };
// Hand size: half the Survival modifier, rounded down, at least 1.
const arcLimit = p => Math.max(1, Math.floor((Number(p.surv) || 0) / 2));
const arcVal = (g, tok, trans) => tok === g.beast.diet ? 1 : tok === ARC_REC[g.beast.diet] ? -1 : trans ? 1 : 0;
const arcOrder = g => g.players.map((p, i) => [p, i]).sort((a, b) => (Number(b[0].init) || 0) - (Number(a[0].init) || 0)).map(x => x[1]);
const arcCardName = c => c.k === "cu" ? (c.name || "Card") : (ARC_CARDS[c.k][2] && ARC_FOOD[c.f] ? ARC_FOOD[c.f][0] + " " : "") + ARC_CARDS[c.k][0];
const arcCardText = c => c.k === "cu" ? (c.text || arcEffText(c.eff, c.f, c.amt)) : ARC_CARDS[c.k][1].replace("{f}", ARC_FOOD[c.f] ? ARC_FOOD[c.f][0].toLowerCase() : "food");
const arcKind = c => c.k === "cu" ? c.eff : c.k;
// The round icon on a card: its food, or for cards with no food type an icon of their own.
const ARC_KIND_ICON = { alarm: "⏰", transmog: "💨", trail: "👣", none: "📜" };
const arcFoodIcon = c => ARC_FOOD[c.f] ? `<i class="jfi f-${c.f}" aria-hidden="true">${ARC_FOOD[c.f][1]}</i>` : ARC_KIND_ICON[arcKind(c)] ? `<i class="jfi k-${arcKind(c)}" aria-hidden="true">${ARC_KIND_ICON[arcKind(c)]}</i>` : "";

// ----- running it (the GM's device) -----
function arcStart(o) {
  const g = { gid: "g" + Date.now().toString(36), kind: "bounty", round: 1, phase: "move", turn: 0, score: 0, beast: o.beast, env: o.env || "Jungle", hide: o.hide || "", cold: Number(o.cold) || 0,
    hexes: arcHexes(o.size || 2), players: o.players.map(p => Object.assign({ hex: null, pick: null, hand: [arcDraw()], n: 0, done: false }, p)), log: [], trans: [], last: null };
  // Round 1's movement phase draws too (the starting card, then a card each movement phase), if the hand has room.
  g.players.forEach(p => { if (p.hand.length < arcLimit(p)) p.hand.push(arcDraw()); });
  g.hexes.forEach(h => h.t.push(arcRoll()));
  g.log.unshift(`The hunt begins in the ${g.env}. Every Area rolled its first token.`);
  arcSave(g); location.hash = "#arcade-bounty";
}
// What the phones sent: picks in the move phase, plays in the cards phase (each once: n counts up per player).
function arcHostTick() {
  const g = arcGame(); if (!g || READONLY) return;
  if (g.phase === "collect" && Date.now() - (g.at || 0) > 4500) { arcForage(g); arcSave(g); return; } // (the laptop was reloaded mid-collect)
  let ch = false;
  (S.arcade || new Map()).forEach((d, id) => { if (!id.startsWith("p-") || !d || d.gid !== g.gid) return; const pi = g.players.findIndex(p => p.cid === d.cid); if (pi < 0) return; const p = g.players[pi];
    if (g.phase === "move" && d.round === g.round && Number.isInteger(d.pick) && p.pick !== d.pick) { p.pick = d.pick; ch = true; }
    if (g.phase === "cards" && d.act && d.act.n > (p.n || 0) && arcOrder(g)[g.turn] === pi) { p.n = d.act.n; arcAct(g, pi, d.act); ch = true; } });
  if (ch) { arcAdvance(g); arcSave(g); }
}
function arcAdvance(g) {
  if (g.phase === "move" && g.players.every(p => Number.isInteger(p.pick))) arcReveal(g);
}
function arcReveal(g) {
  g.players.forEach(p => { if (Number.isInteger(p.pick)) p.hex = p.pick; else if (!Number.isInteger(p.hex)) p.hex = 0; p.pick = null; p.done = false; });
  g.phase = "cards"; g.turn = 0; g.log.unshift(`Round ${g.round}: everyone has moved.`); arcSkipEmpty(g);
}
// Skip players with no cards; after the last, collect.
function arcSkipEmpty(g) { const ord = arcOrder(g); while (g.turn < ord.length && !g.players[ord[g.turn]].hand.length) g.turn++; if (g.turn >= ord.length) arcCollect(g); }
function arcAct(g, pi, a) {
  const p = g.players[pi];
  if (a.k === "done") { g.turn++; arcSkipEmpty(g); return; }
  const c = p.hand[a.i]; if (!c) return; const H = g.hexes, me = p.hex, K = arcKind(c), N = Math.max(1, Math.min(6, Math.abs(Number(c.amt) || 1)));
  // Lure: every token of its food within reach (the Areas next to yours, or further on a stronger custom card) moves
  // into your Area, face up.
  if (K === "lure") { H.forEach((h, i) => { if (i === me || arcDist(h, H[me]) > N) return; const moved = h.t.filter(x => x === c.f).length; if (!moved) return;
      h.t = h.t.filter(x => x !== c.f); arcKnownFix(h); for (let j = 0; j < moved; j++) { H[me].t.push(c.f); arcK(H[me]).push(c.f); } }); }
  else if (K === "repel") { const keep = []; H[me].t.forEach(tok => { if (tok !== c.f) { keep.push(tok); return; } let at = me;
      for (let step = 0; step < N; step++) { const nb = arcNb(g, at), d0 = arcDist(H[at], H[me]), far = nb.filter(k => arcDist(H[k], H[me]) > d0); if (!nb.length) break; at = arcPick(far.length ? far : nb); }
      if (at === me) keep.push(tok); else { H[at].t.push(tok); arcK(H[at]).push(tok); } }); H[me].t = keep; arcKnownFix(H[me]); }
  else if (K === "trap") { if (!H[a.hex]) return; for (let i = 0; i < N; i++) { H[a.hex].t.push(c.f); arcK(H[a.hex]).push(c.f); } }
  else if (K === "alarm") { const h = H[a.hex], f = c.f || a.f; if (!h || !ARC_FOOD[f]) return; let k = 0; for (let i = 0; i < N; i++) { const j = h.t.indexOf(f); if (j < 0) break; h.t.splice(j, 1); k++; } arcKnownFix(h);
    if (!k && arcSeen(g, a.hex)) return; if (!arcSeen(g, a.hex)) g.log.unshift(k ? `The alarm scattered ${k} hidden ${ARC_FOOD[f][0].toLowerCase()} track${k === 1 ? "" : "s"}.` : `The alarm went off over empty ground.`); }
  else if (K === "transmog") { if (!g.players.some(x => x.cid === a.who)) return; g.trans.push(a.who); }
  else if (K === "trail") g.score = (g.score || 0) + (Number(c.amt) || 0);
  p.hand.splice(a.i, 1); g.last = { who: p.name, card: arcCardName(c), at: Date.now() };
  g.log.unshift(`${p.name} played ${arcCardName(c)}${K === "transmog" ? " on " + ((g.players.find(x => x.cid === a.who) || {}).name || "") : ""}.`);
  g.turn++; arcSkipEmpty(g); // one card per hunter per turn
}
// Which Areas show their tokens: all of them, only where a hunter stands ("signs"), or none ("all" hidden).
const arcSeen = (g, i) => !g.hide || (g.hide === "signs" && g.players.some(p => p.hex === i));
function arcCollect(g) {
  const got = []; let delta = 0;
  [...new Set(g.players.map(p => p.hex))].forEach(i => { const h = g.hexes[i]; if (!h) return; const trans = g.players.some(p => p.hex === i && g.trans.includes(p.cid));
    const d = h.t.reduce((s, tok) => s + arcVal(g, tok, trans), 0); if (h.t.length) got.push({ i, d, n: h.t.length }); delta += d; h.t = []; h.k = []; });
  g.score += delta; g.collected = got; g.phase = "collect"; g.trans = [];
  g.log.unshift(`Collected ${got.reduce((s, x) => s + x.n, 0)} tokens: trail ${delta >= 0 ? "+" : ""}${delta} (now ${g.score > 0 ? "+" : ""}${g.score}).`);
  if (g.cold && g.round % g.cold === 0) { g.score -= 1; g.cooled = g.round; g.log.unshift(`The trail is going cold: −1 (now ${g.score > 0 ? "+" : ""}${g.score}).`); }
  if (g.score >= g.beast.track) { g.phase = "end"; g.result = "found"; const p = arcPick(g.players); g.foundAt = p.hex; g.log.unshift(`The ${g.beast.name} is found, in ${p.name}'s Area!`); return; }
  if (g.score <= g.beast.rec) { g.phase = "end"; g.result = "lost"; g.log.unshift(`The ${g.beast.name}'s trail goes cold. It escaped.`); return; }
  clearTimeout(ARC.timer); ARC.timer = setTimeout(() => { const g2 = arcGame(); if (!g2 || g2.gid !== g.gid || g2.phase !== "collect") return; arcForage(g2); arcSave(g2); }, 3200);
}
function arcForage(g) {
  g.hexes.forEach(h => h.t.push(arcRoll()));
  g.players.forEach(p => { if (p.hand.length < arcLimit(p)) p.hand.push(arcDraw()); });
  g.round++; g.phase = "move"; g.collected = null; g.log.unshift(`New tracks appear. Everyone draws a card. Round ${g.round}.`);
}

// ----- the arcade room -----
function viewArcade() {
  const g = arcGame();
  const cab = (cls, title, sub, art, href, live) => `<${href ? `a href="${href}"` : "div"} class="acab ${cls}${live ? " live" : ""}">
      <span class="amarq"><b>${title}</b></span><span class="ascreen">${art}<i class="ascan"></i>${live ? `<span class="alive">Game on · join</span>` : ""}</span>
      <span class="apanel"><i class="astick"></i><i class="abtn a"></i><i class="abtn b"></i><i class="abtn c"></i></span><span class="abase"><small>${sub}</small></span></${href ? "a" : "div"}>`;
  const bountyArt = `<span class="abart"><span class="abtitle">Behemoth<br>Bounty</span><span class="abfoot">🐾 🥩 🌿 🐟</span></span>`;
  return `<section class="arcade">
    <div class="arcneon">The Arcade</div>
    <p class="arcsub">Party games on the TV. Everyone plays on their phone.</p>
    <div class="arcrow">
      ${cab("bounty", "Behemoth Bounty", "Track a fleeing behemoth through the jungle", bountyArt, g ? "#arcade-bounty" : PLAYER || READONLY ? "" : "#arcade-new", !!g)}
      ${cab("mashers", "Monster Mashers", "Lay your mashers. Crush your rival. Win the Stake.", mmCabArt(), typeof mmGame === "function" && mmGame() ? "#arcade-mm" : "#arcade-mmhome", typeof mmGame === "function" && !!mmGame())}
      ${cab("soon", "Coming soon", "Another game", `<span class="asoon">?</span>`, "", false)}
    </div>
    <div class="arcfloor" aria-hidden="true"><i class="arcgrid"></i><i class="arcglow"></i></div>
    ${!arcLive() && !READONLY ? `<p class="arcnote">Players join from their phones when the codex is running on this computer (the app). Here it plays on this screen only.</p>` : ""}
    ${(PLAYER || READONLY) && !g ? `<p class="arcnote">Waiting for the GM to start a game.</p>` : ""}
  </section>`;
}

// ----- setting up a hunt (GM) -----
function viewArcadeNew() {
  if (READONLY) return viewArcade();
  const chars = [...S.chars].filter(([, c]) => !c.hidden).sort((a, b) => String(a[1].name).localeCompare(b[1].name));
  const beasts = [...S.entries].filter(([, e]) => e.type === "creature").sort((a, b) => (isBehemoth(b[1]) - isBehemoth(a[1])) || String(a[1].title).localeCompare(b[1].title));
  let pre = ""; try { pre = sessionStorage.getItem("codex.bhhunt") || ""; sessionStorage.removeItem("codex.bhhunt"); } catch (e) {}
  const pe = pre && beasts.find(([, e]) => e.title === pre), pb = pe ? bhOf(pe[1]) || {} : {};
  const surv = c => { try { return cSkill(c, "survival"); } catch (e) { return 0; } }, ini = c => { try { return parseInt(cInit(c), 10) || 0; } catch (e) { return 0; } };
  return `<section class="arcset jungle"><a class="arcback" href="#arcade">← The Arcade</a><h1 class="jtitle">Behemoth Bounty</h1><p class="jsub">Set up the hunt</p>
    <div class="arcsplit"><form id="arcnew" class="jpanel">
      <div class="jrow"><label><span>Behemoth</span><input id="an-beast" list="an-beasts" placeholder="Name of the behemoth" value="${esc(pre)}"><datalist id="an-beasts">${beasts.map(([, e]) => `<option value="${esc(e.title)}">${isBehemoth(e) ? "Behemoth" : ""}</option>`).join("")}</datalist></label>
        <label><span>Diet</span><select id="an-diet">${Object.entries(ARC_FOOD).map(([k, [n]]) => `<option value="${k}"${k === (pb.diet || "c") ? " selected" : ""}>${n}</option>`).join("")}</select></label></div>
      <div class="jrow"><label><span>Tracking score</span><input id="an-track" type="number" min="1" value="${pb.track || 8}"></label><label><span>Recession score</span><input id="an-rec" type="number" max="-1" value="${pb.rec || -5}"></label>
        <label><span>Environment</span><input id="an-env" value="Jungle"></label><label><span>Board</span><select id="an-size"><option value="2">19 Areas</option><option value="3">37 Areas</option></select></label></div>
      <div class="jrow"><label><span>Tokens</span><select id="an-hide"><option value="signs"${!pe || pb.stealthy ? " selected" : ""}>Hidden: hunters read the signs where they stand</option><option value="all">Hidden: completely</option><option value=""${pe && bhOf(pe[1]) && !pb.stealthy ? " selected" : ""}>Visible to everyone</option></select></label>
        <label><span>The trail goes cold</span><select id="an-cold">${[["0", "Never"], ["3", "−1 every 3 rounds"], ["2", "−1 every 2 rounds"], ["1", "−1 every round"]].map(([v, t]) => `<option value="${v}"${v === String(pe && bhOf(pe[1]) ? (pb.elusive ? BH_ELUSIVE[pb.elusive][0] : 0) : 3) ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <p class="jhint">Hidden tokens show face down: everyone sees how many tracks an Area holds, but not what they are. With <i>read the signs</i>, the Areas a hunter is standing in show theirs. A trail that goes cold keeps the hunt moving and makes losing possible.</p>
      <p class="jhint" id="an-diethint"></p><p class="jhint" id="an-from">${pe && bhOf(pe[1]) ? `Trail filled in from the ${esc(pre)}'s bestiary entry.` : ""}</p>
      <h2>Hunters</h2><p class="jhint">Initiative is rolled for you; change it to what was rolled at the table. Hand size is half the Survival modifier, rounded down (at least 1).</p>
      <div class="jhunters">${chars.map(([id, c]) => `<label class="jhunter"><input type="checkbox" value="${esc(id)}"><span class="jn">${esc(c.name)}</span>
        <span class="jf"><small>Initiative</small><input type="number" class="an-init" value="${ini(c) + 1 + Math.floor(Math.random() * 20)}"></span><span class="jf"><small>Survival</small><input type="number" class="an-surv" value="${surv(c)}"></span></label>`).join("")}</div>
      <div class="jacts"><button class="jbtn" type="submit">Start the hunt</button> <a class="jbtn ghost" href="#arcade-cards">View and make cards</a></div></form>${arcRulesHtml()}</div></section>`;
}
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "an-diet") arcDietHint(); if (ev.target && ev.target.id === "an-beast") arcBeastFill(); });
document.addEventListener("input", ev => { if (ev.target && ev.target.id === "an-beast") arcBeastFill(); });
// Picking a behemoth with a trail on its bestiary entry fills in its diet and scores.
function arcBeastFill() { const v = (document.getElementById("an-beast") || {}).value || "", e = [...S.entries.values()].find(x => x.type === "creature" && x.title.toLowerCase() === v.trim().toLowerCase()), b = e && bhOf(e), note = document.getElementById("an-from");
  if (!b) { if (note) note.textContent = ""; return; }
  if (b.diet) document.getElementById("an-diet").value = b.diet; if (b.track) document.getElementById("an-track").value = b.track; if (b.rec) document.getElementById("an-rec").value = b.rec;
  document.getElementById("an-hide").value = b.stealthy ? "signs" : ""; document.getElementById("an-cold").value = String(b.elusive ? BH_ELUSIVE[b.elusive][0] : 0);
  if (note) note.textContent = `Trail filled in from the ${e.title}'s bestiary entry.`; arcDietHint(); }
function arcDietHint() { const d = (document.getElementById("an-diet") || {}).value || "c", el = document.getElementById("an-diethint"); if (!el) return;
  const n = ["h", "c", "o"].find(k => k !== d && k !== ARC_REC[d]);
  el.innerHTML = `${ARC_FOOD[d][1]} ${ARC_FOOD[d][0]} tokens lead to it (+1) · ${ARC_FOOD[ARC_REC[d]][1]} ${ARC_FOOD[ARC_REC[d]][0]} drive it off (−1) · ${ARC_FOOD[n][1]} ${ARC_FOOD[n][0]} is untouched ground.`; }
document.addEventListener("submit", ev => { if (!ev.target || ev.target.id !== "arcnew") return; ev.preventDefault(); const f = ev.target;
  const players = [...f.querySelectorAll(".jhunter")].filter(l => l.querySelector("input[type=checkbox]").checked).map(l => { const cid = l.querySelector("input").value, c = S.chars.get(cid) || {};
    return { cid, name: c.name || "Hunter", img: c.token || c.image || "", init: Number(l.querySelector(".an-init").value) || 0, surv: Number(l.querySelector(".an-surv").value) || 0 }; });
  if (!players.length) { toast("Tick at least one hunter."); return; }
  const track = Math.max(1, Number(f.querySelector("#an-track").value) || 8), rec = Math.min(-1, Number(f.querySelector("#an-rec").value) || -5);
  arcStart({ beast: { name: f.querySelector("#an-beast").value.trim() || "behemoth", diet: f.querySelector("#an-diet").value, track, rec }, env: f.querySelector("#an-env").value.trim() || "Jungle", size: Number(f.querySelector("#an-size").value) || 2, hide: f.querySelector("#an-hide").value, cold: Number(f.querySelector("#an-cold").value) || 0, players }); });

// ----- the game: the TV (GM) or the controller (a phone) -----
function viewArcadeGame() {
  const g = arcGame();
  if (!g) return `<section class="arcset jungle"><a class="arcback" href="#arcade">← The Arcade</a><h1 class="jtitle">Behemoth Bounty</h1><p class="jsub">No hunt is running.${READONLY ? " Waiting for the GM." : ""}</p>${READONLY ? "" : `<p><a class="jbtn" href="#arcade-new">Set one up</a></p>`}</section>`;
  return READONLY ? arcPhoneHtml(g) : arcTvHtml(g);
}
function arcHexXY(h, s) { return [s * Math.sqrt(3) * (h.q + h.r / 2), s * 1.5 * h.r]; }
function arcBoardSvg(g, o) {
  const s = 100, pts = g.hexes.map(h => arcHexXY(h, s)), x0 = Math.min(...pts.map(p => p[0])) - s, x1 = Math.max(...pts.map(p => p[0])) + s, y0 = Math.min(...pts.map(p => p[1])) - s * 1.1, y1 = Math.max(...pts.map(p => p[1])) + s * 1.1;
  const hex = (cx, cy, r) => { let d = ""; for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(1) + " " + (cy + r * Math.sin(a)).toFixed(1); } return d + "Z"; };
  let out = `<svg class="jboard" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="xMidYMid meet"><defs>
    <radialGradient id="jhx" cx=".45" cy=".4" r=".75"><stop offset="0" stop-color="#5a7d3a"/><stop offset=".7" stop-color="#365a26"/><stop offset="1" stop-color="#1f3a17"/></radialGradient>
    <filter id="jsh"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".6"/></filter></defs>`;
  g.hexes.forEach((h, i) => { const [cx, cy] = pts[i], sel = o.sel === i, got = (g.collected || []).find(x => x.i === i), found = g.phase === "end" && g.result === "found" && g.foundAt === i;
    out += `<g class="jhex${o.tap ? " tap" : ""}" data-hex="${i}"><path d="${hex(cx, cy, s * .97)}" fill="url(#jhx)" stroke="${sel ? "#ffe39a" : found ? "#ff7a5a" : "#2a1d0e"}" stroke-width="${sel || found ? 9 : 4}"/>`;
    // foliage around the rim
    out += `<g opacity=".55">${[0, 1, 2, 3, 4, 5].map(k => { const a = Math.PI / 3 * k + (i % 3) * .4, r = s * .7; return `<path d="M${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r} q ${Math.cos(a + 1) * 22} ${Math.sin(a + 1) * 22} ${Math.cos(a) * 18} ${Math.sin(a) * 18}" stroke="#1d3a12" stroke-width="10" stroke-linecap="round" fill="none"/>`; }).join("")}</g>`;
    const T = h.t, n = T.length, shown = arcSeen(g, i) || o.all, kn = arcK(h).slice(); T.forEach((tok, j) => {
      const up = shown || (kn.includes(tok) && kn.splice(kn.indexOf(tok), 1)); const ang = (j / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2, rr = n > 1 ? s * (n > 6 ? .45 : .34) : 0, x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr, R = n > 6 ? s * .15 : s * .19, F = ARC_FOOD[tok];
      out += up ? `<g filter="url(#jsh)"><circle cx="${x}" cy="${y}" r="${R}" fill="${F[2]}" stroke="#f3e6c2" stroke-width="4"/><text x="${x}" y="${y + R * .38}" text-anchor="middle" font-size="${R * 1.05}">${F[1]}</text></g>`
        : `<g filter="url(#jsh)"><circle cx="${x}" cy="${y}" r="${R}" fill="#6a4a24" stroke="#c9a25a" stroke-width="4"/><text x="${x}" y="${y + R * .42}" text-anchor="middle" font-size="${R * 1.1}" fill="#f0dcae" font-family="Georgia,serif" font-weight="700">?</text></g>`; });
    if (got) out += `<text class="jgot" x="${cx}" y="${cy - s * .55}" text-anchor="middle" font-size="${s * .42}" fill="${got.d > 0 ? "#9ff08a" : got.d < 0 ? "#ff8f7a" : "#f3e6c2"}">${got.d > 0 ? "+" : ""}${got.d}</text>`;
    if (found) out += `<text x="${cx}" y="${cy + s * .2}" text-anchor="middle" font-size="${s * .7}">🐉</text>`;
    out += `</g>`; });
  // hunters, beside the hex they're on
  const at = {}; g.players.forEach(p => { if (!Number.isInteger(p.hex)) return; const k = at[p.hex] = (at[p.hex] || 0) + 1, [cx, cy] = pts[p.hex], a = -Math.PI / 4 + (k - 1) * .9, x = cx + Math.cos(a) * s * .62, y = cy + Math.sin(a) * s * .62;
    out += `<g class="jhunt" style="transform:translate(${x}px,${y}px)" filter="url(#jsh)"><circle r="${s * .27}" fill="#3a2a16" stroke="#e8c56a" stroke-width="6"/>${p.img ? `<clipPath id="jc${esc(p.cid)}"><circle r="${s * .24}"/></clipPath><image href="${esc(p.img)}" x="${-s * .24}" y="${-s * .24}" width="${s * .48}" height="${s * .48}" clip-path="url(#jc${esc(p.cid)})" preserveAspectRatio="xMidYMid slice"/>` : `<text y="${s * .1}" text-anchor="middle" font-size="${s * .28}" font-weight="700" fill="#f3e6c2">${esc((p.name || "?")[0])}</text>`}</g>`; });
  return out + "</svg>";
}
function arcTrackHtml(g, small) {
  const min = g.beast.rec, max = g.beast.track, pos = v => (Math.max(min, Math.min(max, v)) - min) / (max - min) * 100, z = pos(0);
  return `<div class="jtrack${small ? " small" : ""}"><span class="jl">Lost ${min}</span><span class="jr">Found +${max}</span><div class="jbar" style="--z:${z}%"></div>
    ${small ? "" : Array.from({ length: max - min + 1 }, (_, i) => `<i class="jtick" style="left:${pos(min + i)}%"></i>`).join("")}<div class="jmark" style="left:${pos(g.score)}%">${g.score > 0 ? "+" : ""}${g.score}</div></div>`;
}
function arcPhaseText(g) {
  if (g.phase === "move") { const w = g.players.filter(p => !Number.isInteger(p.pick)); return w.length ? `Movement phase · pick your Area · waiting on ${w.map(p => esc(p.name)).join(", ")}` : "Everyone has picked"; }
  if (g.phase === "cards") { const p = g.players[arcOrder(g)[g.turn]]; return p ? `Play phase · ${esc(p.name)}'s turn (initiative ${p.init})` : "Play phase"; }
  if (g.phase === "collect") return "Collection phase · collecting and new tracks…";
  if (g.phase === "end") return g.result === "found" ? `The ${esc(g.beast.name)} has been found!` : `The ${esc(g.beast.name)} escaped`;
  return "";
}
function arcTvHtml(g) {
  const ord = arcOrder(g), cur = g.phase === "cards" ? ord[g.turn] : -1, recent = g.last && Date.now() - g.last.at < 6000 ? g.last : null;
  return `<section class="jtv jungle" id="jtv">
    <header class="jhead"><div class="jsign"><b>Behemoth Bounty</b><small>Tracking the ${esc(g.beast.name)} · ${esc(ARC_FOOD[g.beast.diet][0].toLowerCase())} · ${esc(g.env)}</small></div>
      <div class="jround">Round ${g.round}<small>Tracking +${g.beast.track} · Recession ${g.beast.rec}${g.hide ? ` · ${g.hide === "signs" ? "hidden tracks" : "all tracks hidden"}` : ""}${g.cold ? ` · goes cold every ${g.cold === 1 ? "round" : g.cold + " rounds"}` : ""}</small></div></header>
    <div class="jphase">${arcPhaseText(g)}</div>
    <div class="jmain"><div class="jboardwrap">${arcBoardSvg(g, { tap: g.phase === "move" && !!ARC.gmFor, sel: null })}</div>
      <aside class="jside"><div class="jcard jinit"><h3>Hunters</h3>${ord.map(i => { const p = g.players[i];
          return `<button type="button" class="jpl${i === cur ? " now" : ""}${ARC.gmFor === p.cid ? " gmfor" : ""}" data-act="arcgmfor" data-v="${esc(p.cid)}" title="Pick an Area for them (if they're not on a phone)"><span class="ji">${p.init}</span><span class="jav"${p.img ? ` style="background-image:url('${esc(p.img)}')"` : ""}>${p.img ? "" : esc((p.name || "?")[0])}</span><span class="jpn">${esc(p.name)}</span><span class="jc">${g.phase === "move" ? (Number.isInteger(p.pick) ? "✔ picked" : "…") : `🂠 ${p.hand.length}/${arcLimit(p)}`}</span></button>`; }).join("")}</div>
        <div class="jcard jkey"><h3>Tokens</h3>${["diet", "rec", "n"].map(w => { const k = w === "diet" ? g.beast.diet : w === "rec" ? ARC_REC[g.beast.diet] : ["h", "c", "o"].find(x => x !== g.beast.diet && x !== ARC_REC[g.beast.diet]); return `<div>${ARC_FOOD[k][1]} <b style="color:${ARC_FOOD[k][2]}">${ARC_FOOD[k][0]}</b> ${w === "diet" ? "+1 trail" : w === "rec" ? "−1 trail" : "untouched"}</div>`; }).join("")}</div>
        ${recent ? `<div class="jplayed"><small>${esc(recent.who)} played</small><b>${esc(recent.card)}</b></div>` : ""}
        <div class="jcard jlog"><h3>Trail log</h3>${g.log.slice(0, 5).map(l => `<p>${esc(l)}</p>`).join("")}</div></aside></div>
    ${arcTrackHtml(g)}
    <div class="jgm">${g.phase === "move" ? `<button class="jbtn small" data-act="arcreveal">Reveal moves now</button>${ARC.gmFor ? `<span class="jgmnote">Tap an Area for ${esc((g.players.find(p => p.cid === ARC.gmFor) || {}).name || "")}</span>` : `<span class="jgmnote">Tap a hunter to pick for them</span>`}` : ""}
      ${g.phase === "cards" ? `<button class="jbtn small" data-act="arcskip">Skip ${esc((g.players[cur] || {}).name || "")}'s turn</button>` : ""}
      ${g.phase === "end" ? `<button class="jbtn small" data-act="arcend">Back to the arcade</button>` : ""}
      <a class="jbtn small ghost" href="#arcade-cards">Card deck</a><button class="jbtn small ghost" data-act="arcfull">⛶ Full screen</button><button class="jbtn small ghost" data-act="arcquit">End the hunt</button></div>
  </section>`;
}

// ----- a player's phone -----
function arcMe(g) { let id = ""; try { id = localStorage.getItem(ARC_ME_KEY) || ""; } catch (e) {} return g.players.find(p => p.cid === id) || null; }
function arcSend(g, o) { const me = arcMe(g); if (!me) return; const d = Object.assign({ gid: g.gid, cid: me.cid, round: g.round, t: Date.now() }, o);
  if (!S.arcade) S.arcade = new Map(); S.arcade.set("p-" + VLIVE_ID, d); safeWrite(() => S.db.doc("arcade/p-" + VLIVE_ID).set(d)); }
function arcPhoneHtml(g) {
  const me = arcMe(g);
  if (!me) return `<section class="jphone jungle"><div class="jptop"><b>Behemoth Bounty</b><small>Who are you hunting as?</small></div>
    <div class="jwho">${g.players.map(p => `<button class="jbtn big" data-act="arcme" data-v="${esc(p.cid)}">${esc(p.name)}</button>`).join("")}</div></section>`;
  const ord = arcOrder(g), myTurn = g.phase === "cards" && g.players[ord[g.turn]] && g.players[ord[g.turn]].cid === me.cid;
  let body = "";
  if (g.phase === "move") { const sent = (S.arcade && S.arcade.get("p-" + VLIVE_ID)) || {}, locked = me.pick != null || (sent.gid === g.gid && sent.round === g.round && Number.isInteger(sent.pick)), sel = ARC.pick != null ? ARC.pick : locked ? (me.pick != null ? me.pick : sent.pick) : null;
    body = `<div class="jpphase">${locked ? "Locked in. Waiting for the others…" : "Pick your Area"}<small>Any Area. Everyone's picks show at once.</small></div>
      <div class="jpboard">${arcBoardSvg(g, { tap: true, sel })}</div>
      ${sel != null ? `<p class="jpinfo">This Area holds: ${!g.hexes[sel].t.length ? "nothing yet" : arcSeen(g, sel) ? g.hexes[sel].t.map(t => ARC_FOOD[t][1]).join(" ") : (() => { const h = g.hexes[sel], kn = arcK(h), hid = h.t.length - kn.length; return `${kn.map(t => ARC_FOOD[t][1]).join(" ")}${kn.length && hid ? " + " : ""}${hid ? `${hid} hidden track${hid === 1 ? "" : "s"}` : ""}`; })()}</p>` : ""}
      <button class="jbtn big" data-act="arclock"${sel == null ? " disabled" : ""}>${locked ? "Change to this Area" : "Lock in this Area"}</button>`; }
  else if (g.phase === "cards") {
    const c = ARC.card != null ? me.hand[ARC.card] : null;
    body = `<div class="jpphase${myTurn ? " hot" : ""}">${myTurn ? "Your turn to play a card" : `Waiting for ${esc((g.players[ord[g.turn]] || {}).name || "")}`}<small>Your hand · ${me.hand.length} of ${arcLimit(me)}</small></div>
      <div class="jhand">${me.hand.map((x, i) => `<button type="button" class="jcardc ${arcKind(x)}${x.k === "cu" ? " cu" : ""}${ARC.card === i ? " sel" : ""}" data-act="arccard" data-v="${i}"${myTurn ? "" : " disabled"}>${arcFoodIcon(x)}<b>${esc(arcCardName(x))}</b><span>${esc(arcCardText(x))}</span></button>`).join("") || `<p class="jpinfo">No cards.</p>`}</div>
      ${myTurn && c ? arcTargetHtml(g, me, c) : ""}
      ${myTurn ? `<button class="jbtn big ghost" data-act="arcdone">Pass (keep my cards)</button>` : ""}`; }
  else if (g.phase === "collect") body = `<div class="jpphase">Collecting and foraging…<small>Watch the TV</small></div>`;
  else if (g.phase === "end") body = `<div class="jpphase hot">${g.result === "found" ? `Found! The ${esc(g.beast.name)} is in ${esc((g.players.find(p => p.hex === g.foundAt) || {}).name || "a hunter")}'s Area.` : `The ${esc(g.beast.name)} escaped.`}</div>`;
  return `<section class="jphone jungle"><div class="jptop"><b>Behemoth Bounty</b><small>Round ${g.round} · you are ${esc(me.name)} <button class="linkbtn" data-act="arcme" data-v="">change</button></small></div>${arcTrackHtml(g, true)}${body}</section>`;
}
function arcTargetHtml(g, me, c) {
  const K = arcKind(c), fixed = K === "alarm" && c.f;
  const need = K === "trap" || fixed ? "hex" : K === "alarm" ? "hexkind" : K === "transmog" ? "who" : "", h = ARC.cardHex != null ? g.hexes[ARC.cardHex] : null;
  const blind = h && !arcSeen(g, ARC.cardHex);
  const ready = !need || (need === "hex" && h && (!fixed || blind || h.t.includes(c.f))) || (need === "hexkind" && h && ARC.cardKind && (blind || h.t.includes(ARC.cardKind))) || (need === "who" && ARC.cardWho);
  return `<div class="jtarget">${need === "hex" || need === "hexkind" ? `<p class="jpinfo">${fixed ? `Tap an Area with ${ARC_FOOD[c.f][0].toLowerCase()} food in it${g.hide ? " (or gamble on a hidden one)" : ""}` : need === "hex" ? "Tap the Area to place it in" : g.hide ? "Tap the Area, then the food to scare off (hidden Areas are a gamble)" : "Tap the Area, then the token to destroy"}</p><div class="jpboard small">${arcBoardSvg(g, { tap: true, sel: ARC.cardHex })}</div>` : ""}
    ${need === "hexkind" && h ? `<div class="jkinds">${(blind ? ["h", "c", "o"] : [...new Set(h.t)]).map(k => `<button type="button" class="jbtn${ARC.cardKind === k ? "" : " ghost"}" data-act="arckind" data-v="${k}">${ARC_FOOD[k][1]} ${ARC_FOOD[k][0]}</button>`).join("") || `<span class="jpinfo">Nothing to destroy there.</span>`}</div>` : ""}
    ${need === "who" ? `<div class="jkinds">${g.players.map(p => `<button type="button" class="jbtn${ARC.cardWho === p.cid ? "" : " ghost"}" data-act="arcwho" data-v="${esc(p.cid)}">${esc(p.name)}</button>`).join("")}</div>` : ""}
    <button class="jbtn big" data-act="arcplay"${ready ? "" : " disabled"}>Play ${esc(arcCardName(c))}</button></div>`;
}

// ----- clicks -----
document.addEventListener("click", ev => {
  const el = ev.target.closest && ev.target.closest("[data-act^=arc], .jhex.tap"); if (!el) return; const g = arcGame();
  if (el.classList.contains("jhex")) { if (!g) return; const i = Number(el.dataset.hex);
    if (!READONLY) { if (g.phase === "move" && ARC.gmFor) { const p = g.players.find(x => x.cid === ARC.gmFor); if (p) { p.pick = i; ARC.gmFor = ""; arcAdvance(g); arcSave(g); } } return; }
    if (g.phase === "move") ARC.pick = i; else if (g.phase === "cards") { ARC.cardHex = i; ARC.cardKind = ""; } arcPaint(); return; }
  const a = el.dataset.act, v = el.dataset.v;
  if (a === "arcme") { try { localStorage.setItem(ARC_ME_KEY, v); } catch (e) {} ARC.pick = null; arcPaint(); }
  else if (a === "arclock" && g && ARC.pick != null) { arcSend(g, { pick: ARC.pick }); toast("Locked in."); ARC.pick = null; arcPaint(); }
  else if (a === "arccard") { ARC.card = ARC.card === Number(v) ? null : Number(v); ARC.cardHex = null; ARC.cardKind = ""; ARC.cardWho = ""; arcPaint(); }
  else if (a === "arckind") { ARC.cardKind = v; arcPaint(); }
  else if (a === "arcwho") { ARC.cardWho = v; arcPaint(); }
  else if ((a === "arcplay" || a === "arcdone") && g) { const me = arcMe(g); if (!me) return; ARC.n = Math.max(ARC.n || 0, me.n || 0) + 1;
    arcSend(g, { act: a === "arcdone" ? { k: "done", n: ARC.n } : { k: "play", i: ARC.card, hex: ARC.cardHex, f: ARC.cardKind, who: ARC.cardWho, n: ARC.n } }); ARC.card = null; ARC.cardHex = null; ARC.cardKind = ""; ARC.cardWho = ""; arcPaint(); }
  else if (a === "arcgmfor") { if (READONLY || !g || g.phase !== "move") return; ARC.gmFor = ARC.gmFor === v ? "" : v; arcPaint(); }
  else if (a === "arcreveal" && g && g.phase === "move") { arcReveal(g); arcSave(g); }
  else if (a === "arcskip" && g && g.phase === "cards") { g.log.unshift(`${(g.players[arcOrder(g)[g.turn]] || {}).name || "A hunter"} passed.`); g.turn++; arcSkipEmpty(g); arcSave(g); }
  else if (a === "arcend" || a === "arcquit") { if (a === "arcquit" && !confirm("End this hunt?")) return; arcEnd(); }
  else if (a === "arcfull") { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); }
});
// Redraw just the game when something changes (no need to rebuild the page around it).
function arcPaint() { const r = route(); if (r.v !== "arcadegame" && r.v !== "arcade") return; if (r.v === "arcade") { render(); return; }
  const g = arcGame(), sec = document.querySelector(".jtv, .jphone, .arcset"); const html = viewArcadeGame(); if (!sec) { render(); return; }
  const tmp = document.createElement("div"); tmp.innerHTML = html; const nu = tmp.firstElementChild; if (nu) sec.replaceWith(nu); }
function arcSnap() { if (!READONLY) arcHostTick(); const r = route(); if (r.v === "arcadegame" || r.v === "arcade") arcPaint(); }
// Players: a banner on every page while a hunt is on.
function arcBanner() { const g = arcGame(), r = route(); if (!g || !READONLY || r.v === "arcadegame") return ""; return `<a class="banner arcban" href="#arcade-bounty">🐾 Behemoth Bounty is on: tap to join the hunt</a>`; }
document.addEventListener("fullscreenchange", () => document.body.classList.toggle("arcfull", !!document.fullscreenElement && route().v === "arcadegame"));

// ----- the card deck (GM): view the cards, set how many of each, and make your own -----
function arcDeckSave(D) { S.arcDeck = { base: D.base, custom: D.custom }; return safeWrite(() => S.db.doc("settings/arcdeck").set(S.arcDeck)); }
function arcCardFace(c, extra) { const K = arcKind(c);
  return `<div class="jcardc ${K}${c.k === "cu" ? " cu" : ""} big">${arcFoodIcon(c)}<b>${esc(arcCardName(c))}</b><span>${esc(arcCardText(c))}</span>${extra || ""}</div>`; }
function viewArcadeCards() {
  if (READONLY) return viewArcade();
  const D = arcDeck(), tot = Object.values(D.base).reduce((a, n) => a + (Number(n) || 0), 0) + D.custom.reduce((a, c) => a + (Number(c.copies) || 0), 0);
  const pct = n => tot ? Math.round(100 * (Number(n) || 0) / tot) + "%" : "—";
  const step = (kind, id, n) => `<div class="jcopies"><button type="button" class="jbtn small ghost" data-act="arcdk" data-k="${kind}" data-id="${esc(id)}" data-d="-1" aria-label="One fewer">−</button><span><b>${Number(n) || 0}</b> in the deck · ${pct(n)}</span><button type="button" class="jbtn small ghost" data-act="arcdk" data-k="${kind}" data-id="${esc(id)}" data-d="1" aria-label="One more">+</button></div>`;
  const baseCard = id => `<div class="jdeckc${(Number(D.base[id]) || 0) ? "" : " off"}">${arcCardFace(arcBaseCard(id))}${step("base", id, D.base[id])}</div>`;
  const base = Object.keys(ARC_CARDS).map(k => ARC_CARDS[k][2] ? `<div class="jdrow"><h3>${ARC_CARDS[k][0]}</h3><div class="jdeck">${["h", "c", "o"].map(f => baseCard(k + "-" + f)).join("")}</div></div>` : "").join("")
    + `<div class="jdrow"><h3>Other</h3><div class="jdeck">${Object.keys(ARC_CARDS).filter(k => !ARC_CARDS[k][2]).map(baseCard).join("")}</div></div>`;
  const mine = D.custom.map(c => `<div class="jdeckc${(Number(c.copies) || 0) ? "" : " off"}">${arcCardFace(arcPreview(c))}<small class="jfood">${esc(ARC_EFF[c.eff] ? ARC_EFF[c.eff][0] : "")}${arcFoodNeed(c.eff) ? " · " + (c.food && c.food !== "r" ? ARC_FOOD[c.food][0] : arcFoodNeed(c.eff) === "any" ? "player picks the food" : "random food") : ""}</small>
      ${step("cu", c.id, c.copies)}<div class="jdacts"><button type="button" class="jbtn small ghost" data-act="arcdedit" data-id="${esc(c.id)}">Edit</button><button type="button" class="jbtn small ghost" data-act="arcddel" data-id="${esc(c.id)}">Delete</button></div></div>`).join("");
  const ed = ARC.edit ? arcCardEditor(ARC.edit === "new" ? null : D.custom.find(c => c.id === ARC.edit)) : "";
  return `<section class="arcset jungle jdeck"><a class="arcback" href="#${arcGame() ? "arcade-bounty" : "arcade-new"}">← Behemoth Bounty</a><h1 class="jtitle">The card deck</h1>
    <p class="jsub">Only you see this. Each card in a hunter's hand is drawn from here; more copies make a card more likely. Changes apply to the next card drawn.</p>
    ${ed}
    <h2 class="jh2">Your cards</h2>
    <div class="jdeck">${mine}<button type="button" class="jdeckc jnew" data-act="arcdedit" data-id="new"><span>＋</span>Make a card</button></div>
    <h2 class="jh2">The standard cards</h2>
    <div class="jdrows">${base}</div>
    <p class="jhint">${tot} card${tot === 1 ? "" : "s"} in the deck.${tot ? "" : " With none, the standard cards are used."}</p></section>`;
}
function arcPreview(c) { const need = arcFoodNeed(c.eff); return { k: "cu", name: c.name || (ARC_EFF[c.eff] || ARC_EFF.none)[0], text: c.text || "", eff: ARC_EFF[c.eff] ? c.eff : "none", amt: Number(c.amt) || 1, f: need && c.food && c.food !== "r" ? c.food : "" }; }
function arcCardEditor(c) {
  c = c || { name: "", text: "", eff: "lure", food: "r", amt: 1, copies: 1 };
  const effOpts = Object.entries(ARC_EFF).map(([k, v]) => `<option value="${k}"${c.eff === k ? " selected" : ""}>${v[0]}</option>`).join("");
  return `<form id="acedit" class="jpanel jedit" data-id="${esc(c.id || "")}"><h2>${c.id ? "Edit card" : "Make a card"}</h2>
    <div class="jeditgrid"><div class="jeditf">
      <div class="jrow"><label><span>Name</span><input id="ac-name" maxlength="40" value="${esc(c.name || "")}" placeholder="e.g. Rotting Carcass"></label>
        <label><span>What it does</span><select id="ac-eff">${effOpts}</select></label></div>
      <div class="jrow"><label id="ac-foodw"><span>Food type</span><select id="ac-food"><option value="r">${c.eff === "alarm" ? "Player picks" : "Random when drawn"}</option>${Object.entries(ARC_FOOD).map(([k, v]) => `<option value="${k}"${c.food === k ? " selected" : ""}>${v[1]} ${v[0]}</option>`).join("")}</select></label>
        <label id="ac-amtw"><span id="ac-amtl">How many</span><input id="ac-amt" type="number" min="-5" max="6" value="${Number(c.amt) || 1}"></label>
        <label><span>Copies in the deck</span><input id="ac-copies" type="number" min="0" max="9" value="${c.copies == null ? 1 : Number(c.copies)}"></label></div>
      <label class="jwide"><span>Card text <small>optional: leave empty to describe the effect</small></span><textarea id="ac-text" rows="3" maxlength="200" placeholder="">${esc(c.text || "")}</textarea></label>
      <div class="jacts"><button class="jbtn" type="submit">Save card</button> <button class="jbtn ghost" type="button" data-act="arcdcancel">Cancel</button></div>
    </div><div class="jeditprev" id="ac-prev"></div></div></form>`;
}
function arcEdRead() { const v = id => (document.getElementById(id) || {}).value || "";
  return { name: v("ac-name").trim(), text: v("ac-text").trim(), eff: v("ac-eff") || "none", food: v("ac-food") || "r", amt: Math.max(-5, Math.min(6, Math.round(Number(v("ac-amt")) || 1))), copies: Math.max(0, Math.min(9, Math.round(Number(v("ac-copies")) || 0))) }; }
function arcEdPaint() { const f = document.getElementById("acedit"); if (!f) return; const c = arcEdRead(), need = arcFoodNeed(c.eff);
  document.getElementById("ac-foodw").hidden = !need; const o = document.querySelector("#ac-food option[value=r]"); if (o) o.textContent = need === "any" ? "Player picks" : "Random when drawn";
  const amtOk = !["transmog", "none"].includes(c.eff); document.getElementById("ac-amtw").hidden = !amtOk;
  document.getElementById("ac-amtl").textContent = { lure: "Reach (Areas)", repel: "Areas moved", trap: "Tokens placed", alarm: "Tokens destroyed", trail: "Trail change (+ or −)" }[c.eff] || "How many";
  document.getElementById("ac-amt").min = c.eff === "trail" ? -5 : 1;
  document.getElementById("ac-text").placeholder = arcEffText(c.eff, need && c.food !== "r" ? c.food : "", c.amt);
  document.getElementById("ac-prev").innerHTML = `<small>How it looks on a phone</small>${arcCardFace(arcPreview(c))}`; }
document.addEventListener("input", ev => { if (ev.target.closest && ev.target.closest("#acedit")) arcEdPaint(); });
document.addEventListener("change", ev => { if (ev.target.closest && ev.target.closest("#acedit")) arcEdPaint(); });
document.addEventListener("submit", ev => { if (!ev.target || ev.target.id !== "acedit") return; ev.preventDefault();
  const D = arcDeck(), c = arcEdRead(), id = ev.target.dataset.id; if (c.eff !== "trail" && c.amt < 1) c.amt = 1; if (c.eff === "trail" && !c.amt) c.amt = 1;
  if (!arcFoodNeed(c.eff)) delete c.food; if (["transmog", "none"].includes(c.eff)) delete c.amt;
  if (id) { const i = D.custom.findIndex(x => x.id === id); if (i >= 0) D.custom[i] = Object.assign({ id }, c); } else D.custom.push(Object.assign({ id: "c" + Date.now().toString(36) }, c));
  ARC.edit = null; arcDeckSave(D); render(); toast("Card saved"); });
document.addEventListener("click", ev => { const el = ev.target.closest && ev.target.closest("[data-act^=arcd]"); if (!el || READONLY) return;
  const a = el.dataset.act, D = arcDeck();
  if (a === "arcdk") { const n = d => Math.max(0, Math.min(9, (Number(d) || 0) + Number(el.dataset.d)));
    if (el.dataset.k === "base") D.base[el.dataset.id] = n(D.base[el.dataset.id]); else { const c = D.custom.find(x => x.id === el.dataset.id); if (c) c.copies = n(c.copies); }
    arcDeckSave(D); render(); }
  else if (a === "arcdedit") { ARC.edit = el.dataset.id; render(); setTimeout(() => { arcEdPaint(); const f = document.getElementById("acedit"); if (f) { f.scrollIntoView({ block: "start", behavior: "smooth" }); (document.getElementById("ac-name") || {}).focus && document.getElementById("ac-name").focus({ preventScroll: true }); } }, 0); }
  else if (a === "arcdcancel") { ARC.edit = null; render(); }
  else if (a === "arcddel") { const c = D.custom.find(x => x.id === el.dataset.id); if (!c || !confirm(`Delete “${c.name || "this card"}”?`)) return; D.custom = D.custom.filter(x => x !== c); if (ARC.edit === c.id) ARC.edit = null; arcDeckSave(D); render(); }
});

// ----- the rules sheet beside the setup (PC), styled like the folded rules leaflet from an old board game box -----
function arcRulesHtml() {
  const tok = f => `<i class="rtok f-${f}">${ARC_FOOD[f][1]}</i>`;
  const n = k => `<b class="rnum">${k}</b>`;
  return `<div class="jrulesw"><button type="button" class="jbtn ghost jrulesbtn" data-act="arcrulestog">📜 How to play</button>
  <article class="jrules" aria-label="Rules of play">
    <div class="rstripe" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <header class="rhead"><span class="rage">For 1–6 Hunters<br>Ages 10 &amp; up</span>
      <h2 class="rtitle">Behemoth<br>Bounty</h2><p class="rsub">The Great Jungle Tracking Game · Rules of Play</p></header>
    <div class="rcols">
      <section><h3>Object of the Game</h3>
        <p>A great behemoth has fled into the wilds. Work together to follow its tracks across the land and <b>find it before its trail goes cold!</b> The whole party wins or loses together.</p></section>
      <section><h3>Equipment</h3>
        <ul class="requip"><li><b>1 Game Board</b> of hexagonal Areas (19 or 37)</li><li><b>Food Tokens</b> in three kinds: ${tok("h")} Herbivorous, ${tok("c")} Carnivorous and ${tok("o")} Piscivorous</li>
          <li><b>1 Hunter Pawn</b> for each player</li><li><b>1 Deck of Hunting Cards</b></li><li><b>1 Trail Track</b>, running from <i>Lost</i> to <i>Found</i></li></ul></section>
      <section><h3>The Behemoth</h3>
        <p>Every behemoth has a <b>diet</b>, a <b>tracking score</b> (positive) and a <b>recession score</b> (negative), found in its stat block.</p>
        <table class="rtable"><thead><tr><th>It eats</th><th>Leads to it<br>+1</th><th>Drives it off<br>−1</th><th>No effect</th></tr></thead>
          <tbody>${["h", "c", "o"].map(d => { const r = ARC_REC[d], x = ["h", "c", "o"].find(k => k !== d && k !== r); return `<tr><td>${tok(d)} ${ARC_FOOD[d][0]}</td><td>${tok(d)}</td><td>${tok(r)}</td><td>${tok(x)}</td></tr>`; }).join("")}</tbody></table>
        <p><b>Stealthy</b> behemoths hide their tracks: Food Tokens lie <b>face down</b>, and only the Areas where a Hunter stands are turned face up. Tokens a Hunter places or lures in with a card are always face up.</p>
        <p><b>Elusive</b> behemoths' trails go cold: at the end of the round the Trail moves <b>1 toward Lost</b>.</p>
        <table class="rtable small"><thead><tr><th>Elusiveness</th><th>0</th><th>1</th><th>2</th><th>3</th></tr></thead><tbody><tr><td>Cold Trail</td><td>Never</td><td>Every third round</td><td>Every other round</td><td>Every round</td></tr></tbody></table></section>
      <section><h3>Starting the Hunt</h3>
        <ol class="rsteps"><li>${n(1)}Each Hunter rolls <b>initiative</b>. This is the order cards are played in.</li>
          <li>${n(2)}Each Hunter draws <b>1 Hunting Card</b>. A Hunter may hold cards up to <b>half their Survival modifier</b>, rounded down (at least 1).</li>
          <li>${n(3)}Roll a d6 for <b>every Area</b> and place a Food Token there:</li></ol>
        <table class="rtable small"><thead><tr><th>d6</th><th>1–2</th><th>3–4</th><th>5–6</th></tr></thead><tbody><tr><td>Token</td><td>${tok("h")}</td><td>${tok("c")}</td><td>${tok("o")}</td></tr></tbody></table>
        <p>The Trail starts at <b>0</b>.</p></section>
      <section><h3>How to Play</h3><p>Every round has the same three phases:</p>
        <ol class="rsteps"><li>${n(1)}<b>MOVEMENT PHASE.</b> Each Hunter draws a card (if their hand isn't full), then secretly chooses <b>any</b> Area to move to. All moves are revealed at once.</li>
          <li>${n(2)}<b>PLAY PHASE.</b> In initiative order, each Hunter may play <b>one</b> card from their hand, or pass and save their cards. Some cards reveal Food Tokens in a stealthy hunt.</li>
          <li>${n(3)}<b>COLLECTION PHASE.</b> Every Area with a Hunter in it is collected: its tokens are removed and the Trail moves +1, −1 or not at all for each one. An Area is collected only once, however many Hunters share it.
            <span class="rthen">Then every Area rolls a d6 and gains a new token. Uncollected tokens stay, so tracks pile up! If the behemoth is elusive, its trail goes cold at the end of the round.</span></li></ol></section>
      <section><h3>Hunting Cards</h3>
        <dl class="rcards"><div><dt>${tok("c")} Lure</dt><dd>Tokens of its food in the Areas next to yours move into your Area.</dd></div>
          <div><dt>${tok("h")} Repel</dt><dd>Tokens of its food in your Area scatter to the Areas around it.</dd></div>
          <div><dt>${tok("o")} Trap</dt><dd>Place a token of its food in any Area.</dd></div>
          <div><dt><i class="rtok k-alarm">⏰</i> Alarm</dt><dd>Destroy one token of any kind in any Area.</dd></div>
          <div><dt><i class="rtok k-transmog">💨</i> Transmog</dt><dd>For one round, a Hunter's untouched food counts as +1.</dd></div></dl></section>
      <section class="rwin"><h3>Winning the Game</h3>
        <p>When the Trail reaches the <b>tracking score</b>, the behemoth is <b>FOUND!</b> It appears in a random Area occupied by a Hunter, and combat begins. Moving to a neighbouring Area takes 1 round mounted, or 3 rounds on foot.</p>
        <p>If the Trail falls to the <b>recession score</b>, the behemoth is <b>LOST</b> and slips away into the wilds.</p></section>
      <aside class="rhint"><b>Hunter's Hint</b><p>Spread out! The Trail belongs to the whole party, so two Hunters in one Area waste a move. Save a Lure for the round the tracks pile up next to you.</p></aside>
    </div>
    <footer class="rfoot"><span>Conquest Game Co.</span><span>Rules of Play · No. 1</span></footer>
  </article></div>`;
}
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=arcrulestog]"); if (b) b.parentNode.classList.toggle("open"); });
