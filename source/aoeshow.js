// ===== Showing a creature's attack areas on the tabletop =====
// A creature's actions can carry an area diagram ({{aoe:…}} under the action in its stat block). On the tabletop the
// token's panel lists them under "Attack areas": press one and its coloured squares are laid on the map around the
// token (the same squares, colours, end position and target as the diagram), then turn it a quarter at a time to face
// whichever way it's swinging. No more counting squares. The GM's choice is saved on the token (t.aoe = { a, k, r })
// so everyone sees it; a player can also look at one on their own screen without changing anyone else's.
// The diagrams are drawn facing the top of the page; turning goes clockwise.

const VAOE_LOCAL = new Map(); // token id -> { a, k, r } (a player's own look)
// The actions with areas: [{ a: name, k: which one (an action can have more than one), d: diagram }].
function vAoeActs(t) {
  const e = t && t.ref && /^e:/.test(t.ref) && S.entries.get(t.ref.slice(2)), f = t && t.form && S.entries.get(t.form);
  const sb = (f && f.statblock) || (e && e.statblock); if (!sb || !sb.features) return [];
  const txt = String(sb.features), out = [], re = /\*\*\*([^*]+?)\*\*\*/g, hits = []; let m;
  while ((m = re.exec(txt))) hits.push({ at: m.index, end: re.lastIndex, raw: m[1] });
  hits.forEach((h, i) => { const name = h.raw.replace(/\s*\([^)]*\)/g, "").replace(/[.:]\s*$/, "").trim(), chunk = txt.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : txt.length);
    const ar = /\{\{aoe:([^}\s]+)\}\}/g; let a, k = 0; while ((a = ar.exec(chunk))) { const d = aoeDecode(a[1]); if (d && d.cells && Object.keys(d.cells).length) out.push({ a: name, k: k++, d }); } });
  return out;
}
const vAoeState = (id, t) => (!vCanEdit() && VAOE_LOCAL.has(id) ? VAOE_LOCAL.get(id) : t && t.aoe) || null;

// The squares on the map: each diagram square turned about the creature, then placed around the token.
function vAoeCells(t, d, r) {
  const s = vTokSz(t), cs = Number(d.cs) || 1, C = { x: (Number(t.x) || 0) + s / 2, y: (Number(t.y) || 0) + s / 2 }, ox = (Number(d.cx) || 0) + cs / 2, oy = (Number(d.cy) || 0) + cs / 2;
  const turn = (u, v) => { for (let i = 0; i < ((r % 4) + 4) % 4; i++) { const w = u; u = -v; v = w; } return [u, v]; };
  const place = (x, y, n) => { const [u, v] = turn(x + n / 2 - ox, y + n / 2 - oy); return { x: Math.round(C.x + u - n / 2), y: Math.round(C.y + v - n / 2), n }; };
  return {
    cells: Object.entries(d.cells || {}).map(([k, col]) => { const [x, y] = k.split(",").map(Number); return Object.assign(place(x, y, 1), { col }); }),
    mv: (d.mv || []).map(([x, y]) => place(x, y, cs)),
    en: (d.en || []).map(([x, y, n]) => place(x, y, n || 1))
  };
}
// Drawn in the map, under the tokens (so they stand on the squares): see-through colour, hatching and an outline per square.
function vAoeShowHtml(visToks) {
  const C = VCELL, out = [];
  visToks.forEach(([id, t]) => { const st = vAoeState(id, t); if (!st) return; const A = vAoeActs(t).find(x => x.a === st.a && x.k === (st.k || 0)); if (!A) return;
    const P = vAoeCells(t, A.d, st.r || 0), all = P.cells.concat(P.mv, P.en); if (!all.length) return;
    const x0 = Math.min(...all.map(c => c.x)), y0 = Math.min(...all.map(c => c.y)), x1 = Math.max(...all.map(c => c.x + c.n)), y1 = Math.max(...all.map(c => c.y + c.n));
    const cols = [...new Set(P.cells.map(c => c.col))], pid = "vah" + id.replace(/[^a-z0-9]/gi, "");
    const defs = cols.map((c, i) => `<pattern id="${pid}${i}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="9" fill="${esc(c)}" fill-opacity=".55"/></pattern>`).join("");
    const sq = P.cells.map(c => { const i = cols.indexOf(c.col), X = (c.x - x0) * C, Y = (c.y - y0) * C;
      return `<rect x="${X + 1}" y="${Y + 1}" width="${C - 2}" height="${C - 2}" fill="${esc(c.col)}" fill-opacity=".28"/><rect x="${X + 1}" y="${Y + 1}" width="${C - 2}" height="${C - 2}" fill="url(#${pid}${i})" stroke="${esc(c.col)}" stroke-width="3" rx="3"/>`; }).join("");
    const mv = P.mv.map(c => `<rect x="${(c.x - x0) * C + 4}" y="${(c.y - y0) * C + 4}" width="${c.n * C - 8}" height="${c.n * C - 8}" rx="${c.n * C / 2}" fill="rgba(0,0,0,.35)" stroke="#111" stroke-width="3" stroke-dasharray="10 7"/>`).join("");
    const en = P.en.map(c => { const X = (c.x - x0 + c.n / 2) * C, Y = (c.y - y0 + c.n / 2) * C, q = c.n * C * .28; return `<circle cx="${X}" cy="${Y}" r="${q * 1.5}" fill="rgba(255,255,255,.5)" stroke="#111" stroke-width="2"/><path d="M${X - q} ${Y - q}L${X + q} ${Y + q}M${X + q} ${Y - q}L${X - q} ${Y + q}" stroke="#b3261e" stroke-width="5" stroke-linecap="round"/>`; }).join("");
    out.push(`<svg class="vaoeshow" style="left:${x0 * C}px;top:${y0 * C}px" width="${(x1 - x0) * C}" height="${(y1 - y0) * C}" aria-hidden="true"><defs>${defs}</defs>${sq}${mv}${en}</svg>`); });
  return out.join("");
}

// ----- the token's panel -----
function vAoeTokHtml(id, t) {
  const acts = vAoeActs(t); if (!acts.length) return ""; const st = vAoeState(id, t), gm = vCanEdit(), many = n => acts.filter(x => x.a === n).length > 1;
  return `<div class="vaoetok"><span class="vlab">Attack areas</span><div class="vaoebtns">${acts.map(x => { const on = st && st.a === x.a && (st.k || 0) === x.k;
      return `<button class="btn small ${on ? "" : "ghost"}" data-act="vaoeshow" data-id="${esc(id)}" data-a="${esc(x.a)}" data-k="${x.k}" aria-pressed="${!!on}">◰ ${esc(x.a)}${many(x.a) ? ` ${x.k + 1}` : ""}</button>`; }).join("")}</div>
    ${st && acts.some(x => x.a === st.a) ? `<div class="vaoeturn"><button class="iconbtn" data-act="vaoerot" data-id="${esc(id)}" data-v="-1" title="Turn left (anticlockwise)" aria-label="Turn left">⟲</button><button class="iconbtn" data-act="vaoerot" data-id="${esc(id)}" data-v="1" title="Turn right (clockwise)" aria-label="Turn right">⟳</button>
      <span class="muted small">${["Facing up", "Facing right", "Facing down", "Facing left"][((st.r || 0) % 4 + 4) % 4]}</span><button class="btn small ghost" data-act="vaoehide" data-id="${esc(id)}">Hide</button></div>
      <p class="muted small">${gm ? "Everyone sees it." : "Only you see this."}</p>` : ""}</div>`;
}
function vAoeSet(id, st) { const t = S.vttTokens.get(id); if (!t) return;
  if (vCanEdit()) { S.vttTokens.set(id, Object.assign({}, t, { aoe: st })); vPatch("vtttokens/" + id, { aoe: st }); }
  else if (st) VAOE_LOCAL.set(id, st); else VAOE_LOCAL.delete(id);
  vRefresh(); }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=vaoeshow],[data-act=vaoerot],[data-act=vaoehide]"); if (!b) return;
  const id = b.dataset.id, t = S.vttTokens.get(id); if (!t) return; const st = vAoeState(id, t), a = b.dataset.act;
  if (a === "vaoeshow") { const k = Number(b.dataset.k) || 0; if (st && st.a === b.dataset.a && (st.k || 0) === k) vAoeSet(id, null); else vAoeSet(id, { a: b.dataset.a, k, r: st ? st.r || 0 : 0 }); }
  else if (a === "vaoerot" && st) vAoeSet(id, Object.assign({}, st, { r: (((st.r || 0) + Number(b.dataset.v)) % 4 + 4) % 4 }));
  else if (a === "vaoehide") vAoeSet(id, null); });

// ----- Recharge actions on a creature's token -----
// Each action whose name says Recharge (Fire Breath (Recharge 5–6)) is listed with whether it's ready. Use marks it
// spent (the stat block below shows it locked too); Roll throws the d6 and brings it back on the number or higher;
// "Roll all" does every spent one at once, for the start of the creature's turn. Kept on the token (t.rch).
function vRchActs(t) {
  const e = t && t.ref && /^e:/.test(t.ref) && S.entries.get(t.ref.slice(2)), f = t && t.form && S.entries.get(t.form), sb = (f && f.statblock) || (e && e.statblock); if (!sb || !sb.features) return [];
  const out = [], re = /\*\*\*([^*]+?)\*\*\*/g; let m;
  while ((m = re.exec(String(sb.features)))) { const raw = m[1]; if (!/recharge/i.test(raw)) continue; const key = rchKey(raw); if (out.some(o => o.key === key)) continue;
    const n = raw.match(/recharge\s*(\d)/i), how = (raw.match(/\(([^)]*recharge[^)]*)\)/i) || [])[1] || "Recharge";
    out.push({ key, name: raw.replace(/\s*\([^)]*\)/g, "").replace(/[.:]\s*$/, "").trim(), min: n ? Number(n[1]) : 0, how: how.trim() }); }
  return out;
}
function vRchTokHtml(id, t) {
  const acts = vRchActs(t); if (!acts.length) return ""; const used = new Set(t.rch || []), can = vCanEdit() || (typeof vPlayerTok === "function" && vPlayerTok(t)), spent = acts.filter(a => used.has(a.key) && a.min);
  return `<div class="vrchtok"><span class="vlab">Recharge</span>${acts.map(a => { const off = used.has(a.key);
      return `<div class="vrchrow${off ? " used" : ""}"><span><b>${esc(a.name)}</b><small class="muted">${esc(a.how)}</small></span><em>${off ? "Used" : "Ready"}</em>
        ${can ? (off ? `${a.min ? `<button class="btn small" data-act="vrchroll" data-id="${esc(id)}" data-k="${esc(a.key)}" title="Roll a d6: ${a.min}+ brings it back">🎲 Roll</button>` : ""}<button class="btn small ghost" data-act="vrchset" data-id="${esc(id)}" data-k="${esc(a.key)}" title="It's back">Ready</button>` : `<button class="btn small ghost" data-act="vrchset" data-id="${esc(id)}" data-k="${esc(a.key)}" title="Mark it used until it recharges">Use</button>`) : ""}</div>`; }).join("")}
    ${can && spent.length > 1 ? `<button class="btn small" data-act="vrchall" data-id="${esc(id)}">🎲 Roll all spent (${spent.length})</button>` : ""}</div>`;
}
function vRchSave(id, list) { const t = S.vttTokens.get(id); if (!t) return; S.vttTokens.set(id, Object.assign({}, t, { rch: list })); vPatch("vtttokens/" + id, { rch: list }); vRefresh(); }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=vrchset],[data-act=vrchroll],[data-act=vrchall]"); if (!b) return;
  const id = b.dataset.id, t = S.vttTokens.get(id); if (!t) return; const acts = vRchActs(t), used = new Set(t.rch || []), a = b.dataset.act;
  if (a === "vrchset") { used.has(b.dataset.k) ? used.delete(b.dataset.k) : used.add(b.dataset.k); vRchSave(id, [...used]); return; }
  const roll = list => list.map(x => { const r = 1 + Math.floor(Math.random() * 6), back = r >= x.min; if (back) used.delete(x.key); return `${x.name}: ${r}${back ? " — recharged" : ""}`; });
  const res = a === "vrchroll" ? roll(acts.filter(x => x.key === b.dataset.k && x.min)) : roll(acts.filter(x => used.has(x.key) && x.min));
  vRchSave(id, [...used]); if (res.length) toast(`🎲 ${t.name || "Recharge"} · ${res.join(" · ")}`); });
