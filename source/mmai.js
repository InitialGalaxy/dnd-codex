// ===== Monster Mashers: how NPCs think =====
// A small game-tree search (alpha-beta, iterative deepening). The NPC never sees your claw: it "counts cards" instead,
// knowing which of your ten mashers haven't been played yet, and assumes you'll play the best of them.
//   Novice: lays the masher that mashes the most (ties: most fangs), and now and then fumbles.
//   Experienced: looks one reply ahead (its move, then your best answer).
//   Veteran: searches as deep as it can in a moment, and judges positions with weights tuned by self-play.
// Pure functions: they take a lookup for masher fangs, so the tuner can run them outside the codex.
const MMAI_NB = (() => { const nb = []; for (let s = 0; s < 9; s++) { const a = []; if (s >= 3) a.push([s - 3, 0, 2]); if (s % 3 < 2) a.push([s + 1, 1, 3]); if (s < 6) a.push([s + 3, 2, 0]); if (s % 3 > 0) a.push([s - 1, 3, 1]); nb.push(a); } return nb; })();
// Weights for judging an unfinished Pit (tuned by self-play: see tools/mmtune.js). [tiles, exposed weak edges, strong edges facing empty, centre, corners]
let MMAI_W = [1, -0.391, 0.112, -0.105, 0.154];
// A position: own[9] (-1 empty, 0/1 seat), fang[9] (edges of the tile there), and each side's tiles still to play.
function mmaiLay(own, fang, sq, f, seat) { // returns the squares mashed (and applies it)
  own[sq] = seat; fang[sq] = f; const out = [];
  for (const [n, e, o] of MMAI_NB[sq]) if (own[n] !== -1 && own[n] !== seat && f[e] > fang[n][o]) { own[n] = seat; out.push(n); }
  return out; }
function mmaiUndo(own, fang, sq, mashed, seat) { own[sq] = -1; fang[sq] = null; for (const n of mashed) own[n] = 1 - seat; }
function mmaiEval(own, fang, seat, W) { // from seat's point of view
  let s = 0;
  for (let q = 0; q < 9; q++) { const o = own[q]; if (o === -1) continue; const sign = o === seat ? 1 : -1; s += W[0] * sign;
    if (q === 4) s += W[3] * sign; else if (q % 2 === 0) s += W[4] * sign;
    for (const [n, e] of MMAI_NB[q]) if (own[n] === -1) { const v = fang[q][e]; s += sign * (v <= 1 ? W[1] * (2 - v) : 0) + sign * (v >= 4 ? W[2] * (v - 3) : 0); } }
  return s; }
// Score of a finished Pit for `seat`, with the last bite for whoever went second.
const mmaiFinal = (own, seat, first) => { let a = 0; for (const o of own) a += o === seat ? 1 : -1; return a + (seat !== first ? 1 : -1); };
// Unique tiles by fangs (identical tiles are the same move).
function mmaiUniq(list) { const seen = new Set(), out = []; for (const t of list) { const k = t.f.join(","); if (!seen.has(k)) { seen.add(k); out.push(t); } } return out; }
// hands: [tiles seat 0 may play, tiles seat 1 may play], each [{ k: index or id, f }]. Returns { k, sq, score }.
function mmaiSearch(own, fang, hands, seat, first, opts) {
  const W = opts.weights || MMAI_W, deadline = Date.now() + (opts.ms || 300), maxDepth = opts.depth || 9;
  let nodes = 0, stop = false;
  const used = [new Array(hands[0].length).fill(false), new Array(hands[1].length).fill(false)];
  function nega(depth, side, alpha, beta, empties) {
    if (empties === 0) return mmaiFinal(own, side, first);
    if (depth === 0) return mmaiEval(own, fang, side, W);
    if ((++nodes & 1023) === 0 && Date.now() > deadline) { stop = true; return 0; }
    let best = -Infinity; const H = hands[side], U = used[side], seen = new Set(); let any = false;
    for (let i = 0; i < H.length; i++) { if (U[i]) continue; const key = H[i].f.join(","); if (seen.has(key)) continue; seen.add(key); any = true;
      U[i] = true;
      for (let sq = 0; sq < 9; sq++) { if (own[sq] !== -1) continue;
        const m = mmaiLay(own, fang, sq, H[i].f, side); const v = -nega(depth - 1, 1 - side, -beta, -alpha, empties - 1); mmaiUndo(own, fang, sq, m, side);
        if (stop) { U[i] = false; return 0; }
        if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) { U[i] = false; return best; } }
      U[i] = false; }
    if (!any) return mmaiEval(own, fang, side, W); // nothing left to lay (shouldn't happen)
    return best; }
  const empties = own.filter(o => o === -1).length; let pick = null;
  for (let d = 1; d <= Math.min(maxDepth, empties); d++) {
    let bestV = -Infinity, bestM = null, alpha = -Infinity; const H = hands[seat], seen = new Set(), moves = [];
    for (let i = 0; i < H.length; i++) { const key = H[i].f.join(","); if (seen.has(key)) continue; seen.add(key); for (let sq = 0; sq < 9; sq++) if (own[sq] === -1) moves.push([i, sq]); }
    if (pick) moves.sort((a, b) => (b[0] === pick.i && b[1] === pick.sq) - (a[0] === pick.i && a[1] === pick.sq)); // best-first from the last pass
    for (const [i, sq] of moves) { used[seat][i] = true; const m = mmaiLay(own, fang, sq, H[i].f, seat);
      const v = -nega(d - 1, 1 - seat, -Infinity, -alpha, empties - 1) + (opts.noise ? (Math.random() - .5) * opts.noise : 0);
      mmaiUndo(own, fang, sq, m, seat); used[seat][i] = false; if (stop) break;
      if (v > bestV) { bestV = v; bestM = { i, sq, k: H[i].k, score: v }; } if (v > alpha) alpha = v; }
    if (stop) break; pick = bestM; if (Math.abs(bestV) > 50) break; }
  return pick; }
// The plain greedy play (Novice): mashes most, then most fangs.
function mmaiGreedy(own, fang, hand, seat, avoidZero) {
  let best = null, bk = null;
  hand.forEach((t, i) => { for (let sq = 0; sq < 9; sq++) { if (own[sq] !== -1) continue; let mash = 0, zero = 0;
      for (const [n, e, o] of MMAI_NB[sq]) { if (own[n] === -1) { if (t.f[e] === 0) zero++; } else if (own[n] !== seat && t.f[e] > fang[n][o]) mash++; }
      const key = [mash, avoidZero ? -zero : 0, t.f.reduce((a, b) => a + b, 0), Math.random()];
      if (!bk || key.some((x, k) => x !== bk[k]) && key.findIndex((x, k) => x !== bk[k]) > -1 && key[key.findIndex((x, k) => x !== bk[k])] > bk[key.findIndex((x, k) => x !== bk[k])]) { bk = key; best = { i, sq, k: t.k }; } } });
  return best; }
