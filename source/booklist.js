// ----- Filtered lists in books -----
// "{{list:type=creature&tags=dragon,drake&match=any&show=cards&title=…}}" on its own line shows every library entry
// with those tags (and type), worked out each time, so a new dragon tagged Dragon turns up in the book by itself.
// Every entry a list shows counts as "in the book" for the bestiary's book filter and the entry's "In books" line.
const LIST_RE = /^\s*\{\{list:([^}\n]*)\}\}\s*$/;
const listToken = spec => `{{list:${spec}}}`;
function listParse(spec) {
  const p = new URLSearchParams(String(spec || ""));
  return { type: p.get("type") || "", tags: (p.get("tags") || "").split(",").map(s => s.trim()).filter(Boolean), match: p.get("match") === "all" ? "all" : "any", show: p.get("show") === "full" ? "full" : "cards", title: p.get("title") || "" };
}
function listSpec(o) {
  const p = new URLSearchParams(); if (o.type) p.set("type", o.type); if (o.tags.length) p.set("tags", o.tags.join(",")); if (o.match === "all") p.set("match", "all"); p.set("show", o.show); if (o.title.trim()) p.set("title", o.title.trim());
  return p.toString();
}
function listIds(spec) {
  const o = typeof spec === "string" ? listParse(spec) : spec;
  if (!o.tags.length && !o.type) return [];
  const has = (e, t) => typeof entryHasTagDeep === "function" ? entryHasTagDeep(e, t) : (e.tags || []).includes(t);
  return [...S.entries].filter(([, e]) => (!o.type || e.type === o.type) && (!READONLY || !e.hidden)
    && (!o.tags.length || (o.match === "all" ? o.tags.every(t => has(e, t)) : o.tags.some(t => has(e, t)))))
    .sort((a, b) => byName(a[1].title, b[1].title)).map(([id]) => id);
}
function listLabel(o) {
  const ty = o.type ? (TYPE[o.type] || TYPE.general).plural : "Entries";
  return o.title || (o.tags.length ? `${ty} tagged ${o.tags.map(tagName).join(o.match === "all" ? " and " : " or ")}` : `All ${ty.toLowerCase()}`);
}
// In the book: a heading, then the entries as cards (or each one in full, like a single insert).
function listBlockHtml(spec, opts) {
  const o = listParse(spec), ids = listIds(o);
  const head = `<h3 class="booklisth">${esc(listLabel(o))} <small>${ids.length}</small></h3>`;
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
    <div class="frow"><label><span>Entries need</span><select id="bl-match"><option value="any"${o.match === "any" ? " selected" : ""}>any of these tags</option><option value="all"${o.match === "all" ? " selected" : ""}>all of these tags</option></select></label>
      <label><span>Show them as</span><select id="bl-show"><option value="cards"${o.show === "cards" ? " selected" : ""}>Cards (name and picture)</option><option value="full"${o.show === "full" ? " selected" : ""}>Full entries (stat blocks and all)</option></select></label>
      <label class="grow"><span>Heading <small class="muted">optional</small></span><input id="bl-title" type="text" value="${esc(o.title)}" placeholder=""></label></div>
    <div id="bl-prev" class="blprev"></div>
    <div class="acts"><button class="btn" type="button" id="bl-ok">${spec && o.tags.length ? "Save the list" : "Insert"}</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div>`, m => {
    const tags = o.tags.slice();
    const cur = () => ({ type: m.querySelector("#bl-type").value, tags, match: m.querySelector("#bl-match").value, show: m.querySelector("#bl-show").value, title: m.querySelector("#bl-title").value });
    const draw = () => {
      m.querySelector("#bl-tags").innerHTML = tags.map(t => `<span class="chip">${esc(tagName(t))}<button type="button" data-bltag="${esc(t)}" aria-label="Remove ${esc(tagName(t))}">✕</button></span>`).join("") || `<span class="muted small">No tags yet: add one above.</span>`;
      const c = cur(), ids = listIds(c);
      m.querySelector("#bl-title").placeholder = listLabel(Object.assign({}, c, { title: "" }));
      m.querySelector("#bl-prev").innerHTML = `<b>${ids.length} entr${ids.length === 1 ? "y" : "ies"}</b>${ids.length ? ": " + ids.slice(0, 12).map(id => esc(S.entries.get(id).title)).join(", ") + (ids.length > 12 ? `, and ${ids.length - 12} more` : "") : ""}`;
    };
    const addTag = () => { const inp = m.querySelector("#bl-tagq"), v = inp.value.trim().toLowerCase(); if (!v) return;
      const t = allTags.find(x => tagName(x).toLowerCase() === v || x === v) || allTags.find(x => tagName(x).toLowerCase().includes(v));
      if (!t) { toast("No tag called that.", "bad"); return; } if (!tags.includes(t)) tags.push(t); inp.value = ""; draw(); };
    m.querySelector("#bl-tagq").addEventListener("change", addTag);
    m.querySelector("#bl-tagq").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); addTag(); } });
    m.addEventListener("click", ev => { const x = ev.target.closest("[data-bltag]"); if (x) { tags.splice(tags.indexOf(x.dataset.bltag), 1); draw(); } });
    ["#bl-type", "#bl-match", "#bl-show"].forEach(s => m.querySelector(s).addEventListener("change", draw)); m.querySelector("#bl-title").addEventListener("input", draw);
    m.querySelector("#bl-ok").onclick = () => { const c = cur(); if (!c.tags.length && !c.type) { toast("Pick a tag or a type first.", "bad"); return; } closeModal(); done(listSpec(c)); };
    draw();
  });
}
