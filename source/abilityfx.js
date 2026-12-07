// ===== Effects for items' abilities =====
// An item's abilities are the ***Name.*** paragraphs in its description (Gravitas: Heavy Core, Natural Pull…). On the
// item's page the GM can give any of them effects, the same three a spell has (instant, lingering, final), and an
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

// ----- on the item's page (GM only) -----
function abFxHtml(id, e) {
  if (READONLY || !e || e.type !== "item" || !S.db) return ""; const abs = abList(e); if (!abs.length) return "";
  setTimeout(spellFxMount, 0);
  return `<section class="abfx"><h2 class="sect">Ability effects</h2>
    <p class="muted small">Give an ability effects and it can be used from the holder's token on the tabletop, like a spell. Only you see this.</p>
    ${abs.map(a => { const s = abSaved(e, a.name) || {}, ar = s.aoe || abGuessArea(a.text) || { shape: "none", size: 0 }, has = s.i || s.l || s.f, key = esc(id) + "|" + esc(a.name);
      return `<div class="abfxrow" data-abid="${esc(id)}" data-ab="${esc(a.name)}"><h3>${esc(a.name)}</h3>
        <canvas class="spfxprev" data-abfxprev="${key}"${has ? "" : " hidden"} aria-label="${esc(a.name)}'s effects playing"></canvas>
        <div class="abfxarea"><label class="fxf"><span>Area</span><select data-abfxk="shape">${AB_SHAPES.map(([v, l]) => `<option value="${v}"${(ar.shape || "none") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="fxf abfxsize"${ar.shape && ar.shape !== "none" ? "" : " hidden"}><span>Size (ft)</span><input type="number" min="5" step="5" data-abfxk="size" value="${esc(ar.size || 10)}"></label>
          <label class="abfxself"${ar.shape === "sphere" || ar.shape === "cube" ? "" : " hidden"}><input type="checkbox" data-abfxk="self"${ar.self ? " checked" : ""}> Centred on the user</label>
          ${!s.aoe && ar.shape !== "none" ? `<span class="muted small">(read from its description)</span>` : ""}</div>
        <div class="spfxrow">${FX_PHASES.map(([k, l, h]) => `<label class="fxf"><span>${l} <small class="muted">${h}</small></span><select data-abfxk="${k}">${fxOptionsHtml(s[k] && s[k].src)}</select></label>`).join("")}</div></div>`; }).join("")}
    <p class="muted small">Make effects in <a href="#gen/effects">Generator → Effects</a>.</p></section>`;
}
async function abFxSave(row, field, val) {
  const id = row.dataset.abid, name = row.dataset.ab, e = S.entries.get(id); if (!e || !e.item) return;
  const all = JSON.parse(JSON.stringify(e.item.abfx || {})), s = all[name] || {}, txt = (abList(e).find(a => a.name === name) || {}).text;
  if (!s.aoe) s.aoe = abGuessArea(txt) || { shape: "none", size: 0 };
  if (field === "shape") { s.aoe.shape = val; if (val !== "none" && !(Number(s.aoe.size) > 0)) s.aoe.size = val === "cone" || val === "line" ? 15 : 10; if (val !== "sphere" && val !== "cube") delete s.aoe.self; }
  else if (field === "size") s.aoe.size = Math.max(0, Number(val) || 0);
  else if (field === "self") s.aoe.self = !!val;
  else if (val) { const d = vPfxDef(val); if (!d) return; s[field] = { src: val, d: vPfxClean(d) }; } else delete s[field];
  if (s.i || s.l || s.f) all[name] = s; else delete all[name];
  const item = Object.assign({}, e.item); if (Object.keys(all).length) item.abfx = all; else delete item.abfx;
  await safeWrite(() => S.db.doc("entries/" + id).update({ item }));
  toast("Saved.");
}
document.addEventListener("change", ev => { const t = ev.target, k = t.dataset && t.dataset.abfxk; if (!k) return; const row = t.closest(".abfxrow"); if (!row) return;
  if (k === "shape") { row.querySelector(".abfxsize").hidden = t.value === "none"; row.querySelector(".abfxself").hidden = !(t.value === "sphere" || t.value === "cube"); }
  abFxSave(row, k, k === "self" ? t.checked : t.value).then(() => spellFxMount(true)); });
// For the preview on the item's page.
function abFxPrev(key) { const [id, name] = String(key).split(/\|(.*)/); const e = S.entries.get(id), F = abFx(e, name);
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
