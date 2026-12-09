// The PC layout (desk scenes, two-page books) on any screen 820px or wider, and also on a mouse-driven screen down
// to 600px (a half-screen window or the side panel on a PC). Touch screens under 820px get the phone layout.
const benchWide = () => matchMedia("(min-width: 820px)").matches || (!matchMedia("(pointer: coarse)").matches && matchMedia("(min-width: 600px)").matches);
// ===== The bestiary as a workbench =====
// A wooden table with a leather book for each creature category (a tag ticked "Creature category" in its editor;
// a creature with no category goes in "Uncatalogued"). Hover a book and it lifts and glows; click it and it comes up,
// flips open, and fills most of the screen: picture and lore on the left page, stat block on the right, each page
// scrolling on its own, and the book's creatures down the right edge as torn scraps of paper.
// The filters (search, sort, tags, books, stat blocks, materials, lore, normal/unique/boss) sit above the table as
// before; while any are set, a glowing "Search results" book holds what they find. Inside a book the same filters
// work on that book alone. On a phone the book shows one page at a time (flip with the corner tab or a swipe), and the
// creature list slides in from the edge.

// ----- categories -----
const BENCH_PAL = ["#b5523b", "#4f8a5b", "#5674b8", "#9a5bb0", "#c08a3e", "#3f9a9a", "#b84a74", "#7a8a3a", "#8a6a4a", "#5a6ab0"];
function benchCats() { return [...S.tags.entries()].filter(([, t]) => t && t.book === true).map(([s]) => s).sort((a, b) => byName(tagName(a), tagName(b))); }
function benchColor(slug) {
  const t = S.tags.get(slug); if (t && /^#[0-9a-f]{6}$/i.test(t.color || "")) return t.color;
  let h = 0; for (const c of String(slug)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return BENCH_PAL[h % BENCH_PAL.length];
}
// The first time (no tag has said either way yet), the top-level tags that hold creatures become categories, except
// ones that describe a trait rather than a kind of creature. From then on the tick box on each tag decides.
let BENCH_MIGRATED = false;
function benchMigrate() {
  if (BENCH_MIGRATED || READONLY || !S.db || !S.loaded.tags || !S.loaded.entries || !S.tags.size) return;
  if ([...S.tags.values()].some(t => t && "book" in t)) { BENCH_MIGRATED = true; return; }
  BENCH_MIGRATED = true;
  const trait = /paraly|shapeshift|venom|poison|undead-?trait|flying|aquatic|swarm/i;
  const has = new Set(); S.entries.forEach(e => { if (e.type === "creature") (e.tags || []).forEach(t => { has.add(t); ancestors(t).forEach(a => has.add(a)); }); });
  [...S.tags.keys()].filter(s => !tagParent(s) && has.has(s) && !trait.test(s) && !trait.test(tagName(s)))
    .forEach(s => S.db.doc("tags/" + s).set(Object.assign({}, S.tags.get(s), { book: true })).catch(() => {}));
}

// ----- which creatures -----
function benchData() {
  const f = S.filter, B = S.beast;
  const allC = [...S.entries.entries()].filter(([, e]) => e.type === "creature" && (!READONLY || !e.hidden));
  const hasMat = e => Array.isArray(e.loot) && e.loot.some(x => x && (x.n || x.name || x.ref));
  const tri = (v, yes) => !v || (v === 1 ? yes : !yes);
  const books = [...S.books.entries()].filter(([, b]) => !READONLY || !b.hidden).map(([bid, b]) => ({ bid, title: b.title || "Untitled book", ids: new Set(embedIds(b.body)) }));
  const inBook = (id, e, bk) => e.source === bk.bid || bk.ids.has(id);
  const bookOpts = books.map(bk => Object.assign(bk, { n: allC.filter(([id, e]) => inBook(id, e, bk)).length })).filter(bk => bk.n).sort((a, b) => byName(a.title, b.title));
  if (B.book && B.book !== "__none" && !bookOpts.some(bk => bk.bid === B.book)) B.book = "";
  const bookOk = (id, e) => !B.book || (B.book === "__none" ? !books.some(bk => inBook(id, e, bk)) : inBook(id, e, books.find(bk => bk.bid === B.book)));
  const pass = ([id, e]) => entryMatches(e, f, "creature") && tri(B.sbOnly, !!e.statblock) && tri(B.mat, hasMat(e)) && tri(B.lore, !!String(e.body || "").trim()) && (!B.track || (isBehemoth(e) && tri(B.track, bhHasTrack(e)))) && bookOk(id, e) && (READONLY || rankOk(e, B.rank));
  const sorters = {
    name: (a, b) => byName(a[1].title, b[1].title),
    cr: (a, b) => crNum((b[1].statblock || {}).cr) - crNum((a[1].statblock || {}).cr) || byName(a[1].title, b[1].title),
    hp: (a, b) => hpNum((b[1].statblock || {}).hp) - hpNum((a[1].statblock || {}).hp) || byName(a[1].title, b[1].title)
  };
  const cats = benchCats(), inCat = (e, s) => entryHasTagDeep(e, s);
  const filtering = !!(f.q || f.tags.size || B.sbOnly || B.mat || B.lore || B.track || B.book || B.rank);
  const tomes = cats.map(s => ({ key: s, title: tagName(s), color: benchColor(s), all: allC.filter(([, e]) => inCat(e, s)) }))
    .concat([{ key: "__uncat", title: "Uncatalogued", color: "#7d6a55", all: allC.filter(([, e]) => !cats.some(s => inCat(e, s))) }])
    .filter(t => t.all.length);
  const found = { key: "__found", title: "Search results", color: "#c9a25a", all: allC.filter(pass), found: true };
  return { allC, bookOpts, pass, sort: sorters[B.sort] || sorters.name, tomes, found, filtering };
}

// ----- the filters bar (above the table, and in compact form above a book's list) -----
function benchTools(D, compact) {
  const f = S.filter, B = S.beast;
  const active = [...f.tags].map(s => `<button class="tag on" data-act="ftag" data-v="${esc(s)}" title="Remove filter">${esc(tagName(s))} ✕</button>`).join("");
  const search = `<label class="search"><span class="sr">Search creatures</span><input id="libq" type="search" placeholder="${compact ? "Search this book" : "Search all creatures"}" value="${esc(f.q)}" data-input="libq"></label>`;
  const sort = `<label class="bsort"><span class="sr">Sort by</span><select id="bsort" data-input="bsort"><option value="name"${B.sort === "name" ? " selected" : ""}>${compact ? "A to Z" : "Sort: A to Z"}</option><option value="cr"${B.sort === "cr" ? " selected" : ""}>${compact ? "Challenge" : "Sort: Challenge, highest first"}</option><option value="hp"${B.sort === "hp" ? " selected" : ""}>${compact ? "Hit points" : "Sort: Hit points, highest first"}</option></select></label>`;
  const tags = `<details class="filterpop" id="beasttags"${B.tagsOpen ? " open" : ""}><summary class="btn ghost">Tags${f.tags.size ? ` (${f.tags.size})` : ""}</summary><div class="pop">${tagPickerHtml(f, "creature")}</div></details>`;
  const bbook = D.bookOpts.length ? `<label class="bbook"><span class="sr">Book</span><select data-input="bbook"><option value="">All books</option>${D.bookOpts.map(bk => `<option value="${esc(bk.bid)}"${B.book === bk.bid ? " selected" : ""}>${esc(bk.title)} (${bk.n})</option>`).join("")}<option value="__none"${B.book === "__none" ? " selected" : ""}>Not in any book</option></select></label>` : "";
  const tris = triBtn("bsbonly", B.sbOnly, "stat blocks") + triBtn("bmat", B.mat, "materials") + triBtn("blore", B.lore, "lore") + triBtn("btrack", B.track, "tracking score");
  const nTri = [B.sbOnly, B.mat, B.lore, B.track].filter(Number).length;
  const fbox = `<details class="filterpop" id="beastflt"${B.fltOpen ? " open" : ""}><summary class="btn ghost">Filters${nTri ? ` (${nTri})` : ""}</summary><div class="pop fltpop"><p class="fltnote">Click to switch: either, with, without. Tracking score is for behemoths.</p><div class="tltris">${tris}</div></div></details>`;
  const ranks = rankBtnsHtml(B.rank, v => D.allC.filter(([, e]) => rankOk(e, v)).length);
  const clear = D.filtering ? ` <button class="btn ghost small" data-act="fclear">Clear</button>` : "";
  if (compact) return `<div class="tltools">${search}<div class="tlrow">${sort}<details class="filterpop tlmore"${B.moreOpen ? " open" : ""} id="tlmore"><summary class="btn ghost small">Filters${D.filtering ? " •" : ""}</summary><div class="pop tlpop">${tags}${bbook}<div class="tltris">${tris}</div>${ranks}${active ? `<p class="tlactive">${active}</p>` : ""}${clear}</div></details></div></div>`;
  return `<div class="benchbar"><div class="libhead">
      <div class="bbtitle"><h1>Bestiary</h1><span class="muted">${D.allC.length} creatures in ${D.tomes.length} book${D.tomes.length === 1 ? "" : "s"}</span></div>
      <div class="btools">${search}${sort}${tags}${bbook}${fbox}</div>
      ${ranks}
      ${D.filtering ? `<p class="muted">${D.found.all.length} found ${active}${clear}</p>` : ""}
    </div></div>`;
}

// ----- the table -----
function benchBookHtml(t, i) {
  return `<button type="button" class="tbook${t.found ? " found" : ""}" data-act="benchopen" data-v="${esc(t.key)}" style="--bc:${t.color};--tilt:${((i * 37) % 7 - 3) * 0.6}deg" aria-label="Open ${esc(t.title)} (${t.all.length} creature${t.all.length === 1 ? "" : "s"})">
    <span class="tbcover"><span class="tbetch" aria-hidden="true"></span><span class="tbtitle">${esc(t.title)}</span><span class="tbcount">${t.all.length} creature${t.all.length === 1 ? "" : "s"}</span></span>
    <span class="tbpages" aria-hidden="true"></span></button>`;
}
function viewBestiary() {
  if (!S.loaded.entries && !S.offline) return loadingOr(false);
  benchMigrate();
  const D = benchData(), B = S.beast;
  if (B.tome) { const t = B.tome === "__found" ? D.found : D.tomes.find(x => x.key === B.tome); if (t) return benchTomeHtml(D, t); B.tome = null; }
  // While filtering, the search results book lies big in the middle, with the others pushed to either side.
  const half = Math.ceil(D.tomes.length / 2), books = D.filtering
    ? `<div class="tbooks withfound"><div class="tbside l">${D.tomes.slice(0, half).map((t, i) => benchBookHtml(t, i + 1)).join("")}</div><div class="tbmid">${benchBookHtml(D.found, 0)}</div><div class="tbside r">${D.tomes.slice(half).map((t, i) => benchBookHtml(t, i + half + 1)).join("")}</div></div>`
    : `<div class="tbooks">${D.tomes.map(benchBookHtml).join("")}</div>`;
  return `<section class="bench">
    ${benchTools(D, false)}
    <div class="benchtop">${D.allC.length ? `${books}
      ${!READONLY && !benchCats().length ? `<p class="benchnote">Tick <b>Creature category</b> on a tag (in its editor) to give it a book.</p>` : ""}` : `<div class="benchnote">No creatures yet.</div>`}</div>
  </section>`;
}

// ----- an open book -----
function benchTomeHtml(D, t) {
  const B = S.beast, list = t.found ? D.found.all.slice() : t.all.filter(D.pass);
  list.sort(D.sort);
  const sel = list.some(([id]) => id === B.sel) ? B.sel : (list[0] || [])[0];
  B.sel = sel; BENCH_ORDER = list.map(([id]) => id);
  const e = sel && S.entries.get(sel), wide = benchWide(), page = B.page === "r" ? "r" : "l";
  const scraps = list.map(([id, c], i) => { const sb = c.statblock;
    return `<button type="button" class="scrap s${i % 4}${id === sel ? " on" : ""}${isBossCreature(c) ? " boss" : isUniqueCreature(c) ? " uniq" : ""}" data-act="benchsel" data-id="${esc(id)}">
      <span class="scn">${esc(c.title)}${c.hidden && !READONLY ? ` <small class="dmonly">DM only</small>` : ""}</span>
      <span class="scs">${sb ? `CR ${esc(firstWord(sb.cr) || "—")} · AC ${esc(firstWord(sb.ac) || "—")} · HP ${esc(firstWord(sb.hp) || "—")}` : c.body ? "Lore only" : "Not written yet"}</span></button>`; }).join("");
  const left = e ? `<div class="tphead"><h2${isBossCreature(e) ? ` class="bosstitle"` : isUniqueCreature(e) ? ` class="uqtitle"` : ""}>${esc(e.title)}${rankPills(e)}</h2>
      <div class="tags">${(e.tags || []).map(s => tagChip(s)).join("")}</div>
      <div class="tpacts">${!READONLY ? (e.fromBook && S.books.get(e.fromBook) ? `<button class="btn ghost small" data-act="editinbook" data-id="${esc(sel)}">Edit in the book</button>` : `<button class="btn ghost small" data-act="edit" data-id="${esc(sel)}">Edit</button>`) + `<button class="btn ghost small tpdel" data-act="del" data-id="${esc(sel)}">Delete</button>` : ""}</div></div>
    ${e.image ? `<div class="tpimg">${imageHtml(e.image, e.title, sel)}</div>` : !READONLY && S.assets ? `<div class="tpimg empty"><button class="btn ghost small" data-act="portrait" data-id="${esc(sel)}">Add a picture</button></div>` : ""}
    ${e.body && e.body.trim() ? `<div class="prose">${md(e.body, { entryId: sel })}</div>` : `<p class="tpnone">No lore written yet.</p>`}
    ${bhCardHtml(e)}
    ${lootHtml(e.loot, "Harvest table", creatureSizeNum(e), e)}
    ${benchRelHtml(sel, e)}` : `<p class="tpnone">${list.length ? "" : "No creatures here match."}</p>`;
  const right = e ? (e.statblock ? `<div class="tpsb">${statBlockHtml(e.statblock, e.title, "core")}</div>${e.statblock.features ? featuresHtml(e.statblock, sel) : ""}` : `<p class="tpnone">No stat block yet.</p>`)
    + ssEntryHtml(sel, e) + (typeof fxCreatureHtml === "function" && !READONLY ? fxCreatureHtml(sel, e) : "") : "";
  return `<section class="bench open${wide ? "" : " narrow"}">
    <div class="benchtop">
      <div class="tomewrap${B.listOpen ? " listopen" : ""}">
        <div class="tome" id="tome" style="--bc:${t.color}">
          <button type="button" class="tclose" data-act="benchclose" aria-label="Close the book">✕ <span>Back to the table</span></button>
          <div class="tbooktitle">${esc(t.title)}</div>
          <div class="tspread${wide ? "" : " p-" + page}">
            <article class="tpage tl" id="tpl">${left}</article>
            <article class="tpage tr" id="tpr">${right}</article>
          </div>
          ${wide || !e ? "" : `<button type="button" class="tflip" data-act="benchflip" aria-label="Turn to the ${page === "l" ? "stat block" : "picture and lore"}">${page === "l" ? "Stat block ›" : "‹ Lore"}</button>`}
          ${e ? (() => { const at = list.findIndex(([id]) => id === sel), pv = list[at - 1], nx = list[at + 1]; return tNavHtml(pv && pv[1].title, nx && nx[1].title, "benchstep", `${at + 1} of ${list.length}`); })() : ""}
          <div class="tcover" aria-hidden="true"><span class="tbetch"></span><span class="tbtitle">${esc(t.title)}</span></div>
        </div>
        <aside class="tlist" aria-label="Creatures in ${esc(t.title)}">
          ${benchTools(D, true)}
          <p class="tlcount">${list.length} of ${t.all.length}</p>
          <div class="scraps" id="scraps">${scraps || `<p class="tpnone">No creatures match.</p>`}</div>
        </aside>
        ${wide ? "" : `<button type="button" class="tltab" data-act="benchlist">${B.listOpen ? "✕" : `Creatures (${list.length})`}</button>`}
      </div>
    </div>
  </section>`;
}

// ----- after drawing: keep scroll places, play the opening -----
const BENCH_KEEP = {};
function benchBefore() { ["tpl", "tpr", "scraps"].forEach(id => { const el = document.getElementById(id); if (el) BENCH_KEEP[id] = el.scrollTop; }); BENCH_KEEP.key = (S.beast.tome || "") + "|" + (S.beast.sel || "");
  // (what the pages showed, for the page that turns over)
  const sp = document.querySelector(".tspread"), l = document.getElementById("tpl"), r = document.getElementById("tpr");
  BENCH_OLD = sp ? { l: l && l.innerHTML, r: r && r.innerHTML, ls: l ? l.scrollTop : 0, rs: r ? r.scrollTop : 0, page: sp.classList.contains("p-r") ? "r" : "l" } : null; }
let BENCH_OLD = null;
// Turn a page: the old page lifts at its edge and swings over the spine, its back carrying the new facing page.
// Forward (a creature further down the list, or on to the stat block) turns a right-hand page leftwards; back turns a
// left-hand page rightwards. On a phone (one page) the old page swings away to the left, or the new one swings in.
function benchTurn(dir, opts) {
  opts = opts || {};
  const sp = document.querySelector(".tspread"), O = BENCH_OLD; if (!sp || !O) return;
  const narrow = sp.closest(".bench.narrow"), D = opts.dur || 720, ease = "cubic-bezier(.4,.1,.25,1)";
  const face = (cls, html, scroll, back) => { const f = document.createElement("div"); f.className = "tpage leafface " + cls + (back ? " back" : ""); f.innerHTML = html || ""; requestAnimationFrame(() => { f.scrollTop = scroll || 0; }); return f; };
  const layer = (side, html, scroll) => { const u = document.createElement("div"); u.className = "leafunder " + side; u.appendChild(face(side === "full" ? "tl" : side === "left" ? "tl" : "tr", html, scroll)); sp.appendChild(u); return u; };
  const leafOf = (side, origin) => { const lf = document.createElement("div"); lf.className = "leaf " + side; lf.style.transformOrigin = origin; sp.appendChild(lf); return lf; };
  let under, leaf, frames;
  if (narrow) {
    const oldHtml = O.page === "r" ? O.r : O.l, oldScroll = O.page === "r" ? O.rs : O.ls;
    const cur = document.getElementById((opts.page || S.beast.page) === "r" ? "tpr" : "tpl");
    if (dir > 0) { under = null; leaf = leafOf("full", "left center"); leaf.appendChild(face("tl", oldHtml, oldScroll)); leaf.appendChild(face("tr", "", 0, true));
      frames = [{ transform: "perspective(1800px) rotateY(0deg)" }, { transform: "perspective(1800px) rotateY(-180deg)" }]; }
    else { under = layer("full", oldHtml, oldScroll); leaf = leafOf("full", "left center"); leaf.appendChild(face("tl", cur ? cur.innerHTML : "", 0)); leaf.appendChild(face("tr", "", 0, true));
      frames = [{ transform: "perspective(1800px) rotateY(-180deg)" }, { transform: "perspective(1800px) rotateY(0deg)" }]; }
  } else if (dir > 0) {
    under = layer("left", O.l, O.ls); leaf = leafOf("right", "left center");
    leaf.appendChild(face("tr", O.r, O.rs)); leaf.appendChild(face("tl", (document.getElementById("tpl") || {}).innerHTML, 0, true));
    frames = [{ transform: "perspective(2400px) rotateY(0deg)" }, { transform: "perspective(2400px) rotateY(-180deg)" }];
  } else {
    under = layer("right", O.r, O.rs); leaf = leafOf("left", "right center");
    leaf.appendChild(face("tl", O.l, O.ls)); leaf.appendChild(face("tr", (document.getElementById("tpr") || {}).innerHTML, 0, true));
    frames = [{ transform: "perspective(2400px) rotateY(0deg)" }, { transform: "perspective(2400px) rotateY(180deg)" }];
  }
  const shade = document.createElement("div"); shade.className = "leafshade"; leaf.appendChild(shade);
  shade.animate([{ opacity: 0 }, { opacity: .35, offset: .5 }, { opacity: 0 }], { duration: D, easing: ease });
  const a = leaf.animate(frames, { duration: D, easing: ease, fill: "both" });
  const done = () => { leaf.remove(); if (under) under.remove(); };
  a.onfinish = done; a.oncancel = done;
}
function benchAfter() {
  document.body.classList.toggle("benchmode", route().v === "bestiary");
  const top = document.querySelector(".top"); if (top) document.documentElement.style.setProperty("--toph", top.offsetHeight + "px");
  if (route().v !== "bestiary") return;
  const B = S.beast, key = (B.tome || "") + "|" + (B.sel || "");
  if (BENCH_KEEP.key === key && !B.anim) ["tpl", "tpr", "scraps"].forEach(id => { const el = document.getElementById(id); if (el && BENCH_KEEP[id]) el.scrollTop = BENCH_KEEP[id]; });
  else if (BENCH_KEEP.key && BENCH_KEEP.key.split("|")[0] === B.tome) { const sc = document.getElementById("scraps"); if (sc && BENCH_KEEP.scraps) sc.scrollTop = BENCH_KEEP.scraps; }
  const tome = document.getElementById("tome");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (tome && B.anim && !still && tome.animate) {
    const a = B.anim, r = tome.getBoundingClientRect(), cover = tome.querySelector(".tcover");
    // Come up from where the book lay on the table (as the closed right-hand half), then swing the cover open.
    const half = tome.querySelector(".tr") ? tome.querySelector(".tspread").getBoundingClientRect() : r;
    const tx = half.left + half.width * (benchWide() ? 0.75 : 0.5), ty = half.top + half.height / 2;
    const sx = a.w / (benchWide() ? half.width / 2 : half.width), sy = a.h / half.height;
    tome.animate([{ transform: `translate(${a.x + a.w / 2 - tx}px, ${a.y + a.h / 2 - ty}px) scale(${sx}, ${sy})`, opacity: .9 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" });
    if (cover) { cover.style.display = "flex"; const an = cover.animate([{ transform: "perspective(2200px) rotateY(0deg)" }, { transform: "perspective(2200px) rotateY(-178deg)" }], { duration: 650, delay: 380, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" }); an.onfinish = () => { cover.style.display = "none"; }; }
    tome.querySelectorAll(".tpage").forEach(p => p.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 900, easing: "ease-out" }));
  } else if (tome && B.turn && !still && tome.animate) benchTurn(B.turn);
  B.anim = null; B.turn = false;
}

// ----- clicks -----
function benchAction(a, el) {
  const B = S.beast;
  if (a === "benchopen") { const r = el.getBoundingClientRect(); B.anim = { x: r.left, y: r.top, w: r.width, h: r.height }; B.tome = el.dataset.v; B.sel = null; B.page = "l"; B.listOpen = false; B.moreOpen = false; window.scrollTo(0, 0); render(); }
  else if (a === "benchclose") { B.tome = null; B.listOpen = false; render(); }
  else if (a === "benchsel") { if (B.sel !== el.dataset.id) { const ids = [...document.querySelectorAll(".scrap")].map(x => x.dataset.id); B.turn = ids.indexOf(el.dataset.id) < ids.indexOf(B.sel) ? -1 : 1; B.sel = el.dataset.id; B.page = "l"; BENCH_KEEP.tpl = BENCH_KEEP.tpr = 0; } B.listOpen = false; render(); const l = document.getElementById("tpl"), r = document.getElementById("tpr"); if (l) l.scrollTop = 0; if (r) r.scrollTop = 0; }
  else if (a === "benchstep") benchStep(Number(el.dataset.v), true);
  else if (a === "benchflip") { B.page = B.page === "r" ? "l" : "r"; B.turn = B.page === "r" ? 1 : -1; render(); }
  else if (a === "benchlist") { B.listOpen = !B.listOpen; render(); }
  else return false;
  return true;
}
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && route().v === "bestiary" && S.beast.tome && $("#modal").hidden && !document.querySelector("#beasttags[open], #tlmore[open]")) { if (S.beast.listOpen) S.beast.listOpen = false; else S.beast.tome = null; render(); } });
// Swipe the page on a phone to turn it.
(() => { let x0 = null, y0 = 0;
  document.addEventListener("touchstart", ev => { const p = ev.target.closest && ev.target.closest(".bench.narrow .tspread"); x0 = p ? ev.touches[0].clientX : null; y0 = p ? ev.touches[0].clientY : 0; }, { passive: true });
  document.addEventListener("touchend", ev => { if (x0 == null) return; const t = ev.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const want = dx < 0 ? "r" : "l";
      if ((S.beast.page === "r" ? "r" : "l") !== want) { S.beast.page = want; S.beast.turn = want === "r" ? 1 : -1; render(); }
      else benchStep(dx < 0 ? 1 : -1, false); } }, { passive: true });
})();

// Connected lore and "Mentioned in" at the foot of a creature's left page, folded away.
function benchRelHtml(id, e) {
  const R = entryRelHtml(id, e), src = sourceLine(e) + inBooksLine(id);
  if (!R.sections && !R.backlinks.length && !src.trim()) return "";
  return `<div class="tprel">
    ${R.sections ? `<details class="tprelbox"><summary>Connected lore <span>${R.n}</span></summary>${R.sections}</details>` : ""}
    ${R.backlinks.length ? `<p class="tpment"><span>Mentioned in</span> ${R.backlinks.map(([oid, o]) => `<a href="#entry-${oid}" class="flink">${esc(o.title)}</a>`).join("")}</p>` : ""}
    ${src}</div>`;
}
// Open the bestiary book that holds this creature, on its page (every link to a creature comes here).
function benchGoTo(id) {
  const e = S.entries.get(id); if (!e) return;
  const B = S.beast; let D = benchData();
  if (!D.pass([id, e])) { S.filter = { types: new Set(), tags: new Set(), q: "", mode: S.filter.mode }; Object.assign(B, { sbOnly: 0, mat: 0, lore: 0, track: 0, book: "", rank: "" }); D = benchData(); }
  const t = D.tomes.find(x => x.all.some(([cid]) => cid === id));
  B.tome = t ? t.key : null; B.sel = id; B.page = "l"; B.listOpen = false; B.anim = null;
  window.scrollTo(0, 0);
}

// ----- stepping through a book's entries -----
let BENCH_ORDER = [];
// The bar under a book's pages: "‹ View <previous>" and "View <next> ›" (PC; phones swipe on past the page).
function tNavHtml(prev, next, act, count) {
  if (!prev && !next) return "";
  return `<nav class="tnav" aria-label="Other entries">${prev ? `<button type="button" class="tnavb p" data-act="${act}" data-v="-1">‹ View ${esc(prev)}</button>` : "<span></span>"}<span class="tnavc">${esc(count || "")}</span>${next ? `<button type="button" class="tnavb n" data-act="${act}" data-v="1">View ${esc(next)} ›</button>` : "<span></span>"}</nav>`;
}
// Next or previous creature in the book's list. A swipe past the stat block goes on to the next creature's lore,
// and back past the lore to the previous creature's stat block.
function benchStep(d, whole) {
  const B = S.beast, at = BENCH_ORDER.indexOf(B.sel), to = at + d;
  if (at < 0 || to < 0 || to >= BENCH_ORDER.length) return;
  B.sel = BENCH_ORDER[to]; B.page = whole || d > 0 ? "l" : "r"; B.turn = d; BENCH_KEEP.tpl = BENCH_KEEP.tpr = 0; render();
}
