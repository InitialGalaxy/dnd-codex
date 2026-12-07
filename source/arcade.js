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
//      party's trail score; then every Area rolls a d6 for a new token (1-2 herbivorous, 3-4 carnivorous, 5-6 omnivorous).
//   4. Draw: everyone draws a card, holding at most their Survival modifier (at least 1).
// The behemoth's diet decides the tokens: its own kind +1, its recession kind -1 (herbivore → carnivorous, carnivore →
// omnivorous, omnivore → herbivorous), the third (untouched ground) nothing. Found at the tracking score, lost at the
// recession score (a negative number).

const ARC = { local: null, seen: {}, timer: 0, sel: null, pick: null, card: null, cardHex: null, cardKind: "", cardWho: "", gmFor: "" };
const ARC_ME_KEY = "codex.arcme";
const ARC_FOOD = { h: ["Herbivorous", "🌿", "#4f9a4a"], c: ["Carnivorous", "🥩", "#c8463c"], o: ["Omnivorous", "🍎", "#d9a52b"] };
const ARC_REC = { h: "c", c: "o", o: "h" };
const ARC_CARDS = {
  lure: ["Lure", "Every {f} token on the board moves one Area closer to yours.", true],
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
function arcHexes(R) { const out = []; for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) out.push({ q, r, t: [] }); return out; }
const arcDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
const arcNb = (g, i) => { const h = g.hexes[i]; return ARC_DIRS.map(([dq, dr]) => g.hexes.findIndex(x => x.q === h.q + dq && x.r === h.r + dr)).filter(j => j >= 0); };
const arcRoll = () => { const d = 1 + Math.floor(Math.random() * 6); return d <= 2 ? "h" : d <= 4 ? "c" : "o"; };
const arcPick = a => a[Math.floor(Math.random() * a.length)];
const arcDraw = () => { const k = arcPick(Object.keys(ARC_CARDS)); return ARC_CARDS[k][2] ? { k, f: arcPick(["h", "c", "o"]) } : { k }; };
const arcLimit = p => Math.max(1, Number(p.surv) || 0);
const arcVal = (g, tok, trans) => tok === g.beast.diet ? 1 : tok === ARC_REC[g.beast.diet] ? -1 : trans ? 1 : 0;
const arcOrder = g => g.players.map((p, i) => [p, i]).sort((a, b) => (Number(b[0].init) || 0) - (Number(a[0].init) || 0)).map(x => x[1]);
const arcCardName = c => (ARC_CARDS[c.k][2] ? ARC_FOOD[c.f][0] + " " : "") + ARC_CARDS[c.k][0];
const arcCardText = c => ARC_CARDS[c.k][1].replace("{f}", c.f ? ARC_FOOD[c.f][0].toLowerCase() : "");

// ----- running it (the GM's device) -----
function arcStart(o) {
  const g = { gid: "g" + Date.now().toString(36), kind: "bounty", round: 1, phase: "move", turn: 0, score: 0, beast: o.beast, env: o.env || "Jungle",
    hexes: arcHexes(o.size || 2), players: o.players.map(p => Object.assign({ hex: null, pick: null, hand: [arcDraw()], n: 0, done: false }, p)), log: [], trans: [], last: null };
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
  const c = p.hand[a.i]; if (!c) return; const H = g.hexes, me = p.hex;
  if (c.k === "lure") { const moves = []; H.forEach((h, i) => { if (i === me) return; h.t.forEach((tok, j) => { if (tok !== c.f) return; const nb = arcNb(g, i), d0 = arcDist(h, H[me]), best = nb.filter(k => arcDist(H[k], H[me]) < d0); moves.push([i, j, arcPick(best.length ? best : [i])]); }); });
    moves.sort((a, b) => b[1] - a[1]).forEach(([i, j]) => H[i].t.splice(j, 1)); moves.forEach(([, , k]) => H[k].t.push(c.f)); }
  else if (c.k === "repel") { const nb = arcNb(g, me), keep = []; H[me].t.forEach(tok => { if (tok === c.f && nb.length) H[arcPick(nb)].t.push(tok); else keep.push(tok); }); H[me].t = keep; }
  else if (c.k === "trap") { if (!H[a.hex]) return; H[a.hex].t.push(c.f); }
  else if (c.k === "alarm") { const h = H[a.hex]; if (!h) return; const j = h.t.indexOf(a.f); if (j < 0) return; h.t.splice(j, 1); }
  else if (c.k === "transmog") { if (!g.players.some(x => x.cid === a.who)) return; g.trans.push(a.who); }
  p.hand.splice(a.i, 1); g.last = { who: p.name, card: arcCardName(c), at: Date.now() };
  g.log.unshift(`${p.name} played ${arcCardName(c)}${c.k === "transmog" ? " on " + ((g.players.find(x => x.cid === a.who) || {}).name || "") : ""}.`);
  if (!p.hand.length) { g.turn++; arcSkipEmpty(g); }
}
function arcCollect(g) {
  const got = []; let delta = 0;
  [...new Set(g.players.map(p => p.hex))].forEach(i => { const h = g.hexes[i]; if (!h) return; const trans = g.players.some(p => p.hex === i && g.trans.includes(p.cid));
    const d = h.t.reduce((s, tok) => s + arcVal(g, tok, trans), 0); if (h.t.length) got.push({ i, d, n: h.t.length }); delta += d; h.t = []; });
  g.score += delta; g.collected = got; g.phase = "collect"; g.trans = [];
  g.log.unshift(`Collected ${got.reduce((s, x) => s + x.n, 0)} tokens: trail ${delta >= 0 ? "+" : ""}${delta} (now ${g.score > 0 ? "+" : ""}${g.score}).`);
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
  const bountyArt = `<span class="abart"><span class="abtitle">Behemoth<br>Bounty</span><span class="abfoot">🐾 🥩 🌿 🍎</span></span>`;
  return `<section class="arcade">
    <div class="arcneon">The Arcade</div>
    <p class="arcsub">Party games on the TV. Everyone plays on their phone.</p>
    <div class="arcrow">
      ${cab("bounty", "Behemoth Bounty", "Track a fleeing behemoth through the jungle", bountyArt, g ? "#arcade-bounty" : PLAYER || READONLY ? "" : "#arcade-new", !!g)}
      ${cab("soon", "Coming soon", "Another game", `<span class="asoon">?</span>`, "", false)}
      ${cab("soon", "Coming soon", "Another game", `<span class="asoon">?</span>`, "", false)}
    </div>
    ${!arcLive() && !READONLY ? `<p class="arcnote">Players join from their phones when the codex is running on this computer (the app). Here it plays on this screen only.</p>` : ""}
    ${(PLAYER || READONLY) && !g ? `<p class="arcnote">Waiting for the GM to start a game.</p>` : ""}
  </section>`;
}

// ----- setting up a hunt (GM) -----
function viewArcadeNew() {
  if (READONLY) return viewArcade();
  const chars = [...S.chars].filter(([, c]) => !c.hidden).sort((a, b) => String(a[1].name).localeCompare(b[1].name));
  const beasts = [...S.entries].filter(([, e]) => e.type === "creature").sort((a, b) => String(a[1].title).localeCompare(b[1].title));
  const surv = c => { try { return cSkill(c, "survival"); } catch (e) { return 0; } }, ini = c => { try { return parseInt(cInit(c), 10) || 0; } catch (e) { return 0; } };
  return `<section class="arcset jungle"><a class="arcback" href="#arcade">← The Arcade</a><h1 class="jtitle">Behemoth Bounty</h1><p class="jsub">Set up the hunt</p>
    <form id="arcnew" class="jpanel">
      <div class="jrow"><label><span>Behemoth</span><input id="an-beast" list="an-beasts" placeholder="Name of the behemoth" value=""><datalist id="an-beasts">${beasts.map(([, e]) => `<option value="${esc(e.title)}">`).join("")}</datalist></label>
        <label><span>Diet</span><select id="an-diet">${Object.entries(ARC_FOOD).map(([k, [n]]) => `<option value="${k}"${k === "c" ? " selected" : ""}>${n}</option>`).join("")}</select></label></div>
      <div class="jrow"><label><span>Tracking score</span><input id="an-track" type="number" min="1" value="8"></label><label><span>Recession score</span><input id="an-rec" type="number" max="-1" value="-5"></label>
        <label><span>Environment</span><input id="an-env" value="Jungle"></label><label><span>Board</span><select id="an-size"><option value="2">19 Areas</option><option value="3">37 Areas</option></select></label></div>
      <p class="jhint" id="an-diethint"></p>
      <h2>Hunters</h2><p class="jhint">Initiative is rolled for you; change it to what was rolled at the table. Hand size is the Survival modifier (at least 1).</p>
      <div class="jhunters">${chars.map(([id, c]) => `<label class="jhunter"><input type="checkbox" value="${esc(id)}"><span class="jn">${esc(c.name)}</span>
        <span class="jf"><small>Initiative</small><input type="number" class="an-init" value="${ini(c) + 1 + Math.floor(Math.random() * 20)}"></span><span class="jf"><small>Survival</small><input type="number" class="an-surv" value="${surv(c)}"></span></label>`).join("")}</div>
      <div class="jacts"><button class="jbtn" type="submit">Start the hunt</button></div></form></section>`;
}
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "an-diet") arcDietHint(); });
function arcDietHint() { const d = (document.getElementById("an-diet") || {}).value || "c", el = document.getElementById("an-diethint"); if (!el) return;
  const n = ["h", "c", "o"].find(k => k !== d && k !== ARC_REC[d]);
  el.innerHTML = `${ARC_FOOD[d][1]} ${ARC_FOOD[d][0]} tokens lead to it (+1) · ${ARC_FOOD[ARC_REC[d]][1]} ${ARC_FOOD[ARC_REC[d]][0]} drive it off (−1) · ${ARC_FOOD[n][1]} ${ARC_FOOD[n][0]} is untouched ground.`; }
document.addEventListener("submit", ev => { if (!ev.target || ev.target.id !== "arcnew") return; ev.preventDefault(); const f = ev.target;
  const players = [...f.querySelectorAll(".jhunter")].filter(l => l.querySelector("input[type=checkbox]").checked).map(l => { const cid = l.querySelector("input").value, c = S.chars.get(cid) || {};
    return { cid, name: c.name || "Hunter", img: c.token || c.image || "", init: Number(l.querySelector(".an-init").value) || 0, surv: Number(l.querySelector(".an-surv").value) || 0 }; });
  if (!players.length) { toast("Tick at least one hunter."); return; }
  const track = Math.max(1, Number(f.querySelector("#an-track").value) || 8), rec = Math.min(-1, Number(f.querySelector("#an-rec").value) || -5);
  arcStart({ beast: { name: f.querySelector("#an-beast").value.trim() || "behemoth", diet: f.querySelector("#an-diet").value, track, rec }, env: f.querySelector("#an-env").value.trim() || "Jungle", size: Number(f.querySelector("#an-size").value) || 2, players }); });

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
    const T = h.t, n = T.length; T.forEach((tok, j) => { const ang = (j / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2, rr = n > 1 ? s * (n > 6 ? .45 : .34) : 0, x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr, R = n > 6 ? s * .15 : s * .19, F = ARC_FOOD[tok];
      out += `<g filter="url(#jsh)"><circle cx="${x}" cy="${y}" r="${R}" fill="${F[2]}" stroke="#f3e6c2" stroke-width="4"/><text x="${x}" y="${y + R * .38}" text-anchor="middle" font-size="${R * 1.05}">${F[1]}</text></g>`; });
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
  if (g.phase === "move") { const w = g.players.filter(p => !Number.isInteger(p.pick)); return w.length ? `Pick your Area · waiting on ${w.map(p => esc(p.name)).join(", ")}` : "Everyone has picked"; }
  if (g.phase === "cards") { const p = g.players[arcOrder(g)[g.turn]]; return p ? `Cards · ${esc(p.name)}'s turn (initiative ${p.init})` : "Cards"; }
  if (g.phase === "collect") return "Collecting and foraging…";
  if (g.phase === "end") return g.result === "found" ? `The ${esc(g.beast.name)} has been found!` : `The ${esc(g.beast.name)} escaped`;
  return "";
}
function arcTvHtml(g) {
  const ord = arcOrder(g), cur = g.phase === "cards" ? ord[g.turn] : -1, recent = g.last && Date.now() - g.last.at < 6000 ? g.last : null;
  return `<section class="jtv jungle" id="jtv">
    <header class="jhead"><div class="jsign"><b>Behemoth Bounty</b><small>Tracking the ${esc(g.beast.name)} · ${esc(ARC_FOOD[g.beast.diet][0].toLowerCase())} · ${esc(g.env)}</small></div>
      <div class="jround">Round ${g.round}<small>Tracking +${g.beast.track} · Recession ${g.beast.rec}</small></div></header>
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
      <button class="jbtn small ghost" data-act="arcfull">⛶ Full screen</button><button class="jbtn small ghost" data-act="arcquit">End the hunt</button></div>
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
      ${sel != null ? `<p class="jpinfo">This Area holds: ${g.hexes[sel].t.length ? g.hexes[sel].t.map(t => ARC_FOOD[t][1]).join(" ") : "nothing yet"}</p>` : ""}
      <button class="jbtn big" data-act="arclock"${sel == null ? " disabled" : ""}>${locked ? "Change to this Area" : "Lock in this Area"}</button>`; }
  else if (g.phase === "cards") {
    const c = ARC.card != null ? me.hand[ARC.card] : null;
    body = `<div class="jpphase${myTurn ? " hot" : ""}">${myTurn ? "Your turn to play a card" : `Waiting for ${esc((g.players[ord[g.turn]] || {}).name || "")}`}<small>Your hand · ${me.hand.length} of ${arcLimit(me)}</small></div>
      <div class="jhand">${me.hand.map((x, i) => `<button type="button" class="jcardc ${x.k}${ARC.card === i ? " sel" : ""}" data-act="arccard" data-v="${i}"${myTurn ? "" : " disabled"}><b>${esc(arcCardName(x))}</b><span>${esc(arcCardText(x))}</span></button>`).join("") || `<p class="jpinfo">No cards.</p>`}</div>
      ${myTurn && c ? arcTargetHtml(g, me, c) : ""}
      ${myTurn ? `<button class="jbtn big ghost" data-act="arcdone">Done playing cards</button>` : ""}`; }
  else if (g.phase === "collect") body = `<div class="jpphase">Collecting and foraging…<small>Watch the TV</small></div>`;
  else if (g.phase === "end") body = `<div class="jpphase hot">${g.result === "found" ? `Found! The ${esc(g.beast.name)} is in ${esc((g.players.find(p => p.hex === g.foundAt) || {}).name || "a hunter")}'s Area.` : `The ${esc(g.beast.name)} escaped.`}</div>`;
  return `<section class="jphone jungle"><div class="jptop"><b>Behemoth Bounty</b><small>Round ${g.round} · you are ${esc(me.name)} <button class="linkbtn" data-act="arcme" data-v="">change</button></small></div>${arcTrackHtml(g, true)}${body}</section>`;
}
function arcTargetHtml(g, me, c) {
  const need = c.k === "trap" ? "hex" : c.k === "alarm" ? "hexkind" : c.k === "transmog" ? "who" : "", h = ARC.cardHex != null ? g.hexes[ARC.cardHex] : null;
  const ready = !need || (need === "hex" && h) || (need === "hexkind" && h && ARC.cardKind && h.t.includes(ARC.cardKind)) || (need === "who" && ARC.cardWho);
  return `<div class="jtarget">${need === "hex" || need === "hexkind" ? `<p class="jpinfo">${need === "hex" ? "Tap the Area to place it in" : "Tap the Area, then the token to destroy"}</p><div class="jpboard small">${arcBoardSvg(g, { tap: true, sel: ARC.cardHex })}</div>` : ""}
    ${need === "hexkind" && h ? `<div class="jkinds">${[...new Set(h.t)].map(k => `<button type="button" class="jbtn${ARC.cardKind === k ? "" : " ghost"}" data-act="arckind" data-v="${k}">${ARC_FOOD[k][1]} ${ARC_FOOD[k][0]}</button>`).join("") || `<span class="jpinfo">Nothing to destroy there.</span>`}</div>` : ""}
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
