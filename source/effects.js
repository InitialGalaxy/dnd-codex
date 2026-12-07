// ===== Particle effects: the library and the editor (Generator → Effects), and creatures' effects =====
// An effect is saved in effects/<id>: { name, dur, loop, em: [emitters], created, updated }. Creatures list theirs in
// entry.fx: [{ id, on: "aura" | "action", act: "Fire Breath" }]. GM only.

const FXE = { id: null, def: null, sel: 0, view: null, dir: 0, bg: "grass", ppu: 0, saveT: 0, playT: 0, dirty: false, fresh: true, seed: 11, pos: { x: 0.5, y: 0.5 }, tok: { n: 0, x: 0, y: 0 }, mode: "aim" };
// Where an effect sits on the map (saved with it, for the tabletop): a square's centre, a corner, an edge's middle, or
// anywhere; on a token (following it), and growing with the token's size (Large twice a Medium's, and so on).
const fxPlaceOf = D => Object.assign({ at: "centre", token: false, fit: false }, (D && D.place) || {});
const FX_TOKS = [[0, "No token"], [0.5, "Tiny"], [1, "Small or Medium"], [2, "Large"], [3, "Huge"], [4, "Gargantuan"]];
function fxSnap(x, y, at) { if (at === "corner") return { x: Math.round(x), y: Math.round(y) }; if (at === "free") return { x: Math.round(x * 20) / 20, y: Math.round(y * 20) / 20 };
  if (at === "edge") { const a = { x: Math.floor(x) + 0.5, y: Math.round(y) }, b = { x: Math.round(x), y: Math.floor(y) + 0.5 }; return Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b; }
  return { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 }; }
const fxTokOcc = n => Math.max(1, n); // (a Tiny token still sits in a square)
const fxTokCentre = T => ({ x: T.x + fxTokOcc(T.n) / 2, y: T.y + fxTokOcc(T.n) / 2 });
// Where the preview plays the effect, and how big: on the token if it sits on one, else where it was put.
function fxWhere() { const P = fxPlaceOf(FXE.def), T = FXE.tok; const on = P.token && T.n; const at = on ? fxTokCentre(T) : FXE.pos; return { x: at.x, y: at.y, k: P.fit && T.n ? T.n : 1 }; }
// A token, drawn by code: a round counter with a figure on it.
function fxTokDraw(ctx, view, T) { if (!T.n) return; const p = view.ppu, c = fxTokCentre(T), x = (c.x - view.ox) * p, y = (c.y - view.oy) * p, r = T.n / 2 * p * 0.92;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = r * 0.25; ctx.shadowOffsetY = r * 0.06;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, "#8a7356"); g.addColorStop(1, "#3c3024"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, FX_TAU); ctx.fill(); ctx.restore();
  ctx.lineWidth = Math.max(1.5, r * 0.09); ctx.strokeStyle = "#e8c27a"; ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth / 2, 0, FX_TAU); ctx.stroke();
  ctx.fillStyle = "rgba(240,225,200,.85)"; ctx.beginPath(); ctx.arc(x, y - r * 0.22, r * 0.22, 0, FX_TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y + r * 0.38, r * 0.42, r * 0.3, 0, Math.PI, 0); ctx.fill(); }
const fxLib = () => [...(S.effects || new Map()).entries()].sort((a, b) => String(a[1].name || "").localeCompare(String(b[1].name || "")));
const fxUsers = id => [...(S.entries || new Map()).entries()].filter(([, e]) => e && e.type === "creature" && Array.isArray(e.fx) && e.fx.some(f => f.id === id));
function fxLibChanged() { const r = route(); if (r.v !== "gen" || r.kind !== "effects") { if (r.v === "entry" && document.querySelector(".fxcre")) render(); return; }
  if (r.type && FXE.id === r.type && FXE.def) return; // (the editor keeps its own copy while it's open)
  if (!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".fxlib"))) render(); }

// ----- Pictures of effects: a still frame for a card, or one playing on hover -----
// Where the particles are after some time, to frame the picture: centre and pixels per square.
function fxFrameOf(def, secs, w, h, dir, scale) {
  const fx = fxPlay(def, { seed: 5, dir: dir || 0, scale: scale || 1 }); fxAdvance(fx, secs); const xs = [], ys = [], ss = [];
  fx.ems.forEach(E => { for (let i = 0; i < E.n; i++) { xs.push(E.x[i]); ys.push(E.y[i] - E.z[i] * 0.8); ss.push(E.s0[i]); } });
  // Frame most of them (leaving out the farthest few: a wisp of smoke shouldn't shrink the fire).
  const q = (a, f) => { const b = a.slice().sort((u, v) => u - v); return b[Math.min(b.length - 1, Math.max(0, Math.round((b.length - 1) * f)))]; };
  let x0 = -1, y0 = -1, x1 = 1, y1 = 1; if (xs.length) { const pad = q(ss, 0.5) * 0.8 + 0.2; x0 = q(xs, 0.04) - pad; x1 = q(xs, 0.96) + pad; y0 = q(ys, 0.04) - pad; y1 = q(ys, 0.96) + pad; } const bw = Math.max(1.5, x1 - x0), bh = Math.max(1.5, y1 - y0), ppu = Math.max(6, Math.min(90, Math.min(w / bw, h / bh) * 0.82));
  return { fx, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ppu };
}
const fxShowAt = def => def.loop ? 2.5 : Math.min(fxLength(def) * 0.35, (def.dur || 1) * 0.6 + 0.15);
function fxThumb(cv, def) {
  try { const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round((cv.clientWidth || 200) * dpr), h = Math.round((cv.clientHeight || 120) * dpr); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d"), F = fxFrameOf(def, fxShowAt(def), w, h), view = { ppu: F.ppu, ox: F.cx - w / 2 / F.ppu, oy: F.cy - h / 2 / F.ppu };
    fxBg(ctx, view, "grass"); fxDraw(ctx, F.fx, view); } catch (e) { console.warn(e); }
}
// A background under the preview: ground and the map's squares.
const FX_BGS = { grass: ["Grass", "#2b3326", "rgba(255,255,255,.07)"], stone: ["Stone floor", "#3b3b3e", "rgba(0,0,0,.35)"], wood: ["Wooden floor", "#4a3526", "rgba(0,0,0,.3)"], night: ["Night", "#0d1015", "rgba(255,255,255,.05)"], light: ["Parchment", "#d9ccb0", "rgba(0,0,0,.12)"] };
function fxBg(ctx, view, bg) {
  const B = FX_BGS[bg] || FX_BGS.grass, W = ctx.canvas.width, H = ctx.canvas.height, p = view.ppu; ctx.fillStyle = B[1]; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = B[2]; ctx.lineWidth = 1; ctx.beginPath(); const fx = -((view.ox % 1) + 1) % 1 * p, fy = -((view.oy % 1) + 1) % 1 * p;
  for (let x = fx; x < W; x += p) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); } for (let y = fy; y < H; y += p) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); } ctx.stroke();
}
// A card's canvas playing while the pointer is over it.
const FX_HOVER = new WeakMap();
function fxHoverOn(cv, def) { if (FX_HOVER.has(cv)) return; const r = cv.getBoundingClientRect(), F = fxFrameOf(def, fxShowAt(def), r.width, r.height);
  const v = fxView(cv, { ppu: F.ppu, cx: F.cx, cy: F.cy, bg: (ctx, view) => fxBg(ctx, view, "grass"), onDone: () => setTimeout(() => { if (FX_HOVER.get(cv) === v) v.fx.push(fxPlay(def, {})); }, 400) });
  v.fx.push(fxPlay(def, {})); FX_HOVER.set(cv, v); }
function fxHoverOff(cv, def) { const v = FX_HOVER.get(cv); if (!v) return; FX_HOVER.delete(cv); FXV.delete(v); fxThumb(cv, def); }

// ----- The library -----
const FXL = { tag: "" };
function fxLibHtml(camp) {
  const all = fxLib(), tags = [...new Set(all.flatMap(([, d]) => d.tags || []))].sort((a, b) => a.localeCompare(b)); if (FXL.tag && !tags.includes(FXL.tag)) FXL.tag = "";
  const list = all.filter(([, d]) => !FXL.tag || (d.tags || []).includes(FXL.tag));
  setTimeout(() => document.querySelectorAll(".fxlib canvas[data-fx]").forEach(cv => { const d = S.effects.get(cv.dataset.fx); if (d) fxThumb(cv, d); }), 0);
  return `<section class="page fxlib"><a href="${genH(camp)}" class="vback">← Generator</a><h1>Particle effects</h1>
    <p class="muted">Fire, smoke, magic and weather, made from code: no pictures. Make one from a preset, then change anything. Give effects to creatures so their auras and actions show on the tabletop (coming next). Only you can see these.</p>
    <div class="acts"><button class="btn" data-act="fxnew">＋ New effect</button></div>
    ${tags.length ? `<div class="gentags">${["", ...tags].map(t => `<button class="chip${FXL.tag === t ? " on" : ""}" data-act="fxltag" data-v="${esc(t)}">${t ? esc(t) : "All tags"}</button>`).join("")}</div>` : ""}
    ${list.length ? `<div class="fxcards">${list.map(([id, d]) => { const u = fxUsers(id).length;
      return `<article class="fxcard"><a class="fxpic" href="${genH(camp)}/effects/${esc(id)}" data-fxhover="${esc(id)}"><canvas data-fx="${esc(id)}"></canvas></a><div class="fxcbody"><strong>${esc(d.name || "Effect")}</strong>
        ${(d.tags || []).length ? `<span class="gentaglist">${d.tags.map(t => `<span class="chip small">${esc(t)}</span>`).join("")}</span>` : ""}<span class="muted small">${d.loop ? "Loops" : `Plays once, ${fxNum(d.dur || 1)} s`} · ${(d.em || []).length} emitter${(d.em || []).length === 1 ? "" : "s"}${u ? ` · ${u} creature${u === 1 ? "" : "s"}` : ""}</span>
        <div class="acts"><a class="btn small" href="${genH(camp)}/effects/${esc(id)}">Edit</a><button class="btn ghost small" data-act="fxdup" data-id="${esc(id)}">Duplicate</button><button class="btn ghost small danger" data-act="fxdel" data-id="${esc(id)}">Delete</button></div></div></article>`; }).join("")}</div>`
      : `<p class="muted">No effects yet. Press <b>New effect</b> and start from a preset.</p>`}</section>`;
}
const fxNum = v => String(Math.round(v * 100) / 100);
function fxNewAsk() {
  const groups = [...new Set(FX_PRESETS.map(p => p.group))];
  openModal(`<h2>New effect</h2><p class="muted small">Start from a preset, or from nothing.</p><div class="fxpresets">
    <button type="button" class="fxpre blank" data-act="fxmake" data-v=""><canvas></canvas><span>Blank</span></button>
    ${groups.map(g => `<h3 class="sect">${esc(g)}</h3><div class="fxpregrid">${FX_PRESETS.filter(p => p.group === g).map(p => `<button type="button" class="fxpre" data-act="fxmake" data-v="${esc(p.id)}" data-fxhoverp="${esc(p.id)}"><canvas data-pre="${esc(p.id)}"></canvas><span>${esc(p.name)}</span></button>`).join("")}</div>`).join("")}</div>
    <div class="acts"><button class="btn ghost" data-act="closemodal">Cancel</button></div>`, m => {
    m.querySelector(".mbox").classList.add("fxprebox"); requestAnimationFrame(() => m.querySelectorAll("canvas[data-pre]").forEach(cv => fxThumb(cv, FX_PRESETS.find(p => p.id === cv.dataset.pre)))); });
}
const FX_BLANK = () => ({ name: "New effect", dur: 1, loop: true, em: [fxBlankEm()] });
const fxBlankEm = n => ({ name: n || "Particles", main: { life: fxR(0.8, 1.4), speed: fxR(0.5, 1.5), size: fxR(0.1, 0.2), color: { c: "#ffd27a" }, max: 200 }, emit: { rate: 30 }, shape: { type: "circle", r: 0.3 }, col: { on: true, g: [[0, "#ffffff", 0], [0.15, "#ffffff", 1], [1, "#ffffff", 0]] }, render: { sp: "glow", blend: "add" } });
async function fxCreate(def) { const id = "fx" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), doc = Object.assign(JSON.parse(JSON.stringify(def)), { created: new Date().toISOString(), updated: new Date().toISOString() });
  delete doc.id; delete doc.group; S.effects = S.effects || new Map(); S.effects.set(id, doc); await safeWrite(() => S.db.doc("effects/" + id).set(doc)); return id; }

// ----- The editor -----
function fxEditorHtml(camp, id) {
  const d0 = S.effects && S.effects.get(id); if (!d0) return `<section class="page"><a href="${genH(camp)}/effects" class="vback">← Effects</a><p class="muted">${S.effects ? "That effect isn't here any more." : "Opening…"}</p></section>`;
  if (FXE.id !== id || !FXE.def) Object.assign(FXE, { id, def: JSON.parse(JSON.stringify(d0)), sel: 0, dir: 0, ppu: 0, dirty: false, pos: fxSnap(0.5, 0.5, fxPlaceOf(d0).at), tok: { n: fxPlaceOf(d0).token ? 1 : 0, x: 0, y: 0 }, mode: "aim" });
  setTimeout(fxMountPreview, 0);
  return `<section class="page fxed"><a href="${genH(camp)}/effects" class="vback">← Effects</a>
    <div class="fxedgrid"><div class="fxleft"><div class="fxprev"><canvas id="fx-canvas"></canvas><div class="fxhud"><span id="fx-count"></span></div></div>
      <div class="fxbar"><button class="btn small" data-act="fxplay" id="fx-pp" title="Play or pause">Pause</button><button class="btn ghost small" data-act="fxrestart" title="From the start">↺ Again</button>
        <label class="fxsel"><span>Speed</span><select id="fx-speed">${[0.25, 0.5, 1, 2].map(v => `<option value="${v}"${v === 1 ? " selected" : ""}>${v}×</option>`).join("")}</select></label>
        <label class="fxsel"><span>Ground</span><select id="fx-bg">${Object.entries(FX_BGS).map(([k, b]) => `<option value="${k}"${k === FXE.bg ? " selected" : ""}>${b[0]}</option>`).join("")}</select></label>
        <label class="fxsel"><span>Token</span><select id="fx-tok">${FX_TOKS.map(([n, t]) => `<option value="${n}"${n === FXE.tok.n ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        <span class="fxseg" role="group" aria-label="Drag in the picture to">${[["aim", "Aim"], ["move", "Move"], ["token", "Move token"]].map(([k, t]) => `<button type="button" class="${FXE.mode === k ? "on" : ""}" data-act="fxmode" data-v="${k}">${t}</button>`).join("")}</span>
        <label class="fxsel" title="Off: every play is the same, to compare changes"><input type="checkbox" id="fx-fresh"${FXE.fresh ? " checked" : ""}><span>New each play</span></label>
        <button class="btn ghost small" data-act="fxfit" title="Frame the effect">⤢ Fit</button><button class="btn ghost small" data-act="fxzoom" data-v="1.25" title="Zoom in">＋</button><button class="btn ghost small" data-act="fxzoom" data-v="0.8" title="Zoom out">−</button></div>
      <p class="muted small">Each square is 5 ft. Drag in the picture to aim the effect, move it (it snaps to where it sits: see Placing), or move the token. <span id="fx-saved" class="fxsaved"></span></p>
      <div id="fx-users">${fxUsersHtml(id)}</div></div>
    <div class="fxright" id="fx-form">${fxFormHtml()}</div></div></section>`;
}
function fxUsersHtml(id) { const u = fxUsers(id);
  return `<h2 class="sect">Creatures <span>${u.length}</span></h2>${u.length ? `<div class="fxusers">${u.map(([eid, e]) => { const f = e.fx.find(x => x.id === id); return `<span class="chip fxuser"><a href="#entry-${esc(eid)}">${esc(e.title || "Creature")}</a><small class="muted">${f.on === "action" ? esc(f.act || "an action") : "always on"}</small><button type="button" data-act="fxunassign" data-id="${esc(eid)}" title="Take it off" aria-label="Take it off">×</button></span>`; }).join("")}</div>` : `<p class="muted small">No creatures have this yet.</p>`}
    <button class="btn ghost small" data-act="fxassign">Give it to creatures…</button>`; }

// The settings: the effect, its emitters (tabs), and the chosen emitter's modules.
function fxFormHtml() {
  const D = FXE.def, E = D.em[FXE.sel] || D.em[0]; if (!E) return `<p class="muted">No emitters.</p><button class="btn" data-act="fxemadd">＋ Add an emitter</button>`; fxNorm(E);
  const M = E.main, S_ = E.shape, others = D.em.map((e, i) => [i, e.name || `Emitter ${i + 1}`]).filter(([i]) => i !== FXE.sel);
  const num = (path, v, o) => `<label class="fxf"><span>${o.l}${o.u ? ` <small class="muted">${o.u}</small>` : ""}</span><input type="number" data-fx="${path}" value="${v == null ? "" : esc(v)}"${o.min != null ? ` min="${o.min}"` : ""}${o.max != null ? ` max="${o.max}"` : ""} step="${o.step || "any"}"${o.ph ? ` placeholder="${o.ph}"` : ""}></label>`;
  const sel = (path, v, opts, l) => `<label class="fxf"><span>${l}</span><select data-fx="${path}">${opts.map(([k, t]) => `<option value="${esc(k)}"${String(v) === String(k) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const mod = (key, title, body, help) => { const on = key === "main" || key === "emit" || key === "shape" || key === "render" || key === "subs" || (E[key] && E[key].on);
    return `<details class="fxmod${on ? " on" : ""}" data-mod="${key}"${FXE.open && FXE.open[key] ? " open" : ""}><summary>${["main", "emit", "shape", "render", "subs"].includes(key) ? "" : `<input type="checkbox" class="fxon" data-fxon="${key}"${on ? " checked" : ""} title="On or off" aria-label="${esc(title)} on">`}<span>${title}</span>${help ? `<small class="muted">${help}</small>` : ""}</summary><div class="fxmodbody">${body}</div></details>`; };
  const shapeF = { point: [], circle: ["r", "arc", "edge"], ring: ["r", "thick", "arc"], cone: ["a", "r", "len", "edge", "thick"], line: ["len", "w", "jag", "edge", "thick"], box: ["w", "h", "edge", "thick"] }[S_.type || "point"] || [];
  const C = M.color || {};
  return `<div class="fxtop"><label class="fxf grow"><span>Name</span><input type="text" data-fx="@name" value="${esc(D.name || "")}" maxlength="80"></label>
      ${num("@dur", D.dur, { l: "Lasts", u: "seconds", min: 0.05, step: 0.05 })}<label class="fxf chk"><input type="checkbox" data-fx="@loop"${D.loop ? " checked" : ""}><span>Loops</span></label>
      <label class="fxf grow fxtagsf"><span>Tags <small class="muted">commas between: Conditions, Fire, a boss's name…</small></span><input type="text" data-fxtags value="${esc((D.tags || []).join(", "))}" maxlength="200" list="fx-taglist"></label>
      <datalist id="fx-taglist">${[...new Set(fxLib().flatMap(([, d]) => d.tags || []))].map(t => `<option value="${esc(t)}">`).join("")}</datalist></div>
    <div class="fxvary"><span class="fxlab">Each play <small class="muted">so no two look the same</small></span>
      ${num("@vary.size%", D.vary && D.vary.size != null ? Math.round(D.vary.size * 100) : "", { l: "Size ±", u: "%", min: 0, max: 90, step: 5, ph: "0" })}${num("@vary.turn", D.vary && D.vary.turn, { l: "Turn ±", u: "degrees", min: 0, max: 180, step: 5, ph: "0" })}
      <label class="fxf chk"><input type="checkbox" data-fx="@vary.flip"${D.vary && D.vary.flip ? " checked" : ""}><span>Mirror at random</span></label></div>
    ${(P => `<div class="fxvary"><span class="fxlab">Placing <small class="muted">where it sits on the map</small></span>
      ${sel("@place.at", P.at, [["centre", "A square's centre"], ["corner", "A corner (where lines cross)"], ["edge", "The middle of an edge"], ["free", "Anywhere"]], "Sits on")}
      <label class="fxf chk"><input type="checkbox" data-fx="@place.token"${P.token ? " checked" : ""}><span>On a token (follows it)</span></label>
      <label class="fxf chk"><input type="checkbox" data-fx="@place.fit"${P.fit ? " checked" : ""}><span>Grows with the token's size</span></label>
      ${sel("@area.shape", (D.area && D.area.shape) || "none", FX_AREAS, "Area (for placing)")}${D.area && D.area.shape && D.area.shape !== "none" ? num("@area.size", D.area.size, { l: D.area.shape === "sphere" ? "Radius" : D.area.shape === "cube" ? "Side" : "Length", u: "ft, as made", min: 5, step: 5 }) + (D.area.shape === "line" ? num("@area.w", D.area.w || 5, { l: "Width", u: "ft", min: 5, step: 5 }) : "") : ""}
      <p class="muted small fxhint">With an area, the tabletop lets you drag a cone or line out to any length, and throw a sphere or cube to where it lands at any size: the effect scales to fit. The dashed outline in the preview is the area as made.</p></div>`)(fxPlaceOf(D))}
    ${(G => `<div class="fxvary"><span class="fxlab">Ground <small class="muted">a see-through filled shape under it, for an effect that lasts (burning ground)</small></span>
      ${sel("@groundshape", G ? G.shape || "circle" : "none", [["none", "None"], ["circle", "Circle"], ["square", "Square"], ["cone", "Cone"], ["line", "Line"]], "Shape")}
      ${G ? `${num("@groundft", Math.round((G.r || 0) * 5 * 10) / 10, { l: { square: "Side", cone: "Length", line: "Length" }[G.shape] || "Radius", u: "ft", min: 1, step: 5 })}${G.shape === "line" ? num("@groundwft", Math.round((G.w || 1) * 5 * 10) / 10, { l: "Width", u: "ft", min: 1, step: 5 }) : ""}<label class="fxf"><span>Colour</span><span class="fxcolrow"><input type="color" data-fx="@ground.c" value="${esc(G.c || "#b3261e")}">${fxAlphaHtml("@ground.a", G.a == null ? 0.2 : G.a)}</span></label>` : ""}</div>`)(D.ground)}
    <div class="fxtabs" role="tablist">${D.em.map((e, i) => `<button type="button" role="tab" class="fxtab${i === FXE.sel ? " on" : ""}${e.off ? " off" : ""}" data-act="fxemsel" data-v="${i}">${esc(e.name || `Emitter ${i + 1}`)}</button>`).join("")}<button type="button" class="fxtab add" data-act="fxemadd" title="Add an emitter">＋</button></div>
    <div class="fxemtools"><label class="fxf grow"><span>Emitter name</span><input type="text" data-fx="name" value="${esc(E.name || "")}" maxlength="40"></label>
      <button class="btn ghost small" data-act="fxemoff" title="Hide or show it">${E.off ? "Show" : "Hide"}</button><button class="btn ghost small" data-act="fxemmove" data-v="-1" title="Draw it earlier (underneath)"${FXE.sel ? "" : " disabled"}>▲</button><button class="btn ghost small" data-act="fxemmove" data-v="1" title="Draw it later (on top)"${FXE.sel < D.em.length - 1 ? "" : " disabled"}>▼</button>
      <button class="btn ghost small" data-act="fxemdup">Duplicate</button><button class="btn ghost small danger" data-act="fxemdel"${D.em.length > 1 ? "" : " disabled"}>Delete</button></div>
    ${mod("main", "Main", `<div class="fxgrid">
      ${fxMMHtml("main.life", M.life, "Lifetime", "seconds")}${fxMMHtml("main.speed", M.speed, "Speed", "squares/s")}${fxMMHtml("main.size", M.size, "Size", "squares")}
      ${fxMMHtml("main.lift", M.lift, "Upward speed", "squares/s")}${fxMMHtml("main.z0", M.z0, "Start height", "squares")}${num("main.gravity", M.gravity, { l: "Gravity", u: "+ falls, − rises", step: 0.1 })}
      ${fxMMHtml("main.rot", M.rot, "Rotation", "degrees")}${fxMMHtml("main.spin", M.spin, "Spin", "degrees/s")}${num("main.delay", M.delay, { l: "Delay", u: "seconds", min: 0, step: 0.05 })}
      ${num("main.max", M.max, { l: "Most at once", min: 1, max: FX_MAXP, step: 1 })}${sel("main.land", M.land || "bounce", [["bounce", "Bounce"], ["stop", "Stay where it lands"], ["die", "Vanish"]], "On the ground")}${num("main.bounce", M.bounce, { l: "Bounce", u: "0–1", min: 0, max: 1, step: 0.05 })}</div>
      <div class="fxcolour"><span class="fxlab">Start colour</span>${sel("main.color.m", C.m || "c", [["c", "One colour"], ["r", "Random between two"], ["g", "Random from a gradient"]], "")}
        ${(C.m || "c") === "c" ? `<input type="color" data-fx="main.color.c" value="${esc(C.c || "#ffffff")}">${fxAlphaHtml("main.color.a", C.a)}`
        : C.m === "r" ? `<input type="color" data-fx="main.color.c" value="${esc(C.c || "#ffffff")}">${fxAlphaHtml("main.color.a", C.a)}<input type="color" data-fx="main.color.c2" value="${esc(C.c2 || "#ffffff")}">${fxAlphaHtml("main.color.a2", C.a2)}`
        : fxGradHtml("main.color.g", C.g || [[0, "#ffffff", 1], [1, "#ffffff", 1]])}</div>`, "how each particle starts")}
    ${mod("emit", "Emission", `${fxMMHtml("emit.rate", E.emit.rate, "Rate", "a second", true)}
      <div class="fxbursts"><span class="fxlab">Bursts <small class="muted">many at once, at a time in the effect</small></span>${(E.emit.bursts || []).map((b, k) => `<div class="fxburst">${num(`emit.bursts.${k}.t`, b.t || 0, { l: "At", u: "s", min: 0, step: 0.05 })}${fxMMHtml(`emit.bursts.${k}.n`, b.n, "How many", "")}${num(`emit.bursts.${k}.cycles`, b.cycles || 1, { l: "Times", min: 1, step: 1 })}${num(`emit.bursts.${k}.every`, b.every || 0.1, { l: "Every", u: "s", min: 0.01, step: 0.01 })}<button type="button" class="btn ghost small danger" data-act="fxburstdel" data-v="${k}" aria-label="Remove burst">×</button></div>`).join("")}
        <button type="button" class="btn ghost small" data-act="fxburstadd">＋ Burst</button></div>`, "how many, and when")}
    ${mod("shape", "Shape", `<div class="fxgrid">${sel("shape.type", S_.type || "point", [["point", "Point"], ["circle", "Circle (sphere)"], ["ring", "Ring"], ["cone", "Cone"], ["line", "Line"], ["box", "Box (cube)"]], "Shape")}
      ${shapeF.includes("r") ? num("shape.r", S_.r, { l: S_.type === "cone" ? "Base radius" : "Radius", u: "squares", min: 0, step: 0.05 }) : ""}${shapeF.includes("a") ? num("shape.a", S_.a == null ? 30 : S_.a, { l: "Angle", u: "degrees (5e cone ≈ 53)", min: 0, max: 360, step: 1 }) : ""}
      ${shapeF.includes("len") ? num("shape.len", S_.len, { l: "Length", u: "squares", min: 0, step: 0.5 }) : ""}${shapeF.includes("w") ? num("shape.w", S_.w, { l: "Width", u: "squares", min: 0, step: 0.1 }) : ""}${shapeF.includes("h") ? num("shape.h", S_.h, { l: "Depth", u: "squares", min: 0, step: 0.1 }) : ""}
      ${shapeF.includes("arc") ? num("shape.arc", S_.arc == null ? 360 : S_.arc, { l: "Arc", u: "degrees", min: 0, max: 360, step: 5 }) : ""}${shapeF.includes("thick") ? num("shape.thick", S_.thick, { l: "Thickness", u: "0 = edge, 1 = filled", min: 0, max: 1, step: 0.05 }) : ""}
      ${shapeF.includes("edge") ? `<label class="fxf chk"><input type="checkbox" data-fx="shape.edge"${S_.edge ? " checked" : ""}><span>From the edge only</span></label>` : ""}${shapeF.includes("jag") ? num("shape.jag", S_.jag, { l: "Zig-zag", u: "squares (lightning)", min: 0, step: 0.1 }) : ""}
      ${sel("shape.dir", S_.dir || "shape", [["shape", "Outwards from the shape"], ["fwd", "Forwards (where it's aimed)"], ["random", "Any direction"], ["in", "Inwards"]], "Heading")}${num("shape.spread", S_.spread, { l: "Scatter", u: "0–1", min: 0, max: 1, step: 0.05 })}
      ${num("shape.rot", S_.rot, { l: "Turn", u: "degrees", step: 5 })}${num("shape.ox", S_.ox, { l: "Offset forward", u: "squares", step: 0.1 })}${num("shape.oy", S_.oy, { l: "Offset sideways", u: "squares", step: 0.1 })}</div>`, "where they start, which way they go")}
    ${mod("col", "Colour over lifetime", fxGradHtml("col.g", (E.col && E.col.g) || [[0, "#ffffff", 1], [1, "#ffffff", 0]]) + `<p class="muted small">Multiplies the start colour; the bar's opacity fades them in and out.</p>`)}
    ${mod("sizeL", "Size over lifetime", fxMMHtml("sizeL.v", (E.sizeL && E.sizeL.v) || fxC([[0, 1], [1, 1]]), "Size ×", "", true))}
    ${mod("vel", "Velocity over lifetime", `<div class="fxgrid">${fxMMHtml("vel.x", E.vel && E.vel.x, "Forward", "squares/s")}${fxMMHtml("vel.y", E.vel && E.vel.y, "Sideways", "squares/s")}${fxMMHtml("vel.orb", E.vel && E.vel.orb, "Orbit", "degrees/s")}${fxMMHtml("vel.rad", E.vel && E.vel.rad, "Outwards", "squares/s")}</div>`)}
    ${mod("force", "Force (wind)", `<div class="fxgrid">${fxMMHtml("force.x", E.force && E.force.x, "Forward", "squares/s²")}${fxMMHtml("force.y", E.force && E.force.y, "Sideways", "squares/s²")}</div>`)}
    ${mod("drag", "Drag", num("drag.v", E.drag && E.drag.v, { l: "Slow down", u: "per second", min: 0, step: 0.1 }), "they slow as they go")}
    ${mod("noise", "Noise (turbulence)", `<div class="fxgrid">${fxMMHtml("noise.str", E.noise && E.noise.str, "Strength", "squares/s²")}${num("noise.freq", E.noise && E.noise.freq, { l: "Size of swirls", u: "small = big swirls", min: 0.05, step: 0.1 })}${num("noise.speed", E.noise && E.noise.speed, { l: "Swirl speed", min: 0, step: 0.1 })}</div>`, "swirls, flicker")}
    ${mod("subs", "Sub-emitters", `${(E.subs || []).map((s, k) => `<div class="fxburst">${sel(`subs.${k}.when`, s.when || "death", [["birth", "When one appears"], ["death", "When one dies"]], "When")}${sel(`subs.${k}.e`, s.e == null ? "" : s.e, [["", "Choose…"], ...others], "Make particles from")}${fxMMHtml(`subs.${k}.n`, s.n == null ? 1 : s.n, "How many", "")}${num(`subs.${k}.p`, s.p == null ? 1 : s.p, { l: "Chance", u: "0–1", min: 0, max: 1, step: 0.05 })}${num(`subs.${k}.inherit`, s.inherit || 0, { l: "Keep its speed", u: "0–1", min: 0, max: 1, step: 0.05 })}<button type="button" class="btn ghost small danger" data-act="fxsubdel" data-v="${k}" aria-label="Remove">×</button></div>`).join("")}
      ${others.length ? `<button type="button" class="btn ghost small" data-act="fxsubadd">＋ Sub-emitter</button><p class="muted small">Particles from this emitter make particles of another, where they are: embers trailing smoke, rain splashing. The other emitter usually has a rate of 0.</p>` : `<p class="muted small">Add another emitter first: sub-emitters make its particles where this one's are.</p>`}`, "particles that make particles")}
    ${mod("render", "Look", `<div class="fxsprites">${Object.entries(FX_SPRITES).map(([k, n]) => `<button type="button" class="fxsp${(E.render.sp || "glow") === k ? " on" : ""}" data-act="fxsprite" data-v="${k}" title="${esc(n)}"><canvas data-sp="${k}" width="40" height="40"></canvas><span>${esc(n)}</span></button>`).join("")}</div>
      <div class="fxgrid">${sel("render.blend", E.render.blend || "add", [["add", "Glowing (adds light)"], ["normal", "Solid (smoke, dust, blood)"]], "Blend")}${num("render.stretch", E.render.stretch, { l: "Stretch with speed", u: "0 = off; sparks, rain", min: 0, step: 0.01 })}
        ${num("render.fadeIn", E.render.fadeIn, { l: "Fade in", u: "seconds", min: 0, step: 0.05 })}${num("render.min", E.render.min, { l: "Smallest", u: "pixels", min: 0, step: 0.5, ph: "1" })}</div>`, "the particle's picture and how it's drawn")}`;
}
// A value that can be fixed, random between two, or a curve (over the particle's life, or the effect's for rates).
function fxMMHtml(path, v, label, unit, curveDefault) {
  const m = typeof v === "number" || v == null ? "c0" : v.m === "r" ? "r" : "curve", val = v == null ? "" : v;
  return `<div class="fxmm" data-mm="${path}"><div class="fxmmhead"><span class="fxlab">${label}${unit ? ` <small class="muted">${unit}</small>` : ""}</span><select class="fxmmmode" data-mmmode="${path}" aria-label="${esc(label)}: kind" title="Fixed, random between two, or a curve">${[["c0", "Fixed"], ["r", "Random"], ["curve", "Curve"]].map(([k, t]) => `<option value="${k}"${k === m ? " selected" : ""}>${t} ▾</option>`).join("")}</select></div><div class="fxmmrow">
    ${m === "c0" ? `<input type="number" step="any" data-fx="${path}" data-num="1" value="${val === "" ? "" : esc(val)}" placeholder="0">`
      : m === "r" ? `<input type="number" step="any" data-fx="${path}.a" value="${esc(v.a)}"><span class="muted">to</span><input type="number" step="any" data-fx="${path}.b" value="${esc(v.b)}">`
      : `<span class="muted small">×</span><input type="number" step="any" data-fx="${path}.s" value="${esc(v.s == null ? 1 : v.s)}" title="Multiplier" class="fxmul">`}</div>
    ${m === "curve" ? fxCurveHtml(path, v.k || [[0, 1], [1, 1]]) : ""}</div>`;
}
const FX_CURVES = { flat: [[0, 1], [1, 1]], rise: [[0, 0], [1, 1]], fall: [[0, 1], [1, 0]], grow: [[0, 0.3], [0.3, 1], [1, 1.6]], bell: [[0, 0], [0.3, 1], [1, 0]], pulse: [[0, 0.4], [0.25, 1], [0.5, 0.4], [0.75, 1], [1, 0.4]], burst: [[0, 1], [0.15, 1], [0.2, 0], [1, 0]] };
function fxCurveHtml(path, k) {
  const W = 220, H = 70, top = Math.max(1, ...k.map(p => p[1])) * 1.15, X = t => 6 + t * (W - 12), Y = v => H - 6 - (v / top) * (H - 12);
  return `<div class="fxcurve" data-curve="${path}" data-top="${top}"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="6" y="6" width="${W - 12}" height="${H - 12}" class="fxcbg"/>
    <line x1="6" x2="${W - 6}" y1="${Y(1)}" y2="${Y(1)}" class="fxc1"/><polyline points="${k.map(p => `${X(p[0])},${Y(p[1])}`).join(" ")}" class="fxcl"/>
    ${k.map((p, i) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" data-pt="${i}" class="fxcp"><title>${fxNum(p[0])}: ${fxNum(p[1])}</title></circle>`).join("")}</svg>
    <select class="fxcpre" data-cpre="${path}" aria-label="Curve shape"><option value="">Shape…</option>${Object.keys(FX_CURVES).map(n => `<option value="${n}">${n[0].toUpperCase() + n.slice(1)}</option>`).join("")}</select>
    <small class="muted">Drag the points; click the line to add one; double-click a point to remove it.</small></div>`;
}
function fxAlphaHtml(path, a) { return `<label class="fxalpha" title="Opacity"><input type="range" min="0" max="1" step="0.05" data-fx="${path}" value="${a == null ? 1 : a}"></label>`; }
// A gradient: a bar with stops under it; pick a stop to set its colour and opacity.
function fxGradHtml(path, g) {
  const sel = Math.min((FXE.gsel && FXE.gsel[path]) || 0, g.length - 1), cs = g.map(s => { const c = fxHex(s[1]); return `rgba(${c[0]},${c[1]},${c[2]},${s[2] == null ? 1 : s[2]}) ${Math.round(s[0] * 100)}%`; }).join(",");
  const st = g[sel] || [0, "#ffffff", 1];
  return `<div class="fxgrad" data-grad="${path}"><div class="fxgbar" title="Click to add a colour"><i style="background:linear-gradient(90deg,${cs})"></i></div>
    <div class="fxgstops">${g.map((s, i) => `<button type="button" class="fxgstop${i === sel ? " on" : ""}" data-gstop="${i}" style="left:${s[0] * 100}%;background:${esc(s[1])}" aria-label="Stop ${i + 1}"></button>`).join("")}</div>
    <div class="fxgedit"><input type="color" data-gcol="${path}" value="${esc(st[1])}" aria-label="Colour"><label class="fxalpha" title="Opacity"><input type="range" min="0" max="1" step="0.05" data-galpha="${path}" value="${st[2] == null ? 1 : st[2]}"></label>
      <input type="number" min="0" max="1" step="0.01" data-gpos="${path}" value="${fxNum(st[0])}" title="Where (0 = start, 1 = end)" class="fxmul">${g.length > 2 ? `<button type="button" class="btn ghost small danger" data-act="fxgdel" data-v="${path}">Remove</button>` : ""}</div></div>`;
}

// ----- Editing: values go into FXE.def; the preview starts again; it saves itself shortly after -----
const fxEm = () => FXE.def.em[FXE.sel];
function fxGet(path) { if (path[0] === "@") return path.slice(1).split(".").reduce((o, k) => o == null ? o : o[k], FXE.def); return path.split(".").reduce((o, k) => o == null ? o : o[k], fxEm()); }
function fxSet(path, v) { if (path === "@vary.size%") { path = "@vary.size"; if (v != null) v = v / 100; } let o = path[0] === "@" ? FXE.def : fxEm(), ks = path[0] === "@" ? path.slice(1).split(".") : path.split(".");
  for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null || typeof o[k] !== "object") o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; }
  const last = ks[ks.length - 1]; if (v === undefined) delete o[last]; else o[last] = v; }
function fxChanged(form) { FXE.dirty = true; clearTimeout(FXE.playT); FXE.playT = setTimeout(() => { const f = FXE.fresh; FXE.fresh = false; fxReplay(); FXE.fresh = f; }, 120); clearTimeout(FXE.saveT); FXE.saveT = setTimeout(fxSave, 900); const s = document.getElementById("fx-saved"); if (s) s.textContent = "Saving…";
  if (form) fxRedrawForm(); }
function fxRedrawForm() { const f = document.getElementById("fx-form"); if (!f) return; const y = f.scrollTop; FXE.open = {}; f.querySelectorAll("details.fxmod").forEach(d => { FXE.open[d.dataset.mod] = d.open; }); f.innerHTML = fxFormHtml(); f.scrollTop = y; fxSprites(); }
async function fxSave() { if (!FXE.id || !FXE.def) return; const id = FXE.id, doc = Object.assign(JSON.parse(JSON.stringify(FXE.def)), { updated: new Date().toISOString() });
  const clean = JSON.parse(JSON.stringify(doc, (k, v) => k === "_c" ? undefined : v));
  S.effects.set(id, clean); await safeWrite(() => S.db.doc("effects/" + id).set(clean)); FXE.dirty = false; clearTimeout(FXE.syncT); FXE.syncT = setTimeout(() => fxSyncCopies(id, clean), 1500); const s = document.getElementById("fx-saved"); if (s) s.textContent = "Saved."; }
function fxSprites() { document.querySelectorAll("#fx-form canvas[data-sp]").forEach(cv => { const c = cv.getContext("2d"); c.clearRect(0, 0, 40, 40); c.fillStyle = "#1b1f1a"; c.fillRect(0, 0, 40, 40); c.globalCompositeOperation = "lighter"; c.drawImage(fxTinted(cv.dataset.sp, 255, 210, 140), 4, 4, 32, 32); c.globalCompositeOperation = "source-over"; }); }

// The preview: the effect playing at the middle, aimed where you drag; it starts again when it ends.
function fxMountPreview() {
  const cv = document.getElementById("fx-canvas"); if (!cv || !FXE.def) return; if (FXE.view && FXE.view.canvas === cv) return; fxSprites();
  if (!FXE.ppu) fxFit(cv);
  FXE.view = fxView(cv, { ppu: FXE.ppu, cx: FXE.cx, cy: FXE.cy, always: true, bg: (ctx, view) => { fxBg(ctx, view, FXE.bg); fxTokDraw(ctx, view, FXE.tok); },
    onFrame: (ctx, view, v) => { const W = fxWhere(), p = view.ppu, x = (W.x - view.ox) * p, y = (W.y - view.oy) * p, a = FXE.dir * Math.PI / 180, L = Math.max(18, p * 0.9);
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = Math.max(1, p / 30); ctx.beginPath(); ctx.arc(x, y, Math.max(3, p * 0.07), 0, FX_TAU); ctx.fill();
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke(); ctx.setLineDash([]);
      const ar = fxAreaOf(FXE.def); if (ar) fxAreaDraw(ctx, view, W.x, W.y, FXE.dir, ar.shape, ar.size * W.k, ar.w, { stroke: "rgba(255,255,255,.55)", fill: "rgba(255,255,255,.04)" });
      const n = v.fx.reduce((s, fx) => s + fxCount(fx), 0), c = document.getElementById("fx-count"); if (c && (v._n !== n)) { v._n = n; c.textContent = `${n} particle${n === 1 ? "" : "s"}`; } },
    onDone: () => { clearTimeout(FXE.again); FXE.again = setTimeout(() => { if (FXE.view && !FXE.view.fx.length) fxReplay(); }, 500); } });
  fxReplay();
  const world = ev => { const b = cv.getBoundingClientRect(), v = FXE.view; return { x: (ev.clientX - b.left) / v.ppu + (v.cx - b.width / 2 / v.ppu), y: (ev.clientY - b.top) / v.ppu + (v.cy - b.height / 2 / v.ppu) }; };
  let drag = null;
  const act = (ev, first) => { const w = world(ev), P = fxPlaceOf(FXE.def), T = FXE.tok;
    let mode = FXE.mode; if (mode === "move" && P.token && T.n) mode = "token"; // (sitting on the token: moving it moves the token)
    if (mode === "aim") { const W = fxWhere(); FXE.dir = Math.round(Math.atan2(w.y - W.y, w.x - W.x) * 180 / Math.PI); fxReplay(true); return; }
    if (mode === "token") { if (!T.n) { if (first) toast("Choose a token size first."); return; } const o = fxTokOcc(T.n), nx = Math.round(w.x - o / 2), ny = Math.round(w.y - o / 2); if (nx === T.x && ny === T.y) return; T.x = nx; T.y = ny; fxReplay(true); return; }
    const sn = fxSnap(w.x, w.y, P.at); if (sn.x === FXE.pos.x && sn.y === FXE.pos.y) return; FXE.pos = sn; fxReplay(true); };
  cv.addEventListener("pointerdown", ev => { drag = true; cv.setPointerCapture(ev.pointerId); act(ev, true); });
  cv.addEventListener("pointermove", ev => { if (drag) act(ev); });
  cv.addEventListener("pointerup", () => { drag = false; });
  cv.addEventListener("wheel", ev => { ev.preventDefault(); fxZoom(ev.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
}
// Every play gets a new seed (so it comes out differently), unless "New each play" is off: then the same one, to compare changes.
function fxReplay(keep) { const v = FXE.view; if (!v || !FXE.def) return; if (!keep && FXE.fresh) FXE.seed = Math.floor(Math.random() * 1e9); const W = fxWhere();
  const o = { x: W.x, y: W.y, scale: W.k, dir: FXE.dir, seed: FXE.seed };
  if (keep && v.fx.length && FXE.def.loop) o.at = Math.min(v.fx[0].t, 3); v.fx = [fxPlay(FXE.def, o)]; fxKick(); }
function fxZoom(f) { const v = FXE.view; if (!v) return; v.ppu = FXE.ppu = Math.max(4, Math.min(160, v.ppu * f)); }
// Frame the effect (and the token, if there is one).
function fxFit(cv0) { const cv = cv0 || (FXE.view && FXE.view.canvas); if (!cv) return; const r = cv.getBoundingClientRect(), W = fxWhere(), F = fxFrameOf(FXE.def, fxShowAt(FXE.def), r.width, r.height, FXE.dir, W.k);
  let ppu = F.ppu, cx = F.cx + W.x, cy = F.cy + W.y; const T = FXE.tok;
  if (T.n) { const c = fxTokCentre(T), half = fxTokOcc(T.n) / 2 + 0.6; ppu = Math.min(ppu, r.width / 2 / (Math.abs(c.x - cx) + half), r.height / 2 / (Math.abs(c.y - cy) + half)); }
  FXE.ppu = Math.max(6, Math.min(120, ppu)); FXE.cx = cx; FXE.cy = cy; const v = FXE.view; if (v && v.canvas === cv) { v.ppu = FXE.ppu; v.cx = cx; v.cy = cy; } }

// Inputs.
document.addEventListener("input", ev => { const t = ev.target; if (!t.closest || !t.closest(".fxed")) return;
  if (t.dataset.fxtags != null) { const tags = [...new Set(t.value.split(",").map(x => x.trim()).filter(Boolean))]; if (tags.length) FXE.def.tags = tags; else delete FXE.def.tags; fxChanged(false); return; }
  if (t.dataset.fx) { const p = t.dataset.fx; let v;
    if (t.type === "checkbox") v = t.checked; else if (t.type === "number" || t.type === "range") { if (t.value === "") v = undefined; else { v = Number(t.value); if (!isFinite(v)) return; } } else v = t.value;
    if (p === "main.color.m") { const C = fxGet("main.color") || {}; fxSet("main.color", v === "g" ? { m: "g", g: C.g || [[0, C.c || "#ffffff", 1], [1, C.c2 || "#ffffff", 1]] } : v === "r" ? { m: "r", c: C.c || "#ffffff", c2: C.c2 || "#ffd27a", a: C.a, a2: C.a2 } : { c: C.c || "#ffffff", a: C.a }); fxChanged(true); return; }
    if (p === "shape.type") { fxSet(p, v); fxChanged(true); return; }
    if (/^subs\.\d+\.e$/.test(p)) v = v === "" ? undefined : Number(v);
    if (p === "@groundshape") { if (v === "none") delete FXE.def.ground; else { const ar = fxAreaOf(FXE.def), G = FXE.def.ground || { c: "#b3261e", a: 0.2 }, was = G.shape || "circle";
        if (!FXE.def.ground || was !== v) { const same = ar && ({ circle: "sphere", square: "cube", cone: "cone", line: "line" })[v] === ar.shape; G.r = same ? ar.size / 5 : v === "circle" ? 2 : v === "square" ? 4 : 6; if (v === "line") G.w = same && ar.w ? ar.w / 5 : 1; else delete G.w; }
        G.shape = v; FXE.def.ground = G; } fxChanged(true); return; }
    if (p === "@groundft") { if (FXE.def.ground && v > 0) FXE.def.ground.r = v / 5; fxChanged(false); return; }
    if (p === "@groundwft") { if (FXE.def.ground && v > 0) FXE.def.ground.w = v / 5; fxChanged(false); return; }
    if (p === "@area.shape") { if (v === "none") { delete FXE.def.area; fxChanged(true); return; } FXE.def.area = Object.assign({ size: v === "sphere" ? 20 : v === "cube" ? 10 : v === "line" ? 60 : 30 }, FXE.def.area || {}, { shape: v }); fxChanged(true); return; }
    fxSet(p, v); if (p === "@place.at") FXE.pos = fxSnap(FXE.pos.x, FXE.pos.y, v); fxChanged(p === "@loop"); // (never redraw the form while typing in it: that would close a phone's keyboard)
    if (p === "name") { const tab = document.querySelector(".fxtab.on"); if (tab) tab.textContent = v || `Emitter ${FXE.sel + 1}`; }
    return; }
  if (t.dataset.gcol || t.dataset.galpha || t.dataset.gpos) { const path = t.dataset.gcol || t.dataset.galpha || t.dataset.gpos, g = fxGet(path), i = (FXE.gsel && FXE.gsel[path]) || 0; if (!g || !g[i]) return;
    if (t.dataset.gcol) g[i][1] = t.value; else if (t.dataset.galpha) g[i][2] = Number(t.value); else { g[i][0] = fxClamp(Number(t.value) || 0, 0, 1); g.sort((a, b) => a[0] - b[0]); FXE.gsel[path] = g.indexOf(g.find(s => s[0] === fxClamp(Number(t.value) || 0, 0, 1))); }
    g.forEach(s => delete s._c); fxChanged(false); fxGradRefresh(path); return; }
});
function fxGradRefresh(path) { const box = document.querySelector(`.fxgrad[data-grad="${CSS.escape(path)}"]`); if (!box) return; const tmp = document.createElement("div"); tmp.innerHTML = fxGradHtml(path, fxGet(path)); const n = tmp.firstElementChild;
  box.querySelector(".fxgbar").replaceWith(n.querySelector(".fxgbar")); box.querySelector(".fxgstops").replaceWith(n.querySelector(".fxgstops")); }
document.addEventListener("change", ev => { const t = ev.target; if (!t.closest || !t.closest(".fxed")) return;
  if (t.id === "fx-speed") { if (FXE.view) FXE.view.speed = Number(t.value) || 1; return; }
  if (t.id === "fx-bg") { FXE.bg = t.value; return; }
  if (t.id === "fx-fresh") { FXE.fresh = t.checked; return; }
  if (t.id === "fx-tok") { const T = FXE.tok, n = Number(t.value) || 0, was = T.n; T.n = n; if (n && !was) { const o = fxTokOcc(n); T.x = Math.round(FXE.pos.x - o / 2); T.y = Math.round(FXE.pos.y - o / 2); } fxReplay(true); return; }
  if (t.dataset.mmmode) { const p = t.dataset.mmmode, cur = fxGet(p), base = typeof cur === "number" ? cur : cur && cur.m === "r" ? (cur.a + cur.b) / 2 : cur && cur.s != null ? cur.s : 1;
    fxSet(p, t.value === "c0" ? base : t.value === "r" ? { m: "r", a: +(base * 0.8).toFixed(3), b: +(base * 1.2).toFixed(3) } : { m: "c", k: [[0, 1], [1, 1]], s: base || 1 }); fxChanged(true); return; }
  if (t.dataset.cpre) { const p = t.dataset.cpre, cur = fxGet(p) || {}; if (!FX_CURVES[t.value]) return; fxSet(p, { m: "c", k: JSON.parse(JSON.stringify(FX_CURVES[t.value])), s: cur.s == null ? 1 : cur.s }); fxChanged(true); return; }
});
// Clicks: tabs, emitters, bursts, sub-emitters, sprites, gradient stops, the toolbar; and the library's buttons.
document.addEventListener("click", async ev => {
  const g = ev.target.closest && ev.target.closest(".fxgbar"); if (g && g.closest(".fxed")) { const box = g.closest(".fxgrad"), path = box.dataset.grad, arr = fxGet(path), b = g.getBoundingClientRect(), t = fxClamp((ev.clientX - b.left) / b.width, 0, 1), c = fxGrad(arr, t, [0, 0, 0, 0]);
    arr.push([+t.toFixed(3), "#" + [c[0], c[1], c[2]].map(v => Math.round(v).toString(16).padStart(2, "0")).join(""), +c[3].toFixed(2)]); arr.sort((a, b2) => a[0] - b2[0]); FXE.gsel = FXE.gsel || {}; FXE.gsel[path] = arr.findIndex(s => s[0] === +t.toFixed(3)); fxChanged(true); return; }
  const gs = ev.target.closest && ev.target.closest("[data-gstop]"); if (gs && gs.closest(".fxed")) { const path = gs.closest(".fxgrad").dataset.grad; FXE.gsel = FXE.gsel || {}; FXE.gsel[path] = Number(gs.dataset.gstop); fxRedrawForm(); return; }
  const on = ev.target.closest && ev.target.closest("[data-fxon]"); if (on) { ev.stopPropagation(); const k = on.dataset.fxon, E = fxEm();
    E[k] = Object.assign(E[k] || {}, { on: on.checked }); if (on.checked) { if (k === "col" && !E.col.g) E.col.g = [[0, "#ffffff", 1], [1, "#ffffff", 0]]; if (k === "sizeL" && !E.sizeL.v) E.sizeL.v = fxC([[0, 1], [1, 0.3]]); if (k === "drag" && E.drag.v == null) E.drag.v = 1;
      if (k === "noise" && E.noise.str == null) Object.assign(E.noise, { str: 0.6, freq: 1, speed: 1 }); if (k === "force" && E.force.x == null) Object.assign(E.force, { x: 0, y: 0.5 }); if (k === "vel" && E.vel.orb == null) Object.assign(E.vel, { orb: 45 }); }
    FXE.open = FXE.open || {}; FXE.open[k] = on.checked; fxChanged(true); return; }
  const b = ev.target.closest && ev.target.closest("[data-act^=fx]"); if (!b) return; const a = b.dataset.act, D = FXE.def;
  if (a === "fxnew") { fxNewAsk(); return; }
  if (a === "fxltag") { FXL.tag = b.dataset.v; render(); return; }
  if (a === "fxmake") { const p = FX_PRESETS.find(x => x.id === b.dataset.v), def = p ? JSON.parse(JSON.stringify(p)) : FX_BLANK(); if (p) def.name = p.name.replace(/\s*\(.*\)$/, ""); closeModal();
    const id = await fxCreate(def); FXE.id = null; location.hash = `${genH((route() || {}).camp)}/effects/${id}`; return; }
  if (a === "fxdup") { const d = S.effects.get(b.dataset.id); if (!d) return; await fxCreate(Object.assign(JSON.parse(JSON.stringify(d)), { name: (d.name || "Effect") + " (copy)" })); toast("Copied."); render(); return; }
  if (a === "fxdel") { const id = b.dataset.id, d = S.effects.get(id); if (!d) return; const u = fxUsers(id);
    if (!(await confirmBox(`Delete “${d.name || "Effect"}”?${u.length ? ` ${u.length} creature${u.length === 1 ? "" : "s"} will lose it.` : ""}`, "Delete"))) return;
    for (const [eid, e] of u) await safeWrite(() => S.db.doc("entries/" + eid).update({ fx: e.fx.filter(f => f.id !== id) })); S.effects.delete(id); await safeWrite(() => S.db.doc("effects/" + id).delete()); if (FXE.id === id) FXE.id = null; render(); return; }
  if (!D) return;
  if (a === "fxplay") { const v = FXE.view; if (!v) return; v.paused = !v.paused; b.textContent = v.paused ? "Play" : "Pause"; fxKick(); return; }
  if (a === "fxrestart") { fxReplay(); return; }
  if (a === "fxfit") { fxFit(); return; }
  if (a === "fxmode") { FXE.mode = b.dataset.v; b.parentElement.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); return; }
  if (a === "fxzoom") { fxZoom(Number(b.dataset.v) || 1); return; }
  if (a === "fxemsel") { FXE.sel = Number(b.dataset.v) || 0; fxRedrawForm(); return; }
  if (a === "fxemadd") { D.em.push(fxBlankEm(`Emitter ${D.em.length + 1}`)); FXE.sel = D.em.length - 1; fxChanged(true); return; }
  if (a === "fxemdup") { const c = JSON.parse(JSON.stringify(fxEm())); c.name = (c.name || "Emitter") + " 2"; D.em.splice(FXE.sel + 1, 0, c); fixSubs(FXE.sel + 1, 1); FXE.sel++; fxChanged(true); return; }
  if (a === "fxemdel") { if (D.em.length < 2) return; if (!(await confirmBox(`Delete the “${fxEm().name || "emitter"}” emitter?`, "Delete"))) return; D.em.splice(FXE.sel, 1); fixSubs(FXE.sel, -1); FXE.sel = Math.max(0, FXE.sel - 1); fxChanged(true); return; }
  if (a === "fxemoff") { const E = fxEm(); if (E.off) delete E.off; else E.off = true; fxChanged(true); return; }
  if (a === "fxemmove") { const i = FXE.sel, j = i + Number(b.dataset.v); if (j < 0 || j >= D.em.length) return; [D.em[i], D.em[j]] = [D.em[j], D.em[i]];
    D.em.forEach(e => (e.subs || []).forEach(s => { if (s.e === i) s.e = j; else if (s.e === j) s.e = i; })); FXE.sel = j; fxChanged(true); return; }
  if (a === "fxburstadd") { const E = fxEm(); E.emit.bursts = (E.emit.bursts || []).concat([{ t: 0, n: 20 }]); fxChanged(true); return; }
  if (a === "fxburstdel") { fxEm().emit.bursts.splice(Number(b.dataset.v), 1); fxChanged(true); return; }
  if (a === "fxsubadd") { const E = fxEm(), o = D.em.findIndex((e, i) => i !== FXE.sel); E.subs = (E.subs || []).concat([{ when: "death", e: o, n: 1 }]); fxChanged(true); return; }
  if (a === "fxsubdel") { fxEm().subs.splice(Number(b.dataset.v), 1); fxChanged(true); return; }
  if (a === "fxsprite") { fxEm().render.sp = b.dataset.v; fxChanged(true); return; }
  if (a === "fxgdel") { const p = b.dataset.v, arr = fxGet(p), i = (FXE.gsel && FXE.gsel[p]) || 0; if (arr.length > 2) { arr.splice(i, 1); FXE.gsel[p] = Math.max(0, i - 1); fxChanged(true); } return; }
  if (a === "fxassign") { fxAssignAsk(FXE.id); return; }
  if (a === "fxunassign") { const e = S.entries.get(b.dataset.id); if (!e) return; await safeWrite(() => S.db.doc("entries/" + b.dataset.id).update({ fx: (e.fx || []).filter(f => f.id !== FXE.id) })); setTimeout(fxUsersRefresh, 300); return; }
});
// Emitters moved: sub-emitters that point at them follow.
function fixSubs(at, d) { FXE.def.em.forEach(e => { if (!e.subs) return; e.subs = e.subs.filter(s => !(d < 0 && s.e === at)); e.subs.forEach(s => { if (s.e >= at) s.e += d; }); }); }
function fxUsersRefresh() { const b = document.getElementById("fx-users"); if (b && FXE.id) b.innerHTML = fxUsersHtml(FXE.id); }
// Hover to play a card (library and presets).
document.addEventListener("pointerover", ev => { const a = ev.target.closest && ev.target.closest("[data-fxhover],[data-fxhoverp]"); if (!a) return; const cv = a.querySelector("canvas"); if (!cv) return;
  const def = a.dataset.fxhover ? S.effects && S.effects.get(a.dataset.fxhover) : FX_PRESETS.find(p => p.id === a.dataset.fxhoverp); if (!def) return; fxHoverOn(cv, def);
  const out = e2 => { if (a.contains(e2.relatedTarget)) return; a.removeEventListener("pointerout", out); fxHoverOff(cv, def); }; a.addEventListener("pointerout", out); });
// Curves: drag points, click to add, double-click to remove.
let FX_CDRAG = null;
document.addEventListener("pointerdown", ev => { const svg = ev.target.closest && ev.target.closest(".fxcurve svg"); if (!svg || !svg.closest(".fxed")) return; ev.preventDefault();
  const box = svg.closest(".fxcurve"), path = box.dataset.curve, top = Number(box.dataset.top) || 1, cur = fxGet(path); if (!cur || !cur.k) return; const k = cur.k, W = 220, H = 70;
  const at = e => { const b = svg.getBoundingClientRect(); return [fxClamp(((e.clientX - b.left) / b.width * W - 6) / (W - 12), 0, 1), fxClamp((H - 6 - (e.clientY - b.top) / b.height * H) / (H - 12) * top, 0, top * 3)]; };
  let i = ev.target.dataset && ev.target.dataset.pt != null ? Number(ev.target.dataset.pt) : -1;
  if (i < 0) { const [t, v] = at(ev); k.push([+t.toFixed(3), +v.toFixed(3)]); k.sort((a, b) => a[0] - b[0]); i = k.findIndex(p => p[0] === +t.toFixed(3)); }
  FX_CDRAG = { svg, path, i, at, k }; svg.setPointerCapture(ev.pointerId); fxCurveDraw(svg, k, top); fxChanged(false); });
document.addEventListener("pointermove", ev => { const d = FX_CDRAG; if (!d) return; const [t, v] = d.at(ev), p = d.k[d.i], last = d.k.length - 1;
  p[0] = d.i === 0 ? 0 : d.i === last ? 1 : fxClamp(+t.toFixed(3), d.k[d.i - 1][0] + 0.01, d.k[d.i + 1][0] - 0.01); p[1] = Math.max(0, +v.toFixed(3)); fxCurveDraw(d.svg, d.k, Number(d.svg.closest(".fxcurve").dataset.top) || 1); fxChanged(false); });
document.addEventListener("pointerup", () => { if (FX_CDRAG) { FX_CDRAG = null; fxRedrawForm(); } });
document.addEventListener("dblclick", ev => { const c = ev.target.closest && ev.target.closest(".fxcurve circle[data-pt]"); if (!c) return; const path = c.closest(".fxcurve").dataset.curve, k = fxGet(path).k, i = Number(c.dataset.pt);
  if (k.length > 2 && i > 0 && i < k.length - 1) { k.splice(i, 1); fxChanged(true); } });
function fxCurveDraw(svg, k, top) { const W = 220, H = 70, X = t => 6 + t * (W - 12), Y = v => H - 6 - (v / top) * (H - 12); svg.querySelector("polyline").setAttribute("points", k.map(p => `${X(p[0])},${Y(p[1])}`).join(" "));
  svg.querySelectorAll("circle").forEach(c => c.remove()); k.forEach((p, i) => { const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("cx", X(p[0])); c.setAttribute("cy", Y(p[1])); c.setAttribute("r", 5); c.setAttribute("class", "fxcp"); c.dataset.pt = i; svg.appendChild(c); }); }

// ----- Creatures' effects -----
// The names of a creature's traits and actions (from its stat block's ***Name.*** lines).
function fxActionsOf(e) { const f = (e && e.statblock && e.statblock.features) || "", out = []; let m; const re = /\*\*\*([^*]+?)\*\*\*/g;
  while ((m = re.exec(f))) { const n = m[1].replace(/\s*\([^)]*\)/g, "").replace(/\.\s*$/, "").trim(); if (n && !out.includes(n)) out.push(n); } return out; }
function fxAssignAsk(fid) {
  const d = S.effects.get(fid); if (!d) return; const all = [...S.entries.entries()].filter(([, e]) => e && e.type === "creature").sort((a, b) => String(a[1].title || "").localeCompare(String(b[1].title || "")));
  openModal(`<h2>Give “${esc(d.name || "Effect")}” to creatures</h2><form class="fxassign"><input type="search" class="fxafind" placeholder="Find a creature…" aria-label="Find a creature">
    <div class="fxalist">${all.map(([id, e]) => { const has = (e.fx || []).some(f => f.id === fid); return `<label class="fxarow"><input type="checkbox" value="${esc(id)}"${has ? " checked" : ""}><span>${esc(e.title || "Creature")}${isBossCreature(e) ? ` <small class="uqpill bosspill">Boss</small>` : isUniqueCreature(e) ? ` <small class="uqpill">Unique</small>` : ""}</span></label>`; }).join("") || `<p class="muted">No creatures in the bestiary yet.</p>`}</div>
    <label class="fxf"><span>For the ones newly ticked</span><select class="fxawhen"><option value="aura">Always on (an aura)</option><option value="action">When it uses an action (choose which on its page)</option></select></label>
    <div class="acts"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div></form>`, m => {
    const f = m.querySelector(".fxafind"); f.addEventListener("input", () => { const q = f.value.trim().toLowerCase(); m.querySelectorAll(".fxarow").forEach(r => { r.hidden = !!q && !r.textContent.toLowerCase().includes(q); }); });
    m.querySelector("form").addEventListener("submit", async ev => { ev.preventDefault(); const on = new Set([...m.querySelectorAll(".fxalist input:checked")].map(i => i.value)), when = m.querySelector(".fxawhen").value; closeModal(); let n = 0;
      for (const [id, e] of all) { const cur = Array.isArray(e.fx) ? e.fx : [], has = cur.some(x => x.id === fid); if (has === on.has(id)) continue; n++;
        const next = has ? cur.filter(x => x.id !== fid) : cur.concat([when === "action" ? { id: fid, on: "action", act: fxActionsOf(e)[0] || "" } : { id: fid, on: "aura" }]);
        await safeWrite(() => S.db.doc("entries/" + id).update({ fx: next })); }
      if (n) toast(`Updated ${n} creature${n === 1 ? "" : "s"}.`); setTimeout(fxUsersRefresh, 300); }); });
}
// On a creature's page (GM only): its effects, a little preview of each, when it plays, and adding one.
function fxCreatureHtml(id, e) {
  if (READONLY || !e || e.type !== "creature" || !S.effects) return ""; const list = (Array.isArray(e.fx) ? e.fx : []).filter(f => S.effects.has(f.id)), acts = fxActionsOf(e), lib = fxLib();
  if (!list.length && !lib.length) return "";
  setTimeout(() => document.querySelectorAll(".fxcre canvas[data-fx]").forEach(cv => { const d = S.effects.get(cv.dataset.fx); if (d) fxThumb(cv, d); }), 0);
  return `<section class="fxcre"><h2 class="sect">Effects</h2>${list.length ? `<div class="fxcrelist">${list.map((f, k) => { const d = S.effects.get(f.id);
      return `<div class="fxcreitem"><a class="fxpic small" href="#gen/effects/${esc(f.id)}" data-fxhover="${esc(f.id)}" title="Edit the effect"><canvas data-fx="${esc(f.id)}"></canvas></a><div><strong>${esc(d.name || "Effect")}</strong>
        <select data-fxwhen="${k}" data-id="${esc(id)}" aria-label="When it plays"><option value="aura"${f.on !== "action" ? " selected" : ""}>Always on (an aura)</option>${acts.map(a => `<option value="act:${esc(a)}"${f.on === "action" && f.act === a ? " selected" : ""}>When it uses ${esc(a)}</option>`).join("")}${f.on === "action" && f.act && !acts.includes(f.act) ? `<option value="act:${esc(f.act)}" selected>When it uses ${esc(f.act)}</option>` : ""}</select>
        <button type="button" class="linkbtn small" data-act="fxcredel" data-k="${k}" data-id="${esc(id)}">Remove</button></div></div>`; }).join("")}</div>` : ""}
    ${lib.length ? `<label class="fxcreadd"><select data-fxadd="${esc(id)}" aria-label="Add an effect"><option value="">＋ Add an effect…</option>${lib.filter(([fid]) => !list.some(f => f.id === fid)).map(([fid, d]) => `<option value="${esc(fid)}">${esc(d.name || "Effect")}</option>`).join("")}</select></label>` : ""}
    <p class="muted small">Only you see this. They'll play on the tabletop in the next update. Make effects in <a href="#gen/effects">Generator → Effects</a>.</p></section>`;
}
document.addEventListener("change", async ev => { const t = ev.target;
  if (t.dataset && t.dataset.fxwhen != null) { const e = S.entries.get(t.dataset.id); if (!e) return; const fx = JSON.parse(JSON.stringify(e.fx || [])), f = fx[Number(t.dataset.fxwhen)]; if (!f) return;
    if (t.value === "aura") { f.on = "aura"; delete f.act; } else { f.on = "action"; f.act = t.value.slice(4); } await safeWrite(() => S.db.doc("entries/" + t.dataset.id).update({ fx })); return; }
  if (t.dataset && t.dataset.fxadd) { if (!t.value) return; const e = S.entries.get(t.dataset.fxadd); if (!e) return; const acts = fxActionsOf(e);
    await safeWrite(() => S.db.doc("entries/" + t.dataset.fxadd).update({ fx: (e.fx || []).concat([{ id: t.value, on: "aura" }]) })); return; } });
document.addEventListener("click", async ev => { const b = ev.target.closest && ev.target.closest("[data-act=fxcredel]"); if (!b) return; const e = S.entries.get(b.dataset.id); if (!e) return;
  const fx = (e.fx || []).slice(); fx.splice(Number(b.dataset.k), 1); await safeWrite(() => S.db.doc("entries/" + b.dataset.id).update({ fx })); });
// Leaving the editor with changes waiting: save them now.
window.addEventListener("hashchange", () => { if (FXE.dirty) { clearTimeout(FXE.saveT); fxSave(); } const r = route(); if (!(r.v === "gen" && r.kind === "effects" && r.type === FXE.id)) { FXE.view = null; FXE.def = null; FXE.id = null; } });

// ===== Particles on the tabletop =====
// What's playing is saved with the map: on a token (vtttokens/<id>.pfx) or on the map itself (vttpages/<id>.pfx), as
// [{ k, src, n (name), d (a copy of the effect), s (seed), t (when it started, ms), dir, x, y (map ones) }]. Every
// screen plays it from those (same seed, same start), so players see what the GM sees, and the effect needs nothing
// from the GM's library. Looping ones keep going until stopped; one-off ones take themselves off when they end.
// An effect on a token is drawn only where the token is: hidden by fog, a level or the GM layer, its effects are too.
const VPFX = { inst: new Map(), view: null, pick: "", q: "", kind: "all", tag: "", sweep: 0, aim: null, vis: 0 };
const vPfxClean = d => JSON.parse(JSON.stringify(d, (k, v) => k === "_c" || k === "created" || k === "updated" ? undefined : v));
// Every effect there is to choose: the presets, then yours. src "p:<preset>" or "m:<yours>".
function vPfxAll() { return FX_PRESETS.map(p => ({ src: "p:" + p.id, name: p.name, tags: [p.group], d: p, pre: true }))
  .concat(fxLib().map(([id, d]) => ({ src: "m:" + id, name: d.name || "Effect", tags: d.tags || [], d, pre: false }))); }
const vPfxDef = src => { const [k, id] = String(src).split(/:(.*)/); return k === "p" ? (String(id).startsWith("auto-") ? fxAutoDef(id) : FX_PRESETS.find(p => p.id === id)) : S.effects && S.effects.get(id); };
const vPfxLen = d => fxLength(d) + 0.6;
// The effects playing on this map: [{ key, e, tok, where }].
function vPfxNow(cur) { const out = []; if (!cur || !cur.p) return out;
  (cur.p.pfx || []).forEach(e => out.push({ key: "p:" + e.k, e, tok: null }));
  (S.vttTokens || new Map()).forEach((t, id) => { if (t.page === cur.id && Array.isArray(t.pfx)) t.pfx.forEach(e => out.push({ key: "t:" + id + ":" + e.k, e, tok: id })); });
  return out; }
// Keep what's drawn in step with what's saved: start new ones (from when they began), let stopped ones fade out.
function vPfxSync(cur) {
  const cv = document.getElementById("vpfx"); if (!cv) return; const now = Date.now(), want = new Set();
  if (VPFX.page !== (cur && cur.id)) { VPFX.page = cur && cur.id; VPFX.inst.clear(); }
  vPfxNow(cur).forEach(({ key, e, tok }) => { want.add(key); if (VPFX.inst.has(key) || !e.d) return; if ((e.t || 0) > now + 50) { clearTimeout(VPFX.wake); VPFX.wake = setTimeout(() => vPfxSync(vPageNow()), e.t - now + 30); return; } const at = Math.max(0, (now - (e.t || now)) / 1000);
    if (!e.d.loop && at > vPfxLen(e.d)) return; const t = tok && S.vttTokens.get(tok), P = fxPlaceOf(e.d);
    const fx = fxPlay(e.d, { x: e.x || 0, y: e.y || 0, dir: e.dir || 0, seed: e.s || 1, scale: t && P.fit ? vTokSz(t) : 1, spread: e.sc || 1, at }); fx.tok = tok; fx.key = key; VPFX.inst.set(key, fx); });
  vPfxCondWant(cur, want, now); [...VPFX.condDone].forEach(k => { if (!want.has(k)) VPFX.condDone.delete(k); });
  VPFX.inst.forEach((fx, key) => { if (!want.has(key)) fx.stopped = true; });
  if (!VPFX.view || VPFX.view.canvas !== cv) { if (VPFX.view) FXV.delete(VPFX.view);
    VPFX.view = fxView(cv, { lift: 0.8, noGround: true, pre: vPfxPre, onDone: fx => { VPFX.inst.delete(fx.key); if (fx.cond && !fx.stopped) VPFX.condDone.add(fx.key); } }); }
  // The patches of ground are drawn on their own canvas inside the map, under the tokens (the particles stay over them).
  const gcv = document.getElementById("vpfxg");
  if (gcv && (!VPFX.gview || VPFX.gview.canvas !== gcv)) { if (VPFX.gview) FXV.delete(VPFX.gview);
    VPFX.gview = fxView(gcv, { paused: true, pre: vPfxGroundPre, bg: (ctx, view) => { if (VPFX.view) VPFX.view.fx.forEach(fx => { if (!fx.hidden && fx.def.ground) fxGroundDraw(ctx, fx, view); }); } }); }
  VPFX.view.fx = [...VPFX.inst.values()]; if (VPFX.view.fx.length || VPFX.aim) fxKick();
  if (vCanEdit() && now - VPFX.sweep > 3000) { VPFX.sweep = now; vPfxSweep(cur); }
  vPfxCastBar();
  if (VPFX.pendingCast) { const c = VPFX.pendingCast; VPFX.pendingCast = null; setTimeout(() => vPfxCastStart(c), 300); }
}
// The ground canvas sits in the map (so tokens stack over it) but always covers just the visible part of the board, at
// screen resolution: placed and sized each frame through CSS variables on the map, and scaled back against the zoom.
function vPfxGroundPre(v) {
  const st = document.getElementById("vstage"), vw = document.getElementById("vview"); if (!st || !vw) return; const sr = st.getBoundingClientRect(), vr = vw.getBoundingClientRect(), z = VTT.zoom || 1, ppu = z * VCELL;
  st.style.setProperty("--gx", (vr.left - sr.left) / z + "px"); st.style.setProperty("--gy", (vr.top - sr.top) / z + "px"); st.style.setProperty("--gw", vw.clientWidth + "px"); st.style.setProperty("--gh", vw.clientHeight + "px"); st.style.setProperty("--gs", String(1 / z));
  v.ppu = ppu; v.cx = (vr.left + vr.width / 2 - sr.left) / ppu; v.cy = (vr.top + vr.height / 2 - sr.top) / ppu;
  v.always = !!(VPFX.view && VPFX.view.fx.some(fx => fx.def.ground)); }
// Each frame: the camera follows the map's pan and zoom; effects on tokens follow them (even mid-drag), and hide with them.
function vPfxPre(v) {
  const st = document.getElementById("vstage"); if (!st) return; const sr = st.getBoundingClientRect(), cr = v.canvas.getBoundingClientRect(), ppu = (VTT.zoom || 1) * VCELL;
  v.ppu = ppu; v.cx = (cr.left + cr.width / 2 - sr.left) / ppu; v.cy = (cr.top + cr.height / 2 - sr.top) / ppu;
  const check = performance.now() - VPFX.vis > 200; if (check) VPFX.vis = performance.now();
  v.fx.forEach(fx => { if (!fx.tok) { if (check) fx.hidden = !!VTT.fogSeen && !VTT.fogSeen(fx.x, fx.y); return; } const el = document.querySelector(`.vtok[data-tid="${CSS.escape(fx.tok)}"]`);
    if (!el) { fx.hidden = true; return; } fx.x = (el.offsetLeft + el.offsetWidth / 2) / VCELL; fx.y = (el.offsetTop + el.offsetHeight / 2) / VCELL;
    if (check || fx.hidden == null) { const cs = getComputedStyle(el); fx.hidden = cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.1 || el.classList.contains("lvlhid"); } });
  v.always = !!VPFX.aim;
}
// The area an effect covers, as the rules say (saved with it): a sphere or cube (by radius / side), a cone or line (by
// length; a line also has a width). Placing on the tabletop uses it: drag a cone or line out to the length you want
// (the effect scales to it), throw a sphere or cube to where it lands (and size it). Feet; a square is 5 ft.
const fxAreaOf = D => D && D.area && D.area.shape && D.area.shape !== "none" && Number(D.area.size) > 0 ? D.area : null;
const FX_AREAS = [["none", "None"], ["sphere", "Sphere or circle (radius)"], ["cone", "Cone (length)"], ["line", "Line (length)"], ["cube", "Cube or square (side)"]];
// Draw an area's outline: at x, y (map squares), facing dir (degrees), size in feet. view: { ox, oy, ppu }.
function fxAreaDraw(ctx, view, x, y, dir, shape, ft, wft, style) {
  const p = view.ppu, sx = (x - view.ox) * p, sy = (y - view.oy) * p, sq = ft / 5, a = (dir || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = (style && style.stroke) || "rgba(255,220,140,.9)"; ctx.fillStyle = (style && style.fill) || "rgba(255,200,110,.12)"; ctx.setLineDash([7, 5]); ctx.beginPath();
  if (shape === "sphere") ctx.arc(sx, sy, sq * p, 0, FX_TAU);
  else if (shape === "cube") ctx.rect(sx - sq * p / 2, sy - sq * p / 2, sq * p, sq * p);
  else if (shape === "cone") { const L = sq * p, h = L / 2; ctx.moveTo(sx, sy); ctx.lineTo(sx + c * L - s * h, sy + s * L + c * h); ctx.lineTo(sx + c * L + s * h, sy + s * L - c * h); ctx.closePath(); }
  else if (shape === "line") { const L = sq * p, h = (wft || 5) / 5 * p / 2; ctx.moveTo(sx - s * h, sy + c * h); ctx.lineTo(sx + c * L - s * h, sy + s * L + c * h); ctx.lineTo(sx + c * L + s * h, sy + s * L - c * h); ctx.lineTo(sx + s * h, sy - c * h); ctx.closePath(); }
  ctx.fill(); ctx.stroke(); ctx.restore();
}
function fxLabel(ctx, x, y, text) { ctx.save(); ctx.font = "600 13px system-ui, sans-serif"; const w = ctx.measureText(text).width + 12; ctx.fillStyle = "rgba(20,18,14,.85)"; ctx.strokeStyle = "rgba(255,220,140,.7)";
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 11, w, 22, 6); else ctx.rect(x - w / 2, y - 11, w, 22); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#ffe3a8"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, y + 0.5); ctx.restore(); }
const fxFt = sq => Math.max(5, Math.round(sq * 5 / 5) * 5); // squares → feet, in 5 ft steps
// While dragging: aim (no area), a cone or line growing from where it starts, or a sphere or cube where it'll land.
function vPfxAimDraw(ctx, view) { const A = VPFX.aim; if (!A) return; const p = view.ppu, x = (A.x - view.ox) * p, y = (A.y - view.oy) * p, a = A.dir * Math.PI / 180;
  ctx.fillStyle = "rgba(255,220,140,.95)"; ctx.beginPath(); ctx.arc(x, y, 4, 0, FX_TAU); ctx.fill();
  if (A.kind === "reach") { const ft = A.ft; fxAreaDraw(ctx, view, A.x, A.y, A.dir, A.area.shape, ft, A.area.w); const L = ft / 5 * p; fxLabel(ctx, x + Math.cos(a) * (L + 22), y + Math.sin(a) * (L + 22), `${ft} ft ${A.area.shape}`); return; }
  if (A.kind === "throw") { const tx = (A.tx - view.ox) * p, ty = (A.ty - view.oy) * p; ctx.strokeStyle = "rgba(255,220,140,.7)"; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    fxAreaDraw(ctx, view, A.tx, A.ty, 0, A.area.shape, A.ft * (A.area.shape === "cube" ? 1 : 1), 0); const away = Math.round(Math.hypot(A.tx - A.x, A.ty - A.y) * 5 / 5) * 5, r = A.ft / 5 * p;
    fxLabel(ctx, tx, ty - (A.area.shape === "cube" ? r / 2 : r) - 16, `${away ? away + " ft away · " : ""}${A.ft} ft ${A.area.shape === "cube" ? "cube" : "radius"}`); return; }
  const L = Math.max(30, A.len * p); ctx.strokeStyle = "rgba(255,220,140,.9)"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke(); ctx.setLineDash([]); }
// A press on the map with the Particles tool: on a token, or a square (snapped the way the effect sits).
//  - no area: drag to aim it; let go to play it (on the token, or the square);
//  - a cone or line: drag out to the length you want (5 ft steps); it plays from there at that size;
//  - a sphere or cube: drag to where it lands (a circle shows it); scroll while dragging to make it bigger or smaller.
function vPfxDown(ev, cur, x, y) {
  if (VPFX.cast) return vPfxCastDown(ev, cur, x, y);
  if (String(VPFX.pick).startsWith("s:")) { const sp = allSpells().find(s => s.id === VPFX.pick.slice(2)); const c = sp && vPfxSpellCast(sp, null); if (c) { VPFX.cast = c; vPfxCastDown(ev, cur, x, y); } return; }
  const d = vPfxDef(VPFX.pick); if (!d) { toast("Choose an effect in the panel first."); return; }
  const te = ev.target.closest && ev.target.closest(".vtok"), tid = te && te.dataset.tid, t = tid && S.vttTokens.get(tid), P = fxPlaceOf(d), area = fxAreaOf(d);
  let ox, oy; if (t) { const s = vTokSz(t); ox = t.x + s / 2; oy = t.y + s / 2; } else { const sn = fxSnap(x, y, area && (area.shape === "cone" || area.shape === "line") ? "corner" : P.at); ox = sn.x; oy = sn.y; }
  const kind = !area ? "aim" : area.shape === "cone" || area.shape === "line" ? "reach" : "throw";
  VPFX.aim = { x: ox, y: oy, tx: ox, ty: oy, dir: VPFX.lastDir || 0, len: 0, tok: tid || null, kind, area, ft: kind === "throw" ? (VPFX.size || area.size) : area ? area.size : 0, moved: false };
  if (VPFX.view) { VPFX.view.onFrame = (ctx, view) => vPfxAimDraw(ctx, view); fxKick(); }
  const move = e => { const A = VPFX.aim, [mx, my] = vPt(e), dx = mx - A.x, dy = my - A.y; A.len = Math.hypot(dx, dy); if (A.len > 0.35) { A.dir = Math.round(Math.atan2(dy, dx) * 180 / Math.PI); A.moved = true; }
    if (kind === "reach" && A.moved) A.ft = fxFt(A.len);
    if (kind === "throw" && A.moved) { const sn = fxSnap(mx, my, area.shape === "sphere" ? (P.at === "free" ? "free" : "corner") : P.at); A.tx = sn.x; A.ty = sn.y; } };
  const wheel = e => { const A = VPFX.aim; if (!A || A.kind !== "throw") return; e.preventDefault(); e.stopPropagation(); A.ft = Math.max(5, Math.min(300, A.ft + (e.deltaY < 0 ? 5 : -5))); VPFX.size = A.ft; const z = document.getElementById("vpfx-size"); if (z) z.value = A.ft; };
  const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("wheel", wheel, true); const A = VPFX.aim; VPFX.aim = null; if (VPFX.view) VPFX.view.onFrame = null;
    VPFX.lastDir = A.dir; const base = area ? Number(area.size) || 1 : 1;
    if (kind === "reach") vPfxPlay(cur, A.tok, A.x, A.y, A.dir, A.moved ? A.ft / base : 1);
    else if (kind === "throw") { const sc = A.ft / base; if (A.moved && (A.tx !== A.x || A.ty !== A.y)) vPfxPlay(cur, null, A.tx, A.ty, 0, sc); else vPfxPlay(cur, A.tok, A.x, A.y, 0, sc); }
    else vPfxPlay(cur, A.tok, A.x, A.y, A.dir); };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("wheel", wheel, { capture: true, passive: false });
}
async function vPfxPlay(cur, tid, x, y, dir, sc) {
  const d = vPfxDef(VPFX.pick); if (!d || !cur) return; const e = { k: "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), src: VPFX.pick, n: d.name || "Effect", d: vPfxClean(d), s: Math.floor(Math.random() * 1e9), t: Date.now(), dir: dir || 0 };
  if (sc && Math.abs(sc - 1) > 0.001) e.sc = Math.round(sc * 1000) / 1000;
  if (tid) { const t = S.vttTokens.get(tid); if (!t) return; const list = (t.pfx || []).concat([e]); S.vttTokens.set(tid, Object.assign({}, t, { pfx: list })); vPatch("vtttokens/" + tid, { pfx: list }); }
  else { e.x = x; e.y = y; const list = (cur.p.pfx || []).concat([e]); cur.p.pfx = list; vPatch("vttpages/" + cur.id, { pfx: list }); }
  vPfxSync(cur); vPfxPanelRefresh();
  if (!d.loop) setTimeout(() => vPfxStop(tid, e.k, true), vPfxLen(d) * 1000 + 800);
}
// Stop one (its particles fade out), or every one on this map.
async function vPfxStop(tid, k, quiet) {
  const cur = vPageNow(); if (!cur) return;
  if (tid) { const t = S.vttTokens.get(tid); if (!t || !(t.pfx || []).some(e => e.k === k)) return; const list = t.pfx.filter(e => e.k !== k); S.vttTokens.set(tid, Object.assign({}, t, { pfx: list })); vPatch("vtttokens/" + tid, { pfx: list }); }
  else { if (!(cur.p.pfx || []).some(e => e.k === k)) return; const list = cur.p.pfx.filter(e => e.k !== k); cur.p.pfx = list; vPatch("vttpages/" + cur.id, { pfx: list }); }
  vPfxSync(cur); if (!quiet || VTT.tool === "pfx") vPfxPanelRefresh(); }
// One-off effects that ended while nobody was here to take them off.
function vPfxSweep(cur) { const now = Date.now(); vPfxNow(cur).forEach(({ e, tok }) => { if (e.d && !e.d.loop && now - (e.t || 0) > (vPfxLen(e.d) + 5) * 1000) vPfxStop(tok, e.k, true); }); }
setInterval(() => { if (route().v === "vttc") { const cur = vPageNow(); if (cur && vCanEdit()) vPfxSweep(cur); } }, 10000);

// The Particles panel (right-hand side, with the tool on): what's playing, then every effect to choose from.
function vPfxSideHtml(cur) {
  const all = vPfxAll(), tags = [...new Set(all.filter(x => VPFX.kind === "all" || (VPFX.kind === "pre") === x.pre).flatMap(x => x.tags))].sort((a, b) => a.localeCompare(b));
  if (VPFX.tag && !tags.includes(VPFX.tag)) VPFX.tag = "";
  // For the creatures on this map: the effects given to them, and any tagged with their name.
  const crea = []; (S.vttTokens || new Map()).forEach((t, id) => { if (t.page !== cur.id) return; const e = t.ref && t.ref.startsWith("e:") ? S.entries.get(t.ref.slice(2)) : null; const names = [vTokName(t), e && e.title].filter(Boolean).map(s => s.toLowerCase());
    const own = all.filter(x => (!x.pre && e && (e.fx || []).some(f => "m:" + f.id === x.src)) || x.tags.some(g => names.includes(String(g).toLowerCase())));
    own.forEach(x => { if (!crea.some(c => c.src === x.src && c.who === (e ? e.title : vTokName(t)))) crea.push({ src: x.src, name: x.name, who: e ? e.title : vTokName(t) }); }); });
  const playing = vPfxNow(cur);
  return `<div class="vpfxside"><h2>Particles</h2>
    ${playing.length ? `<div class="vpfxplay"><span class="vlab">Playing here</span>${playing.map(({ e, tok }) => { const t = tok && S.vttTokens.get(tok);
      return `<div class="vpfxon"><span>${e.cast ? `${esc(e.cast)}: ` : ""}${esc(e.n || "Effect")} <small class="muted">${t ? "on " + esc(vTokName(t)) : "on the map"}${e.d && !e.d.loop ? " · once" : ""}</small></span>${e.fin ? `<button class="btn small" data-act="vpfxend" data-id="${esc(tok || "")}" data-k="${esc(e.k)}" title="Stop it, and play its final effect">End</button>` : ""}<button class="iconbtn" data-act="vpfxstop" data-id="${esc(tok || "")}" data-k="${esc(e.k)}" title="Stop it" aria-label="Stop ${esc(e.n || "effect")}">■</button></div>`; }).join("")}
      ${playing.length > 1 ? `<button class="btn ghost small" data-act="vpfxstopall">Stop them all</button>` : ""}</div>` : ""}
    ${String(VPFX.pick).startsWith("s:") ? `<p class="muted small"><b>${esc((allSpells().find(s => s.id === VPFX.pick.slice(2)) || {}).name || "")}</b>: press on the caster and drag to aim or throw it; with no area, click the target. Lingering effects show in Playing here with End.</p>` : ""}
    ${(() => { const d = VPFX.pick && !String(VPFX.pick).startsWith("s:") && vPfxDef(VPFX.pick); if (!d) return String(VPFX.pick).startsWith("s:") ? "" : `<p class="muted small">Choose an effect, then click a token or a square. Looping ones keep going until you stop them.</p>`; const ar = fxAreaOf(d), nm = `<b>${esc(d.name || "")}</b>`;
      if (!ar) return `<p class="muted small">${nm}: click a token to put it on them, or a square to put it there. Press and drag to aim it.</p>`;
      if (ar.shape === "cone" || ar.shape === "line") return `<p class="muted small">${nm}: press on a token or a square and drag out: the ${ar.shape} grows to where you let go, in 5 ft steps (made as ${ar.size} ft).</p>`;
      return `<p class="muted small">${nm}: press where it comes from (a token or a square) and drag to where it lands; a circle shows it. Just clicking puts it right there.</p>
        <label class="vpfxsize"><span>${ar.shape === "cube" ? "Side" : "Radius"}</span><input type="number" id="vpfx-size" min="5" max="300" step="5" value="${VPFX.size || ar.size}"><span>ft</span><small class="muted">or scroll while dragging</small></label>`; })()}
    ${crea.length ? `<span class="vlab">For creatures here</span><div class="vpfxcrea">${crea.map(c => `<button class="chip${VPFX.pick === c.src ? " on" : ""}" data-act="vpfxpick" data-v="${esc(c.src)}" title="${esc(c.who)}">${esc(c.name)} <small class="muted">${esc(c.who)}</small></button>`).join("")}</div>` : ""}
    <input type="search" id="vpfx-q" placeholder="Search effects…" value="${esc(VPFX.q)}" aria-label="Search effects">
    <div class="seg vpfxkind">${[["all", "All"], ["pre", "Presets"], ["mine", "Mine"], ["spells", "Spells"]].map(([k, l]) => `<button class="${VPFX.kind === k ? "on" : ""}" data-act="vpfxkind" data-v="${k}" aria-pressed="${VPFX.kind === k}">${l}</button>`).join("")}</div>
    ${tags.length ? `<div class="vpfxtags">${["", ...tags].map(g => `<button class="chip small${VPFX.tag === g ? " on" : ""}" data-act="vpfxtag" data-v="${esc(g)}">${g ? esc(g) : "Any tag"}</button>`).join("")}</div>` : ""}
    <div class="vpfxlist" id="vpfx-list">${vPfxListHtml(all)}</div>
    <p class="muted small">Make and change effects in <a href="#gen/effects">Generator → Effects</a>.</p></div>`;
}
function vPfxListHtml(all) {
  const words = VPFX.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (VPFX.kind === "spells") { const sps = allSpells().filter(sp => spellFx(sp.id) && words.every(w => sp.name.toLowerCase().includes(w)));
    return sps.length ? sps.map(sp => { const m = spellFx(sp.id); return `<button type="button" class="vpfxrow${VPFX.pick === "s:" + sp.id ? " on" : ""}" data-act="vpfxpick" data-v="s:${esc(sp.id)}"><span><b>${esc(sp.name)}</b><small class="muted">${FX_PHASES.filter(([k]) => m[k]).map(([k, l]) => `${l}: ${esc(m[k].d.name || "")}`).join(" · ")}</small></span></button>`; }).join("")
      : `<p class="muted small">No spells have effects yet. Open a spell and choose its effects under “Effects on the tabletop”.</p>`; }
  const list = (all || vPfxAll()).filter(x => (VPFX.kind === "all" || (VPFX.kind === "pre") === x.pre) && (!VPFX.tag || x.tags.includes(VPFX.tag)) && words.every(w => (x.name + " " + x.tags.join(" ")).toLowerCase().includes(w)));
  setTimeout(vPfxThumbs, 0);
  return list.length ? list.map(x => `<button type="button" class="vpfxrow${VPFX.pick === x.src ? " on" : ""}" data-act="vpfxpick" data-v="${esc(x.src)}" aria-pressed="${VPFX.pick === x.src}"><canvas data-pfxthumb="${esc(x.src)}"></canvas><span><b>${esc(x.name)}</b><small class="muted">${x.pre ? "Preset" : "Yours"}${x.tags.length ? " · " + x.tags.map(esc).join(", ") : ""} · ${x.d.loop ? "loops" : "once"}</small></span></button>`).join("")
    : `<p class="muted small">No effects match.</p>`;
}
// Little pictures, made once each (and again if the effect changes).
const VPFX_TH = new Map();
// The list's pictures: ones already made at once; new ones a few at a time (each runs its effect to make it), so the
// screen never stops while they're made.
function vPfxThumbs() { const todo = [];
  document.querySelectorAll("canvas[data-pfxthumb]").forEach(cv => { const d = vPfxDef(cv.dataset.pfxthumb); if (!d) return; const key = cv.dataset.pfxthumb + "|" + (d.updated || ""), src = VPFX_TH.get(key);
    if (src) { cv.width = src.width; cv.height = src.height; cv.getContext("2d").drawImage(src, 0, 0); } else todo.push([cv, d, key]); });
  clearTimeout(VPFX.thT); const step = () => { const t0 = performance.now();
    while (todo.length && performance.now() - t0 < 12) { const [cv, d, key] = todo.shift(); if (!cv.isConnected) continue; let src = VPFX_TH.get(key);
      if (!src) { src = document.createElement("canvas"); src.style.cssText = "width:96px;height:60px;position:absolute;left:-9999px"; document.body.appendChild(src); fxThumb(src, d); src.remove(); VPFX_TH.set(key, src); }
      cv.width = src.width; cv.height = src.height; cv.getContext("2d").drawImage(src, 0, 0); }
    if (todo.length) VPFX.thT = setTimeout(step, 30); };
  if (todo.length) VPFX.thT = setTimeout(step, 0); }
function vPfxPanelRefresh() { if (VTT.tool !== "pfx") return; const s = document.getElementById("vside"); if (!s) return; const a = document.activeElement, typing = a && a.id === "vpfx-q", pos = typing ? a.selectionStart : 0;
  s.innerHTML = vPfxSideHtml(vPageNow()); if (typing) { const q = document.getElementById("vpfx-q"); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { } } } }
document.addEventListener("input", ev => { if (ev.target && ev.target.id === "vpfx-size") { const v = Number(ev.target.value); if (v >= 5) VPFX.size = Math.min(300, v); return; }
  if (ev.target && ev.target.id === "vpfx-q") { VPFX.q = ev.target.value; const l = document.getElementById("vpfx-list"); if (l) l.innerHTML = vPfxListHtml(); } });
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act^=vpfx]"); if (!b) return; const a = b.dataset.act;
  if (a === "vpfxpick") { VPFX.pick = VPFX.pick === b.dataset.v ? "" : b.dataset.v; VPFX.size = 0; vPfxPanelRefresh(); return; }
  if (a === "vpfxkind") { VPFX.kind = b.dataset.v; vPfxPanelRefresh(); return; }
  if (a === "vpfxtag") { VPFX.tag = b.dataset.v; vPfxPanelRefresh(); return; }
  if (a === "vpfxstop") { vPfxStop(b.dataset.id || null, b.dataset.k); return; }
  if (a === "vpfxstopall") { const cur = vPageNow(); vPfxNow(cur).forEach(({ e, tok }) => vPfxStop(tok, e.k, true)); setTimeout(vPfxPanelRefresh, 50); return; } });

// ===== Spells and conditions =====
// A spell can have three effects (settings/spellfx { map: { <spell id>: { i, l, f } } }, each { src, d: a copy }):
//  - i, instant: plays once when it's cast, aimed and sized by the spell's area;
//  - l, lingering: loops where the instant landed (or on the token it was cast at) until the GM ends it;
//  - f, final: plays when the lingering one is ended, in the same place.
// The copies are what players' screens draw (settings reach them; the effects library doesn't). Editing an effect
// updates the copies. A condition in the conditions library can have one too (fx: { src, d }): any token with the
// condition plays it.
const FX_PHASES = [["i", "Instant", "plays once when it's cast"], ["l", "Lingering", "stays until you end it"], ["f", "Final", "plays when the lingering one ends"]];
function spellFx(key) { const m = S.spellFx && S.spellFx.map && S.spellFx.map[key];
  if (m) { if (!Object.keys(m).length) return null; const o = {}; Object.entries(m).forEach(([k, v]) => { const live = v && /^p:/.test(v.src) && vPfxDef(v.src); o[k] = live ? Object.assign({}, v, { d: live }) : v; }); return o; } // (a preset: as it is now)
  const def = (typeof FX_SPELL_DEFAULTS !== "undefined" && FX_SPELL_DEFAULTS[key]) || spellAutoFx(key); if (!def) return null; const out = {}; Object.entries(def).forEach(([k, id]) => { const d = vPfxDef("p:" + id); if (d) out[k] = { src: "p:" + id, d }; }); return Object.keys(out).length ? out : null; }
// Combat spells with an area (Fireball, Lightning Bolt…) get simple effects from their rules: their damage type (or healing, or school) and their area.
//  - a cone or line: that, in the damage's colours; a sphere, cube or cylinder: a burst, and a lingering zone if it lasts;
//  - one target: a hit (and an aura on them, for a spell that lasts on a creature, like Hold Person or Bane).
const FX_SCHOOL_PAL = { Abjuration: "abj", Conjuration: "force", Divination: "light", Enchantment: "ench", Evocation: "force", Illusion: "ill", Necromancy: "necrotic", Transmutation: "trans" };
const FX_DMG_PAL = { fire: "fire", cold: "cold", lightning: "lightning", thunder: "thunder", acid: "acid", poison: "poison", necrotic: "necrotic", radiant: "radiant", force: "force", psychic: "psychic", bludgeoning: "physical", piercing: "physical", slashing: "physical" };
let FX_SPIDX = null, FX_SPCOUNT = -1;
function spellAutoFx(key) {
  const n = S.entries ? S.entries.size : 0; if (!FX_SPIDX || FX_SPCOUNT !== n) { FX_SPIDX = new Map(allSpells().map(sp => [sp.id, sp])); FX_SPCOUNT = n; FX_AUTOMAP.clear(); }
  if (FX_AUTOMAP.has(key)) return FX_AUTOMAP.get(key); const sp = FX_SPIDX.get(key); let r = null;
  if (sp && isCombatSpell(sp) && sp.aoe && sp.aoe.shape) { const nm = String(sp.name || "").toLowerCase(), ao = sp.aoe, shape = ao && (ao.shape === "cylinder" ? "sphere" : ao.shape), lasts = !/instant/i.test(sp.dur || "");
    let pal = FX_DMG_PAL[String(sp.dtype || "").toLowerCase()] || (sp.heal ? "heal" : /entangle|grease|web|spike|thorn|vine|plant/.test(nm) ? "nature" : /light|faerie|daylight/.test(nm) ? "light" : FX_SCHOOL_PAL[sp.school] || "force");
    if (shape === "cone") r = { i: "auto-cone-" + pal }; else if (shape === "line") r = { i: "auto-line-" + pal };
    else if (shape === "sphere" || shape === "cube") r = lasts ? (sp.dtype || sp.heal ? { i: "auto-burst-" + pal, l: "auto-zone-" + pal } : { l: "auto-zone-" + pal }) : { i: "auto-burst-" + pal };
    else if (sp.heal) r = { i: "heal" }; else r = lasts && /minute|hour|day|round/i.test(sp.dur || "") && !sp.dtype ? { i: "auto-impact-" + pal, l: "auto-aura-" + pal } : { i: "auto-impact-" + pal }; }
  FX_AUTOMAP.set(key, r); return r; }
const FX_AUTOMAP = new Map();
function fxOptionsHtml(cur) { const all = vPfxAll(), au = cur && /^p:auto-/.test(cur) && vPfxDef(cur); return `<option value="">None</option>${au ? `<option value="${esc(cur)}" selected>${esc(au.name)} (spell template)</option>` : ""}<optgroup label="Yours">${all.filter(x => !x.pre).map(x => `<option value="${esc(x.src)}"${x.src === cur ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>
  <optgroup label="Presets">${all.filter(x => x.pre).map(x => `<option value="${esc(x.src)}"${x.src === cur ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`; }
// On a spell's card (GM only): its three effects.
function spellFxHtml(sp) {
  if (READONLY || !sp || !sp.id) return ""; const m = spellFx(sp.id) || {}; setTimeout(spellFxMount, 0);
  return `<div class="spfx"><h3 class="sect">Effects on the tabletop</h3><canvas class="spfxprev" data-spfxprev="${esc(sp.id)}"${m.i || m.l || m.f ? "" : " hidden"} aria-label="The spell's effects playing, one after another"></canvas><div class="spfxrow">${FX_PHASES.map(([k, l, h]) => `<label class="fxf"><span>${l} <small class="muted">${h}</small></span><select data-spfx="${k}" data-sp="${esc(sp.id)}">${fxOptionsHtml(m[k] && m[k].src)}</select></label>`).join("")}</div>
    <p class="muted small">Cast it from a token's panel on the tabletop, a character's spell list, or the Particles panel's Spells.${sp.aoe ? ` Its ${sp.aoe.size} ft ${sp.aoe.shape} sizes the effects.` : ""} Make effects in <a href="#gen/effects">Generator → Effects</a>.</p></div>`;
}
async function spellFxSave(key, phase, src) { const map = JSON.parse(JSON.stringify((S.spellFx && S.spellFx.map) || {})), m = map[key] || JSON.parse(JSON.stringify(spellFx(key) || {}));
  if (src) { const d = vPfxDef(src); if (!d) return; m[phase] = { src, d: vPfxClean(d) }; } else delete m[phase];
  if (Object.keys(m).length || (typeof FX_SPELL_DEFAULTS !== "undefined" && FX_SPELL_DEFAULTS[key])) map[key] = m; else delete map[key]; S.spellFx = { map }; await safeWrite(() => S.db.doc("settings/spellfx").set({ map })); }
document.addEventListener("change", ev => { const t = ev.target; if (t.dataset && t.dataset.spfx) { spellFxSave(t.dataset.sp, t.dataset.spfx, t.value).then(() => { toast("Saved."); spellFxMount(true); }); } });
// A little picture on the spell's card, playing the whole thing over and over: the instant effect, then the lingering
// one for a moment, then the final one. Sized to the spell's area (a one-target spell plays on a token).
const SPFXP = new Map(); // canvas -> its player
function spellFxMount(again) { document.querySelectorAll("canvas[data-spfxprev], canvas[data-abfxprev]").forEach(cv => { const id = cv.dataset.spfxprev, AB = cv.dataset.abfxprev && typeof abFxPrev === "function" ? abFxPrev(cv.dataset.abfxprev) : null, m = AB ? AB.m : spellFx(id) || {};
  cv.hidden = !(m.i || m.l || m.f); let P = SPFXP.get(cv); if (P && !again) return; if (P) { clearTimeout(P.timer); FXV.delete(P.view); } if (cv.hidden) { SPFXP.delete(cv); return; }
  const sp = AB ? null : (FX_SPIDX && FX_SPIDX.get(id)) || allSpells().find(x => x.id === id), ar = AB ? AB.ar : sp && sp.aoe && sp.aoe.shape ? sp.aoe : null;
  const shape = ar ? (ar.shape === "cylinder" ? "sphere" : ar.shape) : null, len = ar ? (shape === "cube" ? ar.size / 2 : ar.size) / 5 : 0, w = cv.clientWidth || 320, h = cv.clientHeight || 180;
  // Where it comes from and lands: a cone or line starts at the left, facing right; anything else in the middle.
  const reach = shape === "cone" || shape === "line", T = { x: -0.5, y: -0.5, n: 1 };
  const ppu = !ar ? Math.min(w, h) / 3.2 : reach ? Math.min((w - 24) / (len + 1.2), h / (shape === "line" ? 4 : len * 1.1 + 1)) : Math.min(w, h) / (len * 2 + 1.4);
  const view = fxView(cv, { ppu, cx: reach ? len / 2 : 0, cy: 0, always: true, bg: (ctx, vw) => { fxBg(ctx, vw, "grass");
      if (ar) fxAreaDraw(ctx, vw, reach ? 0 : 0, 0, 0, shape, ar.size, ar.w || 5, { stroke: "rgba(255,220,140,.5)", fill: "rgba(255,200,110,.05)" });
      if (!ar || reach || ar.self) fxTokDraw(ctx, vw, reach ? { x: -1, y: -0.5, n: 1 } : T); } });
  P = { view, timer: 0 }; SPFXP.set(cv, P);
  const at = { x: 0, y: 0 }, sc = d => ar ? vPfxScaleFor(d, { shape: ar.shape === "cylinder" ? "sphere" : ar.shape, size: ar.size }) : (fxPlaceOf(d).fit ? 1 : 1);
  const play = (d, o) => { const fx = fxPlay(d, Object.assign({ x: at.x, y: at.y, dir: 0, spread: sc(d) }, o || {})); view.fx.push(fx); fxKick(); return fx; };
  const later = (ms, f) => { P.timer = setTimeout(() => { if (!cv.isConnected) { FXV.delete(view); SPFXP.delete(cv); return; } f(); }, ms); };
  const run = () => { view.fx = []; let t = 0;
    if (m.i) { play(m.i.d); t = Math.min(2.2, fxLength(m.i.d) * (m.l ? 0.45 : 1)); }
    later(t * 1000, () => { let lf = null; if (m.l) lf = play(m.l.d);
      later((m.l ? 1300 : 0), () => { if (lf) lf.stopped = true; let t2 = 0; if (m.f) { play(m.f.d); t2 = Math.min(2.5, fxLength(m.f.d)); }
        later((t2 + 1) * 1000, run); }); }); };
  run(); }); }
// An effect changed: refresh the copies spells and conditions keep of it.
async function fxSyncCopies(id, d) { const src = "m:" + id, c = vPfxClean(d);
  const map = (S.spellFx && S.spellFx.map) || {}; let ch = false; const nm = JSON.parse(JSON.stringify(map));
  Object.values(nm).forEach(m => Object.values(m).forEach(p => { if (p && p.src === src) { p.d = c; ch = true; } })); if (ch) { S.spellFx = { map: nm }; await safeWrite(() => S.db.doc("settings/spellfx").set({ map: nm })); }
  if (S.vttCondDoc && Array.isArray(S.vttCondDoc.list) && S.vttCondDoc.list.some(x => x.fx && x.fx.src === src)) { const list = S.vttCondDoc.list.map(x => x.fx && x.fx.src === src ? Object.assign({}, x, { fx: { src, d: c } }) : x); vCondLibSave(list); } }
// The conditions library: an effect for each.
function vCondFxHtml(c, i) { return `<label class="vclfx"><span class="muted small">Effect</span><select data-clfx="${i}" aria-label="Effect for ${esc(c.name)}">${fxOptionsHtml(c.fx && c.fx.src)}</select></label>`; }
document.addEventListener("change", ev => { const f = ev.target.closest && ev.target.closest("[data-clfx]"); if (!f || !vCanEdit()) return; const i = Number(f.dataset.clfx), list = vConds().map(c => Object.assign({}, c)); if (!list[i]) return;
  if (f.value) { const d = vPfxDef(f.value); if (d) list[i].fx = { src: f.value, d: vPfxClean(d) }; } else delete list[i].fx; vCondLibSave(list).then(() => { const cur = vPageNow(); if (cur) vPfxSync(cur); }); });

// ----- Casting -----
// VPFX.cast = { name, phases: { i, l, f } (each { src, d }), aoe: { shape, size } | null, from: token id | null }.
// Then a press on the map: from the caster (or where you press), aimed (cone, line), thrown (sphere, cube) or at a
// target (no area: the token or square you press on). The instant plays; the lingering one starts where it landed
// as the instant ends.
function vPfxSpellCast(sp, from) { const m = spellFx(sp.id); if (!m) return null; return { name: sp.name, phases: m, aoe: sp.aoe ? { shape: sp.aoe.shape === "cylinder" ? "sphere" : sp.aoe.shape, size: Number(sp.aoe.size) || 0 } : null, from: from || null }; }
// Snap to the grid (on unless turned off; remembered on this device): a thrown area lands square on the squares (a
// cube with an odd number of squares on a square's centre, otherwise on a corner) and isn't turned; a cone or line
// points in one of the eight grid directions.
VPFX.snap = (() => { try { return localStorage.getItem("codex.fxsnap") !== "0"; } catch (e) { return true; } })();
document.addEventListener("change", ev => { if (ev.target && ev.target.id === "vcastsnap") { VPFX.snap = ev.target.checked; try { localStorage.setItem("codex.fxsnap", VPFX.snap ? "1" : "0"); } catch (e) {} } });
const vPfxSnapDir = d => VPFX.snap ? Math.round(d / 45) * 45 : d;
function vPfxThrowAt(x, y, ar) { if (!VPFX.snap) return { x: Math.round(x * 20) / 20, y: Math.round(y * 20) / 20 }; const odd = ar && ar.shape === "cube" && Math.round(ar.size / 5) % 2 === 1; return fxSnap(x, y, odd ? "centre" : "corner"); }
function vPfxCastStart(c) { if (!c) return; VPFX.cast = c; vPfxCastBar(); if (matchMedia("(max-width: 860px)").matches && typeof vSheet === "function" && (VTT.sheet || "open") === "open") vSheet("peek"); }
function vPfxCastEnd() { VPFX.cast = null; vPfxCastBar(); }
function vPfxCastBar() { const v = document.getElementById("vview"); if (!v) return; let b = document.getElementById("vcastbar"); const c = VPFX.cast;
  if (!c) { if (b) b.remove(); return; } if (!b) { b = document.createElement("div"); b.id = "vcastbar"; b.className = "vcastbar"; v.appendChild(b); }
  const ar = vPfxCastArea(c); b.innerHTML = `<span>✨ <b>${esc(c.name)}</b>: ${ar && (ar.shape === "cone" || ar.shape === "line") ? "drag to aim it" : ar ? "press where it comes from and drag to where it lands" : "click the target"}${c.from ? "" : " (press on the caster first)"}.</span>${ar ? `<label class="vcastsnap"><input type="checkbox" id="vcastsnap"${VPFX.snap ? " checked" : ""}> Snap to grid</label>` : ""}<button class="btn small ghost" data-act="vpfxcancel">Cancel</button>`; }
// The area to aim with: the spell's (the rules), else the instant (or lingering) effect's own.
function vPfxCastArea(c) { if (c.aoe && c.aoe.size) return c.aoe; const d = (c.phases.i || c.phases.l || {}).d; const a = d && fxAreaOf(d); return a ? { shape: a.shape, size: Number(a.size) || 0, w: a.w } : null; }
// The scale for an effect to fill an area: its own area as made, against the one wanted.
// An effect with a patch of ground is as big as that patch (its own Area setting can be out of step with it); otherwise
// its Area setting says. A circle or sphere is measured by its radius, a square or cube by its side, a cone or line by its length.
function vPfxScaleFor(d, ar) { if (!d || !ar || !(Number(ar.size) > 0)) return 1; const want = (ownRound) => ownRound ? (ar.shape === "cube" ? ar.size / 2 : ar.size) : (ar.shape === "sphere" ? ar.size * 2 : ar.size);
  const G = d.ground; if (G && Number(G.r) > 0) { const sh = G.shape || "circle"; return (sh === "cone" || sh === "line" ? ar.size : want(sh === "circle")) / (Number(G.r) * 5); }
  const own = fxAreaOf(d); if (!own || !Number(own.size)) return 1; return (own.shape === "cone" || own.shape === "line" ? ar.size : want(own.shape === "sphere")) / Number(own.size); }
document.addEventListener("click", ev => { if (ev.target.closest && ev.target.closest("[data-act=vpfxcancel]")) vPfxCastEnd(); });
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && VPFX.cast) vPfxCastEnd(); });
// The press: like placing an effect, but from the caster and with the spell's phases.
function vPfxCastDown(ev, cur, x, y) {
  const c = VPFX.cast, ar = vPfxCastArea(c), kind = !ar ? "target" : ar.shape === "cone" || ar.shape === "line" ? "reach" : "throw";
  const te = ev.target.closest && ev.target.closest(".vtok"), ptid = te && te.dataset.tid;
  let from = c.from && S.vttTokens.get(c.from) && S.vttTokens.get(c.from).page === cur.id ? c.from : null; if (!from && kind !== "target" && ptid) from = ptid;
  const ft = from && S.vttTokens.get(from), o = ft ? { x: ft.x + vTokSz(ft) / 2, y: ft.y + vTokSz(ft) / 2 } : fxSnap(x, y, "corner");
  VPFX.aim = { x: o.x, y: o.y, tx: x, ty: y, dir: Math.round(Math.atan2(y - o.y, x - o.x) * 180 / Math.PI) || 0, len: 0, kind: kind === "target" ? "aim" : kind, area: ar ? Object.assign({ w: 5 }, ar) : null, ft: ar ? ar.size : 0, moved: true, tok: null, target: ptid || null };
  if (kind === "throw") { const sn = vPfxThrowAt(x, y, ar); VPFX.aim.tx = sn.x; VPFX.aim.ty = sn.y; }
  if (kind === "reach") VPFX.aim.dir = vPfxSnapDir(VPFX.aim.dir);
  if (VPFX.view) { VPFX.view.onFrame = (ctx, view) => vPfxAimDraw(ctx, view); fxKick(); }
  const move = e => { const A = VPFX.aim, [mx, my] = vPt(e); A.dir = Math.round(Math.atan2(my - A.y, mx - A.x) * 180 / Math.PI); A.len = Math.hypot(mx - A.x, my - A.y);
    if (kind === "throw") { const sn = vPfxThrowAt(mx, my, ar); A.tx = sn.x; A.ty = sn.y; }
    if (kind === "reach") A.dir = vPfxSnapDir(A.dir);
    if (kind === "target") { const el = document.elementFromPoint(e.clientX, e.clientY), tk = el && el.closest && el.closest(".vtok"); A.target = tk ? tk.dataset.tid : null; } };
  const up = e => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); const A = VPFX.aim; VPFX.aim = null; if (VPFX.view) VPFX.view.onFrame = null;
    let [mx, my] = vPt(e); let tgt = null, tx, ty; if (kind === "throw") { tx = A.tx; ty = A.ty; } else if (kind === "reach") { tx = A.x; ty = A.y; }
    else { tgt = A.target && S.vttTokens.get(A.target) ? A.target : null; const sn = fxSnap(mx, my, "centre"); tx = sn.x; ty = sn.y; }
    const dir = kind === "throw" && VPFX.snap ? 0 : kind === "reach" ? vPfxSnapDir(A.dir) : A.dir;
    vPfxCastGo(cur, { name: c.name, phases: c.phases, area: ar, x: tx, y: ty, dir, tok: tgt }); vPfxCastEnd(); };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
}
// What a cast leaves: the instant (once) and the lingering one (carrying its final effect), on the target token or the map.
function vPfxCastEntries(c) { const now = Date.now(), out = [], P = c.phases, k = () => "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  if (P.i && P.i.d) { const e = { k: k(), src: P.i.src, n: (P.i.d.name || "Effect"), d: P.i.d, s: Math.floor(Math.random() * 1e9), t: now, dir: c.dir || 0, cast: c.name }; const sc = vPfxScaleFor(P.i.d, c.area); if (Math.abs(sc - 1) > 0.001) e.sc = sc; out.push(e); }
  if (P.l && P.l.d) { const wait = P.i && P.i.d && !P.i.d.loop ? Math.round(Math.min(4, (P.i.d.dur || 1)) * 1000) : 0;
    const e = { k: k(), src: P.l.src, n: P.l.d.name || "Effect", d: P.l.d, s: Math.floor(Math.random() * 1e9), t: now + wait, dir: c.dir || 0, cast: c.name, linger: 1 }; const sc = vPfxScaleFor(P.l.d, c.area); if (Math.abs(sc - 1) > 0.001) e.sc = sc;
    if (P.f && P.f.d) e.fin = { src: P.f.src, d: P.f.d, sc: vPfxScaleFor(P.f.d, c.area) }; out.push(e); }
  else if (P.f && P.f.d && !P.i) out.push({ k: k(), src: P.f.src, n: P.f.d.name || "Effect", d: P.f.d, s: Math.floor(Math.random() * 1e9), t: now, dir: c.dir || 0, cast: c.name });
  return out; }
async function vPfxCastGo(cur, c) {
  if (!vCanEdit()) { const k = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); // a player: ask the GM's screen to put it on the map
    vLiveWrite({ cast: { k, key: c.key || null, name: c.name, src: Object.fromEntries(Object.entries(c.phases).map(([p, v]) => [p, v && v.src])), spell: c.spell || null, area: c.area || null, x: c.x, y: c.y, dir: c.dir, tok: c.tok || null, t: Date.now() } }); toast(`${c.name}!`); return; }
  const es = vPfxCastEntries(c); if (!es.length) return;
  if (c.tok && S.vttTokens.get(c.tok)) { const t = S.vttTokens.get(c.tok), list = (t.pfx || []).concat(es); S.vttTokens.set(c.tok, Object.assign({}, t, { pfx: list })); vPatch("vtttokens/" + c.tok, { pfx: list }); }
  else { es.forEach(e => { e.x = c.x; e.y = c.y; }); const list = (cur.p.pfx || []).concat(es); cur.p.pfx = list; vPatch("vttpages/" + cur.id, { pfx: list }); }
  vPfxSync(cur); vPfxPanelRefresh();
  es.filter(e => !e.d.loop && !e.linger).forEach(e => setTimeout(() => vPfxStop(c.tok || null, e.k, true), vPfxLen(e.d) * 1000 + (e.t - Date.now()) + 800));
  es.filter(e => e.t > Date.now()).forEach(e => setTimeout(() => vPfxSync(vPageNow()), e.t - Date.now() + 30));
}
// The GM's screen: a player's cast, sent live, goes onto the map (once).
const VPFX_CASTS = new Set();
function vPfxLiveCasts() { if (!vCanEdit()) return; const cur = vPageNow(); if (!cur) return;
  (S.vttLive || new Map()).forEach(d => { const c = d && d.cast; if (!c || !c.k || VPFX_CASTS.has(c.k) || d.page !== cur.id || Date.now() - (c.t || 0) > 15000) return; VPFX_CASTS.add(c.k);
    const phases = {}; const m = c.spell ? spellFx(c.spell) : null; Object.entries(c.src || {}).forEach(([p, src]) => { if (!src) return; const known = m && m[p] && m[p].src === src ? m[p] : null, d2 = known ? known.d : vPfxDef(src); if (d2) phases[p] = { src, d: vPfxClean(d2) }; });
    if (Object.keys(phases).length) vPfxCastGo(cur, { name: c.name, phases, area: c.area, x: c.x, y: c.y, dir: c.dir, tok: c.tok }); }); }
// End a lingering effect: it stops, and its final effect plays there.
async function vPfxEnd(tid, k) { const cur = vPageNow(); if (!cur) return; const src = tid ? (S.vttTokens.get(tid) || {}).pfx : cur.p.pfx, e = (src || []).find(x => x.k === k); if (!e) return;
  await vPfxStop(tid, k, true);
  if (e.fin && e.fin.d) { const f = { k: "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), src: e.fin.src, n: e.fin.d.name || "Effect", d: e.fin.d, s: Math.floor(Math.random() * 1e9), t: Date.now(), dir: e.dir || 0, cast: e.cast };
    if (e.fin.sc && Math.abs(e.fin.sc - 1) > 0.001) f.sc = e.fin.sc;
    if (tid && S.vttTokens.get(tid)) { const t = S.vttTokens.get(tid), list = (t.pfx || []).concat([f]); S.vttTokens.set(tid, Object.assign({}, t, { pfx: list })); vPatch("vtttokens/" + tid, { pfx: list }); }
    else { f.x = e.x; f.y = e.y; const list = (cur.p.pfx || []).concat([f]); cur.p.pfx = list; vPatch("vttpages/" + cur.id, { pfx: list }); }
    vPfxSync(cur); setTimeout(() => vPfxStop(tid, f.k, true), vPfxLen(f.d) * 1000 + 800); }
  vPfxPanelRefresh(); if (VTT.sel && VTT.sel.kind === "tok") vRefresh(); }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=vpfxend]"); if (b) vPfxEnd(b.dataset.id || null, b.dataset.k); });

// What a token can cast or use (its panel): a character's spells with effects; a creature's actions with effects.
function vPfxCastables(t) { const out = [];
  const ch = t.owner && S.chars && S.chars.get(t.owner); if (ch && Array.isArray(ch.spells)) ch.spells.forEach(s => { const sp = findSpell(s.ref, s.name); if (sp && spellFx(sp.id) && !out.some(o => o.key === sp.id)) out.push({ key: sp.id, name: sp.name, sp }); });
  const e = t.ref && t.ref.startsWith("e:") && S.entries.get(t.ref.slice(2)); if (e && Array.isArray(e.fx) && S.effects) e.fx.forEach(f => { if (f.on === "action" && S.effects.has(f.id)) out.push({ key: "a:" + f.id + ":" + (f.act || ""), name: f.act || (S.effects.get(f.id).name || "Effect"), fx: f.id }); });
  if (typeof abCastables === "function") abCastables(t).forEach(x => { if (!out.some(o => o.key === x.key)) out.push(x); });
  return out; }
function vPfxTokCastHtml(id, t) { const list = vPfxCastables(t), mine = vCanEdit() || vPlayerTok(t), on = (t.pfx || []).filter(e => e.d && (e.d.loop || e.linger));
  if (!mine || (!list.length && !on.length)) return "";
  return `<div class="vpfxtok"><span class="vlab">Spells, abilities and effects</span>${list.length ? `<div class="vpfxcast">${list.map(x => `<button class="btn small ghost" data-act="vpfxcast" data-id="${esc(id)}" data-k="${esc(x.key)}"${x.from ? ` title="${esc(x.name)}, from ${esc(x.from)}"` : ""}>${x.ab ? "⚔" : "✨"} ${esc(x.name)}${x.from ? ` <small class="muted">${esc(x.from)}</small>` : ""}</button>`).join("")}</div>` : ""}
    ${on.length && vCanEdit() ? on.map(e => `<div class="vpfxon"><span>${esc(e.cast || e.n || "Effect")}${e.cast && e.n !== e.cast ? ` <small class="muted">${esc(e.n)}</small>` : ""}</span>${e.fin ? `<button class="btn small" data-act="vpfxend" data-id="${esc(id)}" data-k="${esc(e.k)}" title="Stop it, and play its final effect">End</button>` : `<button class="iconbtn" data-act="vpfxstop" data-id="${esc(id)}" data-k="${esc(e.k)}" title="Stop it">■</button>`}</div>`).join("") : ""}</div>`; }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=vpfxcast]"); if (!b) return; const t = S.vttTokens.get(b.dataset.id); if (!t) return;
  const x = vPfxCastables(t).find(c => c.key === b.dataset.k); if (!x) return;
  if (x.ab) abUse(x, b.dataset.id);
  else if (x.sp) vPfxCastStart(vPfxSpellCast(x.sp, b.dataset.id));
  else { const d = S.effects.get(x.fx); vPfxCastStart({ name: x.name, phases: { i: { src: "m:" + x.fx, d: vPfxClean(d) } }, aoe: null, from: b.dataset.id }); } });
// A character's spell list: ✨ casts it on the tabletop, from their token (opening the tabletop if it isn't).
function vPfxSheetBtn(cid, sp) { if (!sp || !spellFx(sp.id)) return ""; return `<button class="iconbtn spfxbtn" data-act="spfxcast" data-c="${esc(cid)}" data-sp="${esc(sp.id)}" title="Cast it on the tabletop" aria-label="Cast ${esc(sp.name)} on the tabletop">✨</button>`; }
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-act=spfxcast]"); if (!b) return; ev.preventDefault();
  const sp = allSpells().find(s => s.id === b.dataset.sp), tok = [...(S.vttTokens || new Map())].find(([, t]) => t.owner === b.dataset.c && t.page && S.vttPages && S.vttPages.get(t.page));
  if (!sp) return; if (!tok) { toast("Their token isn't on a map."); return; }
  const page = S.vttPages.get(tok[1].page), camp = page && page.camp; const c = vPfxSpellCast(sp, tok[0]);
  if (route().v !== "vttc") { VPFX.pendingCast = c; location.hash = "#vtt-" + camp; return; } vPfxCastStart(c); });
// Conditions on tokens, and players' casts, each sync.
function vPfxCondWant(cur, want, now) { (S.vttTokens || new Map()).forEach((t, id) => { if (t.page !== cur.id) return; vTokConds(t).forEach(x => { const c = vCond(x.c); if (!c || !c.fx || !c.fx.d || !(Number(x.n) > 0)) return;
  const key = "c:" + id + ":" + x.c; want.add(key); if (VPFX.inst.has(key) || VPFX.condDone.has(key)) return; const P = fxPlaceOf(c.fx.d);
  const fx = fxPlay(c.fx.d, { seed: (id + x.c).split("").reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7), scale: P.fit !== false ? vTokSz(t) : 1 }); fx.tok = id; fx.key = key; fx.cond = true; VPFX.inst.set(key, fx); }); }); }
VPFX.condDone = new Set();
