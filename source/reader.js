// ===== Reading a supplement book as a book =====
// A book opens on the desk as a two-page spread. Its chapters (its top-level headings) are its pages: each chapter
// fills one spread, its writing running down the left page and on down the right, each page scrolling if there's more
// than fits, and split only where a section starts (so nothing is cut off between headings). Turn to the next chapter
// with the corners, the arrow keys, or a swipe. The first spread is the title page and contents; the chapters are also
// down the right edge as paper scraps, like the bestiary. On a phone it's one page, scrolling.
const RD = { book: null, ch: 0, sp: 0, list: false, chapters: [], meta: null };
const RD_STATE = {}; // book id -> { ch, sp } (so a redraw, or coming back, keeps your place)

function viewBook(id) {
  const b = S.books.get(id) || srdBook(id);
  if (!b) return S.loaded.books ? `<div class="empty">That book no longer exists. <a href="#books">Back to the shelf</a></div>` : loadingOr(false);
  let toc = [], html;
  if (b.base && BOOK_HTML[id]) ({ toc, html } = BOOK_HTML[id]);
  else { html = md(b.body, { base: 1, toc, linkEntries: !b.base }); if (b.base) BOOK_HTML[id] = { toc, html }; }
  const inBody = new Set(embedIds(b.body));
  const related = [...S.entries.entries()].filter(([eid, e]) => e.source === id && !inBody.has(eid) && (!READONLY || !e.hidden)).sort((x, y) => byName(x[1].title, y[1].title));
  const color = b.base ? "#7a1c14" : CASE_PAL[caseHash(id) % CASE_PAL.length];
  RD.meta = { id, b, related: related.length };
  const wide = matchMedia("(min-width: 820px)").matches;
  return `<section class="bench open readbench${wide ? "" : " narrow"}">
    <div class="benchtop"><div class="tomewrap rdwrap" id="rdwrap">
      <div class="tome rdtome" id="rdtome" style="--bc:${color}">
        <a class="tclose" href="#books" aria-label="Back to the shelf">✕ <span>Back to the shelf</span></a>
        <div class="tbooktitle">${esc(b.title)}</div>
        <div class="tspread rdspread" id="rdspread">
          <div class="tpage tl rdpage" id="rdpl"><div class="rdflow prose bookprose" id="rdl"></div></div><div class="tpage tr rdpage" id="rdpr"><div class="rdflow prose bookprose" id="rdr"></div></div>
          <div class="rdfront" id="rdfront" hidden></div>
          <span class="rdnum l" id="rdnuml"></span><span class="rdnum r" id="rdnumr"></span>
          <button type="button" class="rdturn prev" data-act="rdprev" aria-label="Previous page">‹</button>
          <button type="button" class="rdturn next" data-act="rdnext" aria-label="Next page">›</button>
        </div>
      </div>
      <aside class="tlist rdlist" aria-label="Chapters"><p class="tlcount">Chapters</p><div class="scraps" id="rdchaps"></div></aside>
      <button type="button" class="tltab" data-act="rdlist">Chapters</button>
    </div></div>
    <div id="rdsrc" hidden>${html || ""}${related.length ? `<h2 id="rd-related">Entries from this book</h2><div class="cards">${related.map(([eid, e]) => entryCard(eid, e)).join("")}</div>` : ""}</div>
  </section>`;
}

// Split the book into chapters at its top-level headings (writing before the first one is an Introduction).
function rdChapters() {
  const src = document.getElementById("rdsrc"); if (!src) return [];
  const kids = [...src.children], hs = kids.filter(el => /^H[1-6]$/.test(el.tagName) && el.id);
  const top = hs.length ? Math.min(...hs.map(h => +h.tagName[1])) : 0, out = [];
  let cur = null;
  kids.forEach(el => {
    if (top && el.tagName === "H" + top && el.id) { cur = { title: el.textContent.replace(/Open entry →/, "").trim() || "Untitled", id: el.id, nodes: [el] }; out.push(cur); }
    else { if (!cur) { cur = { title: "Introduction", id: "", nodes: [] }; out.push(cur); } cur.nodes.push(el); }
  });
  // each chapter's next level of headings, for the contents page
  const sub = top ? "H" + (top + 1) : "";
  out.forEach(c => { c.subs = sub ? c.nodes.filter(n => n.tagName === sub && n.id).map(n => ({ id: n.id, title: n.textContent.replace(/Open entry →/, "").trim() })).filter(x => x.title) : []; });
  return out.filter(c => c.nodes.some(n => n.textContent.trim() || n.querySelector("img, table, .statblock, .card")));
}

function rdMount(id) {
  const wrap = document.getElementById("rdwrap"); if (!wrap) return;
  document.body.classList.add("benchmode");
  if (RD.book !== id) { const s = RD_STATE[id] || { ch: 0, sp: 0 }; RD.book = id; RD.ch = s.ch; RD.sp = s.sp; RD.list = false; }
  RD.chapters = rdChapters();
  if (RD.ch > RD.chapters.length) { RD.ch = 0; RD.sp = 0; }
  rdDraw();
}
const rdTwo = () => matchMedia("(min-width: 820px)").matches;
// Split a chapter's writing between the two pages: about half each, breaking only where a section (a heading) starts,
// or failing that between paragraphs. On a phone it all goes on the one page.
function rdSplit(nodes) {
  if (!rdTwo() || nodes.length < 2) return [nodes, []];
  const len = n => (n.textContent || "").length + (n.querySelector && n.querySelector("img, .statblock, table") ? 400 : 0) + 40;
  const total = nodes.reduce((a, n) => a + len(n), 0); let acc = 0, best = -1, bestD = Infinity, firstH = -1;
  nodes.forEach((n, i) => { if (i === 0) { acc += len(n); return; }
    const isH = /^H[1-6]$/.test(n.tagName), d = Math.abs(acc - total / 2);
    if (isH && d < bestD) { best = i; bestD = d; } if (isH && firstH < 0) firstH = i; acc += len(n); });
  if (best < 0 || bestD > total * .3) { // no section near the middle: break between paragraphs instead (never just after a heading)
    acc = 0; best = -1; bestD = Infinity;
    nodes.forEach((n, i) => { if (i > 0 && !/^H[1-6]$/.test(nodes[i - 1].tagName)) { const d = Math.abs(acc - total / 2); if (d < bestD) { best = i; bestD = d; } } acc += len(n); });
  }
  return best > 0 ? [nodes.slice(0, best), nodes.slice(best)] : [nodes, []];
}
// Draw the current chapter (chapter 0 is the title page and contents) at the current spread.
function rdDraw() {
  const two = rdTwo(), L = document.getElementById("rdl"), R = document.getElementById("rdr"), front = document.getElementById("rdfront"); if (!L) return;
  const M = RD.meta, b = M.b;
  // the chapter list down the edge
  const chaps = document.getElementById("rdchaps");
  if (chaps) chaps.innerHTML = [`<button type="button" class="scrap s0${RD.ch === 0 ? " on" : ""}" data-act="rdch" data-v="0"><span class="scn">Title & contents</span></button>`]
    .concat(RD.chapters.map((c, i) => `<button type="button" class="scrap s${(i + 1) % 4}${RD.ch === i + 1 ? " on" : ""}" data-act="rdch" data-v="${i + 1}"><span class="scn">${esc(c.title)}</span></button>${c.subs.length ? `<div class="rdsubs">${c.subs.map(h => `<button type="button" data-act="rdhead" data-v="${esc(h.id)}">${esc(h.title)}</button>`).join("")}</div>` : ""}`)).join("");
  document.getElementById("rdwrap").classList.toggle("listopen", RD.list);
  if (RD.ch === 0) {
    front.hidden = false;
    front.innerHTML = `<div class="rdtitlepage tpage tl"><div class="rdtp">
        <span class="rdorn">❧</span><h1>${esc(b.title)}</h1>
        <p class="rdsub">${b.base ? "Source book · System Reference Document 5.1" : esc(b.status || "Planned")}${b.hidden && !READONLY ? " · DM only" : ""}</p>
        <p class="rdsub">${fmt(b.words || 0)} words</p>
        ${b.base ? "" : READONLY ? "" : `<div class="rdacts"><a class="btn ghost small" href="#bookedit-${esc(M.id)}">Edit book</a>${hideBtn(!!b.hidden, "togglebookhide", M.id)}</div>`}
        ${b.base ? `<div class="rdcredit">${SRD_CREDIT}</div>` : ""}</div></div>
      <div class="rdcontents tpage tr"><h2>Contents</h2>${RD.chapters.length ? `<ol>${RD.chapters.map((c, i) => `<li><div class="rdcl"><button type="button" data-act="rdch" data-v="${i + 1}">${esc(c.title)}</button></div>${c.subs.length ? `<ul>${c.subs.map(h => `<li><button type="button" data-act="rdhead" data-v="${esc(h.id)}">${esc(h.title)}</button></li>`).join("")}</ul>` : ""}</li>`).join("")}</ol>` : `<p class="tpnone">Nothing written yet.</p>`}</div>`;
    RD.sp = two ? 0 : Math.min(RD.sp, 1); front.classList.toggle("p-r", !two && RD.sp > 0);
    rdNums(); rdSave(); return;
  }
  front.hidden = true; RD.sp = 0;
  const c = RD.chapters[RD.ch - 1], key = RD.book + ":" + RD.ch + ":" + two;
  if (L.dataset.ch !== key) { const [a, z] = rdSplit(c.nodes); L.replaceChildren(...a); R.replaceChildren(...z); L.dataset.ch = key; document.getElementById("rdpl").scrollTop = 0; document.getElementById("rdpr").scrollTop = 0; }
  rdNums(); rdSave();
}
function rdNums() {
  const l = document.getElementById("rdnuml"), r = document.getElementById("rdnumr"), M = RD.meta; if (!l) return;
  const name = RD.ch === 0 ? M.b.title : RD.chapters[RD.ch - 1].title, last = RD.ch === RD.chapters.length;
  l.textContent = name; r.textContent = RD.ch === 0 ? "" : `Chapter ${RD.ch} of ${RD.chapters.length}`;
  const prev = document.querySelector(".rdturn.prev"), next = document.querySelector(".rdturn.next");
  if (prev) prev.disabled = RD.ch === 0 && RD.sp === 0; if (next) next.disabled = last || (RD.ch === 0 && !RD.chapters.length);
}
const rdSave = () => { if (RD.book) RD_STATE[RD.book] = { ch: RD.ch, sp: RD.sp }; };

// ----- turning -----
// Snapshot what the spread shows now, change, then turn a page over the top (as in the bestiary).
function rdSnap() {
  const sp = document.getElementById("rdspread"); if (!sp) return null;
  const c = sp.cloneNode(true), tops = [...sp.querySelectorAll(".tpage")].map(p => p.scrollTop); c.removeAttribute("id"); c.querySelectorAll("[id]").forEach(n => n.removeAttribute("id")); c._tops = tops;
  c.querySelectorAll(".rdturn, .rdnum").forEach(n => n.remove());
  return { node: c, w: sp.clientWidth, h: sp.clientHeight };
}
function rdTurnAnim(old, dir) {
  const sp = document.getElementById("rdspread"); if (!sp || !old || matchMedia("(prefers-reduced-motion: reduce)").matches || !sp.animate) return;
  const two = rdTwo(), D = 680, ease = "cubic-bezier(.4,.1,.25,1)", W = old.w, Hh = old.h;
  // a piece of a snapshot: the given half (or all) of a spread, clipped to that half
  const piece = (snap, side, back) => { const f = document.createElement("div"); f.className = "leafface" + (back ? " back" : "");
    const inner = snap.cloneNode(true); inner._tops = snap._tops; inner.style.cssText = `position:absolute;top:0;width:${W}px;height:${Hh}px;left:${side === "r" ? -W / 2 : 0}px;margin:0;box-shadow:none`;
    f.appendChild(inner); const tops = snap._tops || []; requestAnimationFrame(() => inner.querySelectorAll(".tpage").forEach((p, i) => { p.scrollTop = tops[i] || 0; })); return f; };
  const now = rdSnap().node;
  const layer = (cls, child) => { const d = document.createElement("div"); d.className = cls; d.appendChild(child); sp.appendChild(d); return d; };
  let under, leaf, frames;
  if (!two) {
    if (dir > 0) { leaf = document.createElement("div"); leaf.className = "leaf full"; leaf.style.transformOrigin = "left center"; leaf.appendChild(piece(old.node, "l")); leaf.appendChild(piece(now, "l", true)); sp.appendChild(leaf);
      frames = [{ transform: "perspective(1800px) rotateY(0deg)" }, { transform: "perspective(1800px) rotateY(-180deg)" }]; }
    else { under = layer("leafunder full", piece(old.node, "l")); leaf = document.createElement("div"); leaf.className = "leaf full"; leaf.style.transformOrigin = "left center"; leaf.appendChild(piece(now, "l")); leaf.appendChild(piece(old.node, "l", true)); sp.appendChild(leaf);
      frames = [{ transform: "perspective(1800px) rotateY(-180deg)" }, { transform: "perspective(1800px) rotateY(0deg)" }]; }
  } else if (dir > 0) {
    under = layer("leafunder left", piece(old.node, "l"));
    leaf = document.createElement("div"); leaf.className = "leaf right"; leaf.style.transformOrigin = "left center";
    leaf.appendChild(piece(old.node, "r")); leaf.appendChild(piece(now, "l", true)); sp.appendChild(leaf);
    frames = [{ transform: "perspective(2400px) rotateY(0deg)" }, { transform: "perspective(2400px) rotateY(-180deg)" }];
  } else {
    under = layer("leafunder right", piece(old.node, "r"));
    leaf = document.createElement("div"); leaf.className = "leaf left"; leaf.style.transformOrigin = "right center";
    leaf.appendChild(piece(old.node, "l")); leaf.appendChild(piece(now, "r", true)); sp.appendChild(leaf);
    frames = [{ transform: "perspective(2400px) rotateY(0deg)" }, { transform: "perspective(2400px) rotateY(180deg)" }];
  }
  const shade = document.createElement("div"); shade.className = "leafshade"; leaf.appendChild(shade);
  shade.animate([{ opacity: 0 }, { opacity: .35, offset: .5 }, { opacity: 0 }], { duration: D, easing: ease });
  const a = leaf.animate(frames, { duration: D, easing: ease, fill: "both" });
  const done = () => { leaf.remove(); if (under) under.remove(); }; a.onfinish = done; a.oncancel = done;
}
function rdGo(ch, sp, dir) {
  const old = rdSnap();
  RD.ch = ch; RD.sp = sp; RD.list = false; rdDraw();
  if (dir) rdTurnAnim(old, dir);
}
function rdNext() {
  if (RD.ch === 0) { if (!rdTwo() && RD.sp === 0) return rdGo(0, 1, 1); if (RD.chapters.length) rdGo(1, 0, 1); return; }
  if (RD.ch < RD.chapters.length) rdGo(RD.ch + 1, 0, 1);
}
function rdPrev() {
  if (RD.ch === 0) { if (RD.sp > 0) rdGo(0, 0, -1); return; }
  if (RD.ch === 1) return rdGo(0, rdTwo() ? 0 : 1, -1);
  rdGo(RD.ch - 1, 0, -1);
}
// Go to a heading (from the contents, or a link to it): its chapter, and the spread it falls on.
function rdGoTo(hid) {
  const i = RD.chapters.findIndex(c => c.nodes.some(n => n.id === hid || (n.querySelector && n.querySelector("#" + CSS.escape(hid)))));
  if (i < 0) return false;
  if (RD.list) { RD.list = false; document.getElementById("rdwrap").classList.remove("listopen"); }
  if (RD.ch !== i + 1) rdGo(i + 1, 0, i + 1 > RD.ch ? 1 : -1);
  const el = document.getElementById(hid), page = el && el.closest(".tpage");
  if (page) page.scrollTop = Math.max(0, el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - 24);
  return true;
}
function rdAction(a, el) {
  if (a === "rdnext") rdNext();
  else if (a === "rdprev") rdPrev();
  else if (a === "rdch") { const ch = +el.dataset.v; if (ch !== RD.ch || RD.sp) rdGo(ch, 0, ch >= RD.ch ? 1 : -1); else { RD.list = false; rdDraw(); } }
  else if (a === "rdhead") rdGoTo(el.dataset.v);
  else if (a === "rdlist") { RD.list = !RD.list; rdDraw(); }
  else return false;
  return true;
}
document.addEventListener("keydown", ev => {
  if (route().v !== "book" || !document.getElementById("rdwrap") || ev.target.closest("input, textarea, select, [contenteditable]") || !$("#modal").hidden) return;
  if (ev.key === "ArrowRight" || ev.key === "PageDown") { ev.preventDefault(); rdNext(); }
  else if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); rdPrev(); }
  else if (ev.key === "Escape") { if (RD.list) { RD.list = false; rdDraw(); } else location.hash = "books"; }
});
(() => { let x0 = null, y0 = 0;
  document.addEventListener("touchstart", ev => { const p = ev.target.closest && ev.target.closest("#rdspread"); x0 = p ? ev.touches[0].clientX : null; y0 = p ? ev.touches[0].clientY : 0; }, { passive: true });
  document.addEventListener("touchend", ev => { if (x0 == null) return; const t = ev.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? rdNext : rdPrev)(); }, { passive: true });
})();
let RD_RT = 0, RD_TWO = null; window.addEventListener("resize", () => { if (route().v !== "book") return; clearTimeout(RD_RT); RD_RT = setTimeout(() => { if (RD_TWO !== rdTwo()) { RD_TWO = rdTwo(); render(); } }, 150); });
