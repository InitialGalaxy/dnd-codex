// ===== Items as a blacksmith's workshop =====
// The Items page is a workshop: three catalogues stand on the workbench (Weapons, Armour, Items), the crate of
// monster parts sits under the bench, and the plans for vehicles are pinned to the wall. The filters (search,
// magical or mundane, rarity, who holds it) sit above, as in the bestiary; while any are set, a glowing "Found" bin
// takes the middle with a slip for each match, the catalogues with matches show how many, and the rest go dark.
// A catalogue (or the bin) opens like a bestiary book: mundane items on the left page, magical on the right, each page
// with its own search and scrolling on its own, every item a card that opens its page. On a phone it's one page at a
// time, turned with the corner tab or a swipe.

const WS_RAR = { "": "#c9b48a", common: "#c9c2b2", uncommon: "#4fbf6a", rare: "#6aa0f0", "very rare": "#b48ae8", legendary: "#f0a24e", artifact: "#e2725b", unique: "#e0b93a", divine: "#f3e2a0" };
const WS_CATS = [
  { key: "weapon", title: "Weapons", color: "#3a4a5e", cls: "w" },
  { key: "armour", title: "Armour", color: "#7a2a22", cls: "a" },
  { key: "item", title: "Items", color: "#8a6a3e", cls: "i" }
];
const wsRar = e => String((e.item && e.item.rarity) || "").trim().toLowerCase();
const wsColor = e => WS_RAR[wsRar(e)] || WS_RAR[""];

function wsData() {
  const I = S.items, q = String(I.q || "").trim().toLowerCase();
  const all = [...S.entries.entries()].filter(([, e]) => e.type === "item");
  const parts = all.filter(([, e]) => isHarvest(e)), vehs = all.filter(([, e]) => isVehicle(e));
  const items = all.filter(([, e]) => !isHarvest(e) && !isVehicle(e));
  const holders = [...new Set(items.map(([, e]) => (e.item && e.item.holder) || "").filter(Boolean))].sort(byName);
  if (I.holder && !holders.includes(I.holder)) I.holder = "";
  const magOk = e => !I.magic || (I.magic === "magical" ? isMagical(e) : !isMagical(e));
  const rarOk = e => !I.rarity || (I.rarity === "none" ? !wsRar(e) : wsRar(e) === I.rarity);
  const pass = ([, e]) => magOk(e) && rarOk(e) && (!I.holder || (e.item && e.item.holder) === I.holder) && itemMatchesQ(e, q);
  const filtering = !!(q || I.magic === "magical" || I.magic === "mundane" || I.rarity || I.holder);
  const found = items.filter(pass).sort((a, b) => byName(a[1].title, b[1].title));
  const cats = WS_CATS.map(c => { const list = items.filter(([, e]) => itemKind(e) === c.key);
    return Object.assign({}, c, { all: list, magical: list.filter(([, e]) => isMagical(e)).length, hits: list.filter(pass).length }); });
  const rarities = [...RARITIES.filter(Boolean), "none"].filter(r => items.some(([, e]) => r === "none" ? !wsRar(e) : wsRar(e) === r) || r === I.rarity);
  return { all, items, parts, vehs, holders, pass, filtering, found, cats, rarities };
}

// ----- the filters bar -----
function wsTools(D) {
  const I = S.items, mg = I.magic === "magical" || I.magic === "mundane" ? I.magic : "";
  const seg = [["", "All"], ["magical", "✦ Magical"], ["mundane", "Mundane"]].map(([v, l]) => `<button class="${mg === v ? "on" : ""}" data-act="imagic" data-v="${v}" aria-pressed="${mg === v}">${l}</button>`).join("");
  return `<div class="benchbar"><div class="libhead">
      <div class="bbtitle"><h1>Items</h1><span class="muted">${D.items.length} items · ${D.parts.length} materials · ${D.vehs.length} vehicle${D.vehs.length === 1 ? "" : "s"}</span></div>
      <div class="btools wstools">
        <label class="search"><span class="sr">Search items</span><input id="itemq" type="search" placeholder="Search items, e.g. ring, +1, rare, Vakryn" value="${esc(I.q || "")}" autocomplete="off"></label>
        <div class="seg kindseg" role="group" aria-label="Magical or mundane">${seg}</div>
        <label class="bsort"><span class="sr">Rarity</span><select id="irar" data-input="irar"><option value="">Any rarity</option>${D.rarities.map(r => `<option value="${esc(r)}"${I.rarity === r ? " selected" : ""}>${r === "none" ? "No rarity set" : esc(r[0].toUpperCase() + r.slice(1))}</option>`).join("")}</select></label>
        ${D.holders.length ? `<label class="bsort"><span class="sr">Held by</span><select data-input="iholder"><option value="">Held by anyone</option>${D.holders.map(h => `<option value="${esc(h)}"${I.holder === h ? " selected" : ""}>Held by ${esc(h)}</option>`).join("")}</select></label>` : ""}
        ${READONLY ? "" : `<button class="btn" data-act="new" data-type="item">+ New item</button>`}
      </div>
      ${D.filtering ? `<p class="muted">${D.found.length} found <button class="btn ghost small" data-act="wsclear">Clear</button></p>` : ""}
    </div></div>`;
}

// ----- the workshop -----
const WS_EMB = {
  weapon: `<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#c9a227" stroke-width="5" stroke-linecap="round" fill="none"><path d="M20 20 L80 80 M80 20 L20 80"/><path d="M30 74 L26 70 M70 74 L74 70"/></g><circle cx="50" cy="50" r="44" fill="none" stroke="#c9a227" stroke-width="2" opacity=".6"/></svg>`,
  armour: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12 L82 22 V46 C82 66 66 80 50 88 C34 80 18 66 18 46 V22 Z" fill="none" stroke="#d9b45a" stroke-width="5"/><path d="M50 22 V78" stroke="#d9b45a" stroke-width="3" opacity=".7"/></svg>`,
  item: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M28 34 Q28 20 50 20 Q72 20 72 34 L78 82 H22 Z" fill="none" stroke="#3a2410" stroke-width="5" stroke-linejoin="round"/><path d="M40 20 Q50 8 60 20" fill="none" stroke="#3a2410" stroke-width="4"/></svg>`
};
function wsCatHtml(c, D) {
  const dim = D.filtering && !c.hits, hit = D.filtering && c.hits;
  return `<button type="button" class="wscat ${c.cls}${dim ? " dim" : ""}" data-act="wsopen" data-v="${c.key}" aria-label="Open the ${esc(c.title)} catalogue (${c.all.length})">
    <span class="wscover"></span><span class="wspages" aria-hidden="true"></span>
    ${c.cls === "w" ? `<i class="wscorner t"></i><i class="wscorner b"></i>` : c.cls === "a" ? `<i class="wsrivets"></i>` : `<i class="wsstrap"></i>`}
    <span class="wsemb">${WS_EMB[c.key]}</span>
    <span class="wstitle">${esc(c.title)}</span><span class="wssub">${c.all.length} ${c.all.length === 1 ? "entry" : "entries"}${c.magical ? ` · ${c.magical} magical` : ""}</span>
    <span class="wstab">${c.all.length}</span>
    ${hit ? `<span class="wshit">${c.hits} match${c.hits === 1 ? "" : "es"}</span>` : ""}</button>`;
}
function wsCrateHtml(D, side) {
  return `<button type="button" class="wscrate${side ? " side" : ""}" data-act="wsopen" data-v="materials" aria-label="Open the materials (${D.parts.length} monster parts)">
    <span class="straw"></span><span class="cloth"></span><span class="box"></span><span class="band t"></span><span class="band b"></span><span class="rope l"></span><span class="rope r"></span>
    <span class="stencil">Materials</span><span class="chalk">${D.parts.length} monster part${D.parts.length === 1 ? "" : "s"}</span></button>`;
}
function wsFoundHtml(D) {
  const tilt = [-5, 3, -2, 5, -3];
  const slips = D.found.slice(0, 5).map(([, e], i) => { const r = wsRar(e), h = e.item && e.item.holder;
    return `<span class="slip" style="--i:${i};--t:${tilt[i]}deg;--g:${wsColor(e)}">${esc(e.title)}<i>${esc(r ? r[0].toUpperCase() + r.slice(1) : isMagical(e) ? "Magical" : "Mundane")}${h ? " · " + esc(h) : ""}</i><u></u></span>`; }).join("");
  return `<button type="button" class="wsfound" data-act="wsopen" data-v="found" aria-label="Open what was found (${D.found.length})" style="--n:${Math.min(5, D.found.length)}">
    <span class="slips">${slips}</span><span class="bx"></span><span class="band t"></span><span class="band b"></span>
    <span class="plate">Found<small>${D.found.length} item${D.found.length === 1 ? "" : "s"}</small></span>
    <span class="q">${S.items.q ? "“" + esc(S.items.q) + "”" : D.found.length ? "" : "nothing matches"}</span></button>`;
}
function wsPlansHtml(D) {
  return `<button type="button" class="wsplans" data-act="wsopen" data-v="vehicles" aria-label="Open the vehicles (${D.vehs.length})">
    <span class="grid"></span>
    <svg viewBox="0 0 180 140" aria-hidden="true" fill="none" stroke="#e6f0fb" stroke-width="2"><path d="M20 60 H160 V95 H20 Z"/><path d="M30 60 Q90 10 150 60" stroke-dasharray="5 4"/><circle cx="55" cy="108" r="22"/><circle cx="130" cy="108" r="22"/><path d="M55 86 V130 M33 108 H77 M130 86 V130 M108 108 H152"/><path d="M160 80 H178"/><path d="M20 30 H160" stroke-width="1"/><path d="M20 26 V34 M160 26 V34" stroke-width="1"/></svg>
    <span class="pt">Vehicles</span><span class="ps">${D.vehs.length} plan${D.vehs.length === 1 ? "" : "s"} · wagons, ships…</span>
    <i class="pin l"></i><i class="pin r"></i></button>`;
}
function viewItems() {
  if (!S.loaded.entries && !S.offline) return loadingOr(false);
  const D = wsData(), I = S.items;
  if (I.open === "vehicles") return wsVehHtml(D);
  if (I.open === "materials") return wsPartsCrateHtml(D);
  if (I.open) { const c = I.open === "found" ? { key: "found", title: "Found", color: "#9a7a3a", all: D.found } : D.cats.find(x => x.key === I.open); if (c) return wsCatalogueHtml(D, c); I.open = null; }
  const narrow = !benchWide();
  return `<section class="bench ws${narrow ? " narrow" : ""}${D.filtering ? " filtering" : ""}">
    ${wsTools(D)}
    <div class="benchtop wstop"><div class="wsfit" id="wsfit"><div class="wsscene" id="wsscene">
      <div class="wswall"></div><div class="wsbeamh"></div><div class="wsbeam l"></div><div class="wsbeam r"></div><div class="wslamp"><i></i></div><div class="wsfloor"></div>
      <div class="wsforge"><i></i></div>
      <svg class="wsanvil" viewBox="0 0 200 140" aria-hidden="true"><path d="M10 20 H150 Q190 22 196 40 Q170 44 150 48 V62 H130 L120 90 H150 V110 H50 V90 H80 L70 62 H50 V48 Q20 44 10 20 Z" fill="#3c434b" stroke="#1a1d21" stroke-width="2"/><path d="M14 22 H150" stroke="#8a95a3" stroke-width="3"/><rect x="40" y="110" width="120" height="30" fill="#4f3219"/></svg>
      <div class="wsrack"></div>
      <svg class="wstool t1" viewBox="0 0 40 140" aria-hidden="true"><rect x="17" y="30" width="6" height="108" rx="2" fill="#6b4423"/><rect x="4" y="10" width="32" height="24" rx="3" fill="#4b5560"/></svg>
      <svg class="wstool t2" viewBox="0 0 50 150" aria-hidden="true"><path d="M20 10 L14 140 M30 10 L36 140" stroke="#3c434b" stroke-width="6" stroke-linecap="round"/><circle cx="25" cy="12" r="6" fill="#4b5560"/></svg>
      <svg class="wstool t3" viewBox="0 0 40 120" aria-hidden="true"><rect x="17" y="24" width="6" height="94" rx="2" fill="#6b4423"/><path d="M6 8 H34 L28 26 H12 Z" fill="#4b5560"/></svg>
      <svg class="wstool t4" viewBox="0 0 40 110" aria-hidden="true"><path d="M20 4 V100" stroke="#5a3a1c" stroke-width="5"/><path d="M8 4 H32" stroke="#3c434b" stroke-width="8"/></svg>
      <div class="wsleg l"></div><div class="wsleg r"></div><div class="wsstretch"></div><div class="wsbench"></div>
      <div class="wscats">${D.cats.map(c => wsCatHtml(c, D)).join("")}</div>
      ${wsPlansHtml(D)}<div class="wsrolls"><i class="shelf"></i><i class="r1"></i><i class="r2"></i></div>
      ${D.filtering ? wsFoundHtml(D) : ""}${wsCrateHtml(D, D.filtering)}
    </div></div></div>
  </section>`;
}

// ----- an open catalogue -----
function wsFacts(e) {
  const it = e.item || {}, st = it.stats || {}, f = [];
  const dmg = typeof damageParts === "function" ? damageParts(st).map(p => `${p.damage}${p.dtype ? " " + p.dtype : ""}`).join(" + ") : "";
  if (dmg) f.push(`<b class="dmg">${esc(dmg)}</b>`);
  else { const ac = typeof acText === "function" ? acText(st, /shield/i.test(it.category || "")) : ""; if (ac) f.push(`<b class="dmg">AC ${esc(ac)}</b>`); }
  const cost = typeof costText === "function" ? costText(st) : ""; if (cost) f.push(`<b>${esc(cost)}</b>`);
  if (it.holder) f.push(`<b class="who">Held by ${esc(it.holder)}</b>`);
  return f.join("");
}
function wsCardHtml(id, e) {
  const it = e.item || {}, r = wsRar(e), cat = String(it.category || "").trim(), base = String(it.base || "").trim();
  const what = [cat || (isMagical(e) ? "Magic item" : "Item"), base && base.toLowerCase() !== cat.toLowerCase() ? base : ""].filter(Boolean).join(" · ") + (it.attune ? " · attunement" : "");
  const pic = e.image && /^(https?:\/\/|\/_blob\/|images\/|blob:|data:image\/)/i.test(e.image) ? `<span class="thumb"><img src="${esc(e.image)}" alt="" loading="lazy"></span>` : "";
  return `<button type="button" class="icard" data-act="wssel" data-id="${esc(id)}" style="--g:${wsColor(e)}">${pic}
    <span class="ibody"><span class="inm">${esc(e.title)}${r ? `<span class="irb">${esc(r)}</span>` : ""}${e.hidden && !READONLY ? ` <small class="dmonly">DM only</small>` : ""}</span>
    <span class="iwhat">${esc(what)}</span><span class="ifacts">${wsFacts(e)}</span></span><span class="igo" aria-hidden="true">›</span></button>`;
}
function wsPageHtml(side, title, list, c) {
  const k = side === "l" ? "qL" : "qR", q = String(S.items[k] || "").trim().toLowerCase();
  const shown = q ? list.filter(([, e]) => itemMatchesQ(e, q)) : list;
  const noun = c.key === "weapon" ? "weapons" : c.key === "armour" ? "armour" : "items";
  return `<div class="wspage"><div class="wshead"><h2>${title}</h2><span>${shown.length === list.length ? list.length : shown.length + " of " + list.length} ${list.length === 1 ? "entry" : "entries"}</span></div>
    <label class="wsq"><span class="sr">Search ${title.toLowerCase()} ${noun}</span><input id="wsq${side}" type="search" placeholder="Search ${title.toLowerCase()} ${noun}…" value="${esc(S.items[k] || "")}" autocomplete="off"></label>
    <div class="wslist" id="wsl${side}">${shown.map(([id, e]) => wsCardHtml(id, e)).join("") || `<p class="tpnone">${list.length ? "Nothing here matches." : title === "Magical" ? "No magical " + noun + " yet." : "No mundane " + noun + " yet."}</p>`}</div></div>`;
}
function wsCatalogueHtml(D, c) {
  const I = S.items, wide = benchWide(), page = I.side === "r" ? "r" : "l";
  const list = (c.key === "found" ? D.found : c.all.filter(D.pass)).slice().sort((a, b) => byName(a[1].title, b[1].title));
  const mund = list.filter(([, e]) => !isMagical(e)), mag = list.filter(([, e]) => isMagical(e));
  const order = [...mund, ...mag], at = I.sel ? order.findIndex(([id]) => id === I.sel) : -1;
  WS_ORDER = order.map(([id]) => id);
  if (I.sel && at < 0) I.sel = null;
  if (I.sel) {
    const [id, e] = order[at], P = wsItemPages(id, e), prev = order[at - 1], next = order[at + 1];
    return `<section class="bench open wscat-open wsitem-open${wide ? "" : " narrow"}">
    <div class="benchtop"><div class="tomewrap catwrap">
      <div class="tome" id="tome" style="--bc:${c.color}">
        <button type="button" class="tclose" data-act="wsclose" aria-label="Back to the workshop">✕ <span>Back to the workshop</span></button>
        <div class="tbooktitle">${esc(c.title)}</div>
        <button type="button" class="tbmark" data-act="wscat" title="Back to the catalogue" aria-label="Back to the catalogue"></button>
        <div class="tspread${wide ? "" : " p-" + page}">
          <article class="tpage tl${wsRar(e) === "divine" ? " divine" : ""}" id="tpl">${P.l}</article>
          <article class="tpage tr${wsRar(e) === "divine" ? " divine" : ""}" id="tpr">${P.r}</article>
        </div>
        ${wide ? "" : `<button type="button" class="tflip" data-act="wsflip">${page === "l" ? "Details ›" : "‹ Lore"}</button>`}
        ${tNavHtml(prev && prev[1].title, next && next[1].title, "wsstep", `${at + 1} of ${order.length}`)}
      </div>
    </div></div>
  </section>`;
  }
  return `<section class="bench open wscat-open${wide ? "" : " narrow"}">
    <div class="benchtop"><div class="tomewrap catwrap">
      <div class="tome" id="tome" style="--bc:${c.color}">
        <button type="button" class="tclose" data-act="wsclose" aria-label="Back to the workshop">✕ <span>Back to the workshop</span></button>
        <div class="tbooktitle">${esc(c.title)}${D.filtering && c.key !== "found" ? ` <small>(filtered)</small>` : ""}</div>
        <div class="tspread${wide ? "" : " p-" + page}">
          <article class="tpage tl" id="tpl">${wsPageHtml("l", "Mundane", mund, c)}</article>
          <article class="tpage tr" id="tpr">${wsPageHtml("r", "Magical", mag, c)}</article>
        </div>
        ${wide ? "" : `<button type="button" class="tflip" data-act="wsflip">${page === "l" ? `Magical (${mag.length}) ›` : `‹ Mundane (${mund.length})`}</button>`}
        <div class="tcover" aria-hidden="true"><span class="tbetch"></span><span class="tbtitle">${esc(c.title)}</span></div>
      </div>
    </div></div>
  </section>`;
}

// ----- materials and vehicles (their own lists, for now) -----
function wsListHtml(D) {
  const I = S.items, mat = I.open === "materials", q = String(I.q || "").trim().toLowerCase();
  return `<section class="wslistview">
    <div class="libhead">
      <p><button class="btn ghost small" data-act="wsclose">← Back to the workshop</button></p>
      <h1>${mat ? "Materials" : "Vehicles"}</h1>
      <p class="muted">${mat ? `${D.parts.length} harvested part${D.parts.length === 1 ? "" : "s"}` : `${D.vehs.length} vehicle${D.vehs.length === 1 ? "" : "s"}`}${READONLY ? "" : ` · <a href="#" data-act="new" data-type="item">Add one</a>`}</p>
      <label class="search big itemsearch"><span class="sr">Search</span><input id="itemq" type="search" placeholder="Search ${mat ? "materials" : "vehicles"}" value="${esc(I.q || "")}" autocomplete="off"></label>
    </div>
    ${mat ? harvestListHtml(D.parts, q) : vehListHtml(D.vehs, q)}
  </section>`;
}

// ----- after drawing -----
const WS_KEEP = {};
function wsBefore() {
  ["wsll", "wslr"].forEach(id => { const el = document.getElementById(id); if (el) WS_KEEP[id] = el.scrollTop; });
  WS_KEEP.key = S.items.open || "";
}
function wsFit() {
  const fit = document.getElementById("wsfit"), sc = document.getElementById("wsscene"); if (!fit || !sc) return;
  const top = fit.parentElement;
  if (fit.closest(".narrow")) { sc.style.transform = ""; sc.style.width = ""; fit.style.height = ""; top.style.minHeight = ""; return; }
  // The scene fills the screen's height, and the room (wall, beam, floor) carries on out to both edges around it.
  const w = top.clientWidth, h = Math.max(420, window.innerHeight - top.getBoundingClientRect().top);
  const k = Math.max(.45, Math.min(2, w / 1300, h / 820)), sw = Math.max(1300, w / k), spare = sw - 1300;
  sc.style.width = sw + "px"; sc.style.transform = `scale(${k})`; fit.style.width = sw * k + "px"; fit.style.height = 820 * k + "px";
  sc.style.setProperty("--cx", (spare / 2).toFixed(1) + "px"); sc.style.setProperty("--rx", Math.max(0, spare - 30).toFixed(1) + "px");
  top.style.minHeight = Math.max(h, 820 * k) + "px";
  const sl = (w - sw * k) / 2, sx = sl + (spare / 2) * k, px = v => (v * k).toFixed(2) + "px";
  top.style.setProperty("--sl", sl.toFixed(2) + "px"); top.style.setProperty("--sr", (sl + Math.max(0, spare - 30) * k).toFixed(2) + "px");
  [["--k", k], ["--sx", sx.toFixed(2) + "px"], ["--wall", px(540)], ["--beam", px(34)], ["--b64", px(64)], ["--b128", px(128)], ["--b160", px(160)], ["--b80", px(80)]].forEach(([n, v]) => top.style.setProperty(n, v));
}
function wsAfter() {
  if (route().v !== "items") return;
  document.body.classList.toggle("benchmode", S.items.open !== "materials");
  wsFit();
  svgImgFix(document.querySelector(".vehwall"));
  WS_SEEN.c = S.items.csel; WS_SEEN.v = S.items.vsel;
  const I = S.items;
  if (WS_KEEP.key === (I.open || "") && !I.anim) ["wsll", "wslr"].forEach(id => { const el = document.getElementById(id); if (el && WS_KEEP[id]) el.scrollTop = WS_KEEP[id]; });
  const tome = document.getElementById("tome"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (tome && I.anim && !still && tome.animate) {
    const a = I.anim, wide = benchWide(), cover = tome.querySelector(".tcover"), half = tome.querySelector(".tspread").getBoundingClientRect();
    const tx = half.left + half.width * (wide ? .75 : .5), ty = half.top + half.height / 2, sx = a.w / (wide ? half.width / 2 : half.width), sy = a.h / half.height;
    tome.animate([{ transform: `translate(${a.x + a.w / 2 - tx}px, ${a.y + a.h / 2 - ty}px) scale(${sx}, ${sy})`, opacity: .9 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" });
    if (cover) { cover.style.display = "flex"; const an = cover.animate([{ transform: "perspective(2200px) rotateY(0deg)" }, { transform: "perspective(2200px) rotateY(-178deg)" }], { duration: 650, delay: 380, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" }); an.onfinish = () => { cover.style.display = ""; }; }
    tome.querySelectorAll(".tpage").forEach(p => p.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 900, easing: "ease-out" }));
  }
  else if (tome && I.turn && !still && tome.animate) benchTurn(I.turn, { page: I.side === "r" ? "r" : "l", dur: 450 });
  I.anim = null; I.turn = 0;
}
window.addEventListener("resize", () => { if (route().v === "items") wsFit(); });

// ----- clicks and typing -----
function wsAction(a, el) {
  const I = S.items;
  if (a === "wsopen") { const r = el.getBoundingClientRect(), v = el.dataset.v; I.anim = v === "materials" || v === "vehicles" ? null : { x: r.left, y: r.top, w: r.width, h: r.height }; I.open = v; I.side = "l"; I.qL = I.qR = ""; window.scrollTo(0, 0); render(); }
  else if (a === "wsclose") { I.open = null; I.sel = null; render(); }
  else if (a === "wshcfg") openHarvestCfg();
  else if (a === "wspsets") openPartSets();
  else if (a === "wssel") { I.sel = el.dataset.id; I.side = "l"; I.turn = 1; window.scrollTo(0, 0); render(); }
  else if (a === "wscat") { I.side = I.sel && isMagical(S.entries.get(I.sel) || {}) && !benchWide() ? "r" : "l"; I.sel = null; I.turn = -1; render(); }
  else if (a === "wsstep") wsStep(Number(el.dataset.v), true);
  else if (a === "wsfollow") { const pid = el.dataset.id, p = S.entries.get(pid), n = [...S.entries.values()].filter(c => c.type === "creature" && (c.loot || []).some(r => r.ref === pid && LOOT_KEYS.some(k => String(r[k] || "").trim()))).length;
    confirmBox(`Use ${p ? p.title : "this part"}'s DC, amount and weight on ${n} creature${n === 1 ? "" : "s"}? What's typed on them for it is cleared.`, "Use the part's").then(yes => { if (yes) safeWrite(async () => { await lootFollowPart(pid, null, true); }, "Every creature uses the part's now"); }); }
  else if (a === "wscsel") { I.csel = I.csel === el.dataset.k && !benchWide() ? null : el.dataset.k; render(); if (!benchWide() && I.csel) setTimeout(() => { const c = document.getElementById("cratecard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30); }
  else if (a === "wsvsel") { I.vsel = el.dataset.id; I.vside = "l"; I.vlist = false; render(); }
  else if (a === "wsvstep") { const i = VEH_ORDER.indexOf(I.vsel) + Number(el.dataset.v); if (VEH_ORDER[i]) { I.vsel = VEH_ORDER[i]; I.vside = "l"; render(); } }
  else if (a === "wsvflip") { I.vside = I.vside === "r" ? "l" : "r"; render(); }
  else if (a === "wsvlist") { I.vlist = !I.vlist; render(); }
  else if (a === "wsflip") { I.side = I.side === "r" ? "l" : "r"; I.turn = I.side === "r" ? 1 : -1; render(); }
  else if (a === "wsclear") { I.q = ""; I.magic = ""; I.rarity = ""; I.holder = ""; render(); }
  else return false;
  return true;
}
let WSQ_T = 0;
document.addEventListener("input", ev => {
  const id = ev.target && ev.target.id; if (id !== "wsql" && id !== "wsqr") return;
  S.items[id === "wsql" ? "qL" : "qR"] = ev.target.value; clearTimeout(WSQ_T);
  WSQ_T = setTimeout(() => { const pos = ev.target.selectionStart; render(); const n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }, 160);
});
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && route().v === "items" && S.items.open && $("#modal").hidden && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) { S.items.open = null; render(); } });
(() => { let x0 = null, y0 = 0;
  document.addEventListener("touchstart", ev => { const p = ev.target.closest && ev.target.closest(".wscat-open.narrow .tspread"); x0 = p ? ev.touches[0].clientX : null; y0 = p ? ev.touches[0].clientY : 0; }, { passive: true });
  document.addEventListener("touchend", ev => { if (x0 == null) return; const t = ev.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const want = dx < 0 ? "r" : "l", cur = S.items.side === "r" ? "r" : "l";
      if (cur !== want) { S.items.side = want; S.items.turn = want === "r" ? 1 : -1; render(); }
      else if (S.items.sel) wsStep(dx < 0 ? 1 : -1, false); } }, { passive: true });
})();

// ----- an item's own spread: picture and lore on the left, what it does on the right -----
let WS_ORDER = [];
// Step to the item before or after (mundane A to Z, then magical A to Z). On a phone a swipe past the right page
// goes on to the next item's left page, and back past the left page to the previous item's right page; before the
// first item is the catalogue.
function wsStep(d, whole) {
  const I = S.items, at = WS_ORDER.indexOf(I.sel), to = at + d;
  if (to < 0) { I.sel = null; I.side = "l"; I.turn = -1; render(); return; }
  if (to >= WS_ORDER.length) return;
  I.sel = WS_ORDER[to]; I.side = whole || d > 0 ? "l" : "r"; I.turn = d; render();
}
function wsItemPages(id, e) {
  const it = e.item || {}, r = slugify(it.rarity || ""), canEdit = !READONLY && S.db;
  const paras = String(e.body || "").split(/\n\s*\n/);
  let flavour = it.lore != null ? it.lore : "";
  if (it.lore == null && paras.length && /^\*[^*].*\*$/s.test(paras[0].trim()) && !/^\*[^*]+?\.\*\s/.test(paras[0].trim())) flavour = paras.shift().trim().replace(/^\*|\*$/g, "");
  if (/^\\?\[flavour text\\?\]$/i.test(flavour.trim())) flavour = "";
  const meta = it.category != null ? buildItemLine(it) : String(it.meta || "").replace(/,?\s*\[rarity\]/ig, "");
  const img = e.image && /^(https?:\/\/|\/_blob\/|images\/|blob:|data:image\/)/i.test(e.image) ? `<div class="wsimg"><img src="${esc(e.image)}" alt="${esc(e.title)}"></div>` : canEdit && S.assets ? `<div class="wsimg wsnoimg"><button class="btn ghost small" data-act="portrait" data-id="${esc(id)}">Add a picture</button></div>` : "";
  const acts = canEdit ? `<div class="tpacts wsacts">${e.fromBook && S.books.get(e.fromBook) ? `<button class="btn ghost small" data-act="editinbook" data-id="${esc(id)}">Edit in the book</button>` : `<button class="btn ghost small" data-act="edit" data-id="${esc(id)}">Edit</button>`}<button class="btn ghost small tpdel" data-act="del" data-id="${esc(id)}">Delete</button></div>` : "";
  const l = `<div class="itempage wsitem rar-${r}">
    <h2 class="ititle">${esc(e.title)}</h2>
    <p class="isub">${esc(meta)}${it.holder ? ` · Held by ${esc(it.holder)}` : ""}</p>
    ${it.magical === false ? `<p class="irar"><span class="rar mundane">Mundane</span></p>` : it.rarity ? `<p class="irar"><span class="rar r-${r}">${esc(it.rarity)}</span></p>` : ""}
    ${acts}${img}
    ${flavour.trim() ? `<div class="flavour">${md(flavour, { entryId: id })}</div>` : canEdit ? `<div class="iimg"><button class="btn ghost small" data-act="addlore" data-id="${esc(id)}">Add lore</button></div>` : ""}
    ${benchRelHtml(id, e)}</div>`;
  const body = paras.join("\n\n").trim();
  const props = (it.props || []).length ? `<div class="wprops"><h3>Properties</h3>${it.props.map(p => { const d = PROP[p.id]; return d ? `<p><strong><em>${esc(d.name)}${p.param ? ` (${esc(propLabel(p).replace(/^[^(]*\(|\)$/g, ""))})` : ""}.</em></strong> ${esc(d.desc)}</p>` : ""; }).join("")}</div>` : "";
  const rr = `<div class="itempage wsitem rar-${r}">
    ${itemStatsHtml(it)}${matStatHtml(e)}${itemResPreviewHtml(it)}${durBlockHtml(durOf(e))}
    ${body ? `<div class="iprops">${md(body, { entryId: id })}</div>` : ""}${props}${matSectionHtml(e)}
    ${!body && !props ? `<p class="tpnone">Nothing more is written about it yet.</p>` : ""}</div>`;
  return { l, r: rr };
}

// Every link to a weapon, armour or other catalogued item opens its catalogue on the item's page.
function wsGoTo(id) {
  const e = S.entries.get(id); if (!e || e.type !== "item") return false;
  const I = S.items;
  if (isVehicle(e)) { Object.assign(I, { q: "", open: "vehicles", vsel: id, vside: "l", vlist: false, anim: null }); window.scrollTo(0, 0); return true; }
  if (isHarvest(e)) { Object.assign(I, { q: "", open: "materials", csel: id, anim: null }); window.scrollTo(0, 0); return true; }
  const k = itemKind(e); if (!WS_CATS.some(c => c.key === k)) return false;
  Object.assign(I, { q: "", magic: "", rarity: "", holder: "", qL: "", qR: "", open: k, sel: id, side: "l", anim: null, turn: 0 });
  window.scrollTo(0, 0); return true;
}

// ----- Vehicles: plans pinned to the workshop wall -----
// The chosen vehicle's plan is a sheet of vellum pinned to the wall: its picture, lore and numbers on the left half,
// the decks, fuel and turning circle on the right. The other plans stand rolled in a rack beside it.
// On a phone the sheet shows one half at a time (Plan / Details), and the rack slides in from the edge.
let VEH_ORDER = [];
function wsVehHtml(D) {
  const I = S.items, wide = benchWide(), q = String(I.q || "").trim().toLowerCase();
  const list = D.vehs.filter(([, e]) => itemMatchesQ(e, q)).sort((a, b) => byName(a[1].title, b[1].title));
  VEH_ORDER = list.map(([id]) => id);
  if (!list.some(([id]) => id === I.vsel)) I.vsel = (list[0] || [])[0] || null;
  const at = list.findIndex(([id]) => id === I.vsel), pick = list[at], side = I.vside === "r" ? "r" : "l";
  const rolls = list.map(([id, e]) => `<button type="button" class="vroll${id === I.vsel ? " on" : ""}" data-act="wsvsel" data-id="${esc(id)}"><i class="ve l"></i><span class="vrn">${esc(e.title)}<small>${esc(vehModeOf(e.item.category))} · ${esc(String((vehOf(e) || {}).hull || "—"))} hull</small></span><i class="ve r"></i></button>`).join("");
  let sheet = `<p class="tpnone">No vehicles yet.</p>`;
  if (pick) {
    const [id, e] = pick, it = e.item || {}, r = slugify(it.rarity || ""), canEdit = !READONLY && S.db;
    const meta = it.category != null ? buildItemLine(it) : "";
    const img = e.image ? `<div class="vimg">${imageHtml(e.image, e.title, id)}</div>` : canEdit && S.assets ? `<div class="vimg"><button class="btn ghost small" data-act="portrait" data-id="${esc(id)}">Add a picture</button></div>` : "";
    const lore = it.lore ? `<div class="flavour">${md(it.lore, { entryId: id })}</div>` : canEdit ? `<div class="iimg"><button class="btn ghost small" data-act="addlore" data-id="${esc(id)}">Add lore</button></div>` : "";
    const st = vehStatHtml(e), cut = st.indexOf('<div class="vehsect">');
    const stats = cut > 0 ? st.slice(0, cut) : "", rest = cut > 0 ? st.slice(cut) : st;
    const shut = h => h + "</div>".repeat(Math.max(0, (h.match(/<div\b/g) || []).length - (h.match(/<\/div>/g) || []).length));
    sheet = `<div class="itempage vsheet rar-${r}">
      <header class="vhead"><h2 class="ititle">${esc(e.title)}</h2><p class="isub">${esc(meta)}${it.holder ? ` · Held by ${esc(it.holder)}` : ""}</p>
        ${it.magical === false ? `<p class="irar"><span class="rar mundane">Mundane</span></p>` : it.rarity ? `<p class="irar"><span class="rar r-${r}">${esc(it.rarity)}</span></p>` : ""}
        ${canEdit ? `<div class="tpacts wsacts"><button class="btn ghost small" data-act="edit" data-id="${esc(id)}">Edit</button><button class="btn ghost small tpdel" data-act="del" data-id="${esc(id)}">Delete</button></div>` : ""}</header>
      <div class="vcols${wide ? "" : " p-" + side}">
        <div class="vcol l">${img}${lore}${shut(stats)}</div>
        <div class="vcol r">${shut(rest)}</div>
      </div></div>`;
  }
  const pv = list[at - 1], nx = list[at + 1];
  return `<section class="bench open vehopen${wide ? "" : " narrow"}">
    <div class="benchtop"><div class="vehwrap${I.vlist ? " listopen" : ""}">
      <div class="vehwall">
        <button type="button" class="tclose" data-act="wsclose">✕ <span>Back to the workshop</span></button>
        <div class="vellum${WS_SEEN.v !== I.vsel ? " anim-sheet" : ""}"><i class="vtack a"></i><i class="vtack b"></i><i class="vtack c"></i><i class="vtack d"></i>${sheet}
          ${wide || !pick ? "" : `<button type="button" class="tflip" data-act="wsvflip">${side === "l" ? "Details ›" : "‹ Plan"}</button>`}</div>
        ${pick && wide ? `<nav class="tnav vnav">${pv ? `<button type="button" class="tnavb p" data-act="wsvstep" data-v="-1">‹ View ${esc(pv[1].title)}</button>` : "<span></span>"}<span class="tnavc">Plan ${at + 1} of ${list.length}</span>${nx ? `<button type="button" class="tnavb n" data-act="wsvstep" data-v="1">View ${esc(nx[1].title)} ›</button>` : "<span></span>"}</nav>` : ""}
      </div>
      <aside class="vrack" aria-label="Vehicle plans">
        <label class="vsearch"><span class="sr">Search plans</span><input id="itemq" type="search" placeholder="Search plans" value="${esc(I.q || "")}" autocomplete="off"></label>
        <div class="vrolls">${rolls || `<p class="tpnone">No plans match.</p>`}</div>
        ${READONLY ? "" : `<button type="button" class="btn ghost small vnew" data-act="new" data-type="item">+ Draw up a new plan</button>`}
      </aside>
      ${wide ? "" : `<button type="button" class="tltab" data-act="wsvlist">${I.vlist ? "✕" : `Plans (${list.length})`}</button>`}
    </div></div>
  </section>`;
}

// ----- Materials: the parts crate under the bench -----
// An open crate seen from above, a compartment for each part (a harvested-part item, or a material a creature's
// harvest table names without one), tied with a parchment tag. Choosing one shows its card: harvest DC, weight,
// base value, and every creature it comes from, with that creature's value, traits and crafting bonus.
function crateParts(D) {
  const map = new Map();
  D.parts.forEach(([id, e]) => map.set(id, { key: id, id, e, name: e.title, src: [] }));
  S.entries.forEach((c, cid) => { if (c.type !== "creature" || (READONLY && c.hidden)) return;
    (c.loot || []).forEach(r => { const n = String(r.n || "").trim(); if (!n) return;
      let k = r.ref && map.has(r.ref) ? r.ref : null;
      if (!k) { const hit = [...map.values()].find(p => p.name.toLowerCase() === n.toLowerCase()); k = hit ? hit.key : "n=" + n.toLowerCase(); }
      if (!map.has(k)) map.set(k, { key: k, id: null, e: null, name: n.replace(/^./, x => x.toUpperCase()), src: [] });
      map.get(k).src.push({ cid, c, r }); }); });
  return [...map.values()].sort((a, b) => byName(a.name, b.name));
}
function crateCardHtml(p) {
  const e = p.e, h = e ? harvestOf(e) : {}, first = (p.src[0] || {}).r || {}, canEdit = !READONLY && S.db;
  const own = e ? costText((e.item || {}).stats) : "", def = partBase(e, p.name), cost = def ? gpText(def) + " a pound" : own;
  const lore = e && (e.item || {}).lore ? `<p class="ccflav">${esc(e.item.lore)}</p>` : "", note = e ? harvestBody(e) : "";
  const src = p.src.map(({ cid, c, r }) => {
    r = lootEff(r); const ref = hRef(cid, rowKey(r), 3), m = matFx(ref), bonus = m ? matLines(Object.assign({}, m, { dur: mdNum((r.fx || {}).dur) })).join(" · ") : "";
    const traits = String(r.note || "").split("\n").map(x => x.replace(/^[•\-*]\s*/, "").trim()).filter(Boolean).join(" ");
    return `<div class="ccsrc"><a href="#entry-${esc(cid)}">${esc(c.title)} ${esc(String(r.n || "").trim() || p.name)}</a><span class="ccbn">${esc(bonus || "—")}</span>
      <em>${esc([traits, (r.val ? r.val : gpText(partPrice(c, r, S.entries.get(r.ref)).each)) + " each", r.dc ? "DC " + r.dc : "", r.qty ? "Available " + evalQty(r.qty, creatureSizeNum(c)) : ""].filter(Boolean).join(" · "))}</em></div>`; }).join("");
  return `<div class="cratecard">
    <div class="cchead"><div>${e && e.image ? `<img class="ccimg" src="${esc(e.image)}" alt="">` : ""}</div><div><h3>${esc(p.name)}</h3><p class="ccsub">Harvested part${e ? "" : " · named on a creature only"}</p></div></div>
    <div class="ccfacts"><div><span>Harvest DC</span>${esc(h.dc || first.dc || "—")}</div><div><span>Weight</span>${esc(h.wt || first.wt || "—")}</div><div><span>Base value</span>${esc(cost || "—")}</div></div>
    ${lore}${note ? `<div class="ccnote">${md(note, { entryId: p.id, noEmbed: true })}</div>` : ""}
    <div class="cchd">Found on <span>${p.src.length}</span></div>
    ${src || `<p class="ccnone">No creature's harvest table lists it yet.</p>`}
    ${canEdit && p.id ? `<div class="ccacts"><button class="btn ghost small" data-act="edit" data-id="${esc(p.id)}">Edit</button>${p.src.some(({ c }) => (c.loot || []).some(r => r.ref === p.id && LOOT_KEYS.some(k => String(r[k] || "").trim()))) ? `<button class="btn ghost small" data-act="wsfollow" data-id="${esc(p.id)}" title="Clear the DC, amount and weight typed on each creature, so they all use this part's">Use these on every creature</button>` : ""}${S.assets ? `<button class="btn ghost small" data-act="portrait" data-id="${esc(p.id)}">${e.image ? "Replace picture" : "Add a picture"}</button>` : ""}<button class="btn ghost small tpdel" data-act="del" data-id="${esc(p.id)}">Delete</button></div>` : ""}
  </div>`;
}
function wsPartsCrateHtml(D) {
  const I = S.items, wide = benchWide(), q = String(I.q || "").trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  const all = crateParts(D), list = all.filter(p => words.every(w => (p.name + " " + p.src.map(s => s.c.title).join(" ")).toLowerCase().includes(w)));
  if (wide && !list.some(p => p.key === I.csel)) I.csel = (list[0] || {}).key || null;
  const sel = list.find(p => p.key === I.csel);
  const bays = list.map(p => `<button type="button" class="bay${p.key === I.csel ? " on" : ""}" data-act="wscsel" data-k="${esc(p.key)}">
      <span class="bayin">${p.e && p.e.image ? `<img src="${esc(p.e.image)}" alt="">` : `<i aria-hidden="true">✦</i>`}</span>
      <span class="btag"><b>${esc(p.name)}</b><small>${p.src.length ? `${p.src.length} creature${p.src.length === 1 ? "" : "s"}` : "none yet"}</small></span></button>`).join("");
  return `<section class="crateview${wide ? "" : " narrow"}">
    <p class="cback"><button class="btn ghost small" data-act="wsclose">← Back to the workshop</button></p>
    <div class="cratewrap">
      <div class="crate">
        <div class="cslat"><b>Parts crate</b><span class="ccount">${list.length === all.length ? all.length : list.length + " of " + all.length}</span>
          <label class="csearch"><span class="sr">Search parts</span><input id="itemq" type="search" placeholder="Search parts or creatures" value="${esc(I.q || "")}" autocomplete="off"></label>
          ${READONLY ? "" : `<button class="btn small cnew" data-act="newharvest">+ New part</button><button class="btn small cnew" data-act="newpartset" title="A list of parts that suits a kind of creature">+ Part set</button><button type="button" class="btn small cnew cscroll" data-act="wspsets" title="See every part set"><span class="ccroll" aria-hidden="true"></span>Part sets</button><button type="button" class="cchart" data-act="wshcfg" title="Sizes, base values and price modifiers"><span class="ccbars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Edit default fields</span></button>`}</div>
        <div class="bays">${bays || `<p class="ccnone light">${all.length ? "No parts match." : "The crate is empty. Add a harvested part, or give a creature a harvest table."}</p>`}</div>
      </div>
      ${sel ? `<div class="cbench${WS_SEEN.c !== sel.key ? " pull" : ""}" id="cratecard"><div class="cbpart" aria-hidden="true">${sel.e && sel.e.image ? `<img src="${esc(sel.e.image)}" alt="">` : "✦"}</div>${crateCardHtml(sel)}</div>` : wide ? `<div class="cbench empty"><p>Pick a part from the crate.</p></div>` : ""}
    </div>
  </section>`;
}

// Pictures drawn inside SVGs (a vehicle's decks, its turning circle) are fetched and handed over as blob URLs, so
// they load the same way as ordinary pictures do (the online copy fetches its pictures through the service worker).
const SVGIMG = new Map();
function svgImgFix(root) {
  if (!root) return;
  root.querySelectorAll('svg image').forEach(im => {
    const h = im.getAttribute("href") || im.getAttribute("xlink:href") || ""; if (!/^images\//.test(h)) return;
    const done = u => { if (im.isConnected) im.setAttribute("href", u); };
    if (SVGIMG.has(h)) { const v = SVGIMG.get(h); if (typeof v === "string") done(v); else v.then(u => u && done(u)); return; }
    const p = fetch(h).then(r => r.ok ? r.blob() : null).then(b => { const u = b ? URL.createObjectURL(b) : null; SVGIMG.set(h, u || h); return u; }).catch(() => { SVGIMG.delete(h); return null; });
    SVGIMG.set(h, p); p.then(u => u && done(u));
  });
}

// What was last shown, so an entrance plays only when the choice changes (not on every redraw, like typing a search).
const WS_SEEN = { c: null, v: null };
