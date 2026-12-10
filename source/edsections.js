// ----- The creature editor in sections -----
// PC: a row of tabs under a pinned header with Save and Cancel; one section shows at a time.
// Phone: every section is a fold-out card with a summary; one opens at a time, and Save sits in a bar at the bottom.
// Nothing is moved out of the form: each field is tagged with its section and hidden or shown, so saving is unchanged.
const ED_SECS = [["basics", "Basics", "✎"], ["lore", "Lore", "❧"], ["sb", "Stat block", "⚔"], ["harvest", "Harvest", "✦"], ["tokens", "Tokens", "◉"]];
let ED_CUR = "basics";
const edWide = () => window.matchMedia("(min-width: 700px)").matches;
function edSecOf(n) {
  const t = (n.textContent || "").trim(), leg = n.tagName === "FIELDSET" && n.querySelector(":scope > legend") ? n.querySelector(":scope > legend").textContent.trim() : "";
  if (n.classList.contains("acts")) return "";
  if (n.tagName === "FIELDSET") return /^Stat block|Shapeshifting|Behemoth/.test(leg) || n.id === "ss-fields" || n.id === "bh-fields" ? "sb" : /^Harvest/.test(leg) ? "harvest" : "";
  if (n.querySelector && n.querySelector("#ed-toks, #ed-toknames") || n.classList.contains("uqcheck") || /^Token (pictures|names)/.test(t)) return "tokens";
  if (n.classList.contains("field") && n.querySelector("textarea#ed-body, .rich, textarea") && /^Lore/.test(t)) return "lore";
  return "basics";
}
function edSummary(k) {
  const v = s => (($(s) || {}).value || "").trim();
  if (k === "basics") return [v("#ed-title") || "No title", (draftTags || []).map(tagName).slice(0, 3).join(", ")].filter(Boolean).join(" · ");
  if (k === "lore") { const b = v("#ed-body"); if (!b) return "empty"; const words = b.split(/\s+/).length; return `${words} word${words === 1 ? "" : "s"}${/general threat\s*:/i.test(b) ? " · note fields to finish" : ""}`; }
  if (k === "sb") { const cr = v("#sb-cr"), n = (v("#sb-features").match(/^\*\*\*?[^*\n]+/gm) || []).length; return cr || n ? [cr ? "CR " + cr : "", n ? n + " feature" + (n === 1 ? "" : "s") : ""].filter(Boolean).join(" · ") : "empty"; }
  if (k === "harvest") { const n = document.querySelectorAll("#loot-rows .lootrow").length; return n ? n + " part" + (n === 1 ? "" : "s") : "none yet"; }
  if (k === "tokens") { const n = document.querySelectorAll("#ed-toks .tokpic, #ed-toks img").length; return n ? n + " picture" + (n === 1 ? "" : "s") : "no pictures"; }
  return "";
}
function edSectionsInit() {
  const form = document.querySelector('#modal form[data-form="entry"]'); if (!form) return;
  const box = form.closest(".mbox"), on = (($("#ed-type") || {}).value === "creature");
  form.querySelectorAll(":scope > .edsechead, :scope > .edtabs, :scope > .edtop").forEach(n => n.remove());
  box.classList.toggle("edsecs", on); form.classList.toggle("edsecs", on);
  if (!on) { form.removeAttribute("data-cur"); [...form.children].forEach(n => n.removeAttribute("data-sec")); return; }
  const kids = [...form.children]; kids.forEach(n => { const s = edSecOf(n); if (s) n.dataset.sec = s; else n.removeAttribute("data-sec"); });
  // Put each section's fields together, in tab order (the lore box sits near the end of the form otherwise).
  const order = ED_SECS.map(x => x[0]), tail = form.querySelector(":scope > .acts");
  [...form.children].filter(n => n.dataset.sec).sort((x, y) => order.indexOf(x.dataset.sec) - order.indexOf(y.dataset.sec)).forEach(n => form.insertBefore(n, tail));
  // Pinned header (PC): the title, the tabs, and Save / Cancel.
  const acts = form.querySelector(":scope > .acts");
  const top = document.createElement("div"); top.className = "edtop";
  top.innerHTML = `<div class="edtt"><small>${form.dataset.id ? "Editing creature" : "New creature"}</small><b class="edtname"></b></div><div class="edtbtn"><button type="button" class="btn ghost small" data-act="closemodal">Cancel</button><button type="submit" class="btn">Save</button></div>
    <nav class="edtabs" role="tablist">${ED_SECS.map(([k, l, i]) => `<button type="button" role="tab" data-edsec="${k}"><i>${i}</i><span>${l}</span><small></small></button>`).join("")}</nav>`;
  form.prepend(top);
  // Phone: the same buttons in a bar stuck to the bottom of the editor's own scroll (a fixed bar gets cut off by
  // the editor box on iPhones).
  form.querySelectorAll(":scope > .edbar").forEach(n => n.remove());
  const bar = document.createElement("div"); bar.className = "edbar";
  bar.innerHTML = `<button type="button" class="btn ghost" data-act="closemodal">Cancel</button><button type="submit" class="btn">Save</button>`;
  form.appendChild(bar);
  // Fold-out headers (phone): one before each section's first field.
  ED_SECS.forEach(([k, l, i]) => { const first = form.querySelector(`:scope > [data-sec="${k}"]`); if (!first) return;
    first.insertAdjacentHTML("beforebegin", `<button type="button" class="edsechead" data-edsec="${k}"><i>${i}</i><span>${l}<small></small></span><em aria-hidden="true">▸</em></button>`); });
  const h2 = box.querySelector(":scope > h2"); if (h2) h2.classList.add("edh2");
  if (acts) acts.classList.add("edacts");
  edShow(form.dataset.id && ED_LAST[form.dataset.id] ? ED_LAST[form.dataset.id] : (edWide() ? "basics" : ""));
}
const ED_LAST = {};
function edShow(k) {
  const form = document.querySelector('#modal form.edsecs'); if (!form) return;
  ED_CUR = k; form.dataset.cur = k || "none"; if (form.dataset.id && k) ED_LAST[form.dataset.id] = k;
  form.querySelectorAll("[data-edsec]").forEach(b => { const me = b.dataset.edsec === k; b.classList.toggle("on", me); b.setAttribute(b.getAttribute("role") === "tab" ? "aria-selected" : "aria-expanded", me); });
  edRefresh();
  const box = form.closest(".mbox");
  if (edWide()) box.scrollTop = 0; else if (k) { const h = form.querySelector(`.edsechead[data-edsec="${k}"]`); if (h) box.scrollTop = h.offsetTop - 8; }
}
function edRefresh() {
  const form = document.querySelector('#modal form.edsecs'); if (!form) return;
  const n = form.querySelector(".edtname"); if (n) n.textContent = (($("#ed-title") || {}).value || "").trim() || "Untitled";
  ED_SECS.forEach(([k]) => { const s = edSummary(k); form.querySelectorAll(`[data-edsec="${k}"] small`).forEach(x => { x.textContent = s; x.classList.toggle("todo", /finish|empty|none yet/.test(s)); }); });
}
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-edsec]"); if (!b) return; ev.preventDefault(); const k = b.dataset.edsec; edShow(!edWide() && ED_CUR === k ? "" : k); });
document.addEventListener("input", ev => { if (ev.target.closest && ev.target.closest("form.edsecs")) { clearTimeout(edRefresh.t); edRefresh.t = setTimeout(edRefresh, 300); } });
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "ed-type") setTimeout(edSectionsInit, 0); });
// Ctrl+S (or ⌘S) saves the open entry from anywhere in it.
document.addEventListener("keydown", ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") { const f = document.querySelector('#modal form[data-form="entry"]'); if (f) { ev.preventDefault(); f.requestSubmit(); } } });
window.addEventListener("resize", () => { const f = document.querySelector('#modal form.edsecs'); if (f && edWide() && !ED_CUR) edShow("basics"); });
