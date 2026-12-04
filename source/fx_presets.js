// ===== Particle effects: the built-in presets (starting points: make one, then change anything) =====
// Units: squares (5 ft) and seconds. Shapes follow the 5e areas where they can (a 60 ft cone is 12 squares long and
// as wide as it is long, about 53°).
const fxR = (a, b) => ({ m: "r", a, b }), fxC = (k, s) => ({ m: "c", k, s: s == null ? 1 : s });
const FXG = {
  fire: [[0, "#fff7d6", 0], [0.06, "#ffe08a", 1], [0.3, "#ff8a1e", 0.95], [0.62, "#d9360b", 0.55], [1, "#3a0f04", 0]],
  smoke: [[0, "#6a6058", 0], [0.15, "#5a524c", 0.7], [0.6, "#45403c", 0.45], [1, "#2a2624", 0]],
  ember: [[0, "#fff1b0", 1], [0.4, "#ffae3a", 1], [0.85, "#ff4d0a", 0.8], [1, "#7a1500", 0]],
  frost: [[0, "#ffffff", 0], [0.08, "#e8fbff", 1], [0.4, "#9fe2ff", 0.8], [1, "#2a6aa8", 0]],
  poison: [[0, "#7fd14a", 0], [0.2, "#6bbf3a", 0.34], [0.7, "#3f7f22", 0.26], [1, "#24451a", 0]],
  heal: [[0, "#ffffff", 0], [0.1, "#e9ffe9", 1], [0.5, "#7dff9e", 0.8], [1, "#1fae5a", 0]],
  arcane: [[0, "#ffffff", 0], [0.1, "#f1dcff", 1], [0.5, "#b06bff", 0.8], [1, "#4b1e9e", 0]],
  necro: [[0, "#2a1038", 0], [0.2, "#5a2384", 0.6], [0.7, "#341848", 0.45], [1, "#0a0410", 0]],
  bolt: [[0, "#ffffff", 1], [0.3, "#d9f1ff", 1], [0.7, "#7cc7ff", 0.7], [1, "#3a6dff", 0]],
  fade: [[0, "#ffffff", 1], [0.8, "#ffffff", 1], [1, "#ffffff", 0]],
  fadein: [[0, "#ffffff", 0], [0.2, "#ffffff", 1], [0.75, "#ffffff", 1], [1, "#ffffff", 0]],
};
const FX_PRESETS = [
  { id: "campfire", name: "Campfire", group: "Fire", dur: 1, loop: true, em: [
    { name: "Smoke", main: { life: fxR(2.4, 3.4), speed: fxR(0.05, 0.2), size: fxR(0.35, 0.6), lift: fxR(0.8, 1.2), gravity: -0.15, rot: fxR(0, 360), spin: fxR(-30, 30), color: { c: "#ffffff" }, max: 80, delay: 0.3 },
      emit: { rate: 9 }, shape: { type: "circle", r: 0.2, dir: "random" }, col: { on: true, g: FXG.smoke }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 2.6]]) }, drag: { on: true, v: 0.5 },
      noise: { on: true, str: 0.35, freq: 0.8, speed: 0.6 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Flames", main: { life: fxR(0.45, 0.85), speed: fxR(0.05, 0.25), size: fxR(0.35, 0.6), lift: fxR(0.7, 1.3), gravity: -0.8, color: { c: "#ffffff" }, max: 160 },
      emit: { rate: 70 }, shape: { type: "circle", r: 0.28, dir: "random" }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.55], [0.3, 1], [1, 0.25]]) },
      noise: { on: true, str: 0.7, freq: 1.4, speed: 1.6 }, render: { sp: "flame", blend: "add" } },
    { name: "Embers", main: { life: fxR(1.1, 2), speed: fxR(0.1, 0.5), size: fxR(0.05, 0.09), lift: fxR(1.4, 2.4), gravity: -0.25, color: { c: "#ffffff" }, max: 40 },
      emit: { rate: 7 }, shape: { type: "circle", r: 0.25, dir: "random" }, col: { on: true, g: FXG.ember }, noise: { on: true, str: 1.4, freq: 1.5, speed: 1.2 }, render: { sp: "ember", blend: "add" } }] },
  { id: "torch", name: "Torch", group: "Fire", dur: 1, loop: true, em: [
    { name: "Flame", main: { life: fxR(0.3, 0.55), speed: fxR(0, 0.08), size: fxR(0.18, 0.3), lift: fxR(0.5, 0.9), gravity: -0.6, color: { c: "#ffffff" }, max: 60 },
      emit: { rate: 45 }, shape: { type: "circle", r: 0.06, dir: "random" }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.6], [0.3, 1], [1, 0.2]]) },
      noise: { on: true, str: 0.4, freq: 2, speed: 2 }, render: { sp: "flame", blend: "add" } },
    { name: "Glow", main: { life: 0.5, speed: 0, size: fxR(1.6, 1.9), color: { c: "#ff9a3c", a: 0.18 }, max: 4 }, emit: { rate: 6 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "glow", blend: "add" } }] },
  { id: "firebreath", name: "Fire breath (60 ft cone)", group: "Fire", dur: 1.4, loop: false, area: { shape: "cone", size: 60 }, em: [
    { name: "Heat", main: { life: fxR(0.9, 1.25), speed: fxR(12.5, 16), size: fxR(0.5, 0.8), lift: fxR(0.1, 0.4), gravity: -0.4, color: { c: "#ffffff", a: 0.8 }, max: 420 },
      emit: { rate: 240 }, shape: { type: "cone", a: 48, r: 0.15 }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.5], [0.4, 2], [1, 3.4]]) }, drag: { on: true, v: 0.35 },
      noise: { on: true, str: 2.2, freq: 0.7, speed: 2 }, render: { sp: "glow", blend: "add" } },
    { name: "Flames", main: { life: fxR(0.7, 1.1), speed: fxR(12.5, 16), size: fxR(0.4, 0.7), lift: fxR(0.3, 0.8), gravity: -1, color: { c: "#ffffff", a: 0.9 }, max: 200 },
      emit: { rate: 110 }, shape: { type: "cone", a: 50, r: 0.15 }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.5], [0.4, 1.4], [1, 2]]) }, drag: { on: true, v: 0.35 },
      noise: { on: true, str: 2.6, freq: 0.7, speed: 2 }, render: { sp: "flame", blend: "add" } },
    { name: "Smoke", main: { life: fxR(1.6, 2.4), speed: fxR(7, 10.5), size: fxR(0.6, 1), lift: fxR(0.4, 0.9), gravity: -0.2, rot: fxR(0, 360), spin: fxR(-40, 40), color: { c: "#ffffff" }, max: 120, delay: 0.25 },
      emit: { rate: 50 }, shape: { type: "cone", a: 50, r: 0.2 }, col: { on: true, g: [[0, "#6a6058", 0], [0.35, "#5a524c", 0], [0.55, "#4a443f", 0.55], [1, "#2a2624", 0]] }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 2.8]]) }, drag: { on: true, v: 1.1 }, noise: { on: true, str: 0.8, freq: 0.6, speed: 0.8 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Embers", main: { life: fxR(0.8, 1.5), speed: fxR(11, 17), size: fxR(0.05, 0.09), lift: fxR(0.5, 2), gravity: 2, bounce: 0.3, color: { c: "#ffffff" }, max: 120 },
      emit: { rate: 70 }, shape: { type: "cone", a: 56, r: 0.1 }, col: { on: true, g: FXG.ember }, drag: { on: true, v: 0.8 }, render: { sp: "ember", blend: "add", stretch: 0.05 } }] },
  { id: "fireball", name: "Fireball (20 ft burst)", group: "Fire", dur: 0.6, loop: false, vary: { size: 0.08, turn: 180, flip: true }, area: { shape: "sphere", size: 20 }, em: [
    { name: "Flash", main: { life: 0.28, speed: 0, size: 7, color: { c: "#ffe7b0" }, max: 2 }, emit: { bursts: [{ t: 0, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.9], [1, "#ff7a1a", 0]] }, render: { sp: "glow", blend: "add" } },
    { name: "Smoke", main: { life: fxR(1.6, 2.6), speed: fxR(2.5, 5.5), size: fxR(1, 1.7), lift: fxR(0.4, 1.2), gravity: -0.25, rot: fxR(0, 360), spin: fxR(-30, 30), color: { c: "#ffffff" }, max: 70, delay: 0.12 },
      emit: { bursts: [{ t: 0, n: 55 }] }, shape: { type: "circle", r: 0.6 }, col: { on: true, g: FXG.smoke }, sizeL: { on: true, v: fxC([[0, 0.7], [1, 2]]) }, drag: { on: true, v: 2.2 }, noise: { on: true, str: 0.5, freq: 0.5, speed: 0.6 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Fire", main: { life: fxR(0.55, 1.05), speed: fxR(0.5, 9.5), size: fxR(0.9, 1.6), lift: fxR(0.2, 1), gravity: -1, color: { c: "#ffffff" }, max: 220 },
      emit: { bursts: [{ t: 0, n: 170 }] }, shape: { type: "circle", r: 0.4 }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.5], [0.3, 1.2], [1, 1.6]]) }, drag: { on: true, v: 2.3 },
      noise: { on: true, str: 1.5, freq: 0.6, speed: 2 }, render: { sp: "flame", blend: "add" } },
    { name: "Embers", main: { life: fxR(0.9, 1.6), speed: fxR(4, 8), size: fxR(0.05, 0.1), lift: fxR(1, 3.5), gravity: 4, bounce: 0.35, color: { c: "#ffffff" }, max: 90 },
      emit: { bursts: [{ t: 0, n: 70 }] }, shape: { type: "point" }, col: { on: true, g: FXG.ember }, drag: { on: true, v: 1 }, render: { sp: "ember", blend: "add", stretch: 0.04 } }] },
  { id: "sparks", name: "Sparks", group: "Fire", dur: 1.3, loop: true, vary: { size: 0.2, turn: 180, flip: true }, em: [
    { name: "Sparks", main: { life: fxR(0.5, 1.1), speed: fxR(1.5, 4), size: fxR(0.05, 0.08), lift: fxR(1, 3), gravity: 7, bounce: 0.4, color: { c: "#ffffff" }, max: 120 },
      emit: { bursts: [{ t: 0, n: fxR(18, 34) }, { t: 0.55, n: fxR(6, 12) }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 1], [0.3, "#ffe28a", 1], [1, "#ff5a0a", 0]] }, render: { sp: "spark", blend: "add", stretch: 0.06 } }] },
  { id: "frostbreath", name: "Frost breath (60 ft cone)", group: "Cold", dur: 1.4, loop: false, area: { shape: "cone", size: 60 }, em: [
    { name: "Mist", main: { life: fxR(1.4, 2.2), speed: fxR(8.5, 12), size: fxR(0.6, 1), lift: fxR(0.1, 0.4), rot: fxR(0, 360), spin: fxR(-30, 30), color: { c: "#cdefff", a: 0.6 }, max: 140 },
      emit: { rate: 70 }, shape: { type: "cone", a: 50, r: 0.2 }, col: { on: true, g: FXG.fadein }, sizeL: { on: true, v: fxC([[0, 0.5], [1, 2.6]]) }, drag: { on: true, v: 1.2 }, noise: { on: true, str: 0.6, freq: 0.6, speed: 0.8 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Frost", main: { life: fxR(0.8, 1.2), speed: fxR(12.5, 16), size: fxR(0.3, 0.5), lift: fxR(0, 0.3), color: { c: "#ffffff" }, max: 360 },
      emit: { rate: 220 }, shape: { type: "cone", a: 50, r: 0.15 }, col: { on: true, g: FXG.frost }, sizeL: { on: true, v: fxC([[0, 0.5], [1, 2]]) }, drag: { on: true, v: 0.4 }, noise: { on: true, str: 1.4, freq: 0.7, speed: 1.6 }, render: { sp: "glow", blend: "add" } },
    { name: "Ice crystals", main: { life: fxR(0.9, 1.6), speed: fxR(10, 16), size: fxR(0.1, 0.18), lift: fxR(0.3, 1), gravity: 1.5, rot: fxR(0, 360), spin: fxR(-200, 200), color: { c: "#ffffff" }, max: 120, land: "stop" },
      emit: { rate: 70 }, shape: { type: "cone", a: 54, r: 0.1 }, drag: { on: true, v: 0.9 }, col: { on: true, g: FXG.fade }, render: { sp: "flake", blend: "add" } }] },
  { id: "poison", name: "Poison cloud (20 ft radius)", group: "Clouds", dur: 1, loop: true, area: { shape: "sphere", size: 20 }, em: [
    { name: "Cloud", main: { life: fxR(3, 5), speed: fxR(0.1, 0.35), size: fxR(1.4, 2.4), lift: fxR(0.05, 0.2), rot: fxR(0, 360), spin: fxR(-15, 15), color: { c: "#ffffff" }, max: 120 },
      emit: { rate: 26 }, shape: { type: "circle", r: 3.4 }, col: { on: true, g: FXG.poison }, sizeL: { on: true, v: fxC([[0, 0.7], [1, 1.3]]) }, noise: { on: true, str: 0.3, freq: 0.4, speed: 0.4 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Bubbles", main: { life: fxR(1, 2), speed: 0, size: fxR(0.06, 0.12), lift: fxR(0.2, 0.6), color: { c: "#b8ff7a" }, max: 60 },
      emit: { rate: 18 }, shape: { type: "circle", r: 3.4 }, col: { on: true, g: FXG.fadein }, render: { sp: "ember", blend: "add" } }] },
  { id: "heal", name: "Healing", group: "Radiant", dur: 1.6, loop: false, vary: { size: 0.1, turn: 180 }, em: [
    { name: "Ring", main: { life: 0.9, speed: 0, size: 0.6, color: { c: "#9dffb8" }, max: 2 }, emit: { bursts: [{ t: 0, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.9], [1, "#1fae5a", 0]] }, sizeL: { on: true, v: fxC([[0, 0.4], [1, 6]]) }, render: { sp: "ring", blend: "add" } },
    { name: "Motes", main: { life: fxR(0.9, 1.6), speed: fxR(0.1, 0.4), size: fxR(0.08, 0.16), lift: fxR(0.8, 1.8), gravity: -0.4, rot: fxR(0, 90), color: { c: "#ffffff" }, max: 120 },
      emit: { rate: fxC([[0, 1], [0.7, 1], [0.75, 0]], 60) }, shape: { type: "circle", r: 0.7 }, col: { on: true, g: FXG.heal }, noise: { on: true, str: 0.6, freq: 1.2, speed: 1 }, render: { sp: "star", blend: "add" } }] },
  { id: "arcane", name: "Arcane motes", group: "Magic", dur: 1, loop: true, em: [
    { name: "Motes", main: { life: fxR(1.4, 2.4), speed: fxR(0, 0.15), size: fxR(0.06, 0.13), lift: fxR(0.1, 0.6), gravity: -0.1, color: { c: "#ffffff" }, max: 90 },
      emit: { rate: 32 }, shape: { type: "ring", r: 1, thick: 0.3 }, col: { on: true, g: FXG.arcane }, vel: { on: true, orb: 70 }, noise: { on: true, str: 0.3, freq: 1, speed: 1 }, render: { sp: "star", blend: "add" } },
    { name: "Glow", main: { life: 1.2, speed: 0, size: 2.6, color: { c: "#8a4dff", a: 0.22 }, max: 4 }, emit: { rate: 3 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "glow", blend: "add" } }] },
  { id: "lightning", name: "Lightning bolt (100 ft line)", group: "Lightning", dur: 0.7, loop: false, area: { shape: "line", size: 100, w: 5 }, em: [
    { name: "Bolt", main: { life: fxR(0.08, 0.18), speed: 0, size: fxR(0.25, 0.55), color: { c: "#ffffff" }, max: 900 },
      emit: { bursts: [{ t: 0, n: 260, cycles: 6, every: 0.1 }] }, shape: { type: "line", len: 20, w: 0.15, jag: 0.9, jagf: 0.5 }, col: { on: true, g: FXG.bolt }, render: { sp: "glow", blend: "add" } },
    { name: "Crackle", main: { life: fxR(0.15, 0.4), speed: fxR(1, 4), size: fxR(0.04, 0.07), lift: fxR(0.2, 1), gravity: 4, color: { c: "#ffffff" }, max: 200 },
      emit: { bursts: [{ t: 0, n: 60, cycles: 4, every: 0.14 }] }, shape: { type: "line", len: 20, w: 0.3, jag: 0.9, jagf: 0.5, dir: "random" }, col: { on: true, g: FXG.bolt }, render: { sp: "spark", blend: "add", stretch: 0.05 } }] },
  { id: "necrotic", name: "Necrotic aura", group: "Magic", dur: 1, loop: true, em: [
    { name: "Shadow", main: { life: fxR(1.6, 2.6), speed: fxR(0.05, 0.2), size: fxR(0.6, 1.1), lift: fxR(0.3, 0.8), gravity: -0.2, rot: fxR(0, 360), spin: fxR(-20, 20), color: { c: "#ffffff" }, max: 80 },
      emit: { rate: 22 }, shape: { type: "ring", r: 0.9, thick: 0.4, dir: "random" }, col: { on: true, g: FXG.necro }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 1.8]]) }, noise: { on: true, str: 0.5, freq: 0.8, speed: 0.6 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Wisps", main: { life: fxR(1, 1.8), speed: 0, size: fxR(0.07, 0.12), lift: fxR(0.4, 1), color: { c: "#9aff6a" }, max: 40 },
      emit: { rate: 12 }, shape: { type: "ring", r: 0.9 }, col: { on: true, g: FXG.fadein }, vel: { on: true, orb: -50 }, render: { sp: "ember", blend: "add" } }] },
  { id: "blood", name: "Blood splatter", group: "Impact", dur: 3, loop: false, vary: { size: 0.25, turn: 30, flip: true }, em: [
    { name: "Drops", main: { life: fxR(2, 3), speed: fxR(1, 3.5), size: fxR(0.07, 0.18), lift: fxR(0.4, 1.6), gravity: 9, land: "stop", rot: fxR(0, 360), color: { c: "#8a0d0d" }, max: 60 },
      emit: { bursts: [{ t: 0, n: fxR(18, 30) }] }, shape: { type: "cone", a: 110 }, col: { on: true, g: FXG.fade }, render: { sp: "droplet", blend: "normal" } }] },
  { id: "rubble", name: "Dust and rubble", group: "Impact", dur: 3, loop: false, vary: { size: 0.2, turn: 180, flip: true }, em: [
    { name: "Dust", main: { life: fxR(1.5, 2.6), speed: fxR(0.8, 2.4), size: fxR(0.7, 1.3), lift: fxR(0.2, 0.7), gravity: -0.1, rot: fxR(0, 360), spin: fxR(-30, 30), color: { c: "#b79f84" }, max: 60 },
      emit: { bursts: [{ t: 0, n: 40 }] }, shape: { type: "circle", r: 0.5 }, col: { on: true, g: [[0, "#ffffff", 0], [0.1, "#ffffff", 0.55], [1, "#ffffff", 0]] }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 2.2]]) }, drag: { on: true, v: 1.6 }, render: { sp: "smoke", blend: "normal" } },
    { name: "Rubble", main: { life: fxR(2, 3), speed: fxR(1.5, 4), size: fxR(0.08, 0.2), lift: fxR(1, 3), gravity: 9, bounce: 0.3, land: "bounce", rot: fxR(0, 360), spin: fxR(-300, 300), color: { m: "r", c: "#6e6257", c2: "#9b8c7c" }, max: 60 },
      emit: { bursts: [{ t: 0, n: 30 }] }, shape: { type: "point" }, col: { on: true, g: FXG.fade }, drag: { on: true, v: 0.6 }, render: { sp: "square", blend: "normal" } }] },
  { id: "rain", name: "Rain", group: "Weather", dur: 1, loop: true, em: [
    { name: "Rain", main: { life: 2, speed: 0.4, size: fxR(0.05, 0.08), z0: fxR(5, 7), lift: -16, land: "die", color: { c: "#bcd4ff", a: 0.55 }, max: 700 },
      emit: { rate: 260 }, shape: { type: "box", w: 14, h: 10, dir: "fwd", rot: 20 }, render: { sp: "streak", blend: "normal", stretch: 0.02 }, subs: [{ when: "death", e: 1, n: 1, p: 0.5 }] },
    { name: "Splashes", main: { life: 0.25, speed: 0, size: 0.18, color: { c: "#cfe0ff", a: 0.6 }, max: 300 }, emit: {}, shape: { type: "point" }, col: { on: true, g: FXG.fade }, sizeL: { on: true, v: fxC([[0, 0.3], [1, 1]]) }, render: { sp: "ring", blend: "normal" } }] },
  { id: "snow", name: "Snow", group: "Weather", dur: 1, loop: true, em: [
    { name: "Snow", main: { life: 7, speed: 0.3, size: fxR(0.07, 0.15), z0: fxR(4, 6), lift: fxR(-0.9, -0.6), land: "stop", rot: fxR(0, 360), spin: fxR(-60, 60), color: { c: "#ffffff", a: 0.9 }, max: 500 },
      emit: { rate: 70 }, shape: { type: "box", w: 14, h: 10, dir: "fwd", rot: 70 }, col: { on: true, g: [[0, "#ffffff", 0], [0.08, "#ffffff", 1], [0.85, "#ffffff", 1], [1, "#ffffff", 0]] }, noise: { on: true, str: 0.5, freq: 0.6, speed: 0.6 }, render: { sp: "flake", blend: "normal" } }] },
  { id: "burning", name: "Burning ground (20 ft radius)", group: "Fire", dur: 1, loop: true, area: { shape: "sphere", size: 20 }, place: { at: "corner" }, em: [
    { name: "Scorch", main: { life: 2.4, speed: 0, size: 8.4, color: { c: "#b3261e", a: 0.2 }, max: 4 }, emit: { rate: 1.4 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "soft", blend: "normal", fadeIn: 0.4 } },
    { name: "Embers", main: { life: fxR(1, 2), speed: 0, size: fxR(0.05, 0.09), lift: fxR(0.2, 0.7), gravity: -0.2, color: { c: "#ffffff" }, max: 60 },
      emit: { rate: 16 }, shape: { type: "circle", r: 3.8 }, col: { on: true, g: FXG.ember }, noise: { on: true, str: 0.4, freq: 1, speed: 1 }, render: { sp: "ember", blend: "add" } },
    { name: "Flames", main: { life: fxR(0.4, 0.8), speed: fxR(0, 0.15), size: fxR(0.3, 0.55), lift: fxR(0.5, 1.1), gravity: -0.6, color: { c: "#ffffff" }, max: 220 },
      emit: { rate: 140 }, shape: { type: "ring", r: 4, thick: 0.08 }, col: { on: true, g: FXG.fire }, sizeL: { on: true, v: fxC([[0, 0.6], [0.3, 1], [1, 0.25]]) }, noise: { on: true, str: 0.6, freq: 1.4, speed: 1.6 }, render: { sp: "flame", blend: "add" } }] },
  { id: "acidsplash", name: "Acid splash", group: "Acid", dur: 1.4, loop: false, vary: { size: 0.2, turn: 180, flip: true }, place: { at: "centre", token: true, fit: true }, em: [
    { name: "Splash", main: { life: 0.5, speed: 0, size: 0.5, color: { c: "#9cff57" }, max: 2 }, emit: { bursts: [{ t: 0, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.8], [1, "#3f9e1a", 0]] }, sizeL: { on: true, v: fxC([[0, 0.4], [1, 2.4]]) }, render: { sp: "ring", blend: "add" } },
    { name: "Drops", main: { life: fxR(0.6, 1.2), speed: fxR(0.6, 1.8), size: fxR(0.06, 0.13), lift: fxR(0.6, 1.6), gravity: 7, land: "stop", color: { m: "r", c: "#7bd13a", c2: "#c4ff6e" }, max: 40 },
      emit: { bursts: [{ t: 0, n: fxR(16, 26) }] }, shape: { type: "circle", r: 0.15 }, col: { on: true, g: FXG.fade }, render: { sp: "droplet", blend: "normal" } },
    { name: "Fumes", main: { life: fxR(0.8, 1.3), speed: fxR(0.05, 0.25), size: fxR(0.3, 0.5), lift: fxR(0.4, 0.8), rot: fxR(0, 360), color: { c: "#a6f05a" }, max: 16 },
      emit: { bursts: [{ t: 0.05, n: 10 }] }, shape: { type: "circle", r: 0.25 }, col: { on: true, g: [[0, "#ffffff", 0], [0.2, "#ffffff", 0.4], [1, "#ffffff", 0]] }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 1.8]]) }, render: { sp: "smoke", blend: "normal" } }] },
  { id: "static", name: "Static crackle", group: "Lightning", dur: 1, loop: true, place: { at: "centre", token: true, fit: true }, em: [
    { name: "Glow", main: { life: 0.6, speed: 0, size: 1.4, color: { c: "#6fb7ff", a: 0.18 }, max: 3 }, emit: { rate: 4 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "glow", blend: "add" } },
    { name: "Arcs", main: { life: fxR(0.08, 0.16), speed: 0, size: fxR(0.1, 0.2), color: { c: "#ffffff" }, max: 240 },
      emit: { bursts: [{ t: 0, n: fxR(30, 45) }, { t: 0.3, n: fxR(20, 35) }, { t: 0.62, n: fxR(25, 40) }, { t: 0.85, n: fxR(15, 30) }] }, shape: { type: "line", len: 1, w: 0.04, jag: 0.22, jagf: 2.8, mid: true, rr: true, dir: "random" }, col: { on: true, g: FXG.bolt }, render: { sp: "glow", blend: "add" } },
    { name: "Sparks", main: { life: fxR(0.15, 0.35), speed: fxR(0.8, 2), size: fxR(0.03, 0.05), lift: fxR(0.3, 1), gravity: 5, color: { c: "#ffffff" }, max: 40 },
      emit: { rate: 22 }, shape: { type: "ring", r: 0.42, thick: 0.2 }, col: { on: true, g: FXG.bolt }, render: { sp: "spark", blend: "add", stretch: 0.05 } }] },
  { id: "thunder", name: "Thunder strike", group: "Lightning", dur: 0.8, loop: false, place: { at: "centre", token: true, fit: true }, vary: { turn: 25, flip: true }, em: [
    { name: "Flash", main: { life: 0.25, speed: 0, size: 3.2, color: { c: "#dff1ff" }, max: 2 }, emit: { bursts: [{ t: 0.02, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.9], [1, "#3a6dff", 0]] }, render: { sp: "glow", blend: "add" } },
    { name: "Bolt", main: { life: fxR(0.07, 0.16), speed: 0, size: fxR(0.18, 0.32), color: { c: "#ffffff" }, max: 400 },
      emit: { bursts: [{ t: 0, n: 110, cycles: 3, every: 0.07 }] }, shape: { type: "line", len: 5, w: 0.08, jag: 0.45, jagf: 1.1, rot: -90 }, col: { on: true, g: FXG.bolt }, render: { sp: "glow", blend: "add" } },
    { name: "Shockwave", main: { life: 0.45, speed: 0, size: 0.6, color: { c: "#bfe3ff" }, max: 2 }, emit: { bursts: [{ t: 0.05, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.9], [1, "#3a6dff", 0]] }, sizeL: { on: true, v: fxC([[0, 0.4], [1, 5]]) }, render: { sp: "ring", blend: "add" } },
    { name: "Sparks", main: { life: fxR(0.3, 0.7), speed: fxR(2, 5), size: fxR(0.04, 0.07), lift: fxR(0.5, 2), gravity: 7, bounce: 0.3, color: { c: "#ffffff" }, max: 80 },
      emit: { bursts: [{ t: 0.05, n: 40 }] }, shape: { type: "point" }, col: { on: true, g: FXG.bolt }, render: { sp: "spark", blend: "add", stretch: 0.05 } }] },
];
// Built-in effects for some SRD spells (a spell's own settings, once chosen, replace these).
const FX_SPELL_DEFAULTS = { "srd-fireball": { i: "fireball", l: "burning" }, "srd-acid-splash": { i: "acidsplash" }, "srd-burning-hands": { i: "firebreath" }, "srd-lightning-bolt": { i: "lightning" },
  "srd-cone-of-cold": { i: "frostbreath" }, "srd-cloudkill": { l: "poison" }, "srd-stinking-cloud": { l: "poison" }, "srd-cure-wounds": { i: "heal" }, "srd-healing-word": { i: "heal" }, "srd-mass-cure-wounds": { i: "heal" },
  "srd-shocking-grasp": { i: "thunder" }, "srd-call-lightning": { i: "thunder" }, "srd-ice-storm": { i: "snow" } };

// ===== Spell effects made from templates (combat spells) =====
// Six simple templates (impact, burst, cone, line, lingering zone, aura), each in a palette (a damage type, healing,
// or a school of magic). They're made when first wanted, by id "auto-<template>-<palette>"; they aren't in the presets
// list (there'd be over a hundred), but any spell can use them, and they can be copied and changed like any preset.
const FX_PAL = {
  fire: { n: "Fire", g: FXG.fire, sp: "flame", m: FXG.ember, disc: "#b3261e", grav: -1, mote: "ember" },
  cold: { n: "Cold", g: FXG.frost, sp: "glow", m: [[0, "#ffffff", 1], [0.5, "#bfeaff", 1], [1, "#4a8acc", 0]], disc: "#5aa8e6", grav: 2, mote: "flake" },
  lightning: { n: "Lightning", g: FXG.bolt, sp: "glow", m: FXG.bolt, disc: "#3a6dff", grav: 5, mote: "spark", jag: true },
  thunder: { n: "Thunder", g: [[0, "#ffffff", 0.9], [0.4, "#cfd8ff", 0.6], [1, "#6b7bd6", 0]], sp: "soft", m: [[0, "#ffffff", 1], [1, "#8b9bff", 0]], disc: "#7c8ad6", grav: 3, mote: "spark" },
  acid: { n: "Acid", g: [[0, "#f6ffd0", 0], [0.1, "#c8ff6e", 1], [0.5, "#6fcf2a", 0.8], [1, "#2f6b10", 0]], sp: "glow", m: [[0, "#c4ff6e", 1], [1, "#3f9e1a", 0]], disc: "#5aa82a", grav: 6, mote: "droplet", mblend: "normal" },
  poison: { n: "Poison", g: FXG.poison, sp: "smoke", blend: "normal", m: [[0, "#d8ff8a", 0], [0.2, "#b8ff7a", 1], [1, "#4f8f2a", 0]], disc: "#4f8f2a", grav: -0.3, mote: "ember", smoke: true },
  necrotic: { n: "Necrotic", g: [[0, "#2a1038", 0], [0.15, "#7b2fb0", 0.75], [0.6, "#3b1457", 0.55], [1, "#0a0410", 0]], sp: "smoke", blend: "normal", m: [[0, "#d9a6ff", 1], [1, "#4b1e7a", 0]], disc: "#3b1457", grav: -0.4, mote: "ember", smoke: true },
  radiant: { n: "Radiant", g: [[0, "#ffffff", 0], [0.1, "#fff7d1", 1], [0.5, "#ffd76a", 0.8], [1, "#c48a12", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#ffcf4a", 0]], disc: "#ffd76a", grav: -0.6, mote: "star" },
  force: { n: "Force", g: FXG.arcane, sp: "glow", m: FXG.arcane, disc: "#7a4dff", grav: 0, mote: "star" },
  psychic: { n: "Psychic", g: [[0, "#ffffff", 0], [0.1, "#ffd1f3", 1], [0.5, "#ff6fd8", 0.8], [1, "#7a1e6b", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#ff6fd8", 0]], disc: "#c23aa8", grav: -0.2, mote: "star" },
  physical: { n: "Impact", g: [[0, "#ffffff", 0], [0.1, "#e8dccb", 0.7], [0.6, "#a8977f", 0.4], [1, "#5a4d3e", 0]], sp: "smoke", blend: "normal", m: FXG.fade, mcol: { m: "r", c: "#6e6257", c2: "#9b8c7c" }, disc: "#8a7a66", grav: 8, mote: "square", mblend: "normal", smoke: true },
  heal: { n: "Healing", g: FXG.heal, sp: "glow", m: FXG.heal, disc: "#3ccf75", grav: -0.4, mote: "star" },
  light: { n: "Light", g: [[0, "#ffffff", 0], [0.1, "#fffbe8", 1], [0.6, "#ffe9a8", 0.7], [1, "#ffcf5a", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#ffe9a8", 0]], disc: "#ffe9a8", grav: -0.3, mote: "star" },
  abj: { n: "Warding", g: [[0, "#ffffff", 0], [0.1, "#e0fbff", 1], [0.5, "#6fe3ff", 0.8], [1, "#1a7fa8", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#6fe3ff", 0]], disc: "#4fc8e8", grav: -0.2, mote: "star" },
  ench: { n: "Charm", g: [[0, "#ffffff", 0], [0.1, "#ffe0f4", 1], [0.5, "#ff9ad5", 0.8], [1, "#a8327a", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#ff9ad5", 0]], disc: "#e07ab8", grav: -0.3, mote: "star" },
  ill: { n: "Illusion", g: [[0, "#ffffff", 0], [0.1, "#efe6ff", 1], [0.5, "#b9a3ff", 0.7], [1, "#5b4aa8", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#b9a3ff", 0]], disc: "#9a86e0", grav: -0.2, mote: "star" },
  trans: { n: "Transmutation", g: [[0, "#ffffff", 0], [0.1, "#f4ffd9", 1], [0.5, "#c9e86a", 0.8], [1, "#6b8a1a", 0]], sp: "glow", m: [[0, "#ffffff", 1], [1, "#d8f07a", 0]], disc: "#a8c84a", grav: -0.3, mote: "star" },
  nature: { n: "Nature", g: [[0, "#ffffff", 0], [0.1, "#d9f5b0", 0.8], [0.6, "#5f9a3a", 0.6], [1, "#2e4a1a", 0]], sp: "smoke", blend: "normal", m: FXG.fade, mcol: { m: "r", c: "#3f7a2a", c2: "#8aa84a" }, disc: "#3f6a2a", grav: 2, mote: "square", mblend: "normal", smoke: true },
};
const FX_TPL = {
  impact: (p, n) => ({ name: `${p.n} hit`, dur: 0.8, loop: false, vary: { size: 0.15, turn: 180, flip: true }, place: { at: "centre", token: true, fit: true }, em: [
    { name: "Flash", main: { life: 0.25, speed: 0, size: 1.8, color: { c: "#ffffff" }, max: 2 }, emit: { bursts: [{ t: 0, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.8], [1, p.disc, 0]] }, render: { sp: "glow", blend: "add" } },
    { name: "Ring", main: { life: 0.45, speed: 0, size: 0.4, color: { c: "#ffffff" }, max: 2 }, emit: { bursts: [{ t: 0.02, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.8], [1, p.disc, 0]] }, sizeL: { on: true, v: fxC([[0, 0.4], [1, 3.2]]) }, render: { sp: "ring", blend: "add" } },
    { name: "Burst", main: { life: fxR(0.35, 0.7), speed: fxR(0.5, 2.5), size: fxR(0.2, 0.4), lift: fxR(0.2, 0.8), gravity: p.grav * 0.3, rot: fxR(0, 360), color: { c: "#ffffff" }, max: 40 }, emit: { bursts: [{ t: 0, n: 28 }] }, shape: { type: "circle", r: 0.2 }, col: { on: true, g: p.g }, sizeL: { on: true, v: fxC([[0, 0.6], [1, 1.6]]) }, drag: { on: true, v: 2.5 }, render: { sp: p.sp, blend: p.blend || "add" } },
    { name: "Bits", main: { life: fxR(0.4, 0.9), speed: fxR(1, 3.5), size: fxR(0.05, 0.09), lift: fxR(0.5, 1.5), gravity: p.grav, bounce: 0.3, rot: fxR(0, 360), color: p.mcol || { c: "#ffffff" }, max: 30 }, emit: { bursts: [{ t: 0, n: 18 }] }, shape: { type: "point" }, col: { on: true, g: p.m }, render: { sp: p.mote, blend: p.mblend || "add", stretch: p.mote === "spark" ? 0.05 : 0 } }] }),
  burst: (p, n) => ({ name: `${p.n} burst (20 ft radius)`, dur: 0.6, loop: false, area: { shape: "sphere", size: 20 }, vary: { size: 0.06, turn: 180, flip: true }, place: { at: "corner" }, em: [
    { name: "Flash", main: { life: 0.3, speed: 0, size: 7, color: { c: "#ffffff" }, max: 2 }, emit: { bursts: [{ t: 0, n: 1 }] }, shape: { type: "point" }, col: { on: true, g: [[0, "#ffffff", 0.7], [1, p.disc, 0]] }, render: { sp: "glow", blend: "add" } },
    { name: "Burst", main: { life: fxR(0.6, 1.1), speed: fxR(0.3, 9.5), size: fxR(0.9, 1.6), lift: fxR(0.2, 0.9), gravity: p.grav * 0.6, rot: fxR(0, 360), spin: fxR(-30, 30), color: { c: "#ffffff" }, max: 220 }, emit: { bursts: [{ t: 0, n: p.smoke ? 90 : 160 }] }, shape: { type: "circle", r: 0.4 }, col: { on: true, g: p.g }, sizeL: { on: true, v: fxC([[0, 0.5], [0.3, 1.2], [1, 1.7]]) }, drag: { on: true, v: 2.3 }, noise: { on: true, str: 1.2, freq: 0.6, speed: 1.5 }, render: { sp: p.sp, blend: p.blend || "add" } },
    { name: "Bits", main: { life: fxR(0.8, 1.5), speed: fxR(3, 8), size: fxR(0.05, 0.1), lift: fxR(0.8, 3), gravity: Math.max(2, p.grav), bounce: 0.3, rot: fxR(0, 360), color: p.mcol || { c: "#ffffff" }, max: 80 }, emit: { bursts: [{ t: 0, n: 55 }] }, shape: { type: "point" }, col: { on: true, g: p.m }, drag: { on: true, v: 1 }, render: { sp: p.mote, blend: p.mblend || "add", stretch: p.mote === "spark" || p.mote === "ember" ? 0.04 : 0 } }] }),
  cone: (p, n) => ({ name: `${p.n} cone (60 ft)`, dur: 1.2, loop: false, area: { shape: "cone", size: 60 }, place: { at: "corner" }, em: [
    { name: "Cone", main: { life: fxR(0.9, 1.25), speed: fxR(12.5, 16), size: fxR(0.45, 0.75), lift: fxR(0.1, 0.4), gravity: p.grav * 0.4, rot: fxR(0, 360), color: { c: "#ffffff", a: 0.85 }, max: 420 }, emit: { rate: p.smoke ? 140 : 220 }, shape: { type: "cone", a: 48, r: 0.15 }, col: { on: true, g: p.g }, sizeL: { on: true, v: fxC([[0, 0.5], [0.4, 2], [1, 3.2]]) }, drag: { on: true, v: 0.35 }, noise: { on: true, str: 2, freq: 0.7, speed: 2 }, render: { sp: p.sp, blend: p.blend || "add" } },
    { name: "Bits", main: { life: fxR(0.8, 1.4), speed: fxR(11, 17), size: fxR(0.05, 0.09), lift: fxR(0.4, 1.6), gravity: Math.max(1.5, p.grav), rot: fxR(0, 360), color: p.mcol || { c: "#ffffff" }, max: 120 }, emit: { rate: 60 }, shape: { type: "cone", a: 54, r: 0.1 }, col: { on: true, g: p.m }, drag: { on: true, v: 0.8 }, render: { sp: p.mote, blend: p.mblend || "add", stretch: p.mote === "spark" || p.mote === "ember" ? 0.04 : 0 } }] }),
  line: (p, n) => ({ name: `${p.n} line (100 ft)`, dur: 0.7, loop: false, area: { shape: "line", size: 100, w: 5 }, place: { at: "corner" }, em: [
    { name: "Beam", main: { life: fxR(0.1, 0.25), speed: 0, size: fxR(0.3, 0.6), color: { c: "#ffffff" }, max: 900 }, emit: { bursts: [{ t: 0, n: 240, cycles: 5, every: 0.1 }] }, shape: Object.assign({ type: "line", len: 20, w: p.jag ? 0.15 : 0.7 }, p.jag ? { jag: 0.9, jagf: 0.5 } : {}), col: { on: true, g: p.g }, render: { sp: p.blend === "normal" ? p.sp : "glow", blend: p.blend || "add" } },
    { name: "Bits", main: { life: fxR(0.2, 0.5), speed: fxR(1, 3.5), size: fxR(0.05, 0.08), lift: fxR(0.3, 1.2), gravity: Math.max(2, p.grav), rot: fxR(0, 360), color: p.mcol || { c: "#ffffff" }, max: 220 }, emit: { bursts: [{ t: 0, n: 50, cycles: 4, every: 0.13 }] }, shape: Object.assign({ type: "line", len: 20, w: 0.5, dir: "random" }, p.jag ? { jag: 0.9, jagf: 0.5 } : {}), col: { on: true, g: p.m }, render: { sp: p.mote, blend: p.mblend || "add", stretch: p.mote === "spark" ? 0.05 : 0 } }] }),
  zone: (p, n) => ({ name: `${p.n} zone (20 ft radius)`, dur: 1, loop: true, area: { shape: "sphere", size: 20 }, place: { at: "corner" }, em: [
    { name: "Ground", main: { life: 2.4, speed: 0, size: 8.4, color: { c: p.disc, a: 0.18 }, max: 4 }, emit: { rate: 1.4 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "soft", blend: "normal", fadeIn: 0.4 } },
    p.smoke ? { name: "Cloud", main: { life: fxR(3, 5), speed: fxR(0.1, 0.3), size: fxR(1.3, 2.2), lift: fxR(0.05, 0.2), rot: fxR(0, 360), spin: fxR(-15, 15), color: { c: "#ffffff" }, max: 110 }, emit: { rate: 22 }, shape: { type: "circle", r: 3.4 }, col: { on: true, g: p.g }, sizeL: { on: true, v: fxC([[0, 0.7], [1, 1.3]]) }, noise: { on: true, str: 0.3, freq: 0.4, speed: 0.4 }, render: { sp: "smoke", blend: "normal" } }
      : { name: "Edge", main: { life: fxR(0.5, 1), speed: fxR(0, 0.15), size: fxR(0.25, 0.45), lift: fxR(0.3, 0.8), gravity: p.grav * 0.5, rot: fxR(0, 360), color: { c: "#ffffff" }, max: 200 }, emit: { rate: 110 }, shape: { type: "ring", r: 4, thick: 0.08 }, col: { on: true, g: p.g }, sizeL: { on: true, v: fxC([[0, 0.6], [0.3, 1], [1, 0.3]]) }, noise: { on: true, str: 0.5, freq: 1.2, speed: 1.4 }, render: { sp: p.sp, blend: p.blend || "add" } },
    { name: "Motes", main: { life: fxR(1, 2), speed: 0, size: fxR(0.05, 0.09), lift: fxR(0.2, 0.6), gravity: -0.1, rot: fxR(0, 360), color: p.mcol || { c: "#ffffff" }, max: 60 }, emit: { rate: 14 }, shape: { type: "circle", r: 3.8 }, col: { on: true, g: p.m }, render: { sp: p.mote, blend: p.mblend || "add" } }] }),
  aura: (p, n) => ({ name: `${p.n} aura`, dur: 1, loop: true, place: { at: "centre", token: true, fit: true }, em: [
    { name: "Glow", main: { life: 1, speed: 0, size: 1.5, color: { c: p.disc, a: 0.16 }, max: 4 }, emit: { rate: 3 }, shape: { type: "point" }, col: { on: true, g: FXG.fadein }, render: { sp: "glow", blend: "add" } },
    { name: "Motes", main: { life: fxR(1, 1.8), speed: 0, size: fxR(0.05, 0.1), lift: fxR(0.2, 0.6), gravity: -0.2, rot: fxR(0, 90), color: p.mcol || { c: "#ffffff" }, max: 50 }, emit: { rate: 18 }, shape: { type: "ring", r: 0.55, thick: 0.3 }, col: { on: true, g: p.m }, vel: { on: true, orb: 70 }, render: { sp: p.mote === "square" ? "star" : p.mote, blend: "add" } }] }),
};
const FX_AUTO = new Map();
function fxAutoDef(id) { if (FX_AUTO.has(id)) return FX_AUTO.get(id); const [, t, pal] = String(id).split("-"), T = FX_TPL[t], P = FX_PAL[pal]; if (!T || !P) return null;
  const d = Object.assign(T(P), { id, group: "Spell effects", tags: [P.n], auto: true }); FX_AUTO.set(id, d); return d; }
