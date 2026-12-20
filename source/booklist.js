// ----- Filtered lists in books -----
// "{{list:type=creature&tags=dragon,drake&match=any&show=cards&title=…}}" on its own line shows every library entry
// with those tags (and type), worked out each time, so a new dragon tagged Dragon turns up in the book by itself.
// Every entry a list shows counts as "in the book" for the bestiary's book filter and the entry's "In books" line.
const LIST_RE = /^\s*\{\{list:([^}\n]*)\}\}\s*$/;
const listToken = spec => `{{list:${spec}}}`;
// Beyond the tags: tags to leave out ("not"), a challenge rating range and sizes (creatures), and the order.
const LIST_SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
function listParse(spec) {
  const p = new URLSearchParams(String(spec || "")), arr = k => (p.get(k) || "").split(",").map(s => s.trim()).filter(Boolean), num = k => p.get(k) == null || p.get(k) === "" ? "" : String(p.get(k));
  return { type: p.get("type") || "", tags: arr("tags"), not: arr("not"), match: p.get("match") === "all" ? "all" : "any", show: p.get("show") === "full" ? "full" : "cards", title: p.get("title") || "",
    crmin: num("crmin"), crmax: num("crmax"), sizes: arr("size"), sort: p.get("sort") === "cr" ? "cr" : "name" };
}
function listSpec(o) {
  const p = new URLSearchParams(); if (o.type) p.set("type", o.type); if (o.tags.length) p.set("tags", o.tags.join(",")); if ((o.not || []).length) p.set("not", o.not.join(",")); if (o.match === "all") p.set("match", "all");
  if (o.crmin !== "" && o.crmin != null) p.set("crmin", o.crmin); if (o.crmax !== "" && o.crmax != null) p.set("crmax", o.crmax); if ((o.sizes || []).length) p.set("size", o.sizes.join(",")); if (o.sort === "cr") p.set("sort", "cr");
  p.set("show", o.show); if (o.title.trim()) p.set("title", o.title.trim());
  return p.toString();
}
// A creature's challenge rating as a number (½ is 0.5), and its size (the first word of its stat block's subtitle); -1 / "" when it has none.
const listCr = e => e.statblock && e.statblock.cr != null && String(e.statblock.cr).trim() !== "" ? crNum(String(e.statblock.cr)) : -1;
const listSize = e => { const w = String((e.statblock && (e.statblock.size || e.statblock.subtitle)) || "").trim().split(/[\s,]+/)[0] || ""; return LIST_SIZES.find(z => z.toLowerCase() === w.toLowerCase()) || ""; };
const listCrIn = v => { const t = String(v).trim(); if (t.includes("/")) { const [a, b] = t.split("/").map(Number); return b ? a / b : NaN; } return parseFloat(t); };
function listIds(spec) {
  const o = typeof spec === "string" ? listParse(spec) : spec;
  if (!o.tags.length && !o.type) return [];
  const has = (e, t) => typeof entryHasTagDeep === "function" ? entryHasTagDeep(e, t) : (e.tags || []).includes(t);
  const lo = o.crmin === "" ? NaN : listCrIn(o.crmin), hi = o.crmax === "" ? NaN : listCrIn(o.crmax), sizes = o.sizes || [], not = o.not || [];
  const ok = e => { if (o.type && e.type !== o.type) return false; if (READONLY && e.hidden) return false;
    if (o.tags.length && !(o.match === "all" ? o.tags.every(t => has(e, t)) : o.tags.some(t => has(e, t)))) return false;
    if (not.some(t => has(e, t))) return false; // e.g. Beasts, but not Behemoths
    if (!isNaN(lo) || !isNaN(hi)) { const c = listCr(e); if (c < 0 || (!isNaN(lo) && c < lo) || (!isNaN(hi) && c > hi)) return false; }
    if (sizes.length && !sizes.includes(listSize(e))) return false;
    return true; };
  return [...S.entries].filter(([, e]) => ok(e)).sort((a, b) => (o.sort === "cr" ? listCr(a[1]) - listCr(b[1]) : 0) || byName(a[1].title, b[1].title)).map(([id]) => id);
}
function listLabel(o) {
  const ty = o.type ? (TYPE[o.type] || TYPE.general).plural : "Entries", bits = [];
  if ((o.not || []).length) bits.push("not " + o.not.map(tagName).join(" or "));
  const lo = o.crmin, hi = o.crmax; if (lo !== "" && hi !== "") bits.push(`CR ${lo}–${hi}`); else if (lo !== "") bits.push(`CR ${lo}+`); else if (hi !== "") bits.push(`CR up to ${hi}`);
  if ((o.sizes || []).length) bits.push(o.sizes.join("/"));
  const base = o.tags.length ? `${ty} tagged ${o.tags.map(tagName).join(o.match === "all" ? " and " : " or ")}` : `All ${ty.toLowerCase()}`;
  return o.title || base + (bits.length ? ` (${bits.join(", ")})` : "");
}
// In the book: a heading, then the entries as cards (or each one in full, like a single insert).
function listBlockHtml(spec, opts) {
  const o = listParse(spec), ids = listIds(o);
  // No heading unless you give it one (the editor's bar still says what the list filters).
  const head = o.title.trim() ? `<h3 class="booklisth">${esc(o.title.trim())} <small>${ids.length}</small></h3>` : "";
  if (!ids.length) return READONLY ? "" : `<div class="booklist">${head}<p class="muted">Nothing has these tags yet.</p></div>`;
  if (o.show === "full") return `<div class="booklist full">${head}${ids.map(id => { const h = embedHtml(id); return h ? `<div class="embedwrap">${h}</div>` : ""; }).join("")}</div>`;
  // Compact cards: a picture, the name, and a line of what it is (CR and size for creatures), two or three across.
  const sub = e => e.type === "creature" && e.statblock ? [e.statblock.cr ? "CR " + e.statblock.cr : "", e.statblock.size || ""].filter(Boolean).join(" · ") || "Stat block" : e.type === "creature" ? "Lore only" : (TYPE[e.type] || TYPE.general).label;
  return `<div class="booklist">${head}<div class="blgrid">${ids.map(id => { const e = S.entries.get(id);
    return `<a class="blitem" href="#entry-${esc(id)}">${e.image ? `<img src="${esc(e.image)}" alt="" loading="lazy">` : `<span class="blnoimg" aria-hidden="true">❦</span>`}<span><b>${esc(e.title)}</b><small>${esc(sub(e))}</small></span></a>`; }).join("")}</div></div>`;
}
// In the editor: a locked block like an inserted entry, with Edit to change the filter.
function listAtom(spec) {
  const o = listParse(spec), n = listIds(o).length;
  return `<div class="mdblock embedblock listblock" contenteditable="false" data-md="${esc(listToken(spec))}" data-spec="${esc(spec)}" data-n="${n}" data-embed="">
    <div class="embbar"><span class="pill t-general">List</span><b>${esc(listLabel(o))}</b><span class="muted small embnote">${n} entr${n === 1 ? "y" : "ies"} · ${o.show === "full" ? "shown in full" : "shown as cards"} · updates by itself</span><span class="spacer"></span>
      <button type="button" class="btn small" data-embact="edit">Edit filter</button><button type="button" class="btn ghost small" data-embact="more">Expand</button><button type="button" class="btn ghost small" data-embact="up" title="Move up" aria-label="Move up">↑</button><button type="button" class="btn ghost small" data-embact="down" title="Move down" aria-label="Move down">↓</button><button type="button" class="btn ghost small danger" data-embact="remove" title="Take it out of the book" aria-label="Take it out of the book">✕</button></div>
    <div class="embprev" inert>${listBlockHtml(spec)}</div></div>`;
}
function listAtomNode(spec, open) { const t = document.createElement("div"); t.innerHTML = listAtom(spec); const n = t.firstElementChild; if (open) { n.classList.add("open"); const b = n.querySelector('[data-embact="more"]'); if (b) b.textContent = "Collapse"; } return n; }
// Picking the filter: a type, tags (any or all of them), how to show them, an optional heading. Shows the count live.
function listDialog(spec, done) {
  const o = listParse(spec);
  const allTags = [...S.tags.keys()].sort((a, b) => byName(tagName(a), tagName(b)));
  openModal(`<h2>${spec && o.tags.length ? "Change the list" : "Insert a filtered list"}</h2>
    <p class="muted small">Every entry with these tags shows in the book, including ones you tag later.</p>
    <div class="frow"><label><span>Type</span><select id="bl-type"><option value="">Any type</option>${TYPES.map(t => `<option value="${t.id}"${o.type === t.id ? " selected" : ""}>${t.plural}</option>`).join("")}</select></label>
      <label class="grow"><span>Add a tag</span><input id="bl-tagq" type="text" list="bl-taglist" placeholder="e.g. Dragon" autocomplete="off"></label><datalist id="bl-taglist">${allTags.map(t => `<option value="${esc(tagName(t))}"></option>`).join("")}</datalist></div>
    <div id="bl-tags" class="blchips"></div>
    <div class="frow"><label class="grow"><span>Leave out tag <small class="muted">e.g. Behemoth</small></span><input id="bl-notq" type="text" list="bl-taglist" placeholder="Entries with this tag won't show" autocomplete="off"></label></div>
    <div id="bl-not" class="blchips blnot"></div>
    <div class="frow"><label><span>Challenge rating from</span><input id="bl-crmin" type="text" inputmode="decimal" size="5" placeholder="any" value="${esc(o.crmin)}"></label>
      <label><span>to</span><input id="bl-crmax" type="text" inputmode="decimal" size="5" placeholder="any" value="${esc(o.crmax)}"></label>
      <label><span>Order</span><select id="bl-sort"><option value="name"${o.sort === "name" ? " selected" : ""}>By name</option><option value="cr"${o.sort === "cr" ? " selected" : ""}>By challenge rating</option></select></label></div>
    <div class="frow blsizes"><span class="muted small">Sizes <small>(none ticked: any)</small></span>${LIST_SIZES.map(z => `<label class="chk"><input type="checkbox" data-blsize="${z}"${o.sizes.includes(z) ? " checked" : ""}> ${z}</label>`).join("")}</div>
    <p class="muted small">A challenge rating or size leaves out anything without a stat block. ½ is written 1/2 or 0.5.</p>
    <div class="frow"><label><span>Entries need</span><select id="bl-match"><option value="any"${o.match === "any" ? " selected" : ""}>any of these tags</option><option value="all"${o.match === "all" ? " selected" : ""}>all of these tags</option></select></label>
      <label><span>Show them as</span><select id="bl-show"><option value="cards"${o.show === "cards" ? " selected" : ""}>Cards (name and picture)</option><option value="full"${o.show === "full" ? " selected" : ""}>Full entries (stat blocks and all)</option></select></label>
      <label class="grow"><span>Heading <small class="muted">optional</small></span><input id="bl-title" type="text" value="${esc(o.title)}" placeholder=""></label></div>
    <div id="bl-prev" class="blprev"></div>
    <div class="acts"><button class="btn" type="button" id="bl-ok">${spec && o.tags.length ? "Save the list" : "Insert"}</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div>`, m => {
    const tags = o.tags.slice(), not = o.not.slice();
    const cur = () => ({ type: m.querySelector("#bl-type").value, tags, not, match: m.querySelector("#bl-match").value, show: m.querySelector("#bl-show").value, title: m.querySelector("#bl-title").value,
      crmin: m.querySelector("#bl-crmin").value.trim(), crmax: m.querySelector("#bl-crmax").value.trim(), sort: m.querySelector("#bl-sort").value, sizes: [...m.querySelectorAll("[data-blsize]:checked")].map(x => x.dataset.blsize) });
    const draw = () => {
      m.querySelector("#bl-not").innerHTML = not.map(t => `<span class="chip bad">not ${esc(tagName(t))}<button type="button" data-blnot="${esc(t)}" aria-label="Stop leaving out ${esc(tagName(t))}">✕</button></span>`).join("");
      m.querySelector("#bl-tags").innerHTML = tags.map(t => `<span class="chip">${esc(tagName(t))}<button type="button" data-bltag="${esc(t)}" aria-label="Remove ${esc(tagName(t))}">✕</button></span>`).join("") || `<span class="muted small">No tags yet: add one above.</span>`;
      const c = cur(), ids = listIds(c);
      m.querySelector("#bl-title").placeholder = "None";
      m.querySelector("#bl-prev").innerHTML = `<b>${ids.length} entr${ids.length === 1 ? "y" : "ies"}</b>${ids.length ? ": " + ids.slice(0, 12).map(id => esc(S.entries.get(id).title)).join(", ") + (ids.length > 12 ? `, and ${ids.length - 12} more` : "") : ""}`;
    };
    const addTo = (sel, list, other) => { const inp = m.querySelector(sel), v = inp.value.trim().toLowerCase(); if (!v) return;
      const t = allTags.find(x => tagName(x).toLowerCase() === v || x === v) || allTags.find(x => tagName(x).toLowerCase().includes(v));
      if (!t) { toast("No tag called that.", "bad"); return; } if (other.includes(t)) other.splice(other.indexOf(t), 1); if (!list.includes(t)) list.push(t); inp.value = ""; draw(); };
    [["#bl-tagq", tags, not], ["#bl-notq", not, tags]].forEach(([sel, list, other]) => { const inp = m.querySelector(sel);
      inp.addEventListener("change", () => addTo(sel, list, other)); inp.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); addTo(sel, list, other); } }); });
    m.addEventListener("click", ev => { const x = ev.target.closest("[data-bltag]"); if (x) { tags.splice(tags.indexOf(x.dataset.bltag), 1); draw(); } const y = ev.target.closest("[data-blnot]"); if (y) { not.splice(not.indexOf(y.dataset.blnot), 1); draw(); } });
    ["#bl-type", "#bl-match", "#bl-show", "#bl-sort"].forEach(s => m.querySelector(s).addEventListener("change", draw)); ["#bl-title", "#bl-crmin", "#bl-crmax"].forEach(s => m.querySelector(s).addEventListener("input", draw));
    m.querySelectorAll("[data-blsize]").forEach(x => x.addEventListener("change", draw));
    m.querySelector("#bl-ok").onclick = () => { const c = cur(); if (!c.tags.length && !c.type) { toast("Pick a tag or a type first.", "bad"); return; } closeModal(); done(listSpec(c)); };
    draw();
  });
}
