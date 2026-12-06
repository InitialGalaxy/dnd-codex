// ---------- Area-of-effect diagrams ----------
// Saved in markdown as {{aoe:<encoded JSON>}} on its own line:
// { w, h, cx, cy, cells: { "x,y": "#color" }, mv: [[x, y]], en: [[x, y]] }
// cx/cy is the creature (white dot), mv are black "moves to" tokens, en are red "enemy target" tokens.
const AOE_RE = /^\s*\{\{aoe:([^}\s]+)\}\}\s*$/;
const AOE_COLORS = ["#d9534f", "#f0883e", "#e3c04a", "#5cb85c", "#4aa3df", "#9b6fd6"];
const aoeDefault = () => ({ w: 9, h: 9, cx: 4, cy: 4, cs: 1, cells: {}, mv: [], en: [] });
// Tokens can cover more than one square: the creature uses cs (2 = 2×2), red tokens carry their own size as [x, y, size].
// Positions are the token's top-left square. "Moves to" tokens match the creature's size.
const AOE_SIZES = [1, 2, 3, 4, 5];
const aoeOn = (x0, y0, sz, x, y) => x >= x0 && y >= y0 && x < x0 + sz && y < y0 + sz;
function aoeDecode(s) { try { const d = JSON.parse(decodeURIComponent(s)); return Object.assign(aoeDefault(), d); } catch (e) { return aoeDefault(); } }
const aoeToken = d => "{{aoe:" + encodeURIComponent(JSON.stringify({ w: d.w, h: d.h, cx: d.cx, cy: d.cy, cs: d.cs || 1, cells: d.cells, mv: d.mv, en: d.en })) + "}}";
// Shapes with rounded outer corners and filleted inner corners. colAt(x, y) gives a cell's colour (or undefined).
function aoeGeom(w, h, colAt, C) {
  const r = C * .3, H = C / 2, fill = {}, line = [];
  const add = (c, dd) => { fill[c] = (fill[c] || "") + dd; };
  const n = v => Math.round(v * 100) / 100;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = colAt(x, y);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = x * C + (sx > 0 ? C : 0), py = y * C + (sy > 0 ? C : 0), ux = -sx, uy = -sy;
      const hc = colAt(x + sx, y), vc = colAt(x, y + sy), gc = colAt(x + sx, y + sy);
      const A = `${n(px + ux * r)} ${n(py)}`, B = `${n(px)} ${n(py + uy * r)}`, P = `${n(px)} ${n(py)}`;
      if (c) {
        if (hc !== c && vc !== c) { // outer corner: round it off
          add(c, `M${A}L${n(px + ux * H)} ${n(py)}L${n(px + ux * H)} ${n(py + uy * H)}L${n(px)} ${n(py + uy * H)}L${B}Q${P} ${A}Z`);
          line.push(`M${A}Q${P} ${B}`);
        } else add(c, `M${P}L${n(px + ux * H)} ${n(py)}L${n(px + ux * H)} ${n(py + uy * H)}L${n(px)} ${n(py + uy * H)}Z`);
      }
      if (hc && !c && hc === vc && hc === gc) { // inner corner of a neighbouring shape: fill the notch
        add(hc, `M${P}L${A}Q${P} ${B}Z`);
        line.push(`M${A}Q${P} ${B}`);
      }
    }
    if (!c) continue;
    // Straight outline along each side that meets something else, trimmed where a corner curves.
    for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (colAt(x + nx, y + ny) === c) continue;
      const tx = ny ? 1 : 0, ty = nx ? 1 : 0;
      const ox = x * C + (nx > 0 ? C : 0), oy = y * C + (ny > 0 ? C : 0);
      const trim = e => { const ax = x + e * tx, ay = y + e * ty; return colAt(ax, ay) !== c || (colAt(ax + nx, ay + ny) === c && !colAt(x + nx, y + ny)) ? r : 0; };
      const t0 = trim(-1), t1 = trim(1);
      line.push(`M${n(ox + tx * t0)} ${n(oy + ty * t0)}L${n(ox + tx * (C - t1))} ${n(oy + ty * (C - t1))}`);
    }
  }
  return { fill, line: line.join("") };
}

// One board with grid lines; same-coloured neighbours join into a single textured shape with one outline.
// Drawn as a little leather game mat (stitched edge, pressed grid) with carved wooden tokens on it: the area is
// dyed into the leather, hatched and outlined so it reads clearly as the area; the creature is light wood, enemies
// red-stained, and where it moves to dark wood.
const AOE_C = 24, AOE_F = 10; let AOE_N = 0;
function aoeSvg(d, opts) {
  opts = opts || {};
  const C = AOE_C, F = AOE_F, W = d.w * C, H = d.h * C, WW = W + 2 * F, HH = H + 2 * F, cells = d.cells || {}, parts = [], id = "aoe" + (++AOE_N);
  const sel = new Set(opts.sel || []);
  const grad = (k, a, b, c) => `<radialGradient id="${id}${k}" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  parts.push(`<defs><filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 .2 0 0 0 0 .1 0 0 0 0 .03 0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <radialGradient id="${id}v" cx="50%" cy="45%" r="70%"><stop offset=".55" stop-color="rgba(0,0,0,0)"/><stop offset="1" stop-color="rgba(40,20,5,.32)"/></radialGradient>
    <pattern id="${id}t" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.7" height="6" fill="rgba(255,244,222,.42)"/></pattern>
    <filter id="${id}sh" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#000" flood-opacity=".5"/></filter>
    ${grad("cr", "#f6dfb2", "#d2a66a", "#8f6535")}${grad("en", "#d8664f", "#93321f", "#521609")}${grad("mv", "#8a6a4c", "#4b3220", "#26170c")}</defs>`);
  // the mat: stitched leather border, then the pressed grid
  parts.push(`<rect width="${WW}" height="${HH}" rx="7" fill="#7a4f2a"/><rect width="${WW}" height="${HH}" rx="7" fill="#7a4f2a" filter="url(#${id}n)"/><rect x="4" y="4" width="${WW - 8}" height="${HH - 8}" rx="4" fill="none" stroke="#e6c48e" stroke-width="1" stroke-dasharray="3 2.2" opacity=".8"/>`);
  parts.push(`<g transform="translate(${F} ${F})"><rect width="${W}" height="${H}" fill="#b98a58"/><rect width="${W}" height="${H}" fill="#b98a58" filter="url(#${id}n)"/>`);
  for (let x = 1; x < d.w; x++) parts.push(`<line x1="${x * C}" y1="0" x2="${x * C}" y2="${H}" stroke="rgba(90,55,25,.45)"/><line x1="${x * C + 1}" y1="0" x2="${x * C + 1}" y2="${H}" stroke="rgba(255,225,180,.25)" stroke-width=".8"/>`);
  for (let y = 1; y < d.h; y++) parts.push(`<line x1="0" y1="${y * C}" x2="${W}" y2="${y * C}" stroke="rgba(90,55,25,.45)"/><line x1="0" y1="${y * C + 1}" x2="${W}" y2="${y * C + 1}" stroke="rgba(255,225,180,.25)" stroke-width=".8"/>`);
  parts.push(`<rect width="${W}" height="${H}" fill="url(#${id}v)"/>`);
  // the area: dyed, hatched, outlined
  const geo = aoeGeom(d.w, d.h, (x, y) => cells[x + "," + y], C);
  Object.entries(geo.fill).forEach(([c, dd]) => parts.push(`<path d="${dd}" fill="${esc(c)}" fill-opacity=".62"/>`));
  const all = Object.values(geo.fill).join("");
  if (all) parts.push(`<path d="${all}" fill="url(#${id}t)"/>`);
  if (geo.line) parts.push(`<path d="${geo.line}" stroke="rgba(60,28,8,.85)" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="${geo.line}" stroke="rgba(255,236,200,.55)" stroke-width=".8" stroke-linecap="round" fill="none" transform="translate(.6 .6)"/>`);
  if (sel.size) { const sg = aoeGeom(d.w, d.h, (x, y) => sel.has(x + "," + y) ? "s" : undefined, C); if (sg.line) parts.push(`<path d="${sg.line}" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" fill="none"/>`); }
  // the tokens
  const cs = d.cs || 1;
  const tok = (k, x, y, sz, f) => { const cx = (x + sz / 2) * C, cy = (y + sz / 2) * C, r = (f + (sz - 1) * .5) * C;
    return `<g filter="url(#${id}sh)"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}${k})" stroke="${k === "cr" ? "#6b4a24" : k === "en" ? "#3a0c04" : "#1a0f07"}"/><circle cx="${cx}" cy="${cy}" r="${r * .62}" fill="none" stroke="rgba(0,0,0,.25)"/><circle cx="${cx - .4}" cy="${cy - .4}" r="${r * .62}" fill="none" stroke="rgba(255,240,210,.25)" stroke-width=".6"/></g>`; };
  (d.en || []).forEach(([x, y, sz], i) => { parts.push(tok("en", x, y, sz || 1, .36)); if (opts.enSel === i) parts.push(`<rect x="${x * C + 1}" y="${y * C + 1}" width="${(sz || 1) * C - 2}" height="${(sz || 1) * C - 2}" rx="4" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>`); });
  (d.mv || []).forEach(([x, y]) => parts.push(tok("mv", x, y, cs, .34)));
  parts.push(tok("cr", d.cx, d.cy, cs, .38));
  if (opts.hover) parts.push(`<rect x="${opts.hover[0] * C + 1}" y="${opts.hover[1] * C + 1}" width="${C - 2}" height="${C - 2}" fill="none" stroke="rgba(255,250,235,.85)" stroke-width="2" rx="2"/>`);
  parts.push(`</g>`);
  const legend = [`<span><i class="lg cr"></i>creature</span>`, (d.mv || []).length ? `<span><i class="lg mv"></i>moves to</span>` : "", (d.en || []).length ? `<span><i class="lg en"></i>enemy target</span>` : ""].filter(Boolean).join("");
  return `<svg class="aoesvg" viewBox="0 0 ${WW} ${HH}" width="${WW}" height="${HH}" role="img" aria-label="Area of effect diagram, ${d.w} by ${d.h} squares">${parts.join("")}</svg>${opts.noLegend ? "" : `<figcaption class="aoelegend">${legend}</figcaption>`}`;
}
// The diagram as it's shown in a book: a neat coloured-pencil sketch on a scrap of graph paper, taped in.
// Each colour is lightly filled and shaded darker toward its outline; the creature is a shaded pencil ball,
// targets are red crosses, and where it lands is a dashed circle with an arrow from the creature.
const AOE_PEN = { "#d9534f": "#c8382c", "#f0883e": "#e0701c", "#e3c04a": "#d8a90f", "#5cb85c": "#3f9a3a", "#4aa3df": "#2f7fc4", "#9b6fd6": "#7a4cc0" };
function aoeSketch(d, title) {
  const C = 26, W = d.w * C, H = d.h * C, P = Math.max(26, (210 - W) / 2), PT = 30, legendOn = (d.en || []).length || (d.mv || []).length, PB = title ? (legendOn ? 70 : 46) : (legendOn ? 46 : 22),
    WW = W + 2 * P, HH = H + PT + PB, id = "aos" + (++AOE_N), cells = d.cells || {}, o = [];
  let s = 5 + d.w * 3 + d.h; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  o.push(`<defs><filter id="${id}t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.9 1.25" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
    <filter id="${id}p" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 .45 0 0 0 0 .4 0 0 0 0 .3 0 0 0 .07 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="${id}s" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#3a220a" flood-opacity=".32"/></filter>
    <radialGradient id="${id}c" cx="38%" cy="34%" r="70%"><stop offset="0" stop-color="#8d8a84"/><stop offset=".55" stop-color="#55524c"/><stop offset="1" stop-color="#2c2a26"/></radialGradient>
    <radialGradient id="${id}m" cx="38%" cy="34%" r="70%"><stop offset="0" stop-color="#3f3d38" stop-opacity=".1"/><stop offset="1" stop-color="#3f3d38" stop-opacity=".35"/></radialGradient></defs>`);
  // the scrap: neatly torn along the top, cut straight on the other sides, with faint blue squares
  const e = []; for (let x = 0; x <= WW; x += 4) e.push([x, 3 + rnd() * 3]); e.push([WW, HH], [0, HH]);
  const edge = "M" + e.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + "Z";
  o.push(`<clipPath id="${id}k"><path d="${edge}"/></clipPath><g filter="url(#${id}s)"><path d="${edge}" fill="#f8f8f3"/></g><g clip-path="url(#${id}k)"><rect width="${WW}" height="${HH}" fill="#fff" filter="url(#${id}p)"/>`);
  const g = C / 2; let bl = "";
  for (let x = P % g; x < WW; x += g) bl += `M${x} 0V${HH}`; for (let y = PT % g; y < HH; y += g) bl += `M0 ${y}H${WW}`;
  o.push(`<path d="${bl}" stroke="#9dbbdb" stroke-opacity=".38" stroke-width=".6"/></g><g transform="translate(${P} ${PT})">`);
  // a ruled grid in graphite
  let gl = ""; for (let x = 1; x < d.w; x++) gl += `M${x * C} 0V${H}`; for (let y = 1; y < d.h; y++) gl += `M0 ${y * C}H${W}`;
  o.push(`<g filter="url(#${id}t)"><path d="${gl}" stroke="#57534d" stroke-opacity=".42" stroke-width=".8"/><rect width="${W}" height="${H}" fill="none" stroke="#4a4640" stroke-opacity=".7" stroke-width="1.2"/></g>`);
  // the area, one colour at a time
  [...new Set(Object.values(cells))].forEach((c, k) => {
    const pc = AOE_PEN[c] || c, geo = aoeGeom(d.w, d.h, (x, y) => cells[x + "," + y] === c ? c : undefined, C), dd = geo.fill[c]; if (!dd) return;
    const cid = id + "a" + k; let h = ""; for (let t = -H; t < W + H; t += 3.2) h += `M${t} 0L${t - H} ${H}`;
    o.push(`<clipPath id="${cid}"><path d="${dd}"/></clipPath><g filter="url(#${id}t)"><path d="${dd}" fill="${esc(pc)}" fill-opacity=".26"/>
      <g clip-path="url(#${cid})" fill="none" stroke="${esc(pc)}"><path d="${geo.line}" stroke-opacity=".38" stroke-width="10" stroke-linejoin="round"/><path d="${geo.line}" stroke-opacity=".3" stroke-width="5"/><path d="${h}" stroke-opacity=".4" stroke-width=".8"/></g>
      <path d="${geo.line}" stroke="${esc(pc)}" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>`);
  });
  // the marks
  const cs = d.cs || 1, cx = (d.cx + cs / 2) * C, cy = (d.cy + cs / 2) * C, r = (cs * .5 - .12) * C, t = [];
  (d.mv || []).forEach(([x, y]) => { const mx = (x + cs / 2) * C, my = (y + cs / 2) * C, dx = mx - cx, dy = my - cy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const sx = cx + ux * (r + 3), sy = cy + uy * (r + 3), ex = mx - ux * (r + 4), ey = my - uy * (r + 4), bend = Math.min(14, L * .12), qx = (sx + ex) / 2 - uy * bend, qy = (sy + ey) / 2 + ux * bend;
    const ax = ex - qx, ay = ey - qy, al = Math.hypot(ax, ay) || 1, vx = ax / al, vy = ay / al;
    t.push(`<circle cx="${mx}" cy="${my}" r="${r}" fill="url(#${id}m)" stroke="#3b3934" stroke-width="1.3" stroke-dasharray="3.5 2.5"/>`);
    if (L > r * 2.2) t.push(`<path d="M${sx} ${sy}Q${qx} ${qy} ${ex} ${ey}M${ex - vx * 7 - vy * 3.5} ${ey - vy * 7 + vx * 3.5}L${ex} ${ey}L${ex - vx * 7 + vy * 3.5} ${ey - vy * 7 - vx * 3.5}" stroke="#3b3934" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`); });
  (d.en || []).forEach(([x, y, sz]) => { sz = sz || 1; const ex = (x + sz / 2) * C, ey = (y + sz / 2) * C, q = sz * C * .26;
    t.push(`<circle cx="${ex}" cy="${ey}" r="${q * 1.55}" fill="#fff" fill-opacity=".55"/><path d="M${ex - q} ${ey - q}L${ex + q} ${ey + q}M${ex + q} ${ey - q}L${ex - q} ${ey + q}" stroke="#b3261e" stroke-width="2.6" stroke-linecap="round"/>`); });
  t.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}c)" stroke="#24221f" stroke-width="1.5"/>`);
  o.push(`<g filter="url(#${id}t)">${t.join("")}</g></g>`);
  // handwriting underneath: the attack's name, and a key when it's needed
  let ty = PT + H; if (title) { ty += 32; o.push(`<text x="${Math.min(P, 26)}" y="${ty}" font-family="'Reenie Beanie', cursive" font-size="27" fill="#2b3d70">${esc(title)}</text>`); }
  if (legendOn) { const ly = ty + (title ? 26 : 30); let lx = Math.min(P, 26), k = "";
    if ((d.en || []).length) { k += `<path d="M${lx} ${ly - 9}l8 8m0 -8l-8 8" stroke="#b3261e" stroke-width="2.2" stroke-linecap="round"/><text x="${lx + 14}" y="${ly}">target</text>`; lx += 80; }
    if ((d.mv || []).length) k += `<circle cx="${lx + 5}" cy="${ly - 5}" r="6" fill="none" stroke="#3b3934" stroke-width="1.2" stroke-dasharray="3 2"/><text x="${lx + 16}" y="${ly}">lands here</text>`;
    o.push(`<g font-family="'Reenie Beanie', cursive" font-size="21" fill="#3f3b35">${k}</g>`); }
  return `<svg class="aoesvg aoesketch" viewBox="0 0 ${WW} ${HH}" width="${WW}" height="${HH}" role="img" aria-label="Area of effect diagram, ${d.w} by ${d.h} squares">${o.join("")}</svg>`;
}
const aoeFigure = (s, title) => { const d = aoeDecode(s), tilt = ((d.w * 7 + d.h * 3 + (d.cx || 0)) % 5 - 2) * .45 || .6;
  return `<figure class="aoefig sketch" style="--tilt:${tilt.toFixed(2)}deg">${aoeSketch(d, title)}<i class="tape" aria-hidden="true"></i></figure>`; };
function aoeAtom(s) {
  return `<div class="mdblock aoeblock" contenteditable="false" data-md="${esc("{{aoe:" + s + "}}")}"><div class="aoebar"><span class="mdtag">Area of effect</span><button type="button" class="btn small" data-aoe="edit">Edit</button><button type="button" class="btn ghost small" data-aoe="rm">Remove</button></div>${aoeFigure(s)}</div>`;
}

// ----- The editor dialog (its own layer, so it works on top of the entry editor) -----
function aoeEdit(start, onSave) {
  let d = JSON.parse(JSON.stringify(start || aoeDefault()));
  let tool = "paint", color = AOE_COLORS[0], down = false, lastKey = "", sel = [], drag = null, hover = null, enSize = 1, enSel = -1;
  d.cs = d.cs || 1;
  const dlg = document.createElement("div"); dlg.className = "aoedlg"; dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", "Area of effect diagram");
  const prevFocus = document.activeElement;
  const TOOLS = [["paint", "🖌 Paint"], ["erase", "Erase"], ["move", "✥ Drag"], ["copy", "⧉ Copy"], ["flip", "⇋ Flip"], ["creature", `<i class="lg cr"></i>Creature`], ["mv", `<i class="lg mv"></i>Moves to`], ["en", `<i class="lg en"></i>Enemy target`]];
  const HINT = { paint: "Click or drag to paint squares.", erase: "Click or drag to clear squares and tokens.", move: "Drag a coloured shape or a token to move it. Click a shape, then a colour, to recolour it.", flip: "Click a shape to select it, then flip it left to right or top to bottom. With nothing selected, the flip buttons mirror the whole diagram.", copy: "Drag a coloured shape to copy it. Click a shape, then a colour, to recolour it.", creature: "Click to move the creature. Pick its size, from 1×1 up to 5×5.", mv: "Click to place or remove a black token where the creature moves to.", en: "Click to place a red token for an attack centred on an enemy. Click a token to select it and change its size; click it again to remove it." };
  const edgeBtns = side => `<div class="aoeedge e-${side}"><button type="button" class="btn ghost small" data-edge="${side}+" aria-label="Add a ${side === "top" || side === "bottom" ? "row" : "column"} on the ${side}">+</button><button type="button" class="btn ghost small" data-edge="${side}-" aria-label="Remove the ${side} ${side === "top" || side === "bottom" ? "row" : "column"}"${(side === "top" || side === "bottom" ? d.h : d.w) <= 3 ? " disabled" : ""}>−</button></div>`;
  const view = () => drag && drag.preview ? drag.preview : d;
  const board = () => { const b = dlg.querySelector(".aoeboard"); if (b) b.innerHTML = aoeSvg(view(), { noLegend: true, sel: drag && drag.preview ? drag.psel : sel, hover, enSel: tool === "en" ? enSel : -1 }); };
  const sizeBtns = (cur, lab) => `<span class="aoesizes" role="group" aria-label="${lab}"><span class="muted small">${lab}</span>${AOE_SIZES.map(n => `<button type="button" class="btn ghost small${cur === n ? " on" : ""}" data-size="${n}" aria-pressed="${cur === n}">${n}×${n}</button>`).join("")}</span>`;
  const fit = (v, sz, max) => Math.max(0, Math.min(max - sz, v));
  const draw = () => {
    dlg.innerHTML = `<div class="aoebox">
      <div class="aoehead"><h2>Area of effect <small class="muted">${d.w} × ${d.h}</small></h2><button type="button" class="iconbtn" data-x="cancel" aria-label="Close">✕</button></div>
      <div class="aoectl">
        <div class="aoetools" role="group" aria-label="Tool">${TOOLS.map(([k, l]) => `<button type="button" class="${tool === k ? "on" : ""}" data-tool="${k}" aria-pressed="${tool === k}">${l}</button>`).join("")}</div>
        <div class="aoecolors" role="group" aria-label="Colour">${AOE_COLORS.map(c => `<button type="button" class="sw${color === c ? " on" : ""}" data-color="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${color === c}"></button>`).join("")}<label class="swc" title="Pick any colour"><input type="color" value="${color}" data-x="pick" aria-label="Pick any colour"></label>
          ${sel.length ? `<span class="muted small">${sel.length} square${sel.length === 1 ? "" : "s"} selected: pick a colour to recolour them</span><button type="button" class="btn ghost small" data-x="delsel">Delete shape</button>` : ""}
          ${tool === "creature" ? sizeBtns(d.cs, "Creature size") : tool === "en" ? sizeBtns(enSel >= 0 && d.en[enSel] ? d.en[enSel][2] || 1 : enSize, enSel >= 0 ? "This token's size" : "New token size") : ""}
          ${sel.length || tool === "flip" ? `<span class="aoeflip"><button type="button" class="btn ghost small" data-flip="h" title="Flip left to right">⇋ Flip ${sel.length ? "shape" : "diagram"} left–right</button><button type="button" class="btn ghost small" data-flip="v" title="Flip top to bottom">⇅ Flip ${sel.length ? "shape" : "diagram"} top–bottom</button></span>` : ""}</div>
      </div>
      <div class="aoeframe">${edgeBtns("top")}${edgeBtns("left")}<div class="aoeboard" style="aspect-ratio:${d.w * AOE_C + 2 * AOE_F}/${d.h * AOE_C + 2 * AOE_F}"></div>${edgeBtns("right")}${edgeBtns("bottom")}</div>
      <p class="muted small aoehint">${HINT[tool]} Use + and − on each side to grow or shrink the grid from that edge.</p>
      <div class="acts"><button type="button" class="btn ghost" data-x="clear">Clear</button><span class="spacer"></span><button type="button" class="btn ghost" data-x="cancel">Cancel</button><button type="button" class="btn" data-x="save">Save diagram</button></div>
    </div>`;
    board();
  };
  const cellAt = ev => {
    const svg = dlg.querySelector(".aoeboard svg"); if (!svg) return null;
    const r = svg.getBoundingClientRect(), WW = d.w * AOE_C + 2 * AOE_F, HH = d.h * AOE_C + 2 * AOE_F, x = Math.floor(((ev.clientX - r.left) / r.width * WW - AOE_F) / AOE_C), y = Math.floor(((ev.clientY - r.top) / r.height * HH - AOE_F) / AOE_C);
    return x >= 0 && y >= 0 && x < d.w && y < d.h ? [x, y] : null;
  };
  const region = (x, y) => {
    const c = d.cells[x + "," + y]; if (!c) return [];
    const seen = new Set([x + "," + y]), q = [[x, y]];
    while (q.length) { const [a, b] = q.pop(); for (const [nx, ny] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) { const k = nx + "," + ny; if (!seen.has(k) && d.cells[k] === c) { seen.add(k); q.push([nx, ny]); } } }
    return [...seen];
  };
  const findTok = (list, x, y, sz) => { for (let i = list.length - 1; i >= 0; i--) if (aoeOn(list[i][0], list[i][1], sz || list[i][2] || 1, x, y)) return i; return -1; };
  const tokenAt = (x, y) => { if (aoeOn(d.cx, d.cy, d.cs, x, y)) return ["cr"]; let i = findTok(d.en, x, y); if (i >= 0) return ["en", i]; i = findTok(d.mv, x, y, d.cs); return i >= 0 ? ["mv", i] : null; };
  const inb = (x, y) => x >= 0 && y >= 0 && x < d.w && y < d.h;
  const shifted = (dx, dy, copy) => {
    const n = JSON.parse(JSON.stringify(d));
    if (drag.kind === "token") {
      if (drag.tok === "cr") { n.cx = fit(d.cx + dx, d.cs, d.w); n.cy = fit(d.cy + dy, d.cs, d.h); }
      else { const p = n[drag.tok][drag.i], sz = drag.tok === "mv" ? d.cs : p[2] || 1; p[0] = fit(p[0] + dx, sz, d.w); p[1] = fit(p[1] + dy, sz, d.h); }
      return { n, psel: [] };
    }
    const moved = drag.sel.map(k => { const [x, y] = k.split(",").map(Number); return { from: k, to: (x + dx) + "," + (y + dy), ok: inb(x + dx, y + dy), c: d.cells[k] }; });
    if (!copy) moved.forEach(m => delete n.cells[m.from]);
    moved.forEach(m => { if (m.ok) n.cells[m.to] = m.c; });
    return { n, psel: moved.filter(m => m.ok).map(m => m.to) };
  };
  const apply = (x, y, first) => {
    const key = x + "," + y; if (!first && key === lastKey) return; lastKey = key;
    if (tool === "paint") d.cells[key] = color;
    else if (tool === "erase") { delete d.cells[key]; d.mv = d.mv.filter(p => !aoeOn(p[0], p[1], d.cs, x, y)); d.en = d.en.filter(p => !aoeOn(p[0], p[1], p[2] || 1, x, y)); enSel = -1; }
    else if (tool === "creature") { const o = Math.floor((d.cs - 1) / 2); d.cx = fit(x - o, d.cs, d.w); d.cy = fit(y - o, d.cs, d.h); }
    else if (first && tool === "mv") { const i = findTok(d.mv, x, y, d.cs); if (i >= 0) d.mv.splice(i, 1); else { const o = Math.floor((d.cs - 1) / 2); d.mv.push([fit(x - o, d.cs, d.w), fit(y - o, d.cs, d.h)]); } }
    else if (first && tool === "en") {
      const i = findTok(d.en, x, y);
      if (i >= 0 && i === enSel) { d.en.splice(i, 1); enSel = -1; }
      else if (i >= 0) enSel = i;
      else { const o = Math.floor((enSize - 1) / 2); d.en.push([fit(x - o, enSize, d.w), fit(y - o, enSize, d.h)].concat(enSize > 1 ? [enSize] : [])); enSel = d.en.length - 1; }
      draw(); return;
    }
    board();
  };
  const grow = (side, add) => {
    const v = side === "top" || side === "bottom", size = v ? d.h : d.w; if (!add && size <= 3) return; if (add && size >= 25) return;
    const sx = side === "left" ? (add ? 1 : -1) : 0, sy = side === "top" ? (add ? 1 : -1) : 0;
    const nw = v ? d.w : d.w + (add ? 1 : -1), nh = v ? d.h + (add ? 1 : -1) : d.h, ok = (x, y) => x >= 0 && y >= 0 && x < nw && y < nh;
    const cells = {}; Object.entries(d.cells).forEach(([k, c]) => { const [x, y] = k.split(",").map(Number); if (ok(x + sx, y + sy)) cells[(x + sx) + "," + (y + sy)] = c; });
    d.cells = cells; const okT = (p, sz) => ok(p[0], p[1]) && ok(p[0] + sz - 1, p[1] + sz - 1);
    d.mv = d.mv.map(([x, y]) => [x + sx, y + sy]).filter(p => okT(p, d.cs)); d.en = d.en.map(p => [p[0] + sx, p[1] + sy, ...p.slice(2)]).filter(p => okT(p, p[2] || 1)); enSel = -1;
    d.cs = Math.min(d.cs, nw, nh); d.cx = fit(d.cx + sx, d.cs, nw); d.cy = fit(d.cy + sy, d.cs, nh); d.w = nw; d.h = nh; sel = []; draw();
  };
  // Mirror the selected shape inside its own footprint, or the whole diagram (tokens too) when nothing is selected.
  const flip = horiz => {
    const P = k => k.split(",").map(Number);
    if (sel.length) {
      const pts = sel.map(P), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const lo = horiz ? Math.min(...xs) : Math.min(...ys), hi = horiz ? Math.max(...xs) : Math.max(...ys);
      const cols = sel.map(k => d.cells[k]); sel.forEach(k => delete d.cells[k]);
      sel = pts.map(([x, y], i) => { const nk = horiz ? (lo + hi - x) + "," + y : x + "," + (lo + hi - y); d.cells[nk] = cols[i]; return nk; });
    } else {
      const m = ([x, y, ...rest], sz) => (horiz ? [d.w - x - sz, y] : [x, d.h - y - sz]).concat(rest);
      const cells = {}; Object.entries(d.cells).forEach(([k, c]) => { cells[m(P(k), 1).join(",")] = c; }); d.cells = cells;
      d.mv = d.mv.map(p => m(p, d.cs)); d.en = d.en.map(p => m(p, p[2] || 1)); [d.cx, d.cy] = m([d.cx, d.cy], d.cs);
    }
    draw();
  };
  const close = () => { dlg.remove(); document.removeEventListener("pointerup", up); if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) {} };
  const up = () => {
    if (drag) { if (drag.preview) { d = drag.preview; sel = drag.psel; } drag = null; draw(); }
    down = false; lastKey = "";
  };
  dlg.addEventListener("pointerdown", ev => {
    if (!ev.target.closest(".aoeboard")) return;
    const c = cellAt(ev); if (!c) return; ev.preventDefault(); down = true;
    const [x, y] = c;
    if (tool === "flip") { sel = region(x, y); down = false; draw(); return; }
    if (tool === "move" || tool === "copy") {
      const tk = tool === "move" && tokenAt(x, y);
      if (tk) { drag = { kind: "token", tok: tk[0], i: tk[1], from: [x, y] }; sel = []; return; }
      const r = region(x, y); sel = r; drag = r.length ? { kind: "region", from: [x, y], sel: r } : null; draw(); return;
    }
    apply(x, y, true);
  });
  dlg.addEventListener("pointermove", ev => {
    const c = ev.target.closest && ev.target.closest(".aoeboard") ? cellAt(ev) : null;
    if (drag && c) { const dx = c[0] - drag.from[0], dy = c[1] - drag.from[1]; if (dx || dy) { const r = shifted(dx, dy, tool === "copy"); drag.preview = r.n; drag.psel = r.psel; } else drag.preview = null; board(); return; }
    if (down && c && (tool === "paint" || tool === "erase")) { apply(c[0], c[1], false); return; }
    const hk = c ? c.join(",") : ""; if (hk !== (hover ? hover.join(",") : "")) { hover = c; board(); }
  });
  dlg.addEventListener("pointerleave", () => { hover = null; board(); });
  document.addEventListener("pointerup", up);
  dlg.addEventListener("click", ev => {
    const e = ev.target.closest("[data-edge]"); if (e) { const m = e.dataset.edge.match(/^(\w+)([+-])$/); grow(m[1], m[2] === "+"); return; }
    const z = ev.target.closest("[data-size]"); if (z) {
      const n = Number(z.dataset.size);
      if (tool === "creature") { if (n > d.w || n > d.h) return; d.cs = n; d.cx = fit(d.cx, n, d.w); d.cy = fit(d.cy, n, d.h); d.mv = d.mv.map(([x, y]) => [fit(x, n, d.w), fit(y, n, d.h)]); }
      else { enSize = n; const p = enSel >= 0 && d.en[enSel]; if (p) { d.en[enSel] = [fit(p[0], n, d.w), fit(p[1], n, d.h)].concat(n > 1 ? [n] : []); } }
      draw(); return;
    }
    const f = ev.target.closest("[data-flip]"); if (f) { flip(f.dataset.flip === "h"); return; }
    const t = ev.target.closest("[data-tool]"); if (t) { tool = t.dataset.tool; enSel = -1; if (tool !== "move" && tool !== "copy" && tool !== "flip") sel = []; draw(); return; }
    const c = ev.target.closest("[data-color]"); if (c) { color = c.dataset.color; if (sel.length) sel.forEach(k => { d.cells[k] = color; }); else if (tool !== "paint") tool = "paint"; draw(); return; }
    const b = ev.target.closest("[data-x]"); if (!b) { if (ev.target === dlg) close(); return; }
    const x = b.dataset.x;
    if (x === "cancel") close();
    else if (x === "save") { close(); onSave(d); }
    else if (x === "clear") { d.cells = {}; d.mv = []; d.en = []; sel = []; enSel = -1; draw(); }
    else if (x === "delsel") { sel.forEach(k => delete d.cells[k]); sel = []; draw(); }
  });
  dlg.addEventListener("input", ev => { if (ev.target.dataset.x === "pick") { color = ev.target.value; if (sel.length) { sel.forEach(k => { d.cells[k] = color; }); board(); } } });
  dlg.addEventListener("change", ev => { if (ev.target.dataset.x === "pick") { if (!sel.length) tool = "paint"; draw(); } });
  dlg.addEventListener("keydown", ev => { if (ev.key === "Escape") { ev.stopPropagation(); close(); } });
  draw(); document.body.appendChild(dlg);
  const first = dlg.querySelector('[data-tool="paint"]'); if (first) first.focus();
}
