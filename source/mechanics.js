// ---------- Mechanics: what a feature does to the numbers on a character sheet ----------
// Any feature (a class's, a subclass's, a race's trait, a background's, a feat) can carry f.mech = [effect, …]:
//   { k: "ac", f: "10 + DEX + WIS", shield: true }   an AC to use when no armour is worn (the sheet takes the best)
//   { k: "res", n: "Ki", f: "monk level", reset: "short" }   a resource the sheet keeps (its top worked out)
//   { k: "bonus", t: "speed", f: "10" }               added to a number (MECH_TARGETS)
//   { k: "set", t: "darkvision", f: "60" }            a number at least this (the biggest wins): speed, darkvision
//   { k: "prof", c: "skill", v: "insight" }           a proficiency (save, skill, expertise, armour, weapon, tool, language)
//   { k: "ability", a: "con", f: "2", max: 20 }       added to an ability score, up to max
//   { k: "rest", n: "Bardic Inspiration", reset: "short" }   changes when another feature's resource comes back
// Formulas: numbers, + − × ÷, brackets, STR DEX CON INT WIS CHA (modifiers), level (character level), "<class> level",
// "class level" (the level in the class the feature is from), PB, and min, max, half, floor, ceil, steps.
const MECH_KINDS = [["ac", "Armour class"], ["res", "Resource"], ["bonus", "Bonus"], ["set", "At least"], ["prof", "Proficiency"], ["ability", "Ability score"], ["rest", "Resource rest"]];
const MECH_TARGETS = [["res", "A resource (by name)"], ["ac", "AC"], ["speed", "Speed (ft)"], ["init", "Initiative"], ["hp", "Hit point maximum"], ["attack", "Weapon attacks (to hit)"], ["attack.melee", "Melee weapon attacks (to hit)"], ["attack.ranged", "Ranged weapon attacks (to hit)"],
  ["damage.melee", "Melee weapon damage"], ["saves", "Saving throws"], ["checks.unproficient", "Ability checks you're not proficient in"], ["spelldc", "Spell save DC"], ["spellattack", "Spell attacks"]];
const MECH_SETS = [["speed", "Walking speed (ft)"], ["darkvision", "Darkvision (ft)"]];
const MECH_PROFS = [["save", "Saving throw"], ["skill", "Skill"], ["expertise", "Expertise (skill)"], ["armour", "Armour"], ["weapon", "Weapons"], ["tool", "Tool"], ["lang", "Language"]];
const MECH_ABIL = ["str", "dex", "con", "int", "wis", "cha"];

// ----- Formulas -----
// Read once into a little tree, then worked out for a character. Nothing in a formula runs as code.
const MECH_PARSED = new Map();
function mechParse(src) {
  const key = String(src == null ? "" : src); if (MECH_PARSED.has(key)) return MECH_PARSED.get(key);
  const toks = [], s = key.replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-"); let i = 0;
  while (i < s.length) { const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    const dm = s.slice(i).match(/^(\d*)d(\d+)(?![A-Za-z])/i); if (dm) { toks.push({ t: "d", n: Number(dm[1]) || 1, s: Number(dm[2]) }); i += dm[0].length; continue; } // dice: 2d4
    if (/[0-9.]/.test(ch)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; toks.push({ t: "n", v: Number(s.slice(i, j)) }); i = j; continue; }
    if (/[A-Za-z']/.test(ch)) { let j = i; while (j < s.length && /[A-Za-z'_-]/.test(s[j])) j++; toks.push({ t: "w", v: s.slice(i, j) }); i = j; continue; }
    if ("+-*/(),=:".includes(ch)) { toks.push({ t: ch === ":" ? "=" : ch }); i++; continue; }
    throw new Error(`I don't know “${ch}”`); }
  let p = 0, diceN = 0; const peek = () => toks[p], eat = t => { if (!toks[p] || toks[p].t !== t) throw new Error(t === ")" ? "A bracket isn't closed" : `Expected “${t}”`); return toks[p++]; };
  const FN = ["min", "max", "half", "floor", "ceil", "steps"];
  function expr() { let a = term(); while (peek() && (peek().t === "+" || peek().t === "-")) { const op = toks[p++].t; a = { op, a, b: term() }; } return a; }
  function term() { let a = unary(); while (peek() && (peek().t === "*" || peek().t === "/")) { const op = toks[p++].t; a = { op, a, b: unary() }; } return a; }
  function unary() { if (peek() && peek().t === "-") { p++; return { op: "neg", a: unary() }; } if (peek() && peek().t === "+") { p++; return unary(); } return atom(); }
  function atom() {
    const k = toks[p++]; if (!k) throw new Error("The formula ends too soon");
    if (k.t === "n") return { n: k.v };
    if (k.t === "d") return { dice: [k.n, k.s], di: diceN++ };
    if (k.t === "(") { const e = expr(); eat(")"); return e; }
    if (k.t === "w") { const w = k.v.toLowerCase();
      if (FN.includes(w)) { eat("("); const args = []; if (peek() && peek().t !== ")") for (;;) { const a = expr(); if (peek() && peek().t === "=") { p++; args.push({ pair: [a, expr()] }); } else args.push(a); if (peek() && peek().t === ",") { p++; continue; } break; } eat(")"); return { fn: w, args }; }
      if (MECH_ABIL.includes(w)) return { v: w };
      if (w === "pb" || w === "proficiency") return { v: "pb" };
      if (w === "level") return { v: "level" };
      // "<class> level": the words up to "level" name the class ("class level": the feature's own class).
      const words = [w]; while (peek() && peek().t === "w" && peek().v.toLowerCase() !== "level") words.push(toks[p++].v.toLowerCase());
      if (peek() && peek().t === "w" && peek().v.toLowerCase() === "level") { p++; return { cls: words.join(" ") }; }
      throw new Error(`I don't know “${k.v}”`); }
    throw new Error("Something's missing before “" + (k.t || "") + "”");
  }
  let tree; try { tree = expr(); if (p < toks.length) throw new Error("There's something extra at the end"); tree = { ok: true, tree }; } catch (e) { tree = { ok: false, error: e.message }; }
  MECH_PARSED.set(key, tree); return tree;
}
// ctx: { c, cls, raw } (raw: ability modifiers without what mechanics add, for ability effects themselves)
function mechVal(src, ctx) {
  const P = mechParse(src); if (!P.ok) return NaN; const c = ctx.c || {};
  const lvlOf = name => { if (name === "class") { if (!ctx.cls) return Number(c.level) || 1; name = String(ctx.cls).toLowerCase(); } const x = (typeof charClasses === "function" ? charClasses(c) : []).find(q => String(q.name).toLowerCase() === name); return x ? Number(x.level) || 0 : 0; };
  const mod = a => ctx.raw ? Math.floor(((Number((c.abilities || {})[a]) || 10) - 10) / 2) : cMod(c, a);
  const ev = n => {
    if (n.n != null) return n.n;
    // Dice: what the character rolled for it (c.mrolls, by effect and die), or the average until then (2d4: 5).
    if (n.dice) { const k = ctx.rk != null ? ctx.rk + ":" + n.di : null, r = k && (c.mrolls || {})[k]; return r != null ? Number(r) : Math.floor(n.dice[0] * (n.dice[1] + 1) / 2); }
    if (n.v) return n.v === "pb" ? cPB(c) : n.v === "level" ? Number(c.level) || 1 : mod(n.v);
    if (n.cls) return lvlOf(n.cls);
    if (n.op === "neg") return -ev(n.a);
    if (n.op) { const a = ev(n.a), b = ev(n.b); return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : b ? a / b : 0; }
    if (n.fn) { const A = n.args;
      if (n.fn === "steps") { const x = ev(A[0]); let out = 0; A.slice(1).forEach(q => { if (q.pair && x >= ev(q.pair[0])) out = ev(q.pair[1]); }); return out; }
      const v = A.filter(q => !q.pair).map(ev); if (!v.length) return 0;
      return n.fn === "min" ? Math.min(...v) : n.fn === "max" ? Math.max(...v) : n.fn === "half" ? Math.floor(v[0] / 2) : n.fn === "floor" ? Math.floor(v[0]) : Math.ceil(v[0]); }
    return 0; };
  const r = ev(P.tree); return isFinite(r) ? Math.floor(r) : NaN;
}

// ----- A character's mechanics -----
// Every effect from what the character has, with the feature and class it came from. Kept for a moment per sheet (the
// sheet asks many times while it's drawn); a changed sheet is a new object, so it's worked out again.
const MECH_CACHE = new WeakMap();
function charMechs(c) {
  if (!c) return []; const hit = MECH_CACHE.get(c), now = Date.now(); if (hit && now - hit.t < 400) return hit.m;
  if (charMechs.busy) return []; // (working out the features can't ask for the mechanics again)
  const out = []; let feats = [];
  charMechs.busy = true; try { feats = typeof charFeatList === "function" ? charFeatList(c) : []; } catch (e) { feats = []; } finally { charMechs.busy = false; }
  feats.forEach(f => { const m = Array.isArray(f.mech) ? f.mech : mechDefaults(f); (m || []).forEach(e => out.push({ e, f, cls: f.cls || "" }));
    // A choice made under the feature (a fighting style, say) brings its own mechanics.
    if (Array.isArray(f.opts) && f.opts.length) ((c.featPicks || {})[featKey(f.name)] || []).forEach(nm => { const o = f.opts.find(x => x.n === nm); if (!o) return;
      (Array.isArray(o.mech) ? o.mech : MECH_DEFAULTS["opt:" + featKey(o.n)] || []).forEach(e => out.push({ e, f: Object.assign({}, f, { name: o.n }), cls: f.cls || "" })); }); });
  // The race's walking speed (its entry's Speed).
  const re = typeof detectRaceChoice === "function" && raceEntryOf(c); if (re && /\d/.test((re.race || {}).speed || "")) out.push({ e: { k: "set", t: "speed", f: String(parseInt(re.race.speed, 10)) }, f: { name: re.title + " speed" }, cls: "" });
  MECH_CACHE.set(c, { t: now, m: out }); return out;
}
// The library race entry the character's race is (picked, or found from what's written).
function raceEntryOf(c) {
  if (c.raceRef && S.entries.get(c.raceRef)) return S.entries.get(c.raceRef); const t = String(c.race || "").toLowerCase(); if (!t) return null;
  return [...S.entries.values()].filter(e => e.type === "race" && e.title && t.includes(String(e.title).toLowerCase())).sort((a, b) => b.title.length - a.title.length)[0] || null;
}
const mechOf = (c, k) => charMechs(c).filter(x => x.e && x.e.k === k);
const mechKey = x => featKey(x.f.name) + "|" + (x.e.k || "") + "|" + (x.e.t || "") + "|" + featKey(x.e.n || "") + "|" + (x.e.f || "");
const mechSum = (c, t) => mechOf(c, "bonus").filter(x => x.e.t === t).reduce((s, x) => s + (mechVal(x.e.f, { c, cls: x.cls, rk: mechKey(x) }) || 0), 0);
// Bonuses to a resource, by its name (a level 9 feature adding 2d4 + WIS to a pool, say).
const mechResBonuses = (c, name) => mechOf(c, "bonus").filter(x => x.e.t === "res" && String(x.e.n || "").trim().toLowerCase() === String(name || "").trim().toLowerCase());
const mechResBonus = (c, name) => mechResBonuses(c, name).reduce((s, x) => s + (mechVal(x.e.f, { c, cls: x.cls, rk: mechKey(x) }) || 0), 0);
// On the sheet: a button to roll each die a resource's bonuses still have at their average.
function resDiceHtml(c, id, r) {
  if (!r || !r.name || typeof mechResBonuses !== "function") return ""; const out = [];
  mechResBonuses(c, r.name).forEach(x => mechDice(c, x).forEach(d => { if (d.rolled == null) out.push(`<button class="btn ghost tiny" data-act="mxroll" data-id="${esc(id)}" data-k="${esc(d.key)}" data-n="${d.n}" data-s="${d.s}" title="${esc(x.f.name)}: roll ${d.n}d${d.s} for ${esc(r.name)} (it's at its average, ${Math.floor(d.n * (d.s + 1) / 2)}, until then)">🎲 ${d.n}d${d.s}</button>`); }));
  return out.join("");
}
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=mxroll]"); if (!b) return;
  const n = Number(b.dataset.n) || 1, sd = Number(b.dataset.s) || 4, rolls = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * sd)), t = rolls.reduce((a, v) => a + v, 0);
  charChange(b.dataset.id, x => { x.mrolls = Object.assign({}, x.mrolls, { [b.dataset.k]: t }); }); toast(`Rolled ${n}d${sd}: ${rolls.join(" + ")}${n > 1 ? " = " + t : ""}`); });
// In Edit sheet: the dice a resource's bonuses use, to type in what was rolled at the table (blank = the average).
function resDiceEditHtml(c, id, r) {
  if (!r || !r.name || typeof mechResBonuses !== "function") return ""; const out = [];
  mechResBonuses(c, r.name).forEach(x => mechDice(c, x).forEach(d => { const avg = Math.floor(d.n * (d.s + 1) / 2);
    out.push(`<label class="mxdice"><span>${d.n}d${d.s} rolled <small class="muted">(${esc(x.f.name)})</small></span><input type="number" class="mini mxroll-in" min="${d.n}" max="${d.n * d.s}" data-id="${esc(id)}" data-k="${esc(d.key)}" value="${d.rolled == null ? "" : esc(d.rolled)}" placeholder="${avg}" title="What was rolled. Leave blank to use the average, ${avg}."></label>`); }));
  return out.length ? `<div class="frow tight mxdicerow">${out.join("")}</div>` : "";
}
document.addEventListener("change", ev => { const i = ev.target.closest && ev.target.closest(".mxroll-in"); if (!i) return;
  const raw = i.value.trim(), n = Number(raw), lo = Number(i.min) || 1, hi = Number(i.max) || 999;
  if (raw && (!Number.isFinite(n) || n < lo || n > hi)) { toast(`A roll of ${i.closest("label").querySelector("span").firstChild.textContent.replace(" rolled", "")} is between ${lo} and ${hi}.`, "bad"); i.value = ""; return; }
  charChange(i.dataset.id, x => { const m = Object.assign({}, x.mrolls); if (raw) m[i.dataset.k] = Math.round(n); else delete m[i.dataset.k]; x.mrolls = m; }); });
// The dice in a formula, for rolling them: [{ key, n, s, rolled }].
function mechDice(c, x) { const P = mechParse(x.e.f), out = []; if (!P.ok) return out; const rk = mechKey(x), walk = n => { if (!n) return; if (n.dice) out.push({ key: rk + ":" + n.di, n: n.dice[0], s: n.dice[1], rolled: (c.mrolls || {})[rk + ":" + n.di] }); ["a", "b"].forEach(q => walk(n[q])); (n.args || []).forEach(q => q.pair ? q.pair.forEach(walk) : walk(q)); }; walk(P.tree); return out; }
const mechMax = (c, t) => mechOf(c, "set").filter(x => x.e.t === t).reduce((s, x) => Math.max(s, mechVal(x.e.f, { c, cls: x.cls }) || 0), 0);
// A proficiency's value can list several (commas); a save can be named as WIS or Wisdom.
const mechProfNames = e => String(e.v || "").split(/\s*[,;]\s*|\s+and\s+/).map(s => s.trim().toLowerCase()).filter(Boolean);
const mechHasProf = (c, cat, v) => { const want = String(v).toLowerCase(); return mechOf(c, "prof").some(x => x.e.c === cat && mechProfNames(x.e).some(n => n === want || (cat === "save" && n.slice(0, 3) === want.slice(0, 3)))); };
const mechProfs = (c, cat) => mechOf(c, "prof").filter(x => x.e.c === cat).flatMap(x => mechProfNames(x.e));
// A skill's level with the mechanics: 0 none, 1 proficient, 2 expertise.
const mechSkillLv = (c, k, label) => mechHasProf(c, "expertise", label) || mechHasProf(c, "expertise", k) ? 2 : mechHasProf(c, "skill", label) || mechHasProf(c, "skill", k) ? 1 : 0;
// Speed as the sheet shows it: what's written, as it is; or, left blank, worked out (the race's, plus features' bonuses).
function cSpeed(c) {
  const t = String(c.speed == null ? "" : c.speed).trim();
  return t || (Math.max(mechMax(c, "speed"), 0) || 30) + mechSum(c, "speed") + " ft";
}
// What the mechanics add to an ability score (worked out from the scores as written, so they can't feed themselves).
function mechAbility(c, a, base) {
  let add = 0, cap = 0; mechOf(c, "ability").filter(x => x.e.a === a).forEach(x => { add += mechVal(x.e.f, { c, cls: x.cls, raw: true }) || 0; cap = Math.max(cap, Number(x.e.max) || 0); });
  return add ? Math.min(Math.max(base, cap || 20), base + add) : base;
}
// Unarmoured AC choices from the mechanics: [{ v, label, shield }].
function mechAcOptions(c) {
  return mechOf(c, "ac").map(x => { const v = mechVal(x.e.f, { c, cls: x.cls }); return isFinite(v) ? { v, label: `${esc(x.f.name)}: ${esc(x.e.f)}`, shield: x.e.shield !== false } : null; }).filter(Boolean);
}
// The resources the character's features give: [{ key, name, f, cls, reset, from }].
function mechResources(c) {
  const rests = new Map(mechOf(c, "rest").map(x => [String(x.e.n || "").toLowerCase(), x.e.reset]));
  return mechOf(c, "res").filter(x => (x.e.n || "").trim() && (x.e.f || "").trim()).map(x => { const name = x.e.n.trim();
    return { key: "m:" + featKey(x.f.name) + ":" + featKey(name), name, f: x.e.f, cls: x.cls, reset: rests.get(name.toLowerCase()) || x.e.reset || "long", from: x.f.name, style: x.e.style === "slider" ? "slider" : "box", color: x.e.color || "" }; });
}
// Keeps the sheet's resource list in step: a feature's resources are added, kept up to date and taken away with it.
// (Their colour, look and how much is used stay the player's.)
function mechSyncRes(c) {
  const want = mechResources(c), keys = new Set(want.map(w => w.key)); let changed = false;
  const res = (c.resources || []).filter(r => { if (r.auto && !keys.has(r.auto)) { changed = true; return false; } return true; });
  want.forEach(w => { let r = res.find(x => x.auto === w.key);
    // One the player already tracks by hand under the same name becomes the feature's (keeping how much is used).
    if (!r) { r = res.find(x => !x.auto && String(x.name || "").trim().toLowerCase() === w.name.toLowerCase()); if (r) { r.auto = w.key; delete r.count; changed = true; } }
    if (!r) { r = { auto: w.key, name: w.name, style: w.style, reset: w.reset, used: 0 }; if (w.color) r.color = w.color; r.mlook = w.style + "|" + w.color; res.push(r); changed = true; }
    // The feature's look (boxes or slider, colour) is the default; once the player picks their own on the sheet, theirs stays.
    const look = w.style + "|" + w.color; if (r.mlook !== look) { const [os, oc] = String(r.mlook || "box|").split("|");
      if ((r.style || "box") === os) r.style = w.style; if ((r.color || "") === oc) { if (w.color) r.color = w.color; else delete r.color; } r.mlook = look; changed = true; }
    if (r.name !== w.name || r.mf !== w.f || r.reset !== w.reset || (r.mcls || "") !== w.cls || r.from !== w.from) { Object.assign(r, { name: w.name, mf: w.f, reset: w.reset, mcls: w.cls, from: w.from }); delete r.amt; delete r.max; changed = true; } });
  if (changed) c.resources = res; return changed;
}

// ----- Writing mechanics: the editor's rows and the syntax help -----
function mechRowHtml(e) {
  e = e || { k: "bonus" }; const k = e.k, sel = (list, v, cls) => `<select class="${cls}">${list.map(([a, b]) => `<option value="${a}"${a === v ? " selected" : ""}>${esc(b)}</option>`).join("")}</select>`;
  const fx = (ph) => `<input type="text" class="mx-f" value="${esc(e.f || "")}" placeholder="${ph}" spellcheck="false"><span class="mx-out muted small"></span>`;
  const body = k === "ac" ? `${fx("10 + DEX + CON")}<label class="check small"><input type="checkbox" class="mx-shield"${e.shield === false ? "" : " checked"}> Shield allowed</label>`
    : k === "res" ? `<input type="text" class="mx-n" value="${esc(e.n || "")}" placeholder="Name, e.g. Ki">${fx("monk level")}${sel(RES_RESETS.filter(r => !/empty/.test(r[0])), e.reset || "long", "mx-reset")}${sel([["box", "Boxes"], ["slider", "Slider"]], e.style === "slider" ? "slider" : "box", "mx-style")}<input type="color" class="mx-color" value="${esc(resColor(e.color))}" title="Colour" aria-label="Colour">`
    : k === "bonus" ? `${sel(MECH_TARGETS, e.t || "speed", "mx-t")}<input type="text" class="mx-n mx-resname" value="${esc(e.n || "")}" placeholder="Resource name"${e.t === "res" ? "" : " hidden"}>${fx("10")}`
    : k === "set" ? `${sel(MECH_SETS, e.t || "darkvision", "mx-t")}${fx("60")}`
    : k === "prof" ? `${sel(MECH_PROFS, e.c || "skill", "mx-c")}<input type="text" class="mx-v" value="${esc(e.v || "")}" placeholder="e.g. Insight" list="mx-names">`
    : k === "ability" ? `${sel(MECH_ABIL.map(a => [a, a.toUpperCase()]), e.a || "str", "mx-a")}${fx("2")}<label class="small">up to <input type="number" class="mx-max mini" min="1" max="30" value="${esc(e.max || "")}" placeholder="20"></label>`
    : `<input type="text" class="mx-n" value="${esc(e.n || "")}" placeholder="Resource name">${sel([["short", "Comes back on a short rest"], ["long", "Comes back on a long rest"]], e.reset || "short", "mx-reset")}`;
  return `<div class="mxrow" data-k="${k}"><span class="mx-kind">${esc((MECH_KINDS.find(x => x[0] === k) || [, k])[1])}</span>${body}<button type="button" class="iconbtn tiny" data-act="mxdel" aria-label="Remove">✕</button></div>`;
}
function mechEditorHtml(mech) {
  const list = Array.isArray(mech) ? mech : [];
  return `<details class="mxbox"${list.length ? " open" : ""}${Array.isArray(mech) ? " data-had" : ""}><summary>Mechanics <span class="muted small">${list.length ? `${list.length} effect${list.length === 1 ? "" : "s"}` : "what it does to the numbers"}</span></summary>
    <div class="mxrows">${list.map(mechRowHtml).join("")}</div>
    <div class="mxadd"><select class="mx-addk" aria-label="Add an effect"><option value="">+ Add an effect…</option>${MECH_KINDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select><button type="button" class="linkbtn small" data-act="mxhelp">Formula help</button></div></details>`;
}
function readMechEditor(box) {
  if (!box) return undefined; const rows = [...box.querySelectorAll(":scope .mxrows > .mxrow")]; const v = (r, s) => { const el = r.querySelector(s); return el ? (el.type === "checkbox" ? el.checked : el.value.trim()) : ""; };
  const out = rows.map(r => { const k = r.dataset.k, e = { k };
    if (k === "ac") Object.assign(e, { f: v(r, ".mx-f"), shield: v(r, ".mx-shield") });
    else if (k === "res") { Object.assign(e, { n: v(r, ".mx-n"), f: v(r, ".mx-f"), reset: v(r, ".mx-reset") }); if (v(r, ".mx-style") === "slider") e.style = "slider"; const col = v(r, ".mx-color"); if (col && col.toLowerCase() !== resColor().toLowerCase()) e.color = col; }
    else if (k === "bonus" || k === "set") { Object.assign(e, { t: v(r, ".mx-t"), f: v(r, ".mx-f") }); if (k === "bonus" && e.t === "res") e.n = v(r, ".mx-n"); }
    else if (k === "prof") Object.assign(e, { c: v(r, ".mx-c"), v: v(r, ".mx-v") });
    else if (k === "ability") Object.assign(e, { a: v(r, ".mx-a"), f: v(r, ".mx-f"), max: Number(v(r, ".mx-max")) || undefined });
    else if (k === "rest") Object.assign(e, { n: v(r, ".mx-n"), reset: v(r, ".mx-reset") });
    return e; }).filter(e => (e.f !== undefined ? e.f : e.v || e.n));
  return out;
}
// A sample character to show what a formula comes to while it's written: level 5, every ability 14 (+2).
const MECH_SAMPLE = { level: 5, abilities: { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14 }, classes: "" };
function mechPreview(input) {
  const out = input.parentElement.querySelector(".mx-out"); if (!out) return; const src = input.value.trim(); if (!src) { out.textContent = ""; return; }
  const P = mechParse(src); if (!P.ok) { out.textContent = "⚠ " + P.error; out.classList.add("bad"); return; }
  out.classList.remove("bad"); const cls = (document.getElementById("sc-cls") || {}).value || (document.querySelector("#e-title") || {}).value || "";
  const c = Object.assign({}, MECH_SAMPLE, cls ? { classList: [{ name: cls, level: 5 }] } : {});
  out.textContent = "= " + mechVal(src, { c, cls: cls.toLowerCase() }) + " at level 5, abilities 14" + (/\d*d\d/i.test(src) ? " (dice at their average until rolled)" : "");
}
document.addEventListener("input", ev => { if (ev.target.matches && ev.target.matches(".mxrow .mx-f")) mechPreview(ev.target); });
document.addEventListener("change", ev => {
  if (ev.target.matches && ev.target.matches(".mxrow .mx-t")) { const n = ev.target.parentElement.querySelector(".mx-resname"); if (n) n.hidden = ev.target.value !== "res"; return; }
  if (!ev.target.matches || !ev.target.matches(".mx-addk") || !ev.target.value) return; const box = ev.target.closest(".mxbox");
  box.querySelector(".mxrows").insertAdjacentHTML("beforeend", mechRowHtml({ k: ev.target.value })); ev.target.value = ""; const f = box.querySelector(".mxrows > .mxrow:last-child input"); if (f) f.focus();
});
document.addEventListener("click", ev => {
  const d = ev.target.closest && ev.target.closest("[data-act=mxdel]"); if (d) { d.closest(".mxrow").remove(); return; }
  const h = ev.target.closest && ev.target.closest("[data-act=mxhelp]"); if (h) { ev.preventDefault(); mechHelp(); }
});
// The help opens over whatever's open (the entry editor is itself a dialog, so it can't replace it).
function mechHelp() {
  const row = (a, b, plain) => `<tr><td>${plain ? `<strong>${a}</strong>` : `<code>${a}</code>`}</td><td>${b}</td></tr>`;
  document.querySelectorAll(".mxhelpov").forEach(x => x.remove());
  const ov = document.createElement("div"); ov.className = "mxhelpov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Mechanics and formulas");
  ov.innerHTML = `<div class="mxhelpbox"><div class="mxhelphead"><h2>Mechanics and formulas</h2><button type="button" class="iconbtn" data-act="mxhelpclose" aria-label="Close">✕</button></div>
    <p class="muted">A feature's mechanics change the numbers on the sheets of characters who have it. Formulas are worked out for each character.</p>
    <h3>In a formula</h3><table class="mxhelp"><tbody>
      ${row("STR DEX CON INT WIS CHA", "Ability modifiers")}
      ${row("level", "Character level")}
      ${row("class level", "Level in the class this feature comes from")}
      ${row("monk level", "Level in a named class")}
      ${row("PB", "Proficiency bonus")}
      ${row("+ − * /  ( )", "Arithmetic. Results round down.")}
      ${row("min(a, b)  max(a, b)", "The smaller or larger")}
      ${row("half(x)", "Half, rounded down")}
      ${row("steps(x, 1=2, 3=3, 6=4)", "A value by level: the last step x has reached (2 from 1, 3 from 3, 4 from 6)")}
      ${row("2d4", "Dice: the average until the player rolls them on the sheet, then what they rolled")}
    </tbody></table>
    <h3>Effects</h3><table class="mxhelp"><tbody>
      ${row("Armour class", "An AC formula used when no armour is worn. The sheet uses the best one.", 1)}
      ${row("Resource", "A resource added to the sheet, with its maximum from the formula.", 1)}
      ${row("Bonus", "Added to a number: a resource (by its name), AC, speed, initiative, HP, attacks, saves, checks, spell DC.", 1)}
      ${row("At least", "Sets speed or darkvision to at least this. The biggest wins.", 1)}
      ${row("Proficiency", "A save, skill, expertise, armour, weapon, tool or language. List several with commas.", 1)}
      ${row("Ability score", "Added to a score, up to a maximum (20 unless set).", 1)}
      ${row("Resource rest", "Changes when another resource comes back, such as Font of Inspiration.", 1)}
    </tbody></table>
    <h3>Examples</h3><table class="mxhelp"><tbody>
      ${row("10 + DEX + CON", "Barbarian Unarmored Defense")}
      ${row("monk level", "Ki points")}
      ${row("max(1, CHA)", "Bardic Inspiration uses")}
      ${row("steps(class level, 1=2, 3=3, 6=4, 12=5, 17=6)", "Rages")}
      ${row("5 * class level", "Lay on Hands pool")}
      ${row("steps(class level, 2=10, 6=15, 10=20, 14=25, 18=30)", "Unarmored Movement")}
      ${row("half(PB)", "Jack of All Trades")}
      ${row("2d4 + WIS", "A bonus to a resource, rolled once (a level 9 feature adding to a pool)")}
    </tbody></table></div>`;
  document.body.appendChild(ov); ov.querySelector("[data-act=mxhelpclose]").focus();
  const close = () => { ov.remove(); document.removeEventListener("keydown", key, true); }, key = ev => { if (ev.key === "Escape") { ev.stopPropagation(); close(); } };
  ov.addEventListener("click", ev => { if (ev.target === ov || ev.target.closest("[data-act=mxhelpclose]")) close(); }); document.addEventListener("keydown", key, true);
}

// ----- The rules' own mechanics -----
// What the SRD and Player's Handbook features do, as mechanics. Class features in the library get a copy to edit
// (bookmigrate.js); the rest (SRD subclass features, the built-in races, fighting styles) use these as they are, unless
// the library's own copy says otherwise.
const MECH_DEFAULTS = {
  "class:barbarian|rage": [{ k: "res", n: "Rage", f: "steps(class level, 1=2, 3=3, 6=4, 12=5, 17=6, 20=99)", reset: "long" }],
  "class:barbarian|unarmoreddefense": [{ k: "ac", f: "10 + DEX + CON", shield: true }],
  "class:barbarian|fastmovement": [{ k: "bonus", t: "speed", f: "10" }],
  "class:barbarian|primalchampion": [{ k: "ability", a: "str", f: "4", max: 24 }, { k: "ability", a: "con", f: "4", max: 24 }],
  "class:bard|bardicinspiration": [{ k: "res", n: "Bardic Inspiration", f: "max(1, CHA)", reset: "long" }],
  "class:bard|fontofinspiration": [{ k: "rest", n: "Bardic Inspiration", reset: "short" }],
  "class:bard|jackofalltrades": [{ k: "bonus", t: "checks.unproficient", f: "half(PB)" }, { k: "bonus", t: "init", f: "half(PB)" }],
  "class:cleric|channeldivinity": [{ k: "res", n: "Channel Divinity", f: "steps(class level, 2=1, 6=2, 18=3)", reset: "short" }],
  "class:druid|wildshape": [{ k: "res", n: "Wild Shape", f: "2", reset: "short" }],
  "class:fighter|secondwind": [{ k: "res", n: "Second Wind", f: "1", reset: "short" }],
  "class:fighter|actionsurge": [{ k: "res", n: "Action Surge", f: "steps(class level, 2=1, 17=2)", reset: "short" }],
  "class:fighter|indomitable": [{ k: "res", n: "Indomitable", f: "steps(class level, 9=1, 13=2, 17=3)", reset: "long" }],
  "class:fighter|superioritydice": [{ k: "res", n: "Superiority Dice", f: "steps(class level, 3=4, 7=5, 15=6)", reset: "short" }],
  "class:fighter|combatsuperiority": [{ k: "res", n: "Superiority Dice", f: "steps(class level, 3=4, 7=5, 15=6)", reset: "short" }],
  "class:monk|unarmoreddefense": [{ k: "ac", f: "10 + DEX + WIS", shield: false }],
  "class:monk|ki": [{ k: "res", n: "Ki", f: "class level", reset: "short" }],
  "class:monk|unarmoredmovement": [{ k: "bonus", t: "speed", f: "steps(class level, 2=10, 6=15, 10=20, 14=25, 18=30)" }],
  "class:paladin|divinesense": [{ k: "res", n: "Divine Sense", f: "1 + CHA", reset: "long" }],
  "class:paladin|layonhands": [{ k: "res", n: "Lay on Hands", f: "5 * class level", reset: "long" }],
  "class:paladin|channeldivinity": [{ k: "res", n: "Channel Divinity", f: "1", reset: "short" }],
  "class:sorcerer|fontofmagic": [{ k: "res", n: "Sorcery Points", f: "class level", reset: "long" }],
  "class:sorcerer|draconicresilience": [{ k: "ac", f: "13 + DEX", shield: true }, { k: "bonus", t: "hp", f: "class level" }],
  "class:wizard|arcanerecovery": [{ k: "res", n: "Arcane Recovery", f: "1", reset: "long" }],
  "race:darkvision": [{ k: "set", t: "darkvision", f: "60" }],
  "race:dwarventoughness": [{ k: "bonus", t: "hp", f: "level" }],
  "race:dwarvencombattraining": [{ k: "prof", c: "weapon", v: "Battleaxe, handaxe, light hammer, warhammer" }],
  "race:keensenses": [{ k: "prof", c: "skill", v: "Perception" }],
  "race:elfweapontraining": [{ k: "prof", c: "weapon", v: "Longsword, shortsword, shortbow, longbow" }],
  "race:menacing": [{ k: "prof", c: "skill", v: "Intimidation" }],
  "race:relentlessendurance": [{ k: "res", n: "Relentless Endurance", f: "1", reset: "long" }],
  "race:breathweapon": [{ k: "res", n: "Breath Weapon", f: "1", reset: "short" }],
  "feat:alert": [{ k: "bonus", t: "init", f: "PB" }],
  "feat:archery": [{ k: "bonus", t: "attack.ranged", f: "2" }],
  "feat:defense": [{ k: "bonus", t: "ac.armoured", f: "1" }],
  "opt:archery": [{ k: "bonus", t: "attack.ranged", f: "2" }],
  "opt:defense": [{ k: "bonus", t: "ac.armoured", f: "1" }],
};
MECH_TARGETS.splice(1, 0, ["ac.armoured", "AC while wearing armour"]);
// A feature's own mechanics, or the rules' for it (a race trait: the library race's copy first).
function mechDefaults(f) {
  if (!f || !f.name) return null; const n = featKey(f.name);
  if (f.source === "Race") { const r = [...S.entries.values()].find(e => e.type === "race" && e.title && String(f.note || "").toLowerCase().includes(String(e.title).toLowerCase()));
    const t = r && ((r.race || {}).traits || []).find(x => featKey(x.n) === n); if (t && Array.isArray(t.mech)) return t.mech; return MECH_DEFAULTS["race:" + n] || null; }
  if (f.source === "Feat") { const e = f.featRef && S.entries.get(f.featRef); if (e && e.feat && Array.isArray(e.feat.mech)) return e.feat.mech; return MECH_DEFAULTS["feat:" + n] || null; }
  if (f.source === "Background") return null;
  return MECH_DEFAULTS["class:" + featKey(f.cls || "") + "|" + n] || null;
}
