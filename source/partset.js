// ---------- Part sets: a named, tagged group of harvested parts ----------
// e.type "partset", e.partset = { parts: [itemId, …] }, e.tags = which creatures it suits (e.g. "beast").
// Editing a creature suggests the part sets whose tags match the creature's tags (or their parents).
const PS = { ids: [], q: "", drag: null, open: new Set() };
const harvestParts = () => [...S.entries].filter(([, e]) => isHarvest(e)).sort((a, b) => byName(a[1].title, b[1].title));
function psChip(id, e, inSet) {
  const h = harvestOf(e);
  return `<div class="pschip${inSet ? " inset" : ""}" draggable="true" data-pid="${esc(id)}" role="button" tabindex="0" title="${inSet ? "Drag out or press ✕ to remove" : "Drag into the set, or click to add"}">
    <span class="psico">${e.image ? `<img src="${esc(e.image)}" alt="">` : "✦"}</span><span class="psname">${esc(e.title)}</span>${h.dc ? `<span class="psdc">DC ${esc(h.dc)}</span>` : ""}
    ${inSet ? `<button type="button" class="psx" data-psx="${esc(id)}" aria-label="Remove ${esc(e.title)}">✕</button>` : ""}</div>`;
}
function partsetFields(e) {
  PS.open = new Set();
  return `<div class="field"><span class="flabel">Suits creatures that are <small class="muted">tap a type; ▾ shows the kinds inside it</small></span><div id="ps-tags" class="pstags"></div></div>
  <div class="psed">
    <div class="pscol"><span class="flabel">Harvested parts <small class="muted">drag into the set, or click one</small></span>
      <input id="ps-q" type="text" placeholder="Search parts…" autocomplete="off">
      <div id="ps-pal" class="psgrid psdrop" data-zone="pal"></div></div>
    <div class="pscol"><span class="flabel">In this set <span class="muted small" id="ps-n"></span></span>
      <div id="ps-set" class="psgrid psdrop psset" data-zone="set"></div>
      <p class="muted small">Pick the creature types above, like Beast. Creatures of those types will suggest these parts when you edit them.</p></div>
  </div>`;
}
function psInit(e) { PS.ids = [...(((e || {}).partset || {}).parts || [])].filter(id => S.entries.has(id)); PS.q = ""; psDraw(); psTagsDraw(); }
function psDraw() {
  const pal = $("#ps-pal"), set = $("#ps-set"); if (!pal || !set) return;
  const q = PS.q.toLowerCase();
  const avail = harvestParts().filter(([id, e]) => !PS.ids.includes(id) && (!q || e.title.toLowerCase().includes(q)));
  pal.innerHTML = avail.map(([id, e]) => psChip(id, e, false)).join("") || `<p class="muted small">${harvestParts().length ? "All parts are in the set." : "No harvested parts yet. Add some from Items → Harvested parts."}</p>`;
  set.innerHTML = PS.ids.map(id => psChip(id, S.entries.get(id), true)).join("") || `<p class="psempty">Drop parts here</p>`;
  $("#ps-n").textContent = PS.ids.length ? `${PS.ids.length} part${PS.ids.length === 1 ? "" : "s"}` : "";
}
function psAdd(id, before) { if (!id || !S.entries.has(id)) return; PS.ids = PS.ids.filter(x => x !== id); const k = before ? PS.ids.indexOf(before) : -1; if (k >= 0) PS.ids.splice(k, 0, id); else PS.ids.push(id); psDraw(); }
function psRemove(id) { PS.ids = PS.ids.filter(x => x !== id); psDraw(); }
const readPartsetFields = () => ({ parts: PS.ids.slice() });
document.addEventListener("input", ev => { if (ev.target.id === "ps-q") { ev.stopPropagation(); PS.q = ev.target.value; psDraw(); } }, true);
document.addEventListener("click", ev => {
  const x = ev.target.closest && ev.target.closest("[data-psx]"); if (x) { ev.preventDefault(); psRemove(x.dataset.psx); return; }
  const c = ev.target.closest && ev.target.closest("#ps-pal .pschip"); if (c) psAdd(c.dataset.pid);
});
document.addEventListener("keydown", ev => { const c = ev.target.closest && ev.target.closest(".pschip"); if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); if (c.classList.contains("inset")) psRemove(c.dataset.pid); else psAdd(c.dataset.pid); } });
document.addEventListener("dragstart", ev => { const c = ev.target.closest && ev.target.closest(".pschip"); if (!c) return; PS.drag = c.dataset.pid; ev.dataTransfer.effectAllowed = "move"; try { ev.dataTransfer.setData("text/plain", c.dataset.pid); } catch (e) {} c.classList.add("dragging"); });
document.addEventListener("dragend", () => { PS.drag = null; document.querySelectorAll(".pschip.dragging, .psdrop.over").forEach(n => n.classList.remove("dragging", "over")); });
document.addEventListener("dragover", ev => { const z = PS.drag && ev.target.closest && ev.target.closest(".psdrop"); if (!z) return; ev.preventDefault(); z.classList.add("over"); });
document.addEventListener("dragleave", ev => { const z = ev.target.closest && ev.target.closest(".psdrop"); if (z && !z.contains(ev.relatedTarget)) z.classList.remove("over"); });
document.addEventListener("drop", ev => {
  const z = PS.drag && ev.target.closest && ev.target.closest(".psdrop"); if (!z) return;
  ev.preventDefault(); z.classList.remove("over");
  if (z.dataset.zone === "set") { const over = ev.target.closest(".pschip.inset"); psAdd(PS.drag, over && over.dataset.pid !== PS.drag ? over.dataset.pid : null); }
  else psRemove(PS.drag);
  PS.drag = null;
});

function partsetHtml(id, e) {
  const ids = ((e.partset || {}).parts || []).filter(x => S.entries.has(x));
  const tags = e.tags || [];
  const fits = tags.length ? [...S.entries].filter(([, c]) => c.type === "creature" && (c.tags || []).some(t => tags.includes(t) || ancestors(t).some(a => tags.includes(a)))).length : 0;
  return `<p class="muted">${ids.length} part${ids.length === 1 ? "" : "s"}${tags.length ? ` · suggested for ${fits} creature${fits === 1 ? "" : "s"} tagged ${tags.map(t => esc(tagName(t))).join(" or ")}` : " · add a tag so creatures can find this set"}</p>
    ${ids.length ? `<div class="loot"><div class="lootgrid three">${ids.map(x => harvestCardHtml(x, S.entries.get(x), "full")).join("")}</div></div>` : `<p class="muted">No parts in this set yet.</p>`}`;
}

// ----- In the creature editor: suggestions from matching part sets -----
function creatureTagSet() { const s = new Set(); (draftTags || []).forEach(t => { s.add(t); ancestors(t).forEach(a => s.add(a)); }); return s; }
function lootSuggestDraw() {
  const box = $("#loot-suggest"); if (!box) return;
  const tags = creatureTagSet();
  // Sets matching the creature's tags, plus any you looked up by name (untagged ones too).
  const sets = [...S.entries].filter(([sid, e]) => e.type === "partset" && ((e.tags || []).some(t => tags.has(t)) || LOOT_SETS.has(sid)));
  const have = new Set([...document.querySelectorAll("#loot-rows .lootrow")].map(r => r.dataset.ref || r.querySelector(".lt-n").value.trim().toLowerCase()));
  const chip = pid => { const p = S.entries.get(pid); if (!p) return ""; const on = have.has(pid) || have.has(p.title.toLowerCase());
    return `<button type="button" class="lootsugbtn${on ? " on" : ""}" data-act="lootpick" data-v="${esc(pid)}"${on ? " disabled" : ""}>${on ? "✓" : "+"} ${esc(p.title)}</button>`; };
  box.innerHTML = sets.length ? sets.map(([sid, s]) => `<div class="lootsug"><div class="lootsughead"><b>${esc(s.title)}</b><span class="muted small">part set${(s.tags || []).length ? " · " + (s.tags || []).map(t => esc(tagName(t))).join(", ") : LOOT_SETS.has(sid) ? " · looked up" : ""}</span><button type="button" class="btn ghost small" data-act="lootpickall" data-v="${esc(sid)}">Add all</button>${LOOT_SETS.has(sid) ? `<button type="button" class="ltbtn" data-act="lootsethide" data-v="${esc(sid)}" title="Hide this set" aria-label="Hide this set">✕</button>` : ""}</div>
      <div class="lootsugrow">${((s.partset || {}).parts || []).map(chip).join("")}</div></div>`).join("")
    : `<p class="muted small">${draftTags.length ? "No part sets match this creature's tags." : "Tag this creature (for example Beast) to see matching part sets."} You can make one with + New entry → Part set.</p>`;
  const sl = $("#loot-setlist"); if (sl) sl.innerHTML = [...S.entries].filter(([, e]) => e.type === "partset" && !(e.hidden && !amGM())).sort((a, b) => byName(a[1].title, b[1].title)).map(([, e]) => `<option value="${esc(e.title)}"></option>`).join("");
  const dl = $("#loot-partlist"); if (dl) dl.innerHTML = harvestParts().map(([, e]) => `<option value="${esc(e.title)}"></option>`).join("");
}
const LOOT_SETS = new Set();
function lootSetFind() {
  const inp = $("#loot-setq"), v = String((inp || {}).value || "").trim().toLowerCase(); if (!v) return;
  const all = [...S.entries].filter(([, e]) => e.type === "partset");
  const hit = all.find(([, e]) => e.title.trim().toLowerCase() === v) || all.find(([, e]) => e.title.toLowerCase().includes(v));
  if (!hit) { toast("No part set called that.", "bad"); return; }
  LOOT_SETS.add(hit[0]); inp.value = ""; lootSuggestDraw();
  const card = document.querySelector(`#loot-suggest [data-act=lootpickall][data-v="${hit[0]}"]`); if (card) card.closest(".lootsug").scrollIntoView({ block: "nearest", behavior: "smooth" });
}
document.addEventListener("keydown", ev => { if (ev.target && ev.target.id === "loot-setq" && ev.key === "Enter") { ev.preventDefault(); lootSetFind(); } });
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "loot-setq" && ev.target.value.trim()) lootSetFind(); });
function lootAddPart(pid) {
  const p = S.entries.get(pid); if (!p) return;
  const h = harvestOf(p);
  $("#loot-rows").insertAdjacentHTML("beforeend", lootRow({ ref: pid, n: p.title, dc: h.dc, qty: h.qty, wt: h.wt, img: p.image || "" }));
  lootSuggestDraw(); lootCalcAll();
}
function lootAddByName() {
  const inp = $("#loot-addname"), v = (inp.value || "").trim(); if (!v) return;
  const hit = harvestParts().find(([, e]) => e.title.toLowerCase() === v.toLowerCase());
  if (hit) lootAddPart(hit[0]); else { $("#loot-rows").insertAdjacentHTML("beforeend", lootRow({ n: v })); lootSuggestDraw(); }
  inp.value = "";
}

// ----- Which creatures a part set suits: a chip for each creature type (the bestiary's categories), and under each
// a fold-out of its kinds (its child tags, and theirs). Tapping a chip adds or removes that tag on the set.
function psTagChip(slug, depth) {
  const on = draftTags.includes(slug), kids = children(slug).sort((a, b) => byName(tagName(a), tagName(b))), open = PS.open.has(slug);
  const inside = kids.filter(k => draftTags.includes(k) || children(k).some(c => draftTags.includes(c))).length;
  return `<span class="pstag${on ? " on" : ""}${depth ? " sub" : ""}"><button type="button" data-pstag="${esc(slug)}" aria-pressed="${on}">${on ? "✓ " : ""}${esc(tagName(slug))}</button>${kids.length ? `<button type="button" class="psexp${open ? " open" : ""}" data-psexp="${esc(slug)}" aria-expanded="${open}" aria-label="Show the kinds of ${esc(tagName(slug))}">${inside ? `<small>${inside}</small>` : ""}▾</button>` : ""}</span>`;
}
function psTagKids(slug, depth) {
  if (!PS.open.has(slug)) return "";
  const kids = children(slug).sort((a, b) => byName(tagName(a), tagName(b)));
  return kids.length ? `<div class="pskids" style="--d:${depth}"><span class="pskof">${esc(tagName(slug))}</span>${kids.map(k => psTagChip(k, depth)).join("")}${kids.map(k => psTagKids(k, depth + 1)).join("")}</div>` : "";
}
function psTagsDraw() {
  const el = $("#ps-tags"); if (!el) return;
  const mains = typeof benchCats === "function" ? benchCats() : [];
  const roots = mains.length ? mains : allTagSlugs().filter(s => !tagParent(s));
  const shown = new Set(); const mark = s => { shown.add(s); if (PS.open.has(s)) children(s).forEach(mark); };
  roots.forEach(mark);
  const other = draftTags.filter(s => !shown.has(s));
  el.innerHTML = `<div class="psroots">${roots.map(s => psTagChip(s, 0)).join("")}</div>${roots.map(s => psTagKids(s, 1)).join("")}
    ${other.length ? `<div class="psother"><span class="muted small">Also on this set:</span> ${other.map(s => `<span class="pstag on sub"><button type="button" data-pstag="${esc(s)}">✓ ${esc(tagName(s))}</button></span>`).join("")}</div>` : ""}`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest && ev.target.closest("[data-pstag],[data-psexp]"); if (!t || !t.closest("#ps-tags")) return;
  ev.preventDefault();
  if (t.dataset.psexp) { const s = t.dataset.psexp; if (PS.open.has(s)) PS.open.delete(s); else PS.open.add(s); psTagsDraw(); return; }
  const s = t.dataset.pstag, k = draftTags.indexOf(s);
  if (k >= 0) draftTags.splice(k, 1); else draftTags.push(s);
  drawDraftTags();
});

// ----- The part sets, as rolled-up shopping lists (from the parts crate) -----
function psScrollsHtml() {
  const sets = [...S.entries].filter(([, e]) => e.type === "partset" && !(e.hidden && !amGM())).sort((a, b) => byName(a[1].title, b[1].title));
  if (!sets.length) return `<p class="psnone">No part sets yet. Make one with “+ Part set” on the crate.</p>`;
  return sets.map(([id, e]) => {
    const parts = (((e.partset || {}).parts) || []).map(pid => [pid, S.entries.get(pid)]).filter(([, p]) => p);
    const suits = (e.tags || []).map(tagName).join(", ");
    return `<div class="psroll">
      <button type="button" class="psrhead" data-psunroll="${esc(id)}" aria-expanded="false"><span class="psrend l"></span><span class="psrtitle">${esc(e.title)}</span><span class="psrn">${parts.length} part${parts.length === 1 ? "" : "s"}</span><span class="psrend r"></span></button>
      <div class="psrbody"><div class="psrin"><div class="psrpaper">
        ${suits ? `<p class="psrsuits">For ${esc(suits)}</p>` : ""}
        <ul class="psrlist">${parts.map(([pid, p]) => { const h = harvestOf(p); return `<li><button type="button" data-pspick="${esc(pid)}"><span class="psrbox"></span><span class="psrname">${esc(p.title)}</span><span class="psrdots"></span><span class="psrdc">${h.dc ? "DC " + esc(h.dc) : ""}</span></button></li>`; }).join("") || `<li class="psrempty">Nothing on this list yet.</li>`}</ul>
        <div class="psracts"><button type="button" class="btn ghost small" data-psedit="${esc(id)}">Edit this set</button></div>
      </div><div class="psrend bottom"></div></div></div></div>`;
  }).join("");
}
function openPartSets() {
  openModal(`<div class="hcmodal"><div class="hctop"><h2>Part sets</h2><button class="iconbtn" data-act="closemodal" aria-label="Close">✕</button></div><div class="psrolls">${psScrollsHtml()}</div></div>`, m => m.querySelector(".mbox").classList.add("hcbox", "psbox"));
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-psunroll],[data-pspick],[data-psedit]"); if (!b) return;
  ev.preventDefault();
  if (b.dataset.psunroll) { const r = b.closest(".psroll"), open = !r.classList.contains("open"); r.classList.toggle("open", open); b.setAttribute("aria-expanded", open); return; }
  if (b.dataset.psedit) { closeModal(); openEditor(b.dataset.psedit); return; }
  if (b.dataset.pspick) { closeModal(); S.items.csel = b.dataset.pspick; render(); setTimeout(() => { const c = document.getElementById("cratecard") || document.querySelector(".bay.on"); if (c) c.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); }
});
