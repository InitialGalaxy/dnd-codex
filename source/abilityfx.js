// ===== Effects for items' abilities =====
// An item's abilities are the ***Name.*** paragraphs in its description (Gravitas: Heavy Core, Natural Pull…). On the
// item's editor the GM can tick "Particle effects" and give any of them effects, the same three a spell has (instant, lingering, final), and an
// area: a sphere, cone, line or cube of so many feet, and for a sphere or cube whether it's centred on the user (an
// emanation, like "each creature within 30 ft of you") or thrown somewhere. Saved on the item as
// item.abfx = { "<ability>": { i, l, f: { src, d }, aoe: { shape, size, self } } } (copies of the effects, as spells keep).
// On the tabletop a token's panel lists the abilities with effects of the items its character carries (or that name
// it as their holder), to use like a spell: aim it, or (centred on the user) it plays at once around them.

const AB_SHAPES = [["none", "No area (one target)"], ["sphere", "Sphere or circle (radius)"], ["cone", "Cone (length)"], ["line", "Line (length)"], ["cube", "Cube or square (side)"]];
// The abilities in an item's description, each with its paragraph.
function abList(e) {
  const txt = String((e && e.body) || "") + "\n" + String((e && e.item && e.item.extra) || ""), out = [], re = /\*\*\*([^*]+?)\*\*\*/g; let m; const hits = [];
  while ((m = re.exec(txt))) hits.push({ at: m.index, end: re.lastIndex, raw: m[1] });
  hits.forEach((h, i) => { const name = h.raw.replace(/\s*\([^)]*\)/g, "").replace(/[.:]\s*$/, "").trim(); if (!name || out.some(o => o.name === name)) return;
    out.push({ name, text: txt.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : txt.length).trim() }); });
  return out;
}
// A first guess at an ability's area from its words: "a 20-foot radius", "a 15-foot cone", "within 30 ft of you"…
function abGuessArea(text) {
  const t = String(text || "").toLowerCase(), n = "(\\d+)\\s*-?\\s*(?:ft\\.?|feet|foot)";
  let m = t.match(new RegExp(n + "[- ]?(?:radius|sphere)")); if (m) return { shape: "sphere", size: +m[1], self: /centred on you|centered on you|around you|from you/.test(t) };
  if ((m = t.match(new RegExp(n + "[- ]?cone")))) return { shape: "cone", size: +m[1] };
  if ((m = t.match(new RegExp(n + "[- ]?(?:long )?line")))) return { shape: "line", size: +m[1] };
  if ((m = t.match(new RegExp(n + "[- ]?(?:cube|square)")))) return { shape: "cube", size: +m[1] };
  if ((m = t.match(new RegExp("within " + n + " of (?:you|it|the (?:wielder|user|bearer))")))) return { shape: "sphere", size: +m[1], self: true };
  return null;
}
const abSaved = (e, name) => (e && e.item && e.item.abfx && e.item.abfx[name]) || null;
// An ability's effects as they are now (a preset or one of your effects, kept up to date), and its area.
function abFx(e, name) { const s = abSaved(e, name); if (!s) return null; const m = {};
  ["i", "l", "f"].forEach(k => { const v = s[k]; if (!v || !v.src) return; const live = (/^p:/.test(v.src) || (/^m:/.test(v.src) && S.effects && S.effects.has(v.src.slice(2)))) && vPfxDef(v.src); m[k] = live ? { src: v.src, d: vPfxClean(live) } : v; });
  const a = s.aoe && s.aoe.shape && s.aoe.shape !== "none" && Number(s.aoe.size) > 0 ? { shape: s.aoe.shape, size: Number(s.aoe.size), self: !!s.aoe.self && (s.aoe.shape === "sphere" || s.aoe.shape === "cube") } : null;
  return Object.keys(m).length ? { m, aoe: a } : null; }

// ----- in the item's editor: a "Particle effects" tick box, and a row for each ability -----
// ABE.data is the editor's working copy of item.abfx; it's saved with the rest of the item.
const ABE = { data: {} };
function abEdInit(it) { ABE.data = JSON.parse(JSON.stringify((it && it.abfx) || {})); }
function abEdAbilities() { if (typeof syncSections === "function" && document.getElementById("itsections")) syncSections("it");
  const out = []; ((typeof DRAFT !== "undefined" && DRAFT.it) || []).forEach(sec => (sec.items || []).forEach(x => { const name = String(x.name || "").replace(/\s*\([^)]*\)/g, "").replace(/[.:]\s*$/, "").trim(); if (name && !out.some(o => o.name === name)) out.push({ name, text: x.desc || "" }); }));
  return out; }
function abEdRowsHtml() { const abs = abEdAbilities();
  if (!abs.length) return `<p class="muted small">Add an ability below (under Abilities) and you can choose it here to give it effects.</p>`;
  const on = abs.filter(a => ABE.data[a.name]), off = abs.filter(a => !ABE.data[a.name]);
  const pick = off.length ? `<label class="abfxadd"><span class="sr">Give an ability effects</span><select data-abadd="1"><option value="">＋ Give an ability effects…</option>${off.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join("")}</select></label>` : "";
  return on.map(a => { const s = ABE.data[a.name] || {}, ar = s.aoe || abGuessArea(a.text) || { shape: "none", size: 0 }, has = s.i || s.l || s.f;
    return `<div class="abfxrow" data-ab="${esc(a.name)}"><div class="abfxhead"><h3>${esc(a.name)}</h3><button type="button" class="linkbtn small" data-abrm="${esc(a.name)}">Remove</button></div>
      <canvas class="spfxprev" data-abfxprev="draft|${esc(a.name)}"${has ? "" : " hidden"} aria-label="${esc(a.name)}'s effects playing"></canvas>
      <div class="abfxarea"><label class="fxf"><span>Area</span><select data-abek="shape">${AB_SHAPES.map(([v, l]) => `<option value="${v}"${(ar.shape || "none") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="fxf abfxsize"${ar.shape && ar.shape !== "none" ? "" : " hidden"}><span>Size (ft)</span><input type="number" min="5" step="5" data-abek="size" value="${esc(ar.size || 10)}"></label>
        <label class="abfxself"${ar.shape === "sphere" || ar.shape === "cube" ? "" : " hidden"}><input type="checkbox" data-abek="self"${ar.self ? " checked" : ""}> Centred on the user</label>
        ${!s.aoe && ar.shape !== "none" ? `<span class="muted small">(read from its description)</span>` : ""}</div>
      <div class="spfxrow">${FX_PHASES.map(([k, l, h]) => `<label class="fxf"><span>${l} <small class="muted">${h}</small></span><select data-abek="${k}">${fxOptionsHtml(s[k] && s[k].src)}</select></label>`).join("")}</div></div>`; }).join("") + pick; }
function abEdFieldsHtml(it) { abEdInit(it); setTimeout(abEdRefresh, 0);
  return `<p class="muted small">Give an ability effects and it can be used from its holder's token on the tabletop, like a spell. Make effects in <a href="#gen/effects" target="_blank">Generator → Effects</a>.</p><div id="it-fx-list"></div>`; }
function abEdRefresh() { const box = document.getElementById("it-fx-list"); if (!box || box.closest("[hidden]")) return; box.innerHTML = abEdRowsHtml(); spellFxMount(true); }
function abEdRead() { if (!(document.getElementById("it-fx-on") || {}).checked) return null; const names = abEdAbilities().map(a => a.name), out = {};
  names.forEach(n => { const s = ABE.data[n]; if (s && (s.i || s.l || s.f)) out[n] = s; }); return Object.keys(out).length ? out : null; }
document.addEventListener("change", ev => { const t = ev.target;
  if (t.id === "it-fx-on") { const w = document.getElementById("it-fx-wrap"); if (w) { w.hidden = !t.checked; abEdRefresh(); } return; }
  if (t.closest && t.closest("#itsections") && t.classList.contains("itname")) { abEdRefresh(); return; }
  if (t.dataset && t.dataset.abadd) { const n = t.value; if (!n) return; ABE.data[n] = { aoe: abGuessArea((abEdAbilities().find(a => a.name === n) || {}).text) || { shape: "none", size: 0 } }; abEdRefresh(); return; }
  const k = t.dataset && t.dataset.abek; if (!k) return; const row = t.closest(".abfxrow"); if (!row) return; const name = row.dataset.ab;
  const s = ABE.data[name] || (ABE.data[name] = {}); if (!s.aoe) s.aoe = abGuessArea((abEdAbilities().find(a => a.name === name) || {}).text) || { shape: "none", size: 0 };
  if (k === "shape") { s.aoe.shape = t.value; if (t.value !== "none" && !(Number(s.aoe.size) > 0)) s.aoe.size = t.value === "cone" || t.value === "line" ? 15 : 10; if (t.value !== "sphere" && t.value !== "cube") delete s.aoe.self;
    row.querySelector(".abfxsize").hidden = t.value === "none"; row.querySelector(".abfxself").hidden = !(t.value === "sphere" || t.value === "cube"); const sz = row.querySelector("[data-abek=size]"); if (sz) sz.value = s.aoe.size || 10; }
  else if (k === "size") s.aoe.size = Math.max(0, Number(t.value) || 0);
  else if (k === "self") s.aoe.self = t.checked;
  else if (t.value) { const d = vPfxDef(t.value); if (d) s[k] = { src: t.value, d: vPfxClean(d) }; } else delete s[k];
  const cv = row.querySelector("canvas[data-abfxprev]"); if (cv) cv.hidden = !(s.i || s.l || s.f); spellFxMount(true); });
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-abrm]"); if (!b) return; ev.preventDefault(); delete ABE.data[b.dataset.abrm]; abEdRefresh(); });
// For the preview: a saved item ("<id>|<ability>") or the editor's copy ("draft|<ability>").
function abFxPrev(key) { const [id, name] = String(key).split(/\|(.*)/); const e = id === "draft" ? { item: { abfx: ABE.data } } : S.entries.get(id), F = abFx(e, name);
  return { m: F ? F.m : {}, ar: F && F.aoe ? F.aoe : null }; }

// ----- on the tabletop -----
// The items a token's character carries (or that name it, or the creature, as their holder).
function abItemsOf(t) {
  const ids = new Set(), names = [];
  const ch = t.owner && S.chars && S.chars.get(t.owner);
  if (ch) { names.push(ch.name); const inv = typeof invOf === "function" ? invOf(ch) : ch.inv; Object.values((inv && inv.slots) || {}).forEach(s => { if (s && /^e:/.test(s.ref || "")) ids.add(s.ref.slice(2)); }); }
  const ce = t.ref && /^e:/.test(t.ref) && S.entries.get(t.ref.slice(2)); if (ce) names.push(ce.title);
  if (t.name) names.push(t.name);
  const lower = names.filter(Boolean).map(n => String(n).trim().toLowerCase());
  S.entries.forEach((e, id) => { if (e && e.type === "item" && e.item && e.item.holder && lower.includes(String(e.item.holder).trim().toLowerCase())) ids.add(id); });
  return [...ids].map(id => [id, S.entries.get(id)]).filter(([, e]) => e && e.type === "item" && e.item && e.item.abfx && (!READONLY || !e.hidden));
}
function abCastables(t) { const out = [];
  abItemsOf(t).forEach(([id, e]) => abList(e).forEach(a => { const F = abFx(e, a.name); if (F) out.push({ key: "ab:" + id + ":" + a.name, name: a.name, from: e.title, ab: { id, name: a.name } }); }));
  return out; }
// Use one: centred on the user, it plays around them at once (and moves with them); otherwise aim it like a spell.
function abUse(x, tid) { const e = S.entries.get(x.ab.id), F = abFx(e, x.ab.name); if (!F) return;
  const c = { name: x.ab.name, phases: F.m, aoe: F.aoe ? { shape: F.aoe.shape, size: F.aoe.size } : null, from: tid };
  const t = S.vttTokens.get(tid), cur = vPageNow();
  if (F.aoe && F.aoe.self && t && cur) { vPfxCastGo(cur, { name: c.name, phases: c.phases, area: c.aoe, x: t.x + vTokSz(t) / 2, y: t.y + vTokSz(t) / 2, dir: 0, tok: tid }); return; }
  vPfxCastStart(c); }
