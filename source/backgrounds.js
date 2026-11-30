// ---------- Backgrounds: a library type, picked on the character sheet ----------
// e.bg = { skills, tools, langs, equip, asi, featRef, traits: [{ n, d, mech }] }. A character picks one (c.bgRef) and
// gets its features, with its skill and tool proficiencies and languages as mechanics (mechanics.js). For 2024-style
// backgrounds, an ability score increase (written, chosen on the sheet as an ASI) and an origin feat from the library.
const SRD_BACKGROUNDS = [{ title: "Acolyte", bg: { skills: "Insight, Religion", tools: "", langs: "Two of your choice",
  equip: "A holy symbol, a prayer book or prayer wheel, 5 sticks of incense, vestments, a set of common clothes, and a pouch containing 15 gp",
  traits: [{ n: "Shelter of the Faithful", d: "As an acolyte, you command the respect of those who share your faith, and you can perform the religious ceremonies of your deity. You and your adventuring companions can expect to receive free healing and care at a temple, shrine, or other established presence of your faith, though you must provide any material components needed for spells. Those who share your religion will support you (but only you) at a modest lifestyle.\n\nYou might also have ties to a specific temple dedicated to your chosen deity or pantheon, and you have a residence there. While near your temple, you can call upon the priests for assistance, provided the assistance you ask for is not hazardous and you remain in good standing with your temple." }] },
  body: "You have spent your life in the service of a temple to a specific god or pantheon of gods. You act as an intermediary between the realm of the holy and the mortal world, performing sacred rites and offering sacrifices in order to conduct worshipers into the presence of the divine.", src: "SRD 5.1 (2014)" }];

const bgList = () => [...S.entries.entries()].filter(([, e]) => e.type === "background" && e.title && !(PLAYER && e.hidden)).sort((a, b) => byName(a[1].title, b[1].title));
const raceList = () => [...S.entries.entries()].filter(([, e]) => e.type === "race" && e.title && !(PLAYER && e.hidden)).sort((a, b) => byName(a[1].title, b[1].title));
const bgSplit = s => String(s || "").split(/\s*[,;]\s*|\s+and\s+/).map(x => x.trim()).filter(x => x && !/choice|of your/i.test(x));
// A background's features as the sheet gets them: proficiencies first (as mechanics), then its own features.
function bgFeatures(e) {
  const b = e.bg || {}, out = [], prof = [];
  bgSplit(b.skills).forEach(v => prof.push({ k: "prof", c: "skill", v }));
  bgSplit(b.tools).forEach(v => prof.push({ k: "prof", c: "tool", v }));
  bgSplit(b.langs).forEach(v => prof.push({ k: "prof", c: "lang", v }));
  const txt = [b.skills && `Skills: ${b.skills}`, b.tools && `Tools: ${b.tools}`, b.langs && `Languages: ${b.langs}`].filter(Boolean).join(". ");
  if (txt) out.push({ n: "Background proficiencies", d: txt + ".", mech: prof });
  if ((b.asi || "").trim()) out.push({ n: "Background ability scores", d: b.asi.trim(), mech: [] });
  if ((b.equip || "").trim()) out.push({ n: "Background equipment", d: b.equip.trim(), mech: [] });
  (b.traits || []).forEach(t => out.push(t));
  return out;
}
function bgHtml(id, e, noTitle) {
  const b = e.bg || {}, line = (l, v) => v ? `<p><strong>${l}.</strong> ${esc(v)}</p>` : "";
  const ft = b.featRef && S.entries.get(b.featRef);
  return `<div class="hbbox"><p class="hbkind">Background${e.src || b.src ? ` <span class="srcpill">${esc(e.src || b.src)}</span>` : ""}</p>${noTitle ? "" : `<h2 class="hbtitle">${esc(e.title)}</h2>`}
    ${e.body && e.body.trim() ? `<div class="prose hbdesc">${md(e.body, { entryId: id, noEmbed: true })}</div>` : ""}
    <div class="prose">${line("Skill proficiencies", b.skills)}${line("Tool proficiencies", b.tools)}${line("Languages", b.langs)}${line("Ability scores", b.asi)}${ft ? `<p><strong>Origin feat.</strong> <a href="#entry-${esc(b.featRef)}">${esc(ft.title)}</a></p>` : ""}${line("Equipment", b.equip)}</div>
    ${(b.traits || []).map(t => `<div class="prose hbtrait">${md(`***${String(t.n || "").replace(/\.$/, "")}.*** ${t.d || ""}`, { entryId: id, noEmbed: true })}</div>`).join("")}</div>`;
}
function bgFields(e) {
  const b = e.bg || {}, feats = [...S.entries.entries()].filter(([, x]) => x.type === "feat").sort((x, y) => byName(x[1].title, y[1].title));
  return `<div class="frow"><label class="grow"><span>Skill proficiencies</span><input id="bg-skills" type="text" value="${esc(b.skills || "")}" placeholder="Insight, Religion"></label>
      <label class="grow"><span>Tool proficiencies</span><input id="bg-tools" type="text" value="${esc(b.tools || "")}" placeholder="e.g. Thieves' tools"></label>
      <label class="grow"><span>Languages</span><input id="bg-langs" type="text" value="${esc(b.langs || "")}" placeholder="e.g. Elvish, or Two of your choice"></label></div>
    <div class="frow"><label class="grow"><span>Equipment</span><input id="bg-equip" type="text" value="${esc(b.equip || "")}" placeholder="What a character starts with"></label></div>
    <div class="frow"><label class="grow"><span>Ability scores <small class="muted">optional (2024)</small></span><input id="bg-asi" type="text" value="${esc(b.asi || "")}" placeholder="e.g. Wisdom, Intelligence, Charisma"></label>
      <label class="grow"><span>Origin feat <small class="muted">optional (2024)</small></span><select id="bg-feat"><option value="">None</option>${feats.map(([id, f]) => `<option value="${esc(id)}"${id === b.featRef ? " selected" : ""}>${esc(f.title)}</option>`).join("")}</select></label></div>
    <p class="muted small">Named skills, tools and languages become proficiencies on the sheet. Ones "of your choice" are left for the player to add.</p>
    <div id="bg-rows" class="hbrows">${((b.traits || []).length ? b.traits : [{}]).map(t => hbRow("bg", t)).join("")}</div>
    <button type="button" class="btn ghost small" data-act="hbadd" data-v="bg">+ Add a feature</button>`;
}
function readBgFields() { const v = id => (($("#" + id) || {}).value || "").trim();
  return { skills: v("bg-skills"), tools: v("bg-tools"), langs: v("bg-langs"), equip: v("bg-equip"), asi: v("bg-asi"), featRef: v("bg-feat") || undefined, traits: readHbRows("bg") }; }
// One-time: the SRD's background in the library.
async function migrateBackgrounds() {
  if (migrating || MIG_DONE.bg) return; migrating = true; MIG_DONE.bg = true;
  try { const now = new Date().toISOString();
    for (const b of SRD_BACKGROUNDS) { if ([...S.entries.values()].some(e => e.type === "background" && e.title === b.title)) continue;
      const id = newId(), doc = { type: "background", title: b.title, bg: b.bg, body: b.body, src: b.src, tags: [], srd: "SRD 5.1", created: now, updated: now }; await S.db.doc("entries/" + id).set(doc); S.entries.set(id, doc); }
    await S.db.doc("settings/imports").set(Object.assign({}, S.imports, { bg: now }));
  } catch (e) { console.warn(e); } finally { migrating = false; }
}

// ----- On the sheet: race and background picked from the library -----
// A race with subraces (traits named "… (subrace)") offers them as a second choice; the sheet's race is the subrace's name.
function raceSubs(e) { return ((e && e.race && e.race.traits) || []).map(t => (String(t.n || "").match(/^(.+?)\s*\(subrace\)$/i) || [])[1]).filter(Boolean); }
function racePickHtml(c, id) {
  const list = raceList(), cur = c.raceRef && S.entries.get(c.raceRef) ? c.raceRef : (list.find(([, e]) => String(c.race || "").toLowerCase().includes(e.title.toLowerCase())) || [])[0] || "";
  const e = cur && S.entries.get(cur), subs = raceSubs(e), known = !!cur || !c.race;
  return `<label><span>Race</span><select data-cpick="race" data-id="${esc(id)}"><option value="">Choose…</option>${list.map(([rid, r]) => `<option value="${esc(rid)}"${rid === cur ? " selected" : ""}>${esc(r.title)}</option>`).join("")}${known ? "" : `<option value="" selected>${esc(c.race)} (written)</option>`}</select></label>
    ${subs.length ? `<label><span>Subrace</span><select data-cpick="subrace" data-id="${esc(id)}"><option value="">None</option>${subs.map(s => `<option${String(c.race || "").toLowerCase().includes(s.toLowerCase()) ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>` : ""}`;
}
function bgPickHtml(c, id) {
  const list = bgList(), cur = c.bgRef && S.entries.get(c.bgRef) ? c.bgRef : (list.find(([, e]) => String(c.background || "").toLowerCase() === e.title.toLowerCase()) || [])[0] || "";
  return `<label><span>Background</span><select data-cpick="bg" data-id="${esc(id)}"><option value="">Choose…</option>${list.map(([bid, b]) => `<option value="${esc(bid)}"${bid === cur ? " selected" : ""}>${esc(b.title)}</option>`).join("")}${cur || !c.background ? "" : `<option value="" selected>${esc(c.background)} (written)</option>`}</select></label>`;
}
document.addEventListener("change", ev => {
  const t = ev.target; if (!t.matches || !t.matches("[data-cpick]")) return; const id = t.dataset.id, k = t.dataset.cpick, v = t.value;
  // (A speed left at the usual 30 ft is cleared, so the race's own speed is used.)
  if (k === "race") charChange(id, x => { const e = v && S.entries.get(v); x.raceRef = v || undefined; x.race = e ? e.title : ""; if (/^\s*30\s*(ft\.?|feet)?\s*$/i.test(String(x.speed || ""))) x.speed = ""; });
  else if (k === "subrace") charChange(id, x => { const e = x.raceRef && S.entries.get(x.raceRef); x.race = v || (e ? e.title : x.race); });
  else if (k === "bg") charChange(id, x => { const e = v && S.entries.get(v); x.bgRef = v || undefined; x.background = e ? e.title : ""; });
});
// The background's features for autoFeatures (multiclass.js), and its origin feat.
function bgAutoFeatures(c) {
  const e = c.bgRef ? S.entries.get(c.bgRef) : bgList().map(x => x[1]).find(b => String(c.background || "").toLowerCase() === b.title.toLowerCase());
  if (!e || e.type !== "background") return [];
  const out = bgFeatures(e).map(f => Object.assign({ name: f.n, source: "Background", note: e.title, desc: f.d || "", auto: 1 }, Array.isArray(f.mech) ? { mech: f.mech } : {}));
  const ft = e.bg && e.bg.featRef && S.entries.get(e.bg.featRef); if (ft) out.push({ name: ft.title, source: "Feat", note: "Origin feat · " + e.title, desc: ft.body || "", auto: 1, featRef: e.bg.featRef });
  return out;
}

// ---------- Things to do: the bar at the top of a sheet, and the level-up dialog ----------
// Nothing pops up by itself: a slim bar lists what's waiting (a level reached on XP, a subclass or Ability Score
// Improvement not chosen, a feature's choices not made, no race or background); clicking it opens the dialog.
const XP_LEVELS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const xpLevel = xp => { const n = Number(String(xp || "").replace(/[^\d]/g, "")); if (!n) return 0; let l = 1; XP_LEVELS.forEach((t, i) => { if (n >= t) l = i + 1; }); return l; };
function charTodo(c) {
  const out = [], L = typeof charClasses === "function" ? charClasses(c) : [];
  const xl = xpLevel(c.xp); if (xl > (Number(c.level) || 1)) out.push({ k: "level", t: `Level ${xl} reached` });
  if (!String(c.race || "").trim()) out.push({ k: "race", t: "Race" });
  if (!String(c.background || "").trim()) out.push({ k: "bg", t: "Background" });
  L.forEach((x, i) => { const cls = i === 0 && typeof detectSrdClass === "function" ? detectSrdClass(c) || x.name : x.name, d = classFeats(cls); if (!d) return; const lvl = L.length > 1 ? Number(x.level) || 1 : Number(c.level) || 1;
    if (lvl >= d.subLv && !String((i === 0 ? c.subclass : x.subclass) || "").trim()) out.push({ k: "sub", t: d.flavor || "Subclass" });
    d.asi.filter(v => v <= lvl).forEach(v => { const p = (c.asi || {})[i === 0 ? String(v) : cls + ":" + v] || {}; if (!p.type || (p.type === "one" && !p.a) || (p.type === "two" && !(p.a && p.b)) || (p.type === "feat" && !p.feat)) out.push({ k: "asi", t: `Ability Score Improvement (${L.length > 1 ? cls + " " : ""}level ${v})` }); }); });
  (typeof charFeatList === "function" ? charFeatList(c) : []).forEach(f => { if (!Array.isArray(f.opts) || !f.opts.length) return; const n = Math.min(Number(f.pick) || 1, f.opts.length), got = ((c.featPicks || {})[featKey(f.name)] || []).filter(Boolean).length;
    if (got < n) out.push({ k: "pick", t: `${f.name}: choose ${n - got}` }); });
  return out;
}
function todoBarHtml(c, id) {
  const t = charTodo(c); if (!t.length) return "";
  const lv = t.find(x => x.k === "level"), rest = t.filter(x => x.k !== "level");
  return `<button class="todobar" data-act="ludlg" data-id="${esc(id)}"><span class="todoic">${lv ? "⬆" : "●"}</span><span class="todotxt"><strong>${lv ? esc(lv.t) : `${rest.length} thing${rest.length === 1 ? "" : "s"} to choose`}</strong>${lv && rest.length ? ` · ${rest.length} thing${rest.length === 1 ? "" : "s"} to choose` : ""}<span class="muted"> · ${esc(rest.slice(0, 3).map(x => x.t).join(", "))}${rest.length > 3 ? "…" : ""}</span></span><span class="todogo">Continue →</span></button>`;
}
// The dialog: adding a level (to which class, and its hit points), then every choice still open, using the sheet's own controls.
function luDlgHtml(id) {
  const c = S.chars.get(id); if (!c) return ""; const L = charClasses(c), t = charTodo(c), P = canPlay();
  const names = allClassNames ? allClassNames() : L.map(x => x.name), xl = xpLevel(c.xp), lvl = Number(c.level) || 1;
  const first = L[0] && hpDie ? hpDie(L[0].name) : 8;
  const addLv = lvl < 20 ? `<section class="lusec"><h3>Add a level <span class="muted small">now level ${lvl}${xl > lvl ? `, XP says ${xl}` : ""}</span></h3>
      <div class="frow tight"><label><span>Class</span><select id="lu-cls">${L.map(x => `<option value="${esc(x.name)}">${esc(x.name)} ${(Number(x.level) || 0) + 1}</option>`).join("")}<option disabled>──────</option>${names.filter(n => !L.some(x => x.name === n)).map(n => `<option value="${esc(n)}">${esc(n)} 1 (multiclass)</option>`).join("")}</select></label>
        <label><span>Hit points</span><select id="lu-hp"><option value="avg">Take the average</option><option value="roll">I rolled…</option></select></label><label id="lu-rollw" hidden><span>Roll</span><input id="lu-roll" type="number" min="1" max="12" class="mini"></label>
        <button class="btn" data-act="luadd" data-id="${esc(id)}">Add level</button></div>
      <p class="muted small" id="lu-note"></p></section>` : "";
  const pick = t.filter(x => x.k !== "level" && x.k !== "race" && x.k !== "bg");
  const feats = charFeatList(c).filter(f => Array.isArray(f.opts) && f.opts.length && ((c.featPicks || {})[featKey(f.name)] || []).filter(Boolean).length < Math.min(Number(f.pick) || 1, f.opts.length));
  const choices = pick.length ? `<section class="lusec"><h3>Choices</h3>${typeof levelupHtml === "function" && pick.some(x => x.k === "sub" || x.k === "asi") ? levelupHtml(c, id, false, P) : ""}
      ${feats.map(f => `<div class="lufeat"><strong>${esc(f.name)}</strong>${featPicksHtml(c, f, P)}</div>`).join("")}</section>` : "";
  const who = t.some(x => x.k === "race" || x.k === "bg") ? `<section class="lusec"><h3>Race and background</h3><div class="frow">${!String(c.race || "").trim() ? racePickHtml(c, id) : ""}${!String(c.background || "").trim() ? bgPickHtml(c, id) : ""}</div></section>` : "";
  return `<div class="sheet ludlg" data-id="${esc(id)}"><h2>${esc(c.name)}: level up and choices</h2>${addLv}${who}${choices}${!pick.length && !who ? `<p class="muted">Nothing else to choose.</p>` : ""}
    <div class="acts"><button class="btn ghost" data-act="closemodal">Done</button></div></div>`;
}
function luOpen(id) { openModal(luDlgHtml(id), m => luWire(m, id)); }
function luWire(m, id) { const hp = m.querySelector("#lu-hp"), cl = m.querySelector("#lu-cls");
  const note = () => { const die = hpDie(cl.value), con = cMod(S.chars.get(id), "con"); m.querySelector("#lu-note").textContent = `d${die} hit die: average ${hpAvg(die)} + CON ${signed(con)} = ${Math.max(1, hpAvg(die) + con)} hit points.`; };
  if (hp) { hp.onchange = () => { m.querySelector("#lu-rollw").hidden = hp.value !== "roll"; }; cl.onchange = note; note(); } }
// After a change from inside the dialog, it's drawn again with what's left.
function luRefresh(id) { const box = document.querySelector("#modal .ludlg"); if (!box || box.dataset.id !== id) return; const m = box.parentElement; const keep = m.scrollTop;
  box.outerHTML = luDlgHtml(id); luWire(m, id); m.scrollTop = keep; }
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-act=ludlg],[data-act=luadd]"); if (!b) return; const id = b.dataset.id;
  if (b.dataset.act === "ludlg") { luOpen(id); return; }
  const cls = document.getElementById("lu-cls").value, mode = document.getElementById("lu-hp").value, roll = Number(document.getElementById("lu-roll").value) || 0;
  if (mode === "roll" && !(roll >= 1 && roll <= hpDie(cls))) { toast(`Enter what you rolled on the d${hpDie(cls)}.`, "bad"); return; }
  charChange(id, x => { const L = charClasses(x).map(q => Object.assign({}, q)); let e = L.find(q => q.name === cls); if (!e) { e = { name: cls, level: 0 }; L.push(e); }
    e.level = (Number(e.level) || 0) + 1; if (mode === "roll") e.rolls = Object.assign({}, e.rolls, { [e.level]: roll }); x.classList = L; x.level = L.reduce((s, q) => s + (Number(q.level) || 0), 0); x.classes = L.map(q => q.name + " " + q.level).join(" / "); });
  toast(`${cls} level added.`);
});
