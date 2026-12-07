// ===== Behemoths =====
// A creature tagged Behemoth (or with a tag under it) gets a "Behemoth trail" section in its editor: the diet that leads
// to it, a tracking score (positive: reach it and the hunters find it) and a recession score (negative: reach it and it
// escapes). They show as a small trail card on the creature's pages, fill in Behemoth Bounty's setup when it's picked,
// and drive the bestiary's "with tracking score" filter. Stored as e.behemoth = { diet: "h"|"c"|"o", track, rec }.
const BH_FOOD = { h: ["Herbivorous", "🌿"], c: ["Carnivorous", "🥩"], o: ["Piscivorous", "🐟"] };
const BH_REC = { h: "c", c: "o", o: "h" };
const isBhTag = s => /behemoth/i.test(s) || /behemoth/i.test(tagName(s)) || ancestors(s).some(a => /behemoth/i.test(a));
const isBehemothTags = tags => (tags || []).some(isBhTag);
const isBehemoth = e => !!e && e.type === "creature" && isBehemothTags(e.tags);
// The trail numbers, or null when the creature isn't a behemoth or has none set.
function bhOf(e) { if (!isBehemoth(e) || !e.behemoth) return null; const b = e.behemoth;
  const track = Number(b.track), rec = Number(b.rec); if (!(track > 0) && !(rec < 0) && !b.diet) return null;
  return { diet: BH_FOOD[b.diet] ? b.diet : "", track: track > 0 ? track : null, rec: rec < 0 ? rec : null }; }
const bhHasTrack = e => { const b = bhOf(e); return !!(b && b.track); };

function bhFieldsHtml(e) { const b = e.behemoth || {};
  return `<fieldset id="bh-fields" class="bhfields"${e.type === "creature" && isBehemothTags(e.tags) ? "" : " hidden"}><legend>🐾 Behemoth trail</legend>
    <p class="muted small">This creature is a behemoth, so it can be hunted in Behemoth Bounty. Its trail starts at 0.</p>
    <div class="frow">
      <label><span>Eats</span><select id="bh-diet"><option value="">Not set</option>${Object.entries(BH_FOOD).map(([k, [n, i]]) => `<option value="${k}"${b.diet === k ? " selected" : ""}>${i} ${n}</option>`).join("")}</select></label>
      <label><span>Tracking score <small class="muted">positive</small></span><input id="bh-track" type="number" min="1" class="mini" value="${b.track > 0 ? esc(b.track) : ""}" placeholder="e.g. 8"></label>
      <label><span>Recession score <small class="muted">negative</small></span><input id="bh-rec" type="number" max="-1" class="mini" value="${b.rec < 0 ? esc(b.rec) : ""}" placeholder="e.g. -5"></label>
    </div><p class="muted small" id="bh-hint">${bhHint(b.diet)}</p></fieldset>`; }
function bhHint(d) { if (!BH_FOOD[d]) return "Pick what it eats to see which tokens lead to it."; const r = BH_REC[d], n = ["h", "c", "o"].find(k => k !== d && k !== r);
  return `${BH_FOOD[d][1]} ${BH_FOOD[d][0]} food leads to it (+1) · ${BH_FOOD[r][1]} ${BH_FOOD[r][0]} drives it off (−1) · ${BH_FOOD[n][1]} ${BH_FOOD[n][0]} does nothing.`; }
function bhToggle() { const fs = $("#bh-fields"), ty = $("#ed-type"); if (!fs || !ty) return; fs.hidden = !(ty.value === "creature" && isBehemothTags(draftTags)); }
function readBhFields() {
  if (!$("#bh-fields") || !isBehemothTags(draftTags)) return null;
  const d = $("#bh-diet").value, t = Math.round(Number($("#bh-track").value)), r = Math.round(Number($("#bh-rec").value));
  const out = {}; if (BH_FOOD[d]) out.diet = d; if (t > 0) out.track = t; else if (t < 0) out.track = -t; if (r < 0) out.rec = r; else if (r > 0) out.rec = -r;
  return Object.keys(out).length ? out : null; }
document.addEventListener("change", ev => { if (ev.target.id === "ed-type") bhToggle(); if (ev.target.id === "bh-diet") { const h = $("#bh-hint"); if (h) h.textContent = bhHint(ev.target.value); } });

// The trail card on a creature's pages.
function bhCardHtml(e) { const b = bhOf(e); if (!b) return isBehemoth(e) && !READONLY ? `<p class="bhcard empty muted small">Behemoth: no trail set yet. Edit it to add its diet and scores.</p>` : "";
  const t = b.track || 0, r = b.rec || 0, span = t - r, z = span > 0 ? (100 * -r / span) : 50;
  return `<div class="bhcard"><div class="bhhead"><b>Behemoth trail</b>${b.diet ? `<span class="bhdiet">${BH_FOOD[b.diet][1]} ${BH_FOOD[b.diet][0]}</span>` : ""}</div>
    ${t || r ? `<div class="bhtrack" style="--z:${z.toFixed(1)}%"><span class="bhl">Escapes at ${r || "—"}</span><span class="bhbar"><i></i></span><span class="bhr">Found at ${t ? "+" + t : "—"}</span></div>` : ""}
    ${b.diet ? `<p class="bhnote">${bhHint(b.diet)}</p>` : ""}${!READONLY && t ? `<a class="btn ghost small" href="#arcade-new" data-act="bhhunt" data-v="${esc(e.title)}">Hunt it in Behemoth Bounty</a>` : ""}</div>`; }
document.addEventListener("click", ev => { const el = ev.target.closest && ev.target.closest("[data-act=bhhunt]"); if (el) { try { sessionStorage.setItem("codex.bhhunt", el.dataset.v); } catch (e) {} } });
