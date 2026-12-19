// ===== Castle dossiers (Conquest): what the GM needs to run a castle, from the Tower of London field notes =====
// Shown under a Castle grounds building's plans (fortress.js): towers and their uses, the garrison and its nightly locking
// password, the treasury (and a true dragon from the bestiary), a menagerie of Beasts and a Behemoth, the regalia as magic
// items, prisoners and their graffiti, the castle's law, and hooks. Seeded, so the same castle always has the same dossier.
// ----- names -----
const CG_GATE = ["Warden's Tower", "Porter's Tower", "Sentinel Tower", "Toll Tower", "Ward Tower", "Drawbar Tower", "Stile Tower", "Keyward Tower"];
const CG_PEOPLE = ["Varrow", "Hale", "Marten", "Corwin", "Devrel", "Aldane", "Brisk", "Osmund", "Telric", "Hawberk", "Quillon", "Seward", "Ravelle", "Thorne", "Wymark", "Ingold"];
// Names of Conquest's own: none of the Tower of London's (no Salt, Flint, Bloody, Beauchamp, Byward and the rest).
const CG_THINGS = ["Chalk", "Tallow", "Cinder", "Glover's", "Cooper's", "Mason's", "Herald's", "Tanner's", "Granary", "Candle", "Anvil", "Kestrel", "Rook", "Thistle", "Ember", "Hollin", "Sallow", "Quarry", "Weir", "Signal", "Copper", "Ash", "Gull", "Lark", "Furnace", "Chain", "Sundial", "Banner"];
const CG_DARK = ["Hanging", "Weeping", "Hollow", "Grief", "Ashen", "Silent", "Widow's", "Oathbreaker's"];
const CG_RULERS = ["King Aldric", "Queen Ysolde", "King Berengar", "Queen Maelis", "King Oswin", "Queen Elspeth", "King Torvald", "Queen Aurelle"];
const CG_REALMS = ["the Marches of Kesh", "Valdemere", "the Isle of Ost", "Harrowfell", "the Southern Reach", "Corthane", "the Free City of Lisk", "Brennmark"];
const CG_FIRST = ["Edric", "Mara", "Tobin", "Ansel", "Wynne", "Garrick", "Hester", "Rowan", "Cedric", "Isolde", "Pell", "Agna", "Bram", "Lettice", "Osric", "Joan"];
const CG_LAST = ["Fletcher", "Moor", "Ashby", "Crane", "Holt", "Wyatt", "Pike", "Carrow", "Dunmore", "Teague", "Fenn", "Larke"];
const cgPick = (r, a) => a[Math.floor(r() * a.length)];
const cgPerson = r => cgPick(r, CG_FIRST) + " " + cgPick(r, CG_LAST);
function cgTowerNames(r, n) { const used = new Set(), out = [];
  let tries = 0; const all = CG_PEOPLE.length + CG_THINGS.length + CG_DARK.length;
  while (out.length < n) { const roll = r(), nm = roll < 0.4 ? cgPick(r, CG_PEOPLE) : roll < 0.88 ? cgPick(r, CG_THINGS) : cgPick(r, CG_DARK);
    // A great castle can have more towers than there are names: once they run out, the rest are "Lesser …", "Little …".
    if (used.has(nm)) { if (++tries < 200 && used.size < all) continue; const pre = ["Lesser", "Little", "Outer", "Old", "New"].find(q => !used.has(q + " " + nm)); if (!pre) continue; used.add(pre + " " + nm); out.push(pre + " " + nm + " Tower"); continue; }
    used.add(nm); out.push(nm + " Tower"); }
  return out; }

// ----- the bestiary: Beasts, Behemoths, True Dragons from the library -----
function cgFromTag(slug) { const out = []; if (typeof S === "undefined" || !S.entries) return out;
  S.entries.forEach((e, id) => { if (!e || e.type !== "creature" || /^(extras|behemoth|basic creature|true dragon presence)$/i.test(e.title || "")) return;
    if (typeof entryHasTagDeep === "function" ? entryHasTagDeep(e, slug) : (e.tags || []).includes(slug)) out.push({ id, title: e.title }); });
  return out.sort((a, b) => a.title.localeCompare(b.title)); }
function cgDraw(r, arr, n) { const a = arr.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; }

// ----- the dossier -----
const CG_SWORDS = [["Sword of State", "carried before the ruler; whoever bears it cannot be lied to in the ruler's presence"], ["Sword of Temporal Justice", "compels the truth of the law: a sworn witness touched by its flat cannot lie"], ["Sword of Spiritual Justice", "lays bare curses, possession and false faith"], ["Sword of Mercy", "point cut square; its blows subdue but never kill, and it can stay one execution a reign"]];
const CG_MACES = ["a ward against charm and fear for the bearer's company", "rings like a bell when the gates are threatened", "strikes as if blessed against the undead", "lets the ruler's bodyguard hear an order spoken anywhere in the castle"];
const CG_PRISONERS = [["a hostage king of a beaten realm", "lives in comfort with servants and hounds; may ride within a day's distance while a pledge-man stays as surety"], ["an accused sorcerer", "denies everything, says the books were burned; an astrological chart is carved into the cell wall"], ["a priest of a forbidden faith", "kept in solitary; carved prayers that later comfort another prisoner"], ["a foreign duke and poet", "held for years, writing; his verses are traded in the city"], ["a disgraced explorer", "has turned his rooms into a study and workshop, with his family"], ["a plotter caught with powder under the hall of government", "kept for questioning in the keep's basement"], ["two vanished children of the old royal line", "officially never held here at all"]];
const CG_HOOKS = ["The uprising: commoners gather at the gates, and a guard who won't fight opens them.", "The travelling court arrives: hundreds of followers, carts in the court yard, the poor at the gate for alms.", "Execution day: a procession out of the gates to the scaffold hill, and a rescue planned in the crowd.", "A menagerie beast is loose on the wall walk.", "Someone has learned tonight's answer to the locking ceremony.", "The moat is being flooded again. Everyone knows what that means.", "The scaffolding on one tower gives a way up the wall after dark.", "A prisoner has gone, down a rope smuggled in inside a barrel of wine.", "The treasury keeper charges a fee to see the regalia, and a visitor came back twice.", "A warder died in post, and the governor has kept the price of his place."];
function cgDossier(r, o, info) {
  const kind = info.kind, royal = kind === "royal" || kind === "harbour", est = info.age !== "young";
  const D = info.dossier = [];
  D.push(["The castle", [`${info.name}, held for ${info.ruler}. ${est ? "The keep was the royal home once; now the palace stands between it and the water, and the keep is the armoury, storehouse, treasury and state prison." : "The keep is still the lord's home: hall, chamber and chapel, with the kitchen outside it."}`, ...info.notes]]);
  D.push(["Towers", info.towers.map(t => `${t.name}: ${t.use}.`)]);
  const chief = cgPerson(r), n = kind === "frontier" ? genInt(r, 60, 120) : kind === "hill" ? genInt(r, 8, 16) : genInt(r, 24, 40);
  const pw = cgPick(r, ["the keys", "the lantern", "the bell", "the seal"]);
  D.push(["Garrison and ceremony", [`${kind === "frontier" ? "Soldiers" : "Warders"}: about ${n}, under ${kind === "frontier" ? "a captain" : "the chief warder"} ${chief}. ${kind === "frontier" || kind === "hill" ? "" : "Veterans only, with their families in the homes built into the outer wall. Posts were once bought: the money came back on retirement, but the governor kept it if the holder died in post. Their toast: \"May you never die a warder.\""}`,
    `Locking the gates each night: "Halt! Who comes there?" "${pw[0].toUpperCase() + pw.slice(1)}." "Whose ${pw.slice(4)}?" "${info.ruler}'s ${pw.slice(4)}." "Pass, ${info.ruler}'s ${pw.slice(4)}. All's well." Anyone who knows it can bluff a gate.`]]);
  if (kind !== "hill" && kind !== "frontier") {
    const keeper = cgPerson(r), lax = r() < 0.4, drag = o.dragon === "yes" || (o.dragon !== "no" && royal && est), dr = drag ? cgDraw(r, cgFromTag("true-dragon"), 1)[0] : null;
    const tr = [`The vault sits ${kind === "sea" ? "in the toll vault by the hall" : "under the garrison block, behind massive doors, with a sentry at the door"}. Keeper: ${keeper}${lax ? ", who lets visitors see (even touch) the treasure for a fee" : ""}.`];
    if (dr) tr.push(`Guardian: the true dragon ${dr.title}, bound to the crown, laired below the vault. The realm shows it in its arms.`);
    else if (drag) tr.push("Guardian: a true dragon bound to the crown (tag one True Dragon in the bestiary to name it).");
    tr.push(`Past theft: ${cgPerson(r)} talked their way in, grabbed the crown and ran; caught at the gate, then pardoned by ${info.ruler} and given lands.`);
    D.push(["Treasury", tr]);
  }
  if (royal && (o.regalia === "yes" || (o.regalia !== "no" && est))) {
    const swords = CG_SWORDS.map(([n2, p]) => `${n2}: ${p}.`); if (r() < 0.5) swords.splice(1, 0, `Sword of State of ${cgPick(r, CG_REALMS)}: carried for the kingdom this crown absorbed.`);
    D.push(["Regalia", [...swords, `The maces of the bodyguard: ${cgPick(r, CG_MACES)}.`, "They come out for coronations and great ceremonies: the moment they can be seen, stolen or used. Losing one is a crisis for the realm."]]);
  }
  if ((o.menagerie === "yes" || (o.menagerie !== "no" && royal && est))) {
    const beasts = cgDraw(r, cgFromTag("beast"), genInt(r, 1, 3)), beh = cgDraw(r, cgFromTag("behemoth"), 1), m = [];
    [...beasts, ...beh].forEach((b, i) => { const giver = `${cgPick(r, ["the king", "the queen", "the prince", "the merchant council"])} of ${cgPick(r, CG_REALMS)}`;
      m.push(`${b.title}${i >= beasts.length ? " (behemoth)" : ""}: a gift from ${giver}, named ${cgPick(r, CG_FIRST)} after ${r() < 0.5 ? "the old queen" : "a great lord"}; if it dies, they say its namesake follows. ${cgPick(r, ["The keepers feed it wrong.", "It once got out onto the wall walk.", "Visitors pay a penny to see it.", "An artist's drawing of its arrival hangs in the hall.", "It mauled a visitor who reached through the bars."])}`); });
    if (!m.length) m.push("No Beast or Behemoth creatures in the bestiary yet: tag some and roll again.");
    D.push(["Menagerie (in the barbican)", m]);
  }
  if (kind !== "frontier") D.push(["Prisoners", cgDraw(r, CG_PRISONERS, kind === "hill" ? 1 : genInt(r, 2, 3)).map(([who, how], i) => `${who}, in ${(info.towers[i + 1] || info.towers[0]).name}: ${how}.`).concat([`Graffiti to find: ${cgPick(r, ["a name and a date, and under it a map of the drains", "a carved prayer that works as a minor ward", "a star chart that is really a cipher", "a cluster of names round a window, marking a shared faith"])}.`, `The castle's first prisoner escaped down a rope smuggled in inside a wine barrel.`])]);
  if (royal || kind === "trench") D.push(["Law and the city", [`The liberties: the castle's own land outside the walls, beaten round every year by children with sticks. Crimes just over the line come to the castle's court.`, kind === "harbour" || kind === "royal" ? `The governor's toll: a share of the cargo of every ship entering the city, now a ceremonial barrel. A living for smugglers.` : `The governor takes a toll on every cart through the gates.`, `Executions are public on the scaffold hill outside the moat; the highest ranks die privately on the green by the chapel.`]]);
  D.push(["Hooks", cgDraw(r, CG_HOOKS, 3)]);
}
function cgDossierHtml(info) { return info.dossier.map(([h, items]) => `<h3>${esc(h)}</h3><ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`).join(""); }
function cgDossierMd(info) { return info.dossier.map(([h, items]) => `## ${h}\n\n${items.map(x => "- " + x).join("\n")}`).join("\n\n"); }

