// ---------- Materials, quality and durability ----------
// A creature's part in a pack is a ref "h:<creatureId>|<rowKey>|<stars>", where rowKey is the harvest row's part id
// (or "n=<name>" for a custom material). Quality is 1–5 stars; the creature's harvest row holds the species traits
// and the bonuses it gives when worked into an item (fx: dur, dmg, hit, el + elt, custom).
// Weapons and armour have durability from A Merchant's Guide to Deadly Monsters; item.dur = { extra, unbreak }.
// A pack slot keeps its own state: slot.dur (current, empty = full), slot.unbreak, slot.mats = [h: refs].
// A codex item's permanent materials are item.mats = [h: refs].
const QUAL = [null, { n: "Crude", m: 0.3 }, { n: "Poor", m: 0.7 }, { n: "Common", m: 1 }, { n: "Fine", m: 1.5 }, { n: "Exquisite", m: 2 }];
const qClamp = q => Math.max(1, Math.min(5, Math.round(Number(q) || 3)));
const qDur = q => (q >= 5 ? 2 : q >= 4 ? 1 : 0);
const starsHtml = q => `<span class="qstars q${q}" aria-label="${q} of 5 stars, ${QUAL[q].n}">${"★".repeat(q)}<span class="qoff">${"★".repeat(5 - q)}</span></span>`;
const amGM = () => !READONLY && !(typeof PLAYER !== "undefined" && PLAYER);
const rowKey = r => r.ref ? r.ref : "n=" + String(r.n || "").trim().toLowerCase();
function hRef(crId, key, q) { return `h:${crId}|${key}|${qClamp(q)}`; }
function hParse(ref) { const m = String(ref || "").match(/^h:([^|]*)\|([^|]*)\|(\d)$/); return m ? { crId: m[1], key: m[2], q: qClamp(m[3]) } : null; }
function parseGp(s) {
  const t = String(s || "").trim().toLowerCase(); if (!t) return 0;
  const n = parseFloat(t.replace(",", ".")); if (!isFinite(n)) return 0;
  const u = (t.match(/\b(pp|gp|ep|sp|cp)\b/) || [])[1] || "gp";
  return n * { pp: 10, gp: 1, ep: 0.5, sp: 0.1, cp: 0.01 }[u];
}
function gpText(v) {
  if (!(v > 0)) return "—";
  if (v >= 1) return `${fmt(Math.round(v * 100) / 100)} gp`;
  if (v >= 0.1) return `${fmt(Math.round(v * 100) / 10)} sp`;
  return `${fmt(Math.round(v * 100))} cp`;
}
const mdNum = v => { const n = Math.round(Number(v)); return isFinite(n) ? n : 0; };
// Everything about one creature's part: its name ("Owlbear Bones"), quality, traits, value, weight and bonuses.
function hInfo(ref, fallbackName) {
  const p = hParse(ref); if (!p) return null;
  const cr = S.entries.get(p.crId);
  const row = cr ? (cr.loot || []).find(r => rowKey(r) === p.key) : null;
  const partId = p.key.startsWith("n=") ? "" : p.key, part = partId ? S.entries.get(partId) : null;
  const partName = part ? part.title : row ? row.n : p.key.startsWith("n=") ? p.key.slice(2).replace(/^./, c => c.toUpperCase()) : "Part";
  const name = cr ? `${cr.title} ${partName}` : fallbackName || partName;
  const fx = Object.assign({}, (row && row.fx) || {});
  const traits = String((row && row.note) || "").split("\n").map(s => s.replace(/^[•\-*]\s*/, "").trim()).filter(Boolean);
  const each = (row && row.val ? parseGp(row.val) : 0) || (cr && row ? partPrice(cr, row, part).each : partBase(part, partName));
  const ph = part ? harvestOf(part) : {}, wtExpr = (row && row.wt) || ph.wt || "";
  const wt = cr && typeof evalHarvest === "function" ? evalHarvest(wtExpr, creatureSizeNum(cr)) : wtExpr;
  return { p, q: p.q, cr, crId: p.crId, row, part, partId, partName, name, fx, traits, value: each * QUAL[p.q].m, wt: String(wt || "").trim(), image: (part && part.image) || (row && row.img) || "" };
}
// The creature parts in the codex: one per harvest row, at the creature's usual quality.
function creatureParts() {
  const out = [];
  S.entries.forEach((e, id) => { if (e.type !== "creature" || e.hidden && !amGM()) return; (e.loot || []).forEach(r => { if (!String(r.n || "").trim()) return; out.push({ ref: hRef(id, rowKey(r), 3), cr: e, crId: id, row: r }); }); });
  return out.sort((a, b) => byName(a.cr.title, b.cr.title) || byName(a.row.n, b.row.n));
}
// What one material adds to an item. Quality adds durability on its own (4★ +1, 5★ +2).
function matFx(ref) {
  const h = hInfo(ref); if (!h) return null;
  const f = h.fx, el = String(f.el || "").trim();
  return { name: h.name, q: h.q, dur: mdNum(f.dur) + qDur(h.q), dmg: mdNum(f.dmg), hit: mdNum(f.hit), el, elt: String(f.elt || "").trim(), custom: String(f.custom || "").trim() };
}
function matLines(m) {
  const out = [];
  if (m.dur) out.push(`${m.dur > 0 ? "+" : "−"}${Math.abs(m.dur)} durability`);
  if (m.hit) out.push(`${m.hit > 0 ? "+" : "−"}${Math.abs(m.hit)} to hit`);
  if (m.dmg) out.push(`${m.dmg > 0 ? "+" : "−"}${Math.abs(m.dmg)} damage`);
  if (m.el) out.push(`+${m.el}${m.elt ? " " + m.elt : ""} damage`);
  if (m.custom) out.push(m.custom);
  return out;
}
function itemMats(e, slot) { return [...(((e || {}).item || {}).mats || []), ...((slot && slot.mats) || [])].map(matFx).filter(Boolean); }
function matTotals(e, slot) {
  const ms = itemMats(e, slot), t = { hit: 0, dmg: 0, dur: 0, els: [], customs: [], list: ms };
  ms.forEach(m => { t.hit += m.hit; t.dmg += m.dmg; t.dur += m.dur; if (m.el) t.els.push(m.el + (m.elt ? " " + m.elt : "")); if (m.custom) t.customs.push(m); });
  return t;
}
// ----- Durability -----
const SIMPLE_RANGED = /light crossbow|\bdart|shortbow|\bsling\b/i;
const ARM_LIGHT = /\b(light|padded|leather|studded)\b/i, ARM_HEAVY = /\b(heavy|ring mail|chain mail|splint|plate)\b/i;
// The book's durability: simple weapons 3, martial 5; light armour 2, medium 4, heavy 6. Shields count as medium.
function durBook(e) {
  const it = (e || {}).item || {}, cat = String(it.category || it.meta || ""), k = itemKind(e || {});
  const txt = [it.base, e && e.title, cat].join(" ");
  if (k === "weapon") return /simple/i.test(cat) || (/ranged/i.test(cat) && SIMPLE_RANGED.test(txt)) ? 3 : 5;
  if (k === "armour") return /shield/i.test(cat) ? 4 : ARM_HEAVY.test(txt) && !/half plate/i.test(txt) ? 6 : ARM_LIGHT.test(txt) && !/\bhide\b/i.test(txt) ? 2 : 4;
  return 0;
}
function durOf(e, slot) {
  const d = ((e || {}).item || {}).dur || {}, base = durBook(e), extra = mdNum(d.extra);
  if (!base && !extra) return null;
  const unbreak = !!(d.unbreak || (slot && slot.unbreak));
  const mats = matTotals(e, slot).dur, max = Math.max(1, base + extra + mats);
  const cur = slot && slot.dur != null && slot.dur !== "" ? Math.max(-1, Math.min(max, Number(slot.dur))) : max;
  return { base, extra, mats, max, gold: Math.max(0, max - base), cur: unbreak ? max : cur, unbreak, broken: !unbreak && cur < 0 };
}
function durBarHtml(d, small) {
  if (!d) return "";
  if (d.unbreak) return `<div class="dbar${small ? " sm" : ""} unb" aria-label="Unbreakable"><i></i></div>`;
  const n = Math.min(d.max, small ? 12 : 30), worn = d.cur * 2 <= d.max;
  return `<div class="dbar${small ? " sm" : ""}${d.broken ? " broke" : worn ? " worn" : ""}" aria-label="Durability ${Math.max(0, d.cur)} of ${d.max}">${Array.from({ length: n }, (_, i) => `<i class="${i < d.cur ? "on" : ""}${i >= d.max - d.gold ? " gold" : ""}"></i>`).join("")}</div>`;
}
function durBlockHtml(d, ctl) {
  if (!d) return "";
  const lab = d.unbreak ? "Unbreakable" : d.broken ? "Broken" : `${d.cur} / ${d.max}`;
  const why = d.unbreak ? "" : [d.base ? `Base ${d.base}` : "", d.extra ? `+${d.extra} crafted` : "", d.mats ? `+${d.mats} materials` : ""].filter(Boolean).join(" · ");
  return `<div class="durblk"><div class="durhead"><span>Durability</span><strong class="${d.unbreak ? "unb" : d.broken ? "broke" : d.cur * 2 <= d.max ? "worn" : ""}">${lab}</strong></div>
    ${durBarHtml(d)}${d.broken ? `<p class="durnote broke">Broken. It can't be used until it's repaired.</p>` : why && d.gold ? `<p class="durnote">${esc(why)}${d.gold ? ` <span class="goldtxt">(gold-edged)</span>` : ""}</p>` : ""}${ctl || ""}</div>`;
}
// The materials section on an item card: a dropdown on PC, tappable chips on phones.
function matSectionHtml(e, slot, gm) {
  const t = matTotals(e, slot); if (!t.list.length) return "";
  const rows = t.list.map(m => ({ m, txt: matLines(m).join(" · ") || "No bonus" }));
  return `<div class="matsec">
    <details class="idrop matpc" open><summary>Unusual materials used in craft</summary>
      ${rows.map(({ m, txt }) => `<div class="matrow"><span>${esc(m.name)} ${starsHtml(m.q)}</span><span class="matmod">${esc(txt)}</span></div>`).join("")}</details>
    <div class="matph"><div class="mathd">Unusual materials used in craft</div>
      <div class="matchips">${rows.map(({ m, txt }, i) => `<button type="button" class="matchip${i ? "" : " on"}" data-mtxt="${esc(m.name + ": " + txt)}">${esc(m.name)}</button>`).join("")}</div>
      <div class="matout">${esc(rows[0].m.name + ": " + rows[0].txt)}</div></div>
  </div>`;
}
function matStatHtml(e, slot) {
  const t = matTotals(e, slot), bits = [];
  if (t.hit) bits.push(`${t.hit > 0 ? "+" : "−"}${Math.abs(t.hit)} to hit`);
  if (t.dmg) bits.push(`${t.dmg > 0 ? "+" : "−"}${Math.abs(t.dmg)} damage`);
  t.els.forEach(x => bits.push("+" + x));
  return bits.length ? `<p class="matstat"><span>With materials</span> ${diceify(esc(bits.join(" · ")))}</p>` : "";
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest(".matchip"); if (!b) return;
  const box = b.closest(".matph"); box.querySelectorAll(".matchip").forEach(x => x.classList.toggle("on", x === b));
  box.querySelector(".matout").textContent = b.dataset.mtxt;
});
// ----- The part card (PC: big parchment card; phone: compact row) -----
function partCardHtml(ref, slot) {
  const qty = Number(slot && slot.qty) || 1;
  let h = hInfo(ref, slot && slot.name);
  if (!h) { // A plain codex part (no creature yet): show it at Common.
    const r = invResolve(ref, slot && slot.name), e = r.e || {}, hv = isHarvest(e) ? harvestOf(e) : {};
    const each = parseGp(((e.item || {}).stats || {}).cost);
    h = { name: r.name, partName: (e.item || {}).category || "Harvested part", q: 0, traits: [], value: each, wt: hv.wt || "", image: e.image || "", cr: null };
  }
  const wtN = parseFloat(h.wt), unit = (String(h.wt).match(/[a-z]+/i) || ["lb"])[0];
  const wtEach = h.wt ? esc(h.wt) : "—", wtTot = isFinite(wtN) && qty > 1 ? `${fmt(Math.round(wtN * qty * 100) / 100)} ${unit} total` : "";
  const valTot = h.value > 0 && qty > 1 ? `${gpText(h.value * qty)} total` : "";
  const stars = h.q ? starsHtml(h.q) : "", qn = h.q ? QUAL[h.q].n : "";
  const traits = h.traits.length ? `<div class="pctraits"><div class="pctk">${esc(h.cr ? h.cr.title : "")} traits</div>${h.traits.map(t => `<p>• ${esc(t)}</p>`).join("")}</div>` : "";
  const fxl = h.fx ? matLines(matFx(ref)) : [];
  const craft = fxl.length ? `<p class="pccraft">In crafting: ${esc(fxl.join(" · "))}${h.q && qDur(h.q) ? ` <small>(includes +${qDur(h.q)} durability for ${QUAL[h.q].n.toLowerCase()} quality)</small>` : ""}</p>` : "";
  const sub = `Harvested part · ${esc(h.partName)}`;
  return `<div class="partcard">
    <div class="pcA">
      <h3>${esc(h.name)}</h3><p class="pcsub">${sub}</p>
      ${stars ? `<div class="pcstars">${stars}</div><div class="pcq">${qn}</div>` : ""}
      <div class="pcgrid"><div><span>Amount</span><strong>×${qty}</strong></div><div><span>Weight</span><strong>${wtEach}</strong>${wtTot ? `<small>${wtTot}</small>` : ""}</div><div><span>Value</span><strong>${gpText(h.value)}</strong>${valTot ? `<small>${valTot}</small>` : ""}</div></div>
      ${traits}${craft}
    </div>
    <div class="pcB">
      <div class="pcico">${h.image && /^(https?:\/\/|\/_blob\/|images\/|data:image\/)/i.test(h.image) ? `<img src="${esc(h.image)}" alt="">` : "✦"}</div>
      <div class="pcbody"><div class="pcbt"><h3>${esc(h.name)}</h3><span>×${qty}</span></div>
        ${stars ? `<div>${stars} <small>${qn}</small></div>` : ""}
        <p class="pcline">${wtEach} each · ${gpText(h.value)} each${h.value > 0 && qty > 1 ? ` · <b>${gpText(h.value * qty)}</b> total` : ""}</p>
        ${h.traits.length ? `<div class="pctraits">${h.traits.map(t => `<p>${esc(t)}</p>`).join("")}</div>` : ""}${craft}</div>
    </div></div>`;
}
// Quality picker (GM): five stars; tap one to set it.
function qPickHtml(q, act) { return `<span class="qpick" role="group" aria-label="Quality">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${n <= q ? "on" : ""}" data-act="${act}" data-v="${n}" title="${QUAL[n].n}" aria-label="${n} stars, ${QUAL[n].n}">★</button>`).join("")}<small>${q ? QUAL[q].n : ""}</small></span>`; }
// ----- Picking materials (GM) -----
const MATS = { q: "", pick: {}, use: false };
function matPickRows(c) {
  const q = MATS.q.trim().toLowerCase();
  const inPack = c ? Object.entries(invOf(c).slots).filter(([, s]) => s && hParse(s.ref)).map(([k, s]) => ({ ref: s.ref, k, qty: Number(s.qty) || 1 })) : [];
  const all = creatureParts();
  const row = (ref, extra, packK) => { const m = matFx(ref), h = hInfo(ref); if (!m || (q && !h.name.toLowerCase().includes(q))) return "";
    const on = MATS.pick[ref + (packK != null ? "@" + packK : "")];
    return `<label class="mprow${on ? " on" : ""}"><input type="checkbox" data-mpick="${esc(ref)}"${packK != null ? ` data-mk="${esc(packK)}"` : ""}${on ? " checked" : ""}><span class="mpn">${esc(h.name)} ${starsHtml(h.q)}${extra || ""}</span><span class="mpfx">${esc(matLines(m).join(" · ") || "No bonus yet")}</span></label>`; };
  const pack = inPack.map(x => row(x.ref, ` <small class="muted">×${x.qty} in pack</small>`, x.k)).join("");
  return `${pack ? `<h3 class="fgh">In ${esc(c.name)}'s pack</h3>${pack}` : ""}<h3 class="fgh">All creature parts <small class="muted">added at Common quality</small></h3>${all.map(x => row(x.ref)).join("") || `<p class="muted small">No creatures have harvest rows yet.</p>`}`;
}
function openMatPicker(c, k) {
  MATS.q = ""; MATS.pick = {}; MATS.use = false;
  const s = invOf(c).slots[k], r = invResolve(s.ref, s.name), cur = s.mats || [];
  openModal(`<h2>Materials for this ${esc(r.name)}</h2><p class="muted small">Only changes this one item in ${esc(c.name)}'s inventory, not the codex entry.</p>
    ${cur.length ? `<h3 class="fgh">Already worked in</h3>${cur.map((m, i) => { const h = hInfo(m); return `<div class="mprow on"><span class="mpn">${esc(h ? h.name : m)} ${h ? starsHtml(h.q) : ""}</span><span class="mpfx">${esc(h ? matLines(matFx(m)).join(" · ") : "")}</span><button type="button" class="iconbtn tiny" data-act="invmatrm" data-v="${i}" aria-label="Remove">✕</button></div>`; }).join("")}` : ""}
    <label class="search"><span class="sr">Search parts</span><input id="matq" type="search" placeholder="Search parts" autocomplete="off"></label>
    <div id="matlist" class="matlist">${matPickRows(c)}</div>
    <label class="check"><input id="matuse" type="checkbox"> Use up one of each from the pack</label>
    <div class="acts"><button class="btn" data-act="invmatapply" data-v="${esc(k)}">Apply</button><button class="btn ghost" data-act="closemodal">Cancel</button></div>`);
}
document.addEventListener("input", ev => {
  if (ev.target.id !== "matq") return; MATS.q = ev.target.value;
  const sh = document.querySelector(".sheet"), c = sh && S.chars.get(sh.dataset.id), l = $("#matlist"); if (c && l) l.innerHTML = matPickRows(c);
});
document.addEventListener("change", ev => {
  const t = ev.target; if (!t.dataset || t.dataset.mpick == null) return;
  const key = t.dataset.mpick + (t.dataset.mk != null ? "@" + t.dataset.mk : "");
  if (t.checked) MATS.pick[key] = true; else delete MATS.pick[key];
  t.closest(".mprow").classList.toggle("on", t.checked);
});
// ----- Harvest row editor bits (on creatures): quality, value, traits, crafting bonuses -----
const EL_TYPES = ["acid", "cold", "fire", "force", "lightning", "necrotic", "poison", "psychic", "radiant", "thunder"];
function lootMatHtml(i) {
  const f = i.fx || {};
  const n = (cls, v, ph, lab) => `<label><span>${lab}</span><input type="text" inputmode="numeric" class="${cls}" value="${esc(v == null ? "" : v)}" placeholder="${ph}"></label>`;
  const brief = [i.val || "", i.note ? "traits" : "", ...matLines({ dur: mdNum(f.dur), hit: mdNum(f.hit), dmg: mdNum(f.dmg), el: f.el || "", elt: f.elt || "", custom: f.custom ? "ability" : "" })].filter(Boolean).join(" · ");
  return `<details class="ltmat"><summary>Value, traits and crafting bonuses${brief ? ` <small class="ltbrief">${esc(brief)}</small>` : ""}</summary>
    <div class="ltmgrid">
      <label><span>Value each <small class="muted">blank = worked out</small></span><input type="text" class="lt-val" value="${esc(i.val || "")}" placeholder="${esc(LOOT_CR ? gpText(partPrice(LOOT_CR, i, i.ref && S.entries.get(i.ref)).each) + " (worked out)" : "8 gp")}"></label>
      <label class="wide"><span>Species traits <small class="muted">one per line</small></span><textarea class="lt-note" rows="2" placeholder="Dense and heavy; prized for hafts">${esc(i.note || "")}</textarea></label>
      ${n("lt-fdur", f.dur, "+0", "Durability")}${n("lt-fhit", f.hit, "+0", "To hit")}${n("lt-fdmg", f.dmg, "+0", "Damage")}
      <label><span>Elemental</span><span class="ltel"><input type="text" class="lt-fel" value="${esc(f.el || "")}" placeholder="1d4"><select class="lt-felt"><option value=""></option>${EL_TYPES.map(t => `<option${f.elt === t ? " selected" : ""}>${t}</option>`).join("")}</select></span></label>
      <label class="wide"><span>Custom ability <small class="muted">keep it short</small></span><input type="text" class="lt-fcus" value="${esc(f.custom || "")}" placeholder="Once per day, a hit sheds dim light on the target"></label>
    </div><p class="muted small">Quality adds durability by itself: 4★ +1, 5★ +2.</p></details>`;
}
function readLootMat(r) {
  const g = c => { const x = r.querySelector("." + c); return x ? x.value.trim() : ""; };
  const out = {}, fx = {};
  if (!r.querySelector(".lt-val")) return out;
  if (g("lt-val")) out.val = g("lt-val");
  if (g("lt-note")) out.note = r.querySelector(".lt-note").value.trim();
  [["dur", "lt-fdur"], ["hit", "lt-fhit"], ["dmg", "lt-fdmg"]].forEach(([k, c]) => { const v = mdNum(g(c)); if (v) fx[k] = v; });
  if (g("lt-fel")) { fx.el = g("lt-fel"); if (g("lt-felt")) fx.elt = g("lt-felt"); }
  if (g("lt-fcus")) fx.custom = g("lt-fcus");
  if (Object.keys(fx).length) out.fx = fx;
  return out;
}
// ----- Item editor: durability and permanent materials -----
let ITMATS = [];
function itemDurFieldsHtml(e, category) {
  const it = (e || {}).item || {}, d = it.dur || {}, k = kindOfCategory(category);
  ITMATS = [...(it.mats || [])];
  const base = durBook({ title: (e || {}).title, item: Object.assign({}, it, { category }) });
  return `<div class="field" id="it-durwrap"${k === "weapon" || k === "armour" ? "" : " hidden"}><span class="flabel">Durability and materials</span>
    <div class="frow tight">
      <label><span>Book durability</span><input type="text" id="it-durbase" value="${base || "—"}" disabled style="width:90px"></label>
      <label><span>Extra durability</span><input type="text" inputmode="numeric" id="it-durx" value="${esc(d.extra || 0)}" style="width:90px"></label>
      <label class="check"><input type="checkbox" id="it-unb"${d.unbreak ? " checked" : ""}> Unbreakable</label></div>
    <div id="it-mats" class="itmats">${itMatsHtml()}</div>
    <div class="frow tight"><label class="grow"><span class="sr">Material</span><select id="it-matsel"><option value="">+ Add a material…</option>${creatureParts().map(x => `<option value="${esc(rowKey(x.row))}" data-cr="${esc(x.crId)}">${esc(hInfo(x.ref).name)}</option>`).join("")}</select></label>
      <label><span class="sr">Quality</span><select id="it-matq">${[1, 2, 3, 4, 5].map(q => `<option value="${q}"${q === 3 ? " selected" : ""}>${"★".repeat(q)} ${QUAL[q].n}</option>`).join("")}</select></label>
      <button type="button" class="btn ghost small" data-act="itmatadd">Add</button></div>
    <p class="muted small">Materials listed here are part of every copy of this item.</p></div>`;
}
function itMatsHtml() { return ITMATS.map((m, i) => { const h = hInfo(m); return `<span class="itmat">${esc(h ? h.name : m)} ${h ? starsHtml(h.q) : ""}<small>${esc(h ? matLines(matFx(m)).join(" · ") : "")}</small><button type="button" class="iconbtn tiny" data-act="itmatrm" data-v="${i}" aria-label="Remove">✕</button></span>`; }).join(""); }
function readItemDur() {
  const x = $("#it-durx"), u = $("#it-unb"); if (!x) return null;
  const d = {}; const n = mdNum(x.value); if (n > 0) d.extra = n; if (u.checked) d.unbreak = true;
  return Object.keys(d).length ? d : null;
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="itmatadd"],[data-act="itmatrm"]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  if (b.dataset.act === "itmatrm") ITMATS.splice(Number(b.dataset.v), 1);
  else { const s = $("#it-matsel"), o = s.selectedOptions[0]; if (!s.value) return; ITMATS.push(hRef(o.dataset.cr, s.value, $("#it-matq").value)); s.value = ""; }
  $("#it-mats").innerHTML = itMatsHtml();
}, true);

// ----- What a part sells for -----
// Base: what the same part of a deer fetches at market (a good pair of antlers 3 sp, a whole deer about 1 gp),
// per unit as the harvest tables count them (meat in 10 lb cuts, hides and scales in pieces, bones in bundles).
// A part's own Cost (Items → Harvested parts) replaces the default. Monster cores and the magic organs are special:
// they have no default; give them a cost by hand.
const PART_BASE = { "raw meat": 0.1, "meat": 0.1, "pelt": 0.05, "hide": 0.05, "scales": 0.05, "bones": 0.05, "antlers": 0.15, "horn": 0.15, "horns": 0.15,
  "tusks": 0.5, "tusk": 0.5, "claw": 0.05, "claws": 0.05, "talon": 0.05, "talons": 0.05, "fangs": 0.03, "teeth": 0.03, "skull": 0.05, "brain": 0.02,
  "eyes": 0.01, "heart": 0.03, "liver": 0.02, "feathers": 0.03, "spines": 0.03, "stingers": 0.04, "sinew": 0.02, "hooves": 0.01 };
function partBase(part, name) {
  const own = parseGp(((part || {}).item || {}).stats && part.item.stats.cost); if (own) return own;
  return PART_BASE[String((part && part.title) || name || "").trim().toLowerCase()] || 0;
}
// Danger: the value doubles every 2½ CR (CR 0 ×1, CR 5 ×4, CR 10 ×16, CR 20 ×256).
const crMult = cr => { const n = typeof crNum === "function" ? crNum(cr) : parseFloat(cr); return n > 0 ? Math.pow(2, n / 2.5) : 1; };
// How hard the creature is to find.
const CR_RARITY = [["common", "Common", 1], ["uncommon", "Uncommon", 1.25], ["rare", "Rare", 1.5], ["veryrare", "Very rare", 1.75], ["legendary", "Legendary", 2]];
const rarityMult = r => (CR_RARITY.find(x => x[0] === r) || CR_RARITY[0])[2];
// Crafting bonuses add a flat amount: +1 durability 2 sp; to hit or damage +1 1 gp, +2 4 gp, +3 15 gp;
// elemental damage per die d4 5 sp, d6 1 gp, d8 2 gp, d10 3 gp, d12 4 gp; a custom ability 2 gp.
function traitPremium(fx) {
  fx = fx || {}; let t = 0;
  const step = v => { v = Math.abs(mdNum(v)); return v >= 3 ? 15 * Math.pow(4, v - 3) : [0, 1, 4][v]; };
  t += Math.max(0, mdNum(fx.dur)) * 0.2 + step(fx.hit) + step(fx.dmg);
  const m = String(fx.el || "").match(/(\d*)\s*d\s*(\d+)/i); if (m) t += (Number(m[1]) || 1) * ({ 4: 0.5, 6: 1, 8: 2, 10: 3, 12: 4 }[m[2]] || 1);
  if (String(fx.custom || "").trim()) t += 2;
  return t;
}
// Value of one part at Common quality (quality multiplies on top: Crude ×0.3, Poor ×0.7, Fine ×1.5, Exquisite ×2).
function partPrice(cr, row, part) {
  const base = partBase(part, row && row.n), c = crMult(((cr || {}).statblock || {}).cr), r = rarityMult((cr || {}).lootRarity), t = traitPremium(row && row.fx);
  return { base, cr: c, rarity: r, trait: t, each: Math.round((base * c * r + t) * 100) / 100 };
}

// The creature being edited, so each harvest row can show the price it works out to.
let LOOT_CR = null;
