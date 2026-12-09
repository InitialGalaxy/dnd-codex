// ---------- Homebrew subclasses and races (library entries that books embed and character sheets use) ----------
// Subclass entry: e.type "subclass", e.subclass = { cls, features: [{ n, lv, d }] }, e.body = description.
// Race entry:     e.type "race",     e.race = { size, speed, asi, traits: [{ n, d }] }, e.body = description.
const SRD_CLASS_NAMES = () => allClassNames();
function homebrewSubclasses(cls) {
  const k = String(cls || "").toLowerCase();
  return [...S.entries.entries()].filter(([, e]) => e.type === "subclass" && e.subclass && (!k || String(e.subclass.cls || "").toLowerCase() === k))
    .sort((a, b) => byName(a[1].title, b[1].title));
}
function homebrewRaces() { return [...S.entries.entries()].filter(([, e]) => e.type === "race" && !e.srd).sort((a, b) => byName(a[1].title, b[1].title)); }
function subclassFeatures(e, level) {
  return ((e.subclass || {}).features || []).filter(f => (f.n || "").trim() && (level == null || (Number(f.lv) || 1) <= level)).slice().sort((a, b) => (Number(a.lv) || 1) - (Number(b.lv) || 1));
}
function raceTraits(e) {
  const r = e.race || {}, out = [];
  if ((r.asi || "").trim()) out.push({ n: "Ability Score Increase", d: r.asi.trim() });
  if ((r.size || "").trim()) out.push({ n: "Size", d: "Your size is " + r.size.trim() + "." });
  if ((r.speed || "").trim()) out.push({ n: "Speed", d: "Your base walking speed is " + r.speed.trim().replace(/\.$/, "") + "." });
  return out.concat((r.traits || []).filter(t => (t.n || "").trim()));
}
// The choices of a feature in the class or subclass page.
function hbOptsHtml(f, id) { if (!Array.isArray(f.opts) || !f.opts.length) return ""; const n = Array.isArray(f.pickLv) && f.pickLv.length ? f.pickLv[0][1] : Number(f.pick) || 1;
  const more = Array.isArray(f.pickLv) && f.pickLv.length > 1 ? ` (${f.pickLv.slice(1).map(([L, k]) => `${k} at ${lvOrd(L)} level`).join(", ")})` : "";
  return `<div class="hboptsview"><p class="small muted">Choose ${n === 1 ? "one" : n} of these${more}:</p>${f.opts.map(o => `<div class="prose hbtrait">${md(`***${String(o.n).replace(/\.$/, "")}.*** ${o.d || ""}`, { entryId: id, noEmbed: true })}</div>`).join("")}</div>`; }
const lvOrd = n => { n = Number(n) || 1; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

function subclassHtml(id, e, noTitle) {
  const sc = e.subclass || {}, feats = subclassFeatures(e);
  return `<div class="hbblock subclass">
    <p class="hbkind">${esc(sc.cls || "Class")} subclass</p>
    ${noTitle ? "" : `<h2 class="hbtitle">${esc(e.title)}</h2>`}
    ${e.body && e.body.trim() ? `<div class="prose hbdesc">${md(e.body, { entryId: id, noEmbed: true })}</div>` : ""}
    ${feats.length ? `<table class="hbtable"><thead><tr><th>${esc(sc.cls || "Class")} level</th><th>Feature</th></tr></thead><tbody>${feats.map(f => `<tr><td>${lvOrd(f.lv)}</td><td>${esc(f.n)}</td></tr>`).join("")}</tbody></table>
      ${feats.map(f => `<div class="hbfeat"><h4>${esc(f.n)} <span class="lvchip">${lvOrd(f.lv)} level</span></h4><div class="prose">${md(f.d || "", { entryId: id, noEmbed: true }) || (f.opts && f.opts.length ? "" : `<p class="muted">No description yet.</p>`)}</div>${hbOptsHtml(f, id)}</div>`).join("")}`
      : `<p class="muted">No features yet.</p>`}
  </div>`;
}
function raceHtml(id, e, noTitle) {
  const tr = raceTraits(e);
  return `<div class="hbblock race">
    <p class="hbkind">Race${e.srd ? ` <span class="srcpill">${esc(e.srd)}</span>` : ""}</p>
    ${noTitle ? "" : `<h2 class="hbtitle">${esc(e.title)}</h2>`}
    ${e.image ? `<div class="hbimg">${imageHtml(e.image, e.title, id)}</div>` : ""}
    ${e.body && e.body.trim() ? `<div class="prose hbdesc">${md(e.body, { entryId: id, noEmbed: true })}</div>` : ""}
    ${tr.length ? `<h3 class="hbsub">${esc(e.title)} traits</h3>${tr.map(t => `<div class="prose hbtrait">${md(`***${t.n.replace(/\.$/, "")}.*** ${t.d || ""}`, { entryId: id, noEmbed: true })}</div>`).join("")}` : `<p class="muted">No traits yet.</p>`}
  </div>`;
}

// ----- Editor fields (inside the entry editor) -----
// A class or subclass feature can be a choice (Fighting Style, Favoured Enemy): f.opts = [{ n, d }], players pick f.pick
// of them on their sheet.
function hbOptRow(o) { o = o || {}; return `<div class="hbopt"><div class="frow tight"><label class="grow"><span>Choice</span><input type="text" class="hbo-n" value="${esc(o.n || "")}" placeholder="e.g. Archery"></label><button type="button" class="btn ghost small" data-act="hboptdel" title="Remove this choice">✕</button></div><textarea class="hbo-d" rows="2" placeholder="What it does">${esc(o.d || "")}</textarea>${mechEditorHtml(o.mech)}</div>`; }
function hbRow(kind, f) {
  f = f || {}; const on = Array.isArray(f.opts) && f.opts.length > 0;
  return `<div class="hbrow" data-hbrow="${kind}">
    <div class="frow tight">${!["rc", "bg"].includes(kind) ? `<label class="lvin"><span>Level</span><input type="number" min="1" max="20" class="hb-lv" value="${esc(f.lv || "")}"></label>` : ""}
      <label class="grow"><span>${kind !== "rc" ? "Feature" : "Trait"}</span><input type="text" class="hb-n" value="${esc(f.n || "")}" placeholder="${esc(f.ph || (kind === "sc" ? "e.g. Dragon Binding" : kind === "cl" ? "e.g. Extra Attack" : "e.g. Darkvision"))}"></label>
      <button type="button" class="btn ghost small hbdel" data-act="hbdel" title="Remove">✕</button></div>
    ${f.hint ? `<p class="hbhint">${esc(f.hint)}</p>` : ""}
    <div class="field"><textarea class="hb-d" rows="3" placeholder="What it does">${esc(f.d || "")}</textarea></div>
    ${mechEditorHtml(f.mech)}
    ${!["rc", "bg"].includes(kind) ? `<label class="check small hboptson"><input type="checkbox" class="hb-optson"${on ? " checked" : ""}> A list to choose from <small class="muted">(like Fighting Style: players pick on their sheet)</small></label>
    <div class="hbopts"${on ? "" : " hidden"}${Array.isArray(f.pickLv) && f.pickLv.length ? ` data-picklv="${esc(JSON.stringify(f.pickLv))}"` : ""}><label class="small">Players pick <input type="number" min="1" max="20" class="hb-pick mini" value="${esc(Array.isArray(f.pickLv) && f.pickLv.length ? f.pickLv[0][1] : f.pick || 1)}"></label>${Array.isArray(f.pickLv) && f.pickLv.length > 1 ? `<span class="muted small"> more as they level: ${f.pickLv.map(([L, k]) => `${k} at ${lvOrd(L)}`).join(", ")} (set the first number to start over)</span>` : ""}
      <div class="hboptlist">${(on ? f.opts : [{}]).map(hbOptRow).join("")}</div><button type="button" class="btn ghost small" data-act="hboptadd">+ Add a choice</button></div>` : ""}
  </div>`;
}
// What a subclass usually gets at each level, per class (from the Homebrew Subclass Guide): a new subclass starts as
// these rows, with the usual kind of feature as a hint. Rows left blank aren't saved.
const SC_TEMPLATE = {
  Artificer: [[3, "Spells", "Always-prepared spells at artificer levels 3, 5, 9, 13 and 17 (1st to 5th level), from outside the artificer list. They don't count against your prepared spells."], [3, "Tool Proficiency", "Proficiency with a kind of artisan's tools (or another of your choice if you have it)."], [3, "", "Combat: the feature that defines how this specialist plays."], [5, "Extra Attack", "Attack twice when you take the Attack action, or a combat bonus to the level 3 feature."], [9, "", "Upgrades the level 3 feature."], [15, "", "Upgrades the level 3 feature again."]],
  Barbarian: [[3, "", "While you rage, you…"], [6, "", "Often defensive."], [10, "", "Often support or utility."], [14, "", "Combat, often while raging."]],
  Bard: [[3, "", "Roleplay or new proficiencies."], [3, "", "Also at 3rd level: utility or combat."], [6, "", "Utility or combat."], [14, "", "Anything: the capstone of the college."]],
  Cleric: [[1, "Domain Spells", "Two always-prepared spells at cleric levels 1, 3, 5, 7 and 9, from any list."], [1, "", "Proficiency or utility."], [1, "", "Also at 1st level: often defines the playstyle."], [2, "Channel Divinity: …", "You can use your Channel Divinity to…"], [6, "", "Often support."], [8, "Divine Strike / Potent Spellcasting", "Once a turn, a weapon hit deals an extra 1d8 (2d8 at 14th level) of the domain's damage type; or add your Wisdom modifier to cleric cantrip damage."], [17, "", "Often defensive, or upgrades earlier features."]],
  Druid: [[2, "", "Often tied to Wild Shape."], [6, "", "Anything."], [10, "", "Combat."], [14, "", "Often defensive."]],
  Fighter: [[3, "", "Defines the playstyle. (Some archetypes skip a tier.)"], [7, "", "Often utility."], [10, "", "Upgrades the level 3 feature."], [15, "", "Upgrades the level 3 feature, often with more uses."], [18, "", "Combat."]],
  Monk: [[3, "", "Defines the tradition, usually utility. (Some just keep improving this feature.)"], [6, "", "Often utility."], [11, "", "Combat utility."], [17, "", "The tradition at its peak: many times a turn, or a high ki cost. Combat."]],
  Paladin: [[3, "Tenets of the Oath", "Four tenets the paladin swears to."], [3, "Oath Spells", "Two oath spells at paladin levels 3, 5, 9, 13 and 17, from any list."], [3, "Channel Divinity", "Two options: one for combat, one for combat or roleplay."], [7, "Aura of …", "Often support or utility. Its range grows to 30 feet at 18th level."], [15, "", "Anything."], [20, "", "Capstone: as an action, transform for 1 minute (often movement, a glow, combat and utility). Once per long rest."]],
  Ranger: [[3, "Magic", "An extra spell known at ranger levels 3, 5, 9, 13 and 17, from outside the ranger list. They don't count against your spells known."], [3, "", "Combat, often with extra damage."], [3, "", "Also at 3rd level: utility, if it has one."], [7, "", "Defence or mobility."], [11, "", "Combat, often many of something (attacks or summons)."], [15, "", "Often defensive."]],
  Rogue: [[3, "", "Roleplay."], [3, "", "Also at 3rd level: combat."], [9, "", "Often utility or roleplay."], [13, "", "Utility."], [17, "", "The archetype at its peak."]],
  Sorcerer: [[1, "Magic", "Optional: extra spells at 1st, 3rd, 5th, 7th and 9th level that can't be swapped except for others of the same school and list."], [1, "Quirks", "Optional: a d6 table of flavour quirks to roll or pick."], [1, "", "Often a minor effect, for flavour."], [6, "", "Often defensive."], [14, "", "Often a transformation, often with flight or mobility."], [18, "", "Once per long rest, or spend sorcery points for…"]],
  Warlock: [[1, "Expanded Spell List", "Two extra spells for each spell level 1 to 5, added to your warlock list, from outside it."], [1, "", "Defines the playstyle."], [6, "", "Often defensive."], [10, "", "Often buffs the level 1 feature."], [14, "", "Strong but limited."]],
  Wizard: [[2, "Savant", "Copying spells of the school costs half the gold and time, or another boon to how you learn spells."], [2, "", "Also at 2nd level: defines the playstyle."], [6, "", "Often utility."], [10, "", "Often utility."], [14, "", "Often upgrades the level 2 feature."]],
};
const scTemplate = cls => (SC_TEMPLATE[cls] || []).map(([lv, n, hint]) => ({ lv, ph: n || "Name this feature", hint: `Level ${lv}: ${hint}` }));
const scLevels = cls => [...new Set((SC_TEMPLATE[cls] || []).map(t => t[0]))].join(" / ");
function subclassFields(e) {
  const sc = e.subclass || {}, names = SRD_CLASS_NAMES(), cls = sc.cls || names[0] || "";
  const feats = (sc.features || []).length ? sc.features : scTemplate(cls).length ? scTemplate(cls) : [{ lv: (classFeats(cls) || {}).subLv || 3 }];
  return `<div class="frow"><label><span>For the class</span><select id="sc-cls">${names.map(n => `<option${n === cls ? " selected" : ""}>${n}</option>`).join("")}${cls && !names.includes(cls) ? `<option selected>${esc(cls)}</option>` : ""}</select></label>
      <p class="muted small grow">Players of this class can pick it in their level-up choices, and the sheet's fill button adds its features as they reach each level.</p></div>
    <p class="muted small" id="sc-tplnote">${scLevels(cls) ? `${esc(cls)} subclass features usually come at levels ${scLevels(cls)}.` : ""}</p>
    <div id="sc-rows" class="hbrows">${feats.map(f => hbRow("sc", f)).join("")}</div>
    <div class="frow tight"><button type="button" class="btn ghost small" data-act="hbadd" data-v="sc">+ Add a feature</button><button type="button" class="btn ghost small" data-act="sctpl" title="Add the usual feature levels for this class">Fill in the template</button></div>`;
}
// Fill the template in: rows you've written stay; empty ones go; the usual levels you haven't covered come back.
const hbRowEmpty = r => !r.querySelector(".hb-n").value.trim() && !r.querySelector("textarea.hb-d").value.trim();
function scFillTemplate(swapOnly) {
  const box = $("#sc-rows"), cls = ($("#sc-cls") || {}).value; if (!box) return;
  const rows = [...box.querySelectorAll(":scope > .hbrow")];
  if (swapOnly && rows.some(r => !hbRowEmpty(r))) return;
  rows.filter(hbRowEmpty).forEach(r => r.remove());
  box.querySelectorAll(":scope > .hbrow > .hbhint").forEach(h => h.remove()); // hints from another class's template
  const have = {}; [...box.querySelectorAll(":scope > .hbrow .hb-lv")].forEach(i => { const l = Number(i.value) || 0; have[l] = (have[l] || 0) + 1; });
  const add = []; scTemplate(cls).forEach(t => { if (have[t.lv]) have[t.lv]--; else add.push(t); });
  add.forEach(t => { box.insertAdjacentHTML("beforeend", hbRow("sc", t)); richify(box.lastElementChild.querySelector("textarea"), { tools: "small", base: 3 }); });
  [...box.querySelectorAll(":scope > .hbrow")].map((r, i) => [Number(r.querySelector(".hb-lv").value) || 99, i, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , r]) => box.appendChild(r));
  const note = $("#sc-tplnote"); if (note) note.textContent = scLevels(cls) ? `${cls} subclass features usually come at levels ${scLevels(cls)}.` : "";
  if (!swapOnly && !add.length) toast("Every usual level already has a feature.");
}
// Picking another class while nothing is written yet swaps in that class's template.
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "sc-cls") scFillTemplate(true); });
function raceFields(e) {
  const r = e.race || {};
  return `<div class="frow"><label><span>Size</span><select id="rc-size">${["Small", "Medium", "Large"].map(s => `<option${s === (r.size || "Medium") ? " selected" : ""}>${s}</option>`).join("")}</select></label>
      <label><span>Speed</span><input id="rc-speed" type="text" value="${esc(r.speed || "")}" placeholder="30 feet"></label>
      <label class="grow"><span>Ability Score Increase</span><input id="rc-asi" type="text" value="${esc(r.asi || "")}" placeholder="Your Strength score increases by 2."></label></div>
    <div id="rc-rows" class="hbrows">${((r.traits || []).length ? r.traits : [{}]).map(t => hbRow("rc", t)).join("")}</div>
    <button type="button" class="btn ghost small" data-act="hbadd" data-v="rc">+ Add a trait</button>`;
}
function hbAddRow(kind) {
  const box = $("#" + kind + "-rows"); if (!box) return;
  const last = box.querySelector(".hbrow:last-child .hb-lv");
  box.insertAdjacentHTML("beforeend", hbRow(kind, { lv: last ? last.value : "" }));
  const row = box.lastElementChild;
  richify(row.querySelector("textarea"), { tools: "small", base: 3 });
  const n = row.querySelector(".hb-n"); if (n) n.focus();
}
function readHbRows(kind) {
  return [...document.querySelectorAll(`#${kind}-rows .hbrow`)].map(r => {
    const o = { n: r.querySelector(".hb-n").value.trim(), d: r.querySelector("textarea.hb-d").value.trim() };
    const mech = readMechEditor(r.querySelector(":scope > .mxbox")); if (mech && mech.length) o.mech = mech; else if (r.querySelector(":scope > .mxbox[data-had]")) o.mech = []; // ([]: none, even where the rules have some)
    if (!["rc", "bg"].includes(kind)) o.lv = Math.max(1, Math.min(20, Number(r.querySelector(".hb-lv").value) || 1));
    const on = r.querySelector(".hb-optson");
    if (on && on.checked) { const opts = [...r.querySelectorAll(".hbopt")].map(x => { const m = readMechEditor(x.querySelector(".mxbox")); return Object.assign({ n: x.querySelector(".hbo-n").value.trim(), d: x.querySelector(".hbo-d").value.trim() }, m && m.length ? { mech: m } : {}); }).filter(x => x.n);
      if (opts.length) { o.opts = opts; o.pick = Math.max(1, Math.min(opts.length, Number(r.querySelector(".hb-pick").value) || 1));
        const pl = r.querySelector(".hbopts").dataset.picklv; if (pl) { try { const a = JSON.parse(pl); if (a[0] && a[0][1] === o.pick) o.pickLv = a; } catch (e) {} } } }
    return o;
  }).filter(o => o.n || o.d);
}
function readSubclassFields() { return { cls: $("#sc-cls").value, features: readHbRows("sc").sort((a, b) => a.lv - b.lv) }; }
function readRaceFields() { return { size: $("#rc-size").value, speed: $("#rc-speed").value.trim(), asi: $("#rc-asi").value.trim(), traits: readHbRows("rc") }; }

// ----- Artificer: not part of the SRD, so its features are short summaries in our own words (full text: Tasha's Cauldron of Everything) -----
const ARTIFICER_FEATS = [
  { n: "Magical Tinkering", lv: 1, d: "With thieves' or artisan's tools, give a Tiny nonmagical object one small magical property: it sheds dim light, plays a short recorded message, gives off a smell or sound, or shows a still image. You can keep a number of these going equal to your Intelligence modifier." },
  { n: "Infuse Item", lv: 2, d: "You learn artificer infusions and can put them into nonmagical objects at the end of a long rest, turning them into magic items. The number of infusions you know and can keep active at once grows as you level." },
  { n: "The Right Tool for the Job", lv: 3, d: "Spend an hour with thieves' tools or artisan's tools to make one set of artisan's tools of your choice. It lasts until you use this feature again." },
  { n: "Tool Expertise", lv: 6, d: "Your proficiency bonus is doubled for any ability check that uses a tool you're proficient with." },
  { n: "Flash of Genius", lv: 7, d: "When you or a creature you can see within 30 feet makes an ability check or saving throw, use your reaction to add your Intelligence modifier to it. Uses equal to your Intelligence modifier per long rest." },
  { n: "Magic Item Adept", lv: 10, d: "You can attune to up to four magic items. Crafting a common or uncommon magic item takes you a quarter of the usual time and half the usual gold." },
  { n: "Spell-Storing Item", lv: 11, d: "After a long rest, store a 1st- or 2nd-level artificer spell with a casting time of 1 action in a weapon or spellcasting focus. Anyone holding it can cast the stored spell with your spellcasting modifier, a number of times equal to twice your Intelligence modifier." },
  { n: "Magic Item Savant", lv: 14, d: "You can attune to up to five magic items, and you ignore class, race, spell and level requirements for using or attuning to them." },
  { n: "Magic Item Master", lv: 18, d: "You can attune to up to six magic items." },
  { n: "Soul of Artifice", lv: 20, d: "You gain +1 to all saving throws for each magic item you're attuned to. When you drop to 0 hit points without dying, you can end one of your infusions to drop to 1 hit point instead." }
];
if (typeof SRD_CLASS_FEATS !== "undefined" && !SRD_CLASS_FEATS.Artificer)
  SRD_CLASS_FEATS.Artificer = { hd: 8, subs: [], flavor: "Artificer Specialist", subLv: 3, asi: [4, 8, 12, 16, 19], f: ARTIFICER_FEATS, nonSrd: true };
