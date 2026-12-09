// ---------- Butchering a dead creature on the tabletop (A Merchant's Guide to Deadly Monsters) ----------
// A Harvest button sits on a dead, non-humanoid creature when a player's token with Butchering & Harvesting Tools
// equipped is within 5 ft. The harvest record (a clipboard): type the d20 and d6, tap parts to carve them one at a time.
// Harvest roll = d20 (+ proficiency if proficient with the tools); it unlocks parts up to its total, capped by the
// corpse's mutilation score, which drops to the roll. Butcher roll = d6 (+ the tools' grade if proficient) cuts.
// Each cut's quality is rolled from the tools' grade. The corpse keeps t.harvest = { mut, took: { rowKey: n } }.
const HV_GRADES = [{ n: "Simple", b: 0, w: [30, 50, 20, 0, 0] }, { n: "Normal", b: 1, w: [10, 20, 50, 19, 1] }, { n: "Complex", b: 2, w: [5, 10, 30, 45, 10] }];
const hvIsTool = e => !!(e && /harvest|butcher/i.test(e.title || "") && !isHarvest(e));
const hvGrade = s => { const g = Number(s && s.grade); return g === 0 || g === 2 ? g : 1; };
function hvToolOf(c) {
  if (!c) return null; const inv = invOf(c);
  for (const [k, s] of Object.entries(inv.slots)) { if (!s || isGridKey(k) || /^p\d+$/.test(k)) continue; const r = invResolve(s.ref, s.name); if (hvIsTool(r.e)) return { k, s, e: r.e, grade: hvGrade(s) }; }
  return null;
}
function hvProf(c, e) {
  const v = profHas(c, "tools", e); if (v) return true;
  return profList(c, "tools").some(x => /harvest|butcher/i.test(x));
}
const hvRollQ = g => { const w = HV_GRADES[g].w; let r = Math.random() * 100; for (let i = 0; i < 5; i++) { r -= w[i]; if (r < 0) return i + 1; } return 3; };
function hvCreature(t) { const e = t && (t.ref || "").startsWith("e:") && S.entries.get(t.ref.slice(2)); return e && e.type === "creature" ? e : null; }
function hvCorpseOk(t) { const e = hvCreature(t); return !!(e && vDead(t) && !vNpcable(t) && (e.loot || []).some(r => String(r.n || "").trim())); }
const hvGap = (a, b) => { const sa = vTokSz(a), sb = vTokSz(b); return Math.max(0, a.x - (b.x + sb), b.x - (a.x + sa), a.y - (b.y + sb), b.y - (a.y + sa)); };
// Tokens this user controls that could butcher this corpse: a character's token, tools equipped, within 5 ft, same floor.
function hvButchers(did, d, toks) {
  const gm = vCanEdit();
  return toks.filter(([id, t]) => id !== did && t.owner && (gm || (PLAYER && vPlayerTok(t))) && !t.mount && t.page === d.page && vTokFloor(t) === vTokFloor(d) && hvGap(t, d) < 0.5 && hvToolOf(S.chars.get(t.owner)));
}
function hvGoHtml(toks) {
  const C = VCELL;
  return toks.map(([id, t]) => {
    if (!hvCorpseOk(t) || (t.layer === "gm" && !vCanEdit())) return "";
    const by = hvButchers(id, t, toks); if (!by.length) return "";
    const s = vTokSz(t);
    return `<div class="vgo vharv" style="left:${(t.x + s / 2) * C}px;top:${(t.y + s / 2) * C}px"><button data-harvest="${esc(id)}" data-tok="${esc(by[0][0])}" title="${esc(vTokName(by[0][1]))} butchers ${esc(vTokName(t))}">🔪 Harvest</button></div>`;
  }).join("");
}
// ----- The harvest record -----
const HV = { dead: "", by: "", h: "", b: "", cut: [] };
function hvState() {
  const t = S.vttTokens.get(HV.dead), bt = S.vttTokens.get(HV.by), c = bt && S.chars.get(bt.owner), e = hvCreature(t), tool = hvToolOf(c);
  if (!t || !c || !e || !tool) return null;
  const prof = hvProf(c, tool.e), pb = prof ? cPB(c) : 0, gb = prof ? HV_GRADES[tool.grade].b : 0;
  const hv = t.harvest || {}, mut = hv.mut == null || hv.mut === "" || !isFinite(Number(hv.mut)) ? null : Number(hv.mut);
  const hTot = HV.h === "" ? null : (Number(HV.h) || 0) + pb, bTot = HV.b === "" ? null : (Number(HV.b) || 0) + gb;
  const cap = hTot == null ? null : mut == null ? hTot : Math.min(mut, hTot);
  const size = creatureSizeNum(e), took = hv.took || {};
  const rows = (e.loot || []).filter(r => String(r.n || "").trim()).map(r => {
    const key = rowKey(r), part = r.ref && S.entries.get(r.ref), ph = part ? harvestOf(part) : {};
    const avail = Math.max(0, Math.round(Number(evalHarvest(r.qty || ph.qty || "1", size)) || 0)), left = Math.max(0, avail - (Number(took[key]) || 0));
    const dc = Number(String(r.dc || ph.dc || "").match(/\d+/)) || 0;
    return { r, key, part, name: String(r.n || "").trim() || (part ? part.title : ""), dc, left, wt: evalHarvest(r.wt || ph.wt || "", size), img: (part && part.image) || r.img || "" };
  }).sort((a, b) => a.dc - b.dc);
  return { t, c, e, tool, prof, pb, gb, mut, hTot, bTot, cap, rows };
}
function openHarvest(dead, by) {
  HV.dead = dead; HV.by = by; HV.h = ""; HV.b = ""; HV.cut = [];
  const st = hvState(); if (!st) { toast("Nobody here can butcher that.", "bad"); return; }
  openModal(`<div class="hvboard"><div class="hvclip" aria-hidden="true"></div><div class="hvpaper">
    <div class="hvtop"><h2 class="hvttl">Harvest Record</h2><button class="hvx" data-act="closemodal" aria-label="Close">✕</button></div>
    <div class="hvform">
      <span class="hvsc">Beast</span><span></span><span class="hvink">${esc(vTokName(st.t))}</span>
      <span class="hvsc">Butcher</span><span></span><span class="hvink">${esc(st.c.name)}, with ${HV_GRADES[st.tool.grade].n.toLowerCase()} tools${st.prof ? "" : ` <small>(not proficient)</small>`}</span>
      <span class="hvsc">Harvest roll</span><span class="hvd">d20${st.pb ? " + " + st.pb : ""}</span><span><input id="hv-h" inputmode="numeric" autocomplete="off" aria-label="Your d20"><small class="hvtot" id="hv-ht"></small></span>
      <span class="hvsc">Butcher roll</span><span class="hvd">d6${st.gb ? " + " + st.gb : ""}</span><span><input id="hv-b" inputmode="numeric" autocomplete="off" aria-label="Your d6"><small class="hvtot" id="hv-bt"></small></span>
      <span class="hvsc hvred">Mutilation</span><span></span><span class="hvink hvred" id="hv-mu"></span>
    </div>
    <div class="hvsec"><span>The Carcass</span><small class="hvink" id="hv-pk"></small></div>
    <div class="hvgrid" id="hv-grid"></div>
    <div class="hvsec"><span>Carved</span></div>
    <div id="hv-got"></div>
    <button class="hvdone" data-act="closemodal">Done</button>
  </div></div>`, m => { m.querySelector(".mbox").classList.add("hvmbox"); hvDraw(); });
}
function hvDraw() {
  const st = hvState(), g = $("#hv-grid"); if (!g) return;
  if (!st) { closeModal(); return; }
  const cuts = HV.cut.length, maxCut = st.bTot == null ? null : Math.max(0, st.bTot);
  $("#hv-ht").textContent = st.hTot != null && st.pb ? `= ${st.hTot}` : "";
  $("#hv-bt").textContent = st.bTot != null && st.gb ? `= ${st.bTot}` : "";
  $("#hv-mu").textContent = st.mut == null && st.hTot == null ? "Fresh" : st.mut != null && st.hTot != null && st.hTot < st.mut ? `${st.mut} → ${st.hTot}` : String(st.cap != null ? st.cap : st.mut);
  $("#hv-pk").textContent = maxCut == null ? "Type your rolls" : `${cuts} of ${maxCut} cut${maxCut === 1 ? "" : "s"}`;
  g.innerHTML = st.rows.map(x => {
    const lock = st.cap == null || x.dc > st.cap, out = !lock && (x.left <= 0 || maxCut == null || cuts >= maxCut);
    const img = x.img && /^(https?:\/\/|\/_blob\/|images\/|data:image\/)/i.test(x.img) ? `<img src="${esc(x.img)}" alt="">` : `<span>${lock && st.cap != null ? "🔒" : "✦"}</span>`;
    return `<button type="button" class="hvtile${lock ? " lock" : out ? " out" : ""}" data-hvk="${esc(x.key)}"${lock || out ? " disabled" : ""}><span class="hvimg">${img}</span><span class="hvn">${esc(x.name)}</span><span class="hvm">DC ${x.dc || "—"} · ${x.left} left${x.wt ? `<br>${esc(x.wt)}` : ""}</span></button>`;
  }).join("") || `<p class="hvink">Nothing is written down for what this creature yields.</p>`;
  // The same part at the same quality shares a line: "Owlbear Bones ×2".
  const tally = []; HV.cut.forEach(x => { const t = tally.find(y => y.name === x.name && y.q === x.q); if (t) t.n++; else tally.push({ name: x.name, q: x.q, n: 1 }); });
  $("#hv-got").innerHTML = tally.map((x, i) => `<div class="hvtal"><span class="hvno">${i + 1}.</span><span class="hvink">${esc(x.name)}${x.n > 1 ? ` <b class="hvx2">×${x.n}</b>` : ""}</span>${starsHtml(x.q)}<span class="hvink hvq${x.q}">${QUAL[x.q].n}</span></div>`).join("") || `<p class="hvink hvempty">Tap a part above to carve it.</p>`;
}
async function hvCarve(key) {
  const st = hvState(); if (!st) return;
  const x = st.rows.find(r => r.key === key); if (!x || st.cap == null || x.dc > st.cap || x.left <= 0 || st.bTot == null || HV.cut.length >= st.bTot) return;
  const q = hvRollQ(st.tool.grade), ref = hRef(st.t.ref.slice(2), key, q), name = (hInfo(ref) || {}).name || x.name;
  const k = invAutoSlot(st.c, ref); if (k == null) { toast(`${st.c.name}'s pack is full. Add a row or clear a slot.`, "bad"); return; }
  charChange(S.vttTokens.get(HV.by).owner, xc => invPlace(xc, k, ref, 1), false);
  const hv = st.t.harvest || {}, took = Object.assign({}, hv.took || {}); took[key] = (Number(took[key]) || 0) + 1;
  const harvest = { mut: st.cap, took };
  S.vttTokens.set(HV.dead, Object.assign({}, st.t, { harvest }));
  vPatch("vtttokens/" + HV.dead, { harvest });
  HV.cut.push({ name, q });
  hvDraw();
}
document.addEventListener("input", ev => {
  if (ev.target.id !== "hv-h" && ev.target.id !== "hv-b") return;
  HV[ev.target.id === "hv-h" ? "h" : "b"] = ev.target.value.replace(/[^\d]/g, "").slice(0, 3); hvDraw();
});
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest(".hvtile"); if (!b || b.disabled) return;
  ev.preventDefault(); hvCarve(b.dataset.hvk);
});
// The tools' grade, set by the GM on the tools in a pack.
function hvGradeHtml(s) {
  const g = hvGrade(s);
  return amGM() ? `<div class="partgm"><span class="muted small">Tool grade</span><span class="seg small">${HV_GRADES.map((x, i) => `<button class="${i === g ? "on" : ""}" data-act="invgrade" data-v="${i}" aria-pressed="${i === g}">${x.n}</button>`).join("")}</span></div>`
    : `<p class="muted small">Tool grade: ${HV_GRADES[g].n}</p>`;
}
