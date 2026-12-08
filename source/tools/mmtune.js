// Self-play for Monster Mashers NPCs: compares the skill levels and tunes the Veteran's weights.
const fs = require("fs"), vm = require("vm"), path = require("path");
const ctx = { console, Date, Math }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, "../mmai.js"), "utf8") + ";this.MMAI_W=MMAI_W;this.mmaiFinal=mmaiFinal;this.MMAI_NB=MMAI_NB;", ctx);
const { mmaiLay, mmaiSearch, mmaiGreedy, mmaiFinal } = ctx;
const BUD = { c: 4, u: 6, r: 8, e: 10, l: 12 };
const rnd = n => Math.floor(Math.random() * n);
function carve(rar) { const t = BUD[rar]; for (;;) { const f = [0, 0, 0, 0]; let left = t; while (left > 0) { const i = rnd(4); if (f[i] < 5) { f[i]++; left--; } } if (f.filter(x => x === 0).length <= 1) return f; } }
function deck(level) { // level: rarities allowed
  const plan = { novice: ["c","c","c","c","c","u","u","u","r","c"], experienced: ["c","c","c","u","u","u","r","r","e","c"], veteran: ["c","c","u","u","u","u","r","r","e","l"] }[level];
  return plan.map(r => ({ f: carve(r) })); }
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A player: (own, fang, claw, oppUnplayed, seat, first) -> index in claw, square
const P = {
  novice: (own, fang, claw, opp, seat) => { if (Math.random() < .2) { const e = []; own.forEach((o, i) => o === -1 && e.push(i)); return { i: rnd(claw.length), sq: e[rnd(e.length)] }; } return mmaiGreedy(own, fang, claw.map((t, i) => ({ k: i, f: t.f })), seat, false); },
  greedy: (own, fang, claw, opp, seat) => mmaiGreedy(own, fang, claw.map((t, i) => ({ k: i, f: t.f })), seat, true),
  experienced: (own, fang, claw, opp, seat, first) => { const H = []; H[seat] = claw.map((t, i) => ({ k: i, f: t.f })); H[1 - seat] = opp.map((t, i) => ({ k: i, f: t.f })); return mmaiSearch(own, fang, H, seat, first, { depth: 2, ms: 500, weights: [1, 0, 0, 0, 0] }); },
  vet: W => (own, fang, claw, opp, seat, first) => { const H = []; H[seat] = claw.map((t, i) => ({ k: i, f: t.f })); H[1 - seat] = opp.map((t, i) => ({ k: i, f: t.f })); return mmaiSearch(own, fang, H, seat, first, { depth: +process.env.VD || 4, ms: 400, weights: W }); }
};
function play(pa, pb, da, db) {
  const decks = [shuffle(da), shuffle(db)], claws = [decks[0].splice(0, 5), decks[1].splice(0, 5)], first = rnd(2);
  const own = new Array(9).fill(-1), fang = new Array(9).fill(null); let turn = first; const pl = [pa, pb];
  for (let k = 0; k < 9; k++) { const opp = claws[1 - turn].concat(decks[1 - turn]);
    const m = pl[turn](own, fang, claws[turn], opp, turn, first); const t = claws[turn][m.i]; mmaiLay(own, fang, m.sq, t.f, turn);
    claws[turn].splice(m.i, 1); if (decks[turn].length) claws[turn].push(decks[turn].shift()); turn = 1 - turn; }
  const s = mmaiFinal(own, 0, first); return s > 0 ? 0 : s < 0 ? 1 : 2; }
function match(a, b, n, la, lb) { const w = [0, 0, 0]; for (let i = 0; i < n; i++) { const swap = i % 2; const r = swap ? play(b, a, deck(lb), deck(la)) : play(a, b, deck(la), deck(lb)); w[swap ? (r === 2 ? 2 : 1 - r) : r]++; } return w; }
const mode = process.argv[2] || "compare";
if (mode === "compare") {
  const W = JSON.parse(process.argv[3] || "[1,-0.35,0.12,0.15,0.08]"), n = +process.argv[4] || 200;
  for (const [a, b, la, lb] of [["novice", "greedy", "novice", "novice"], ["experienced", "novice", "novice", "novice"], ["vet", "experienced", "novice", "novice"], ["vet", "novice", "novice", "novice"]]) {
    const t = Date.now(); const pa = a === "vet" ? P.vet(W) : P[a], pb = P[b]; console.log(`${a} vs ${b} (same decks): ${match(pa, pb, n, la, lb)}  ${((Date.now() - t) / n).toFixed(0)}ms/game`); }
} else if (mode === "tune") {
  let W = JSON.parse(process.argv[3] || "[1,-0.35,0.12,0.15,0.08]"); const rounds = +process.argv[4] || 30, n = +process.argv[5] || 120;
  for (let r = 0; r < rounds; r++) { const C = W.map((x, i) => i === 0 ? 1 : +(x + (Math.random() - .5) * .3).toFixed(3));
    const w = match(P.vet(C), P.vet(W), n, "veteran", "veteran"); const edge = (w[0] - w[1]) / n;
    if (edge > 0.04) { W = C; console.log(`round ${r}: new weights ${JSON.stringify(W)}  (${w})`); } else console.log(`round ${r}: kept (${w})`); }
  console.log("FINAL", JSON.stringify(W));
}
if (mode === "h2h") { const A = JSON.parse(process.argv[3]), B = JSON.parse(process.argv[4]), n = +process.argv[5] || 600; console.log("A vs B:", match(P.vet(A), P.vet(B), n, "veteran", "veteran")); }
if (mode === "ladder") { const n = +process.argv[3] || 100, W = ctx.MMAI_W;
  const vet = (own, fang, claw, opp, seat, first) => { const H = []; H[seat] = claw.map((t, i) => ({ k: i, f: t.f })); H[1 - seat] = opp.map((t, i) => ({ k: i, f: t.f })); return mmaiSearch(own, fang, H, seat, first, { depth: 9, ms: +process.env.MS || 150 }); };
  console.log("experienced vs novice, own decks:", match(P.experienced, P.novice, n, "experienced", "novice"));
  console.log("veteran vs experienced, own decks:", match(vet, P.experienced, n, "veteran", "experienced"));
  console.log("veteran vs experienced, same decks:", match(vet, P.experienced, n, "experienced", "experienced"));
  console.log("veteran vs novice, own decks:", match(vet, P.novice, n, "veteran", "novice")); }
