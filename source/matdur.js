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
// A part that holds a resource (a monster core's spell points) gets its own tag ("|#a1b2c3") so each one keeps its own charge.
function hRef(crId, key, q, tag) { return `h:${crId}|${key}|${qClamp(q)}${tag ? "|" + tag : ""}`; }
function hParse(ref) { const m = String(ref || "").match(/^h:([^|]*)\|([^|]*)\|(\d)(?:\|(#\w+))?$/); return m ? { crId: m[1], key: m[2], q: qClamp(m[3]), tag: m[4] || "" } : null; }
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
  // A creature's row can rename the part ("Tooth Whrool" for its Fang): show that name, keep the part for prices.
  const shown = row && String(row.n || "").trim() ? String(row.n).trim() : partName;
  const name = cr ? `${cr.title} ${shown}` : fallbackName || shown;
  const fx = Object.assign({}, (row && row.fx) || {});
  const traits = String((row && row.note) || "").split("\n").map(s => s.replace(/^[•\-*]\s*/, "").trim()).filter(Boolean);
  const each = (row && row.val ? parseGp(row.val) : 0) || partPrice(cr, row, part || { title: partName }).each;
  const ph = part ? harvestOf(part) : {}, wtExpr = (row && row.wt) || ph.wt || "";
  const wt = cr && typeof evalHarvest === "function" ? evalHarvest(wtExpr, creatureSizeNum(cr)) : wtExpr;
  return { p, q: p.q, cr, crId: p.crId, row, part, partId, partName, name, fx, traits, value: each * qualMult(p.q, partName), wt: String(wt || "").trim(), image: (part && part.image) || (row && row.img) || "" };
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
      ${traits}${craft}${hResCardHtml(ref, slot)}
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
// Prices go by weight: the base value is per pound, times what one part weighs on this creature.
// "2.5 lb", "1 kg", "8 oz", or a bare number (pounds).
function lbOf(t) {
  const s = String(t == null ? "" : t), n = parseFloat(s.replace(",", ".")); if (!isFinite(n) || n <= 0) return 0;
  return /\bkg\b/i.test(s) ? n * 2.2046 : /\boz\b/i.test(s) ? n / 16 : n;
}
const MED_SIZE = () => typeof sizeVal === "function" ? Number(sizeVal("Medium")) || 1 : 1;
// What one of this part weighs on a creature (its harvest row's weight, else the part's own), or on a Medium one.
function partLb(cr, row, part) {
  const expr = (row && row.wt) || (part && part.item ? harvestOf(part).wt : "") || "";
  const size = cr && typeof creatureSizeNum === "function" ? creatureSizeNum(cr) : MED_SIZE();
  return lbOf(typeof evalHarvest === "function" ? evalHarvest(expr, size) : expr);
}
// The default per pound, when the ledger has none: the part's own Cost (or the old per-piece default), spread over
// what it weighs on a Medium creature.
function partBaseDefault(part, name) {
  const key = String((part && part.title) || name || "").trim().toLowerCase();
  const piece = parseGp(((part || {}).item || {}).stats && part.item.stats.cost) || PART_BASE[key] || 0; if (!piece) return 0;
  const lb = partLb(null, null, part); return lb > 0 ? Math.round(piece / lb * 10000) / 10000 : piece;
}
function partBase(part, name) {
  const key = String((part && part.title) || name || "").trim().toLowerCase(), led = ((S.harvestCfg || {}).base || {})[key];
  if (led != null && led !== "" && isFinite(Number(led))) return Number(led);
  return partBaseDefault(part, name);
}
// ----- Cost modifiers: the general ledger, and per-material rows that override any of them -----
const CR_RARITY = [["common", "Common"], ["uncommon", "Uncommon"], ["rare", "Rare"], ["veryrare", "Very rare"], ["legendary", "Legendary"]];
const MOD_DEF = { crStep: 2.5, rarity: { common: 1, uncommon: 1.25, rare: 1.5, veryrare: 1.75, legendary: 2 },
  trait: { dur: 0.2, hit1: 1, hit2: 4, hit3: 15, d4: 0.5, d6: 1, d8: 2, d10: 3, d12: 4, custom: 2 }, qual: { 1: 0.3, 2: 0.7, 3: 1, 4: 1.5, 5: 2 } };
const hcNum = v => v != null && v !== "" && isFinite(Number(v)) ? Number(v) : null;
// The modifier to use for a material: its own row if it sets one, else the general ledger, else the built-in default.
function modOf(name, group, key) {
  const H = S.harvestCfg || {}, o = ((H.over || {})[String(name || "").trim().toLowerCase()]) || {}, g = H.mods || {};
  const pick = src => group ? hcNum(((src || {})[group] || {})[key]) : hcNum((src || {})[key]);
  const v = pick(o); if (v != null) return v;
  const w = pick(g); if (w != null) return w;
  return group ? MOD_DEF[group][key] : MOD_DEF[key];
}
// Danger: the price doubles every N CR (2.5 by default: CR 5 ×4, CR 10 ×16, CR 20 ×256).
function crMult(cr, name) { const n = typeof crNum === "function" ? crNum(cr) : parseFloat(cr), step = modOf(name, null, "crStep") || 2.5; return n > 0 ? Math.pow(2, n / step) : 1; }
const rarityMult = (r, name) => modOf(name, "rarity", CR_RARITY.some(x => x[0] === r) ? r : "common");
const qualMult = (q, name) => modOf(name, "qual", String(q || 3));
// Crafting bonuses add a flat amount (durability per +1; to hit/damage at +1/+2/+3, each step past +3 four times
// the last; elemental damage per die; a custom ability).
function traitPremium(fx, name) {
  fx = fx || {}; let t = 0; const T = k => modOf(name, "trait", k);
  const step = v => { v = Math.abs(mdNum(v)); return !v ? 0 : v === 1 ? T("hit1") : v === 2 ? T("hit2") : T("hit3") * Math.pow(4, v - 3); };
  t += Math.max(0, mdNum(fx.dur)) * T("dur") + step(fx.hit) + step(fx.dmg);
  const m = String(fx.el || "").match(/(\d*)\s*d\s*(\d+)/i); if (m) t += (Number(m[1]) || 1) * (["4", "6", "8", "10", "12"].includes(m[2]) ? T("d" + m[2]) : T("d6"));
  if (String(fx.custom || "").trim()) t += T("custom");
  return t;
}
// Value of one part at Common quality (quality multiplies on top).
function partPrice(cr, row, part) {
  const name = (part && part.title) || (row && row.n) || "";
  const base = partBase(part, name) * (1 + markPct(cr, name) / 100), lb = partLb(cr, row, part), c = crMult(((cr || {}).statblock || {}).cr, name), t = traitPremium(row && row.fx, name);
  return { base, lb, cr: c, trait: t, each: Math.round((base * (lb > 0 ? lb : 1) * c + t) * 100) / 100 };
}
// ----- The three ledgers: sizes and base values; cost modifiers; per-material overrides -----
const HCL = { open: new Set(), ropen: new Set(), mopen: new Set() };
function hcParts() {
  const names = new Map();
  S.entries.forEach(e => { if (isHarvest(e)) names.set(e.title.trim().toLowerCase(), e.title.trim()); });
  S.entries.forEach(c => { if (c.type === "creature") (c.loot || []).forEach(r => { const n = String(r.n || "").trim(); if (r.ref && S.entries.has(r.ref)) return; /* a renamed part is still its linked part */ if (n && !names.has(n.toLowerCase())) names.set(n.toLowerCase(), n.replace(/^./, x => x.toUpperCase())); }); });
  return [...names].sort((a, b) => byName(a[1], b[1]));
}
const hcIn = (path, val, ph, w) => `<input type="text" inputmode="decimal" class="hcin" data-hc="${esc(path)}" value="${esc(val == null ? "" : val)}" placeholder="${esc(ph == null ? "" : ph)}"${w ? ` style="width:${w}"` : ""}>`;
function hcModsHtml(prefix, src, general) {
  // src: the stored numbers at this level; general: what a blank box falls back to (shown greyed)
  const g = (grp, k) => general ? general(grp, k) : (grp ? MOD_DEF[grp][k] : MOD_DEF[k]);
  const v = (grp, k) => grp ? ((src || {})[grp] || {})[k] : (src || {})[k];
  const cell = (lab, grp, k, unit) => `<label class="hcf"><span>${lab}</span><span class="hcv">${hcIn(prefix + (grp ? grp + "." : "") + k, v(grp, k), g(grp, k))}${unit ? `<small>${unit}</small>` : ""}</span></label>`;
  return `<div class="hcgrp"><h4>Danger <small>the price doubles every so many CR</small></h4><div class="hcrow">${cell("Doubles every", null, "crStep", "CR")}</div></div>
    <div class="hcgrp"><h4>Crafting bonuses <small>gold added for what it gives</small></h4><div class="hcrow">${cell("Durability +1", "trait", "dur", "gp")}${cell("Hit/dmg +1", "trait", "hit1", "gp")}${cell("Hit/dmg +2", "trait", "hit2", "gp")}${cell("Hit/dmg +3", "trait", "hit3", "gp")}${["4", "6", "8", "10", "12"].map(d => cell("Each d" + d, "trait", "d" + d, "gp")).join("")}${cell("Custom ability", "trait", "custom", "gp")}</div></div>
    <div class="hcgrp"><h4>Quality</h4><div class="hcrow">${[1, 2, 3, 4, 5].map(q => cell(QUAL[q].n, "qual", String(q), "×")).join("")}</div></div>`;
}
function hcLedgersHtml() {
  const H = S.harvestCfg || {}, parts = hcParts(), over = H.over || {};
  const genOf = (grp, k) => { const w = grp ? hcNum(((H.mods || {})[grp] || {})[k]) : hcNum((H.mods || {})[k]); return w != null ? w : grp ? MOD_DEF[grp][k] : MOD_DEF[k]; };
  const left = parts.filter(([k]) => !over[k]);
  return `<div class="ledgers">
    <section class="ledger l1"><div class="lghead"><h3>I · Sizes and base values</h3></div><div class="lgpage">
      ${sizeCfgHtml().replace("<details class=\"sizecfg\"", "<details class=\"sizecfg\" open")}
      <h4 class="lgsub">Base value of each part <small>gold per pound: a part’s price is this × what one weighs on the creature, then × the CR curve</small></h4>
      <div class="hcbase">${parts.map(([k, n]) => { const p = [...S.entries.values()].find(e => isHarvest(e) && e.title.trim().toLowerCase() === k), def = partBaseDefault(p, k) || "";
        return `<label class="hcbrow"><span>${esc(n)}</span>${hcIn("base." + k, (H.base || {})[k], def)}<small>gp/lb</small></label>`; }).join("")}</div>
      <p class="muted small">Every material in the codex is listed here, new ones too. Blank uses the greyed number; a box with no grey number has no price until you give it one. 1 sp is 0.1 gp, 1 cp is 0.01 gp.</p></div></section>
    <section class="ledger l2"><div class="lghead"><h3>II · Cost modifiers</h3></div><div class="lgpage">${hcModsHtml("mods.", H.mods)}</div></section>
    <section class="ledger l3"><div class="lghead"><h3>III · Per-material overrides</h3></div><div class="lgpage">
      <p class="muted small">A material uses the modifiers above, except for any box filled in on its own row here.</p>
      ${Object.keys(over).sort().map(k => { const n = (parts.find(([x]) => x === k) || [k, k])[1], o = over[k] || {}, open = HCL.open.has(k);
        const set = [o.crStep != null && o.crStep !== "" ? "CR" : "", Object.keys(o.trait || {}).length ? "bonuses" : "", Object.keys(o.qual || {}).length ? "quality" : ""].filter(Boolean).join(" · ");
        return `<div class="hcover${open ? " open" : ""}"><div class="hcohead"><button type="button" class="ltfold" data-hcfold="${esc(k)}" aria-expanded="${open}">${open ? "▾" : "▸"}</button><b>${esc(n)}</b><small>${esc(set || "nothing set yet")}</small><button type="button" class="ltbtn del" data-hcdel="${esc(k)}" aria-label="Remove the override for ${esc(n)}">✕</button></div>
          ${open ? `<div class="hcobody">${hcModsHtml("over." + k + ".", o, genOf)}</div>` : ""}</div>`; }).join("") || `<p class="muted small">No overrides yet.</p>`}
      <div class="frow tight hcaddrow"><select id="hc-addsel"><option value="">Choose a material…</option>${left.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("")}</select><button type="button" class="btn ghost small" data-hcadd="1">+ Add an override</button></div>
    </div></section>
    <section class="ledger l4"><div class="lghead"><h3>IV · Materials with resources</h3></div><div class="lgpage">${hcResHtml(parts)}</div></section>
    <section class="ledger l5"><div class="lghead"><h3>V · Creature markups</h3></div><div class="lgpage">${hcMarkHtml()}</div></section></div>`;
}
function openHarvestCfg() {
  openModal(`<div class="hcmodal"><div class="hctop"><h2>Default fields</h2><button class="iconbtn" data-act="closemodal" aria-label="Close">✕</button></div><div id="hc-body">${hcLedgersHtml()}</div></div>`, m => m.querySelector(".mbox").classList.add("hcbox"));
}
function hcRedraw() { const b = $("#hc-body"); if (!b) return; const st = b.closest(".mbox").scrollTop; b.innerHTML = hcLedgersHtml(); b.closest(".mbox").scrollTop = st; }
// Save a box: blank removes the number (falls back to the general one or the default).
let HC_T = null;
function hcSave(path, raw) {
  const H = JSON.parse(JSON.stringify(S.harvestCfg || {})), keys = path.split("."), last = keys.pop();
  let o = H; keys.forEach(k => { o[k] = o[k] && typeof o[k] === "object" ? o[k] : {}; o = o[k]; });
  const v = String(raw).trim().replace(",", ".");
  if (v === "") delete o[last]; else if (isFinite(Number(v))) o[last] = Number(v); else { toast("Type a number, like 1.5", "bad"); return; }
  S.harvestCfg = H;
  clearTimeout(HC_T); HC_T = setTimeout(() => safeWrite(() => S.db.doc("settings/harvest").set(S.harvestCfg), "Saved"), 500);
}
document.addEventListener("change", ev => { const t = ev.target; if (t.dataset && t.dataset.hct) { hcSaveText(t.dataset.hct, t.value); setTimeout(hcRedraw, 0); return; } if (t.dataset && t.dataset.hc) { hcSave(t.dataset.hc, t.value); if (/^(over|res|mark)\./.test(t.dataset.hc)) setTimeout(hcRedraw, 0); } });
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-hcmfold],[data-hcmadd],[data-hcmdel],[data-hcfold],[data-hcdel],[data-hcadd],[data-hcradd],[data-hcrdel],[data-hcrfold]"); if (!b) return;
  ev.preventDefault();
  if (b.dataset.hcrfold != null) { const i = Number(b.dataset.hcrfold); if (HCL.ropen.has(i)) HCL.ropen.delete(i); else HCL.ropen.add(i); hcRedraw(); return; }
  if (b.dataset.hcfold) { const k = b.dataset.hcfold; if (HCL.open.has(k)) HCL.open.delete(k); else HCL.open.add(k); hcRedraw(); return; }
  const H = JSON.parse(JSON.stringify(S.harvestCfg || {})); H.over = H.over || {};
  if (b.dataset.hcmfold) { const k = b.dataset.hcmfold; if (HCL.mopen.has(k)) HCL.mopen.delete(k); else HCL.mopen.add(k); hcRedraw(); return; }
  if (b.dataset.hcmadd || b.dataset.hcmdel) {
    H.mark = H.mark && typeof H.mark === "object" ? H.mark : {};
    if (b.dataset.hcmdel) { delete H.mark[b.dataset.hcmdel]; HCL.mopen.delete(b.dataset.hcmdel); }
    else { const k = ($("#hc-marksel") || {}).value; if (!k) { toast("Choose a creature first.", "bad"); return; } H.mark[k] = H.mark[k] || {}; HCL.mopen.add(k); }
    S.harvestCfg = H; safeWrite(() => S.db.doc("settings/harvest").set(H), "Saved"); hcRedraw(); return;
  }
  if (b.dataset.hcradd || b.dataset.hcrdel) {
    H.res = Array.isArray(H.res) ? H.res : [];
    if (b.dataset.hcrdel) { H.res.splice(Number(b.dataset.hcrdel), 1); HCL.ropen.clear(); }
    else { const k = ($("#hc-ressel") || {}).value; if (!k) { toast("Choose a material first.", "bad"); return; } H.res.push({ k, name: "Spell points" }); HCL.ropen.add(H.res.length - 1); }
    S.harvestCfg = H; safeWrite(() => S.db.doc("settings/harvest").set(H), "Saved"); hcRedraw(); return;
  }
  if (b.dataset.hcdel) { delete H.over[b.dataset.hcdel]; HCL.open.delete(b.dataset.hcdel); }
  else { const k = ($("#hc-addsel") || {}).value; if (!k) { toast("Choose a material first.", "bad"); return; } H.over[k] = H.over[k] || {}; HCL.open.add(k); }
  S.harvestCfg = H; safeWrite(() => S.db.doc("settings/harvest").set(H), "Saved"); hcRedraw();
});
// The creature being edited, so each harvest row can show the price it works out to.
let LOOT_CR = null;

// ----- Materials with resources (ledger IV) -----
// settings/harvest.res = [{ k: "<material, lower case>", name, flat, perCR, qual: { 1..5 } }]
// A part of that material holds (flat + perCR × the creature's CR) × its quality's number, rounded down.
// It never refills: equipped in a consumable slot it shows as a bar on the sheet, and stays empty once spent.
const RES_QDEF = { 1: 0.5, 2: 0.75, 3: 1, 4: 1.25, 5: 1.5 };
const hcResRows = () => Array.isArray((S.harvestCfg || {}).res) ? S.harvestCfg.res : [];
// The CR part is a small sum: "CR", "CR-5", "2*CR", "(CR-5)/2", "max(CR-5,1)"… Below 0 counts as 0.
function hResFormula(row) { const f = String(row.f || "").trim(); if (f) return f; const per = hcNum(row.perCR); return per == null || per === 1 ? "CR" : per + "*CR"; }
function hResEval(f, cr) {
  const t = String(f || "CR").toLowerCase().replace(/\s+/g, "");
  if (!/^(cr|min|max|floor|ceil|round|[\d.+\-*/(),^])*$/.test(t)) return null;
  const js = t.replace(/\bcr\b/g, "(" + (Number(cr) || 0) + ")").replace(/\b(min|max|floor|ceil|round)\(/g, "Math.$1(").replace(/\^/g, "**");
  try { const v = Function('"use strict";return (' + js + ")")(); return isFinite(v) ? v : null; } catch (e) { return null; }
}
function hResAmount(row, cr, q) {
  const flat = hcNum(row.flat) || 0, qm = hcNum((row.qual || {})[q]), part = hResEval(hResFormula(row), Math.max(0, cr) || 0);
  const n = (flat + Math.max(0, part || 0)) * (qm == null ? RES_QDEF[q] : qm);
  return Math.max(0, Math.floor(n + 1e-9));
}
// The resource lines a pack part carries (same shape as an item's resource lines).
function hResLines(ref) {
  const h = hInfo(ref); if (!h) return [];
  const key = String(h.partName || "").trim().toLowerCase(), cr = h.cr ? (typeof crNum === "function" ? crNum((h.cr.statblock || {}).cr) : parseFloat((h.cr.statblock || {}).cr)) || 0 : 0;
  return hcResRows().filter(r => r && r.k === key && String(r.name || "").trim()).map(r => { const max = hResAmount(r, cr, h.q);
    const style = r.style === "box" || r.style === "slider" ? r.style : max > 12 ? "slider" : "box";
    return { name: String(r.name).trim(), max, style, color: r.color || "#7f6bd1", reset: r.reset || "none", hpart: 1 }; }).filter(r => r.max > 0);
}
const hHasRes = ref => String(ref || "").startsWith("h:") && hResLines(ref).length > 0;
// A fresh tag for a resource-holding part, so two cores from the same creature don't share one charge.
function hTagged(ref) { const p = hParse(ref); if (!p || p.tag || !hHasRes(ref)) return ref; return hRef(p.crId, p.key, p.q, "#" + Math.random().toString(36).slice(2, 8)); }
// Charge left: kept on the pack slot itself (slot.charge), so it goes with the part when it's handed over.
function hSlotKey(c, ref) { const sl = invOf(c).slots; return Object.keys(sl).find(k => sl[k] && sl[k].ref === ref); }
function hChargeGet(c, ref, k, r) { const key = hSlotKey(c, ref), v = key != null ? ((invOf(c).slots[key].charge) || [])[k] : null; return v == null ? (/empty/.test(r.reset || "") ? 0 : r.max) : Math.max(0, Math.min(r.max, Number(v) || 0)); }
function hChargeSet(x, ref, k, r, v) {
  const inv = invOf(x), key = hSlotKey(x, ref); if (key == null) return;
  const slots = Object.assign({}, inv.slots), s = Object.assign({}, slots[key]), a = (s.charge || []).slice(); a[k] = Math.max(0, Math.min(r.max, Math.round(v))); s.charge = a; slots[key] = s;
  x.inv = Object.assign({}, inv, x.inv, { slots });
}
function hResCardHtml(ref, slot) {
  const lines = hResLines(ref); if (!lines.length) return "";
  return `<div class="pcres">${lines.map((r, k) => { const have = slot && slot.charge && slot.charge[k] != null ? Math.max(0, Math.min(r.max, Number(slot.charge[k]) || 0)) : /empty/.test(r.reset) ? 0 : r.max;
    return `<div class="pcresrow"><span>${esc(r.name)}</span><div class="rbar mini" style="--rc:${resColor(r.color)}"><i style="width:${r.max ? have / r.max * 100 : 0}%"></i></div><b>${have}/${r.max}</b></div>`; }).join("")}
    <p class="muted small">${esc(resResetText(lines[0]).replace(/^./, x => x.toUpperCase()))}. Put it in a consumable slot to draw on it from the sheet; it keeps its value once empty.</p></div>`;
}
function hcResHtml(parts) {
  const rows = hcResRows(), nameOf = k => (parts.find(([x]) => x === k) || [k, k])[1];
  const qm = (r, q) => hcNum((r.qual || {})[q]) == null ? RES_QDEF[q] : hcNum(r.qual[q]);
  return `<p class="muted small">A part of these materials holds a resource: (starts at + the CR sum) × its quality, rounded down, never below 0. The CR sum can be CR, CR-5, 2*CR, (CR-5)/2, max(CR-5,1)… and anything that comes out below 0 counts as 0. It shows on the sheet while it sits in a consumable slot.</p>
    ${rows.map((r, i) => { const ex = [3, 6, 10, 15].map(cr => `CR ${cr}: ${hResAmount(r, cr, 1)}–${hResAmount(r, cr, 5)}`).join(" · ");
      const open = HCL.ropen.has(i), sum = `${r.name || "Resource"} · ${hResFormula(r)}${hcNum(r.flat) ? " + " + hcNum(r.flat) : ""} · ${hResAmount(r, 10, 3)} at CR 10`;
      if (!open) return `<div class="hcres"><div class="hcohead"><button type="button" class="ltfold" data-hcrfold="${i}" aria-expanded="false">▸</button><b>${esc(nameOf(r.k))}</b><small>${esc(sum)}</small><button type="button" class="ltbtn del" data-hcrdel="${i}" aria-label="Remove">✕</button></div></div>`;
      return `<div class="hcres open"><div class="hcohead"><button type="button" class="ltfold" data-hcrfold="${i}" aria-expanded="true">▾</button><b>${esc(nameOf(r.k))}</b><input type="text" class="hcname" data-hct="res.${i}.name" value="${esc(r.name || "")}" placeholder="Resource name" aria-label="Resource name"><button type="button" class="ltbtn del" data-hcrdel="${i}" aria-label="Remove">✕</button></div><div class="hcobody">
        <div class="hcrow"><label class="hcf"><span>Starts at</span><span class="hcv">${hcIn(`res.${i}.flat`, r.flat, 0)}</span></label><label class="hcf hcfx"><span>CR sum</span><span class="hcv"><input type="text" class="hcin hcform${hResEval(hResFormula(r), 10) == null ? " bad" : ""}" data-hct="res.${i}.f" value="${esc(r.f || (hcNum(r.perCR) != null && hcNum(r.perCR) !== 1 ? hResFormula(r) : ""))}" placeholder="CR" autocapitalize="characters" spellcheck="false"></span></label>
          ${[1, 2, 3, 4, 5].map(q => `<label class="hcf"><span>${QUAL[q].n}</span><span class="hcv">${hcIn(`res.${i}.qual.${q}`, (r.qual || {})[q], RES_QDEF[q])}<small>×</small></span></label>`).join("")}</div>
        <div class="hcrow hclook"><label class="hcf"><span>Shown as</span><select data-hct="res.${i}.style"><option value="">Auto</option>${[["box", "Boxes"], ["slider", "Slider"]].map(([v, l]) => `<option value="${v}"${r.style === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="hcf"><span>Colour</span><input type="color" data-hct="res.${i}.color" value="${esc(resColor(r.color || "#7f6bd1"))}"></label>
          <label class="hcf"><span>On a rest</span><select data-hct="res.${i}.reset">${RES_RESETS.map(([v, l]) => `<option value="${v}"${(r.reset || "none") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
        <p class="hcex">${esc(ex)} <small>(Crude to Exquisite)</small></p></div></div>`; }).join("") || `<p class="muted small">No materials hold a resource yet.</p>`}
    <div class="frow tight hcaddrow"><select id="hc-ressel"><option value="">Choose a material…</option>${parts.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("")}</select><button type="button" class="btn ghost small" data-hcradd="1">+ Add a resource</button></div>`;
}
function hcSaveText(path, raw) {
  const H = JSON.parse(JSON.stringify(S.harvestCfg || {})), keys = path.split("."), last = keys.pop();
  let o = H; keys.forEach(k => { o[k] = o[k] && typeof o[k] === "object" ? o[k] : {}; o = o[k]; });
  if (last === "f" && String(raw).trim() && hResEval(raw, 10) == null) { toast("That sum doesn't work. Use CR, numbers, + − × ÷ and brackets, like CR-5.", "bad"); return; }
  o[last] = String(raw).trim().slice(0, 40); if (last === "f") delete o.perCR; S.harvestCfg = H;
  safeWrite(() => S.db.doc("settings/harvest").set(H), "Saved");
}

// ----- Ledger V: a creature can push the base gold-per-pound of its parts up (or down) by a percentage -----
// settings/harvest.mark = { "<creature id>": { "*": 20, "<part, lower case>": 50 } }; a part's own box beats "*".
const markKey = n => String(n || "").trim().toLowerCase().replace(/\./g, "");
const CR_IDS = new WeakMap();
function creatureIdOf(cr) {
  if (!cr || typeof cr !== "object") return "";
  if (cr.id && S.entries.get(cr.id) === cr) return cr.id;
  if (CR_IDS.has(cr)) return CR_IDS.get(cr);
  const hit = [...S.entries].find(([, e]) => e === cr); const id = hit ? hit[0] : ""; if (id) CR_IDS.set(cr, id); return id;
}
function markPct(cr, name) {
  const m = ((S.harvestCfg || {}).mark || {})[creatureIdOf(cr)]; if (!m) return 0;
  const own = hcNum(m[markKey(name)]); if (own != null) return own;
  return hcNum(m["*"]) || 0;
}
function hcMarkHtml() {
  const mark = (S.harvestCfg || {}).mark || {};
  const crs = [...S.entries].filter(([, e]) => e.type === "creature" && (e.loot || []).some(r => String(r.n || "").trim())).sort((a, b) => byName(a[1].title, b[1].title));
  const rows = Object.keys(mark).filter(id => S.entries.has(id)).sort((a, b) => byName(S.entries.get(a).title, S.entries.get(b).title));
  return `<p class="muted small">Raise (or, with a minus, lower) the base gold per pound of a creature's parts by a percentage. A box on a part beats the "All its parts" box.</p>
    ${rows.map(id => { const c = S.entries.get(id), m = mark[id] || {}, open = HCL.mopen.has(id);
      const loot = (c.loot || []).filter(r => String(r.n || "").trim());
      const set = Object.entries(m).filter(([, v]) => hcNum(v) != null).map(([k, v]) => `${k === "*" ? "all" : (loot.find(r => markKey(r.n) === k) || { n: k }).n} ${hcNum(v) > 0 ? "+" : ""}${hcNum(v)}%`).join(" · ");
      const head = `<div class="hcohead"><button type="button" class="ltfold" data-hcmfold="${esc(id)}" aria-expanded="${open}">${open ? "▾" : "▸"}</button><b>${esc(c.title)}</b><small>${esc(set || "nothing set yet")}</small><button type="button" class="ltbtn del" data-hcmdel="${esc(id)}" aria-label="Remove the markup for ${esc(c.title)}">✕</button></div>`;
      if (!open) return `<div class="hcres">${head}</div>`;
      const line = (lab, k, r) => { const price = r ? gpText(partPrice(c, r, r.ref ? S.entries.get(r.ref) : [...S.entries.values()].find(e => isHarvest(e) && e.title.trim().toLowerCase() === String(r.n).trim().toLowerCase())).each) : "";
        return `<label class="hcmrow"><span>${esc(lab)}</span><span class="hcv">${hcIn(`mark.${id}.${k}`, m[k], k === "*" ? 0 : (hcNum(m["*"]) || 0))}<small>%</small></span><em>${r && !r.val ? esc(price) + " each" : r && r.val ? "own value: " + esc(r.val) : ""}</em></label>`; };
      return `<div class="hcres open">${head}<div class="hcobody hcmark">${line("All its parts", "*", null)}${loot.map(r => line(r.n, markKey(r.n), r)).join("")}</div></div>`; }).join("") || `<p class="muted small">No creature markups yet.</p>`}
    <div class="frow tight hcaddrow"><select id="hc-marksel"><option value="">Choose a creature…</option>${crs.filter(([id]) => !mark[id]).map(([id, e]) => `<option value="${esc(id)}">${esc(e.title)}</option>`).join("")}</select><button type="button" class="btn ghost small" data-hcmadd="1">+ Add a creature</button></div>`;
}
