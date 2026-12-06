// ===== Supplement books as a bookcase =====
// A walnut bookcase with four long shelves (Complete, In progress, Planned, Source books), each lit by four small
// spotlights, its name on a dark plate centred at the top. Books stand on the shelves left to right: leather spines in varied colours, heights and
// thicknesses (thicker for longer books) with gold bands; books in progress have a red ribbon hanging out. Planned books
// are bundles of loose pages tied with string, lying in piles. The full title is always shown (shrunk and on two lines
// if it must). Hover a book and it lifts and glows; click it to open it.
const CASE_PAL = ["#7a2a1c", "#2e5436", "#2a3f6a", "#7a5420", "#55305c", "#245858", "#6a2432", "#46491f", "#8a4214", "#36305a", "#5a3a22", "#2a5a46"];
const caseHash = s => { let h = 7; for (const c of String(s)) h = (h * 131 + c.charCodeAt(0)) >>> 0; return h; };
function caseSpine(id, b, st, last) {
  const h = caseHash(id), src = st === "Source", words = b.words || 0;
  const w = src ? 46 : Math.round(34 + Math.min(18, Math.log10(words + 10) * 3.6)), ht = src ? 192 : [168, 180, 190, 200, 175, 204, 185][h % 7];
  const bands = src ? [8, 12, 86, 90] : [[7, 11, 88], [9, 90], [6, 10, 14, 86, 90], [12, 84]][h % 4];
  const dm = b.hidden && !READONLY;
  return `<span class="cslot" style="--sw:${w + (last ? 12 : 1)}"><a class="cbk${src ? " src" : ""}${last ? " lean" : ""}" href="#book-${esc(id)}" title="${esc(b.title || "Untitled")}${dm ? " (DM only)" : ""} · ${fmt(words)} words" style="--c:${src ? "#7a1c14" : CASE_PAL[h % CASE_PAL.length]};--w:${w};--h:${ht}">
    ${bands.map(y => `<i class="bd" style="top:${y}%"></i>`).join("")}<span class="ct"><b>${esc(b.title || "Untitled")}</b></span>${st === "In progress" ? `<i class="rib"></i>` : ""}${dm ? `<i class="seal" aria-label="DM only"></i>` : ""}<span class="ctip" aria-hidden="true"><b>${esc(b.title || "Untitled")}</b><small>${src ? "Source book" : esc(st)} · ${fmt(words)} words</small></span></a></span>`;
}
// A planned book: a bundle of pages tied with string, its title on a slip tucked under the string.
function caseBundle(id, b) {
  const h = caseHash(id), th = 38 + Math.min(8, Math.round(Math.log10((b.words || 0) + 10) * 2)), dm = b.hidden && !READONLY;
  return `<a class="cbun" href="#book-${esc(id)}" title="${esc(b.title || "Untitled")}${dm ? " (DM only)" : ""} · ${fmt(b.words || 0)} words" style="--th:${th};--sk:${(h % 5 - 2) * 3};--pc:${["#efe3c6", "#e8dcc0", "#f3e9d2", "#e4d6b6"][h % 4]}">
    <span class="cbslip"><b>${esc(b.title || "Untitled")}</b></span>${dm ? `<i class="seal" aria-label="DM only"></i>` : ""}</a>`;
}
function viewBooks() {
  if (!S.loaded.books && !S.offline) return loadingOr(false);
  const all = [...S.books.entries()].filter(([, b]) => !READONLY || !b.hidden).sort((a, b) => (a[1].order || 0) - (b[1].order || 0) || byName(a[1].title, b[1].title));
  const cols = BOOK_STATUS.map(st => ({ st, items: all.filter(([, b]) => (BOOK_STATUS.includes(b.status) ? b.status : "Planned") === st) }))
    .concat([{ st: "Source", label: "Source books", items: SRD_BOOK_LIST.map(d => [d.id, srdBook(d.id)]) }]);
  const colHtml = c => {
    let inner;
    if (c.st === "Planned") { const piles = []; for (let i = 0; i < c.items.length; i += 4) piles.push(c.items.slice(i, i + 4));
      inner = piles.map(p => `<span class="cpile">${p.map(([id, b]) => caseBundle(id, b)).join("")}</span>`).join(""); }
    else inner = c.items.map(([id, b], i) => caseSpine(id, b, c.st, i === c.items.length - 1 && c.items.length > 1)).join("");
    // One long shelf per section (more if it fills up), its name centred at the top, four spotlights along it.
    return `<div class="bkrow" data-st="${esc(c.st)}"><i class="clight" aria-hidden="true"></i>${[12.5, 37.5, 62.5, 87.5].map(x => `<i class="cfix" style="left:${x}%" aria-hidden="true"></i>`).join("")}
      <div class="cplaque" role="heading" aria-level="2">${esc(c.label || c.st)}<small>${c.items.length}</small></div>
      <div class="cshelves">${inner || `<span class="cempty">No books here yet</span>`}</div></div>`;
  };
  return `<section class="casepage">
    <div class="benchbar"><div class="libhead"><div class="bbtitle"><h1>Supplement books</h1><span class="muted">${all.length} book${all.length === 1 ? "" : "s"} · ${fmt(all.reduce((n, [, b]) => n + (b.words || 0), 0))} words</span></div>
      ${READONLY ? "" : `<div><button class="btn" data-act="newbook">+ New book</button></div>`}</div></div>
    <div class="casewall"><div class="bookcase">${cols.map(colHtml).join("")}</div></div>
    <div class="casecredit">${SRD_CREDIT}</div>
  </section>`;
}
// Fit each title on its spine (or slip): shrink it, and let it take two lines, until it fits.
// The bookcase stands on the floor: it's sized (everything in it scaled by --k) so its foot meets the bottom of the
// window. On a phone it's simply full width at normal size.
function caseScale() {
  const bc = document.querySelector(".bookcase"); if (!bc) return;
  if (innerWidth < 900) { bc.style.removeProperty("--k"); return; }
  let k = 1;
  for (let i = 0; i < 4; i++) { // (a few passes: how many shelves a column needs depends on its width, which depends on k)
    bc.style.setProperty("--k", k);
    const rh = 230 * k, per = [...bc.querySelectorAll(".cshelves")].map(c => { const items = [...c.children].filter(x => !x.classList.contains("cempty")); if (!items.length) return 1; return new Set(items.map(x => Math.round(x.offsetTop / rh))).size; });
    const rows = per.reduce((a, b) => a + b, 0), top = bc.getBoundingClientRect().top + scrollY;
    const avail = innerHeight - top - 30 - 40 - 8; // (30: the case's top; 40: its foot)
    const nk = Math.max(.85, Math.min(2, avail / (rows * 230 + per.length * 40)));
    bc.querySelectorAll(".cshelves").forEach(c => c.style.minHeight = "");
    if (Math.abs(nk - k) < .01) break; k = nk;
  }
  bc.style.setProperty("--k", k);
}
function caseFit() {
  caseScale();
  document.querySelectorAll(".cbk .ct b, .cbslip b").forEach(b => {
    const box = b.parentNode, vertical = box.classList.contains("ct"), k = parseFloat(getComputedStyle(document.querySelector(".bookcase")).getPropertyValue("--k")) || 1; let fs = (vertical ? 15 : 14) * Math.min(k, 1.7);
    b.style.whiteSpace = "nowrap"; b.style.fontSize = fs + "px";
    const fits = () => vertical ? b.scrollHeight <= box.clientHeight + 1 && b.scrollWidth <= box.clientWidth + 1 : b.scrollWidth <= box.clientWidth + 1 && b.scrollHeight <= box.clientHeight + 1;
    if (fits()) return;
    b.style.whiteSpace = "normal";
    while (!fits() && fs > 7) { fs -= .5; b.style.fontSize = fs + "px"; }
  });
}
function caseAfter() { document.body.classList.toggle("casemode", route().v === "books"); if (route().v === "books") { requestAnimationFrame(caseFit); if (document.fonts) document.fonts.ready.then(() => { if (route().v === "books") caseFit(); }); } }
let CASE_RT = 0; window.addEventListener("resize", () => { if (route().v !== "books") return; clearTimeout(CASE_RT); CASE_RT = setTimeout(caseFit, 150); });
