// DnD Codex.exe: the whole codex in one program (Node.js is built in, nothing to install).
// Double-click it: it starts the codex in the background (no black window) and opens it in its own window. Open it again
// while it runs and you just get another window. It stops by itself a few seconds after every codex window closes.
// Everything it keeps (library.json, images, backups, passwords, codex.log) sits in the folder next to it.
// "DnD Codex.exe home" starts it for home Wi-Fi only (no internet door).
// Updates: each time it opens it asks GitHub's Releases page for a newer version. If there is one, its window first
// shows "New version detected" with Update and Cancel; Update downloads it (with a progress bar), swaps it in, and restarts.
"use strict";
const sea = require("node:sea"), Module = require("module"), path = require("path"), fs = require("fs"), https = require("https"),
  http = require("http"), crypto = require("crypto"), cp = require("child_process"), util = require("util");
const EXE = process.execPath, DIR = path.dirname(EXE), F = n => path.join(DIR, n);
const asset = n => { try { return Buffer.from(sea.getAsset(n)); } catch (e) { return null; } };
const VERSION = String(asset("version.txt") || "0").trim(), REPO = "InitialGalaxy/dnd-codex";
const ARGS = process.argv.slice(2).filter(a => a !== EXE), NO_WINDOW = ARGS.includes("--no-window"), KEEP_ARGS = ARGS.filter(a => a !== "--no-window" && a !== "--updated");
process.chdir(DIR);

// A message box (there's no console window to print to).
function say(msg, warn) {
  const q = t => "'" + String(t).replace(/'/g, "''") + "'";
  const ps = `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show(${q(msg)}, 'DnD Codex', 'OK', '${warn ? "Warning" : "Information"}') | Out-Null`;
  try { cp.spawnSync("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps], { windowsHide: true }); } catch (e) {}
}
function browser() {
  const env = process.env, c = [
    [env.ProgramFiles, "Google\\Chrome\\Application\\chrome.exe"], [env["ProgramFiles(x86)"], "Google\\Chrome\\Application\\chrome.exe"],
    [env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe"], [env["ProgramFiles(x86)"], "Microsoft\\Edge\\Application\\msedge.exe"],
    [env.ProgramFiles, "Microsoft\\Edge\\Application\\msedge.exe"]].filter(([a]) => a).map(([a, b]) => path.join(a, b));
  return c.find(p => fs.existsSync(p)) || "";
}
function openWindow(url) {
  const b = browser(), quiet = c => c.on("error", () => {});
  if (b) quiet(cp.spawn(b, ["--app=" + url], { detached: true, stdio: "ignore" })).unref();
  else quiet(cp.spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true })).unref();
}
const codexUrl = port => "http://localhost:" + port + "/";
const readPort = () => { try { return fs.readFileSync(F("codex-port.txt"), "utf8").trim(); } catch (e) { return ""; } };
const alive = port => new Promise(res => { if (!port) return res(false);
  const r = http.get({ host: "127.0.0.1", port, path: "/", timeout: 1500 }, x => { x.resume(); res(true); }); r.on("error", () => res(false)); r.on("timeout", () => { r.destroy(); res(false); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitForCodex(secs) { for (let i = 0; i < secs * 4; i++) { await sleep(250); const p = readPort(); if (p && await alive(p)) return p; } return ""; }
const showLog = () => cp.spawn("notepad.exe", [F("codex.log")], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();

// ---------- GitHub ----------
const UPD = F("DnD Codex.update.exe"), OLD = F("DnD Codex.old.exe");
function get(url, opts) {
  opts = opts || {};
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "dnd-codex", Accept: opts.accept || "application/vnd.github+json" } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(res.headers.location, opts)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error("GitHub said " + res.statusCode)); }
      if (opts.to) { // stream to a file, hashing as it goes, telling opts.progress how far it's got
        const h = crypto.createHash("sha256"), out = fs.createWriteStream(opts.to); let n = 0;
        res.on("data", d => { h.update(d); n += d.length; if (opts.progress) opts.progress(n); }); res.pipe(out);
        out.on("finish", () => resolve({ sha256: h.digest("hex"), size: n })); res.on("error", reject); out.on("error", reject);
      } else { const parts = []; res.on("data", d => parts.push(d)); res.on("end", () => resolve(Buffer.concat(parts))); res.on("error", reject); }
    });
    req.setTimeout(opts.timeout || 10000, () => req.destroy(new Error("GitHub didn't answer in time")));
    req.on("error", reject);
  });
}
const num = t => parseInt(String(t || "").replace(/\D+/g, ""), 10) || 0;
// The newest version on the Releases page, if it's newer than this one: { tag, asset }.
async function newer(timeout) {
  const rel = JSON.parse(String(await get(`https://api.github.com/repos/${REPO}/releases/latest`, { timeout })));
  const a = (rel.assets || []).find(x => /\.exe$/i.test(x.name));
  const notes = String(rel.body || "").split(/\r?\n/).filter(l => /^\s*[-*] /.test(l)).map(l => l.replace(/^\s*[-*] /, "").trim()).slice(0, 15);
  return num(rel.tag_name) > num(VERSION) && a ? { tag: rel.tag_name, asset: a, notes } : null;
}
const skip = () => fs.existsSync(F("no-auto-update.txt")) || /^(1|yes|on|true)$/i.test(String(process.env.CODEX_NO_AUTOUPDATE || ""));
// Download a newer version next to this one, checking it arrived whole. onProgress(done, total) as it goes.
async function downloadUpdate(found, onProgress) {
  const a = found.asset, tmp = UPD + ".download";
  try {
    const got = await get(a.browser_download_url, { to: tmp, timeout: 120000, accept: "application/octet-stream", progress: n => onProgress && onProgress(n, a.size) });
    const want = String(a.digest || "").replace(/^sha256:/, "");
    if ((want && got.sha256 !== want) || got.size !== a.size) throw new Error("It didn't download cleanly. Check the internet connection and try again.");
    try { fs.unlinkSync(UPD); } catch (e) {} fs.renameSync(tmp, UPD);
  } catch (e) { try { fs.unlinkSync(tmp); } catch (e2) {} throw e; }
}
// Put the downloaded version in this one's place (Windows lets a running program be renamed) and start it, with no
// window of its own and told to wait a moment for this one to let go of its port. Throws if it can't.
function swapIn() {
  try { try { fs.unlinkSync(OLD); } catch (e) {} fs.renameSync(EXE, OLD); }
  catch (e) { throw new Error("Couldn't replace DnD Codex.exe (" + e.code + "). Is it in a folder Windows protects?"); }
  try { fs.renameSync(UPD, EXE); } catch (e) { try { fs.renameSync(OLD, EXE); } catch (e2) {} throw new Error("Couldn't put the new version in place (" + e.code + ")."); }
  try { fs.writeFileSync(F("codex-updated.txt"), new Date().toISOString()); } catch (e) {}
  cp.spawn(EXE, [...KEEP_ARGS, "--no-window", "--updated"], { detached: true, stdio: "ignore", cwd: DIR }).on("error", () => {}).unref();
}
// For the codex while it runs: the "Codex updates" box on the Library file page (check, update with a progress bar,
// restart), and a check every few hours that shows the GM a bar when there's a newer version.
const U = { state: "idle", version: num(VERSION) };
let latestFound = null;
const runningCheck = {
  skip, exe: true, info: () => U,
  check: () => newer(10000).then(n => { latestFound = n || latestFound; if (n && U.state !== "downloading" && U.state !== "ready") Object.assign(U, { state: "available", latest: num(n.tag), notes: n.notes }); else if (!n) Object.assign(U, { state: "uptodate", latest: U.version }); return n ? ["DnD Codex.exe"] : []; }),
  async checkNow() { Object.assign(U, { state: "checking", error: "" }); try { await this.check(); } catch (e) { Object.assign(U, { state: "failed", error: e.message || String(e) }); } return U; },
  install() { if (!latestFound || U.state === "downloading") return U; Object.assign(U, { state: "downloading", done: 0, total: latestFound.asset.size, error: "" });
    downloadUpdate(latestFound, (n, t) => { U.done = n; U.total = t; }).then(() => { U.state = "ready"; }, e => Object.assign(U, { state: "failed", error: e.message || String(e) })); return U; },
  // (The new version waits a moment before starting, while this one saves, lets go of its port and leaves.)
  restart(prep) { if (U.state !== "ready") return U; try { swapIn(); } catch (e) { Object.assign(U, { state: "failed", error: e.message || String(e) }); return U; }
    Object.assign(U, { state: "restarting" }); setTimeout(() => { try { prep(); } catch (e) {} setTimeout(() => process.exit(0), 200); }, 150); return U; }
};

// ---------- the update window ----------
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>DnD Codex</title><link rel="icon" href="icon.png">
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0}body{background:#12151b;color:#e8e3d8;font:15px/1.5 system-ui,"Segoe UI",sans-serif;display:grid;place-items:center}
.card{width:min(440px,92vw);background:#1a1e26;border:1px solid #2c3240;border-radius:16px;padding:28px 28px 22px;box-shadow:0 20px 60px rgba(0,0,0,.5);text-align:center}
img{width:64px;height:64px;border-radius:14px}h1{font:600 22px Georgia,serif;margin:12px 0 4px}h1 b{color:#e8c27a;font-weight:600}p{margin:6px 0;color:#b9b3a6}p strong{color:#e8e3d8}
.bar{height:10px;border-radius:6px;background:#2a303c;overflow:hidden;margin:18px 0 6px}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#c9963f,#e8c27a);transition:width .2s}
.row{display:flex;gap:10px;justify-content:center;margin-top:20px}button{font:600 15px system-ui,"Segoe UI",sans-serif;padding:10px 22px;border-radius:10px;border:1px solid #3a4150;background:#232834;color:#e8e3d8;cursor:pointer}
button.go{background:#e8c27a;border-color:#e8c27a;color:#1a1408}button:hover{filter:brightness(1.1)}button:disabled{opacity:.5;cursor:default}
.spin{width:34px;height:34px;border:3px solid #2a303c;border-top-color:#e8c27a;border-radius:50%;margin:16px auto 4px;animation:s .9s linear infinite}@keyframes s{to{transform:rotate(1turn)}}
.small{font-size:13px;color:#8d877b}.new{text-align:left;margin:14px 0 0;padding:10px 14px;background:#141820;border:1px solid #2c3240;border-radius:10px;max-height:34vh;overflow:auto}.new b{color:#e8c27a;font-size:13px;letter-spacing:.04em;text-transform:uppercase}.new ul{margin:6px 0 0;padding-left:18px;font-size:13.5px;color:#cfc9bc}.new li{margin:3px 0}
</style></head><body><div class="card"><img src="icon.png" alt=""><h1>DnD <b>Codex</b></h1><div id="v"></div></div>
<script>
const v = document.getElementById("v"), post = a => fetch(a, { method: "POST" });
let shown = "";
function show(s) {
  if (s.state === "open") { location.replace(s.url); return; }
  if (s.state === "downloading") { if (shown !== "downloading") v.innerHTML = '<p><strong>Updating to build ' + s.to + '…</strong></p><div class="bar"><i id="b"></i></div><p class="small" id="t"></p>';
    shown = "downloading"; const pc = s.total ? Math.round(s.done / s.total * 100) : 0; document.getElementById("b").style.width = pc + "%";
    document.getElementById("t").textContent = (s.done / 1048576).toFixed(1) + " of " + (s.total / 1048576).toFixed(1) + " MB (" + pc + "%)"; return; }
  const key = s.state + (s.error || ""); if (key === shown) return; shown = key;
  const esc = t => String(t).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  if (s.state === "offer") v.innerHTML = '<p><strong>New version detected</strong></p><p>Build ' + s.to + ' is out (you have build ' + s.from + '). Update now? Your library stays just as it is.</p>' + (s.notes && s.notes.length ? '<div class="new"><b>What’s new</b><ul>' + s.notes.map(n => '<li>' + esc(n) + '</li>').join("") + '</ul></div>' : "") + '<div class="row"><button id="no">Cancel</button><button class="go" id="go">Update</button></div>';
  else if (s.state === "done") v.innerHTML = '<p><strong>Update complete</strong></p><p>Restarting the application.</p><div class="row"><button class="go" id="ok">OK</button></div>';
  else if (s.state === "restarting" || s.state === "starting") v.innerHTML = '<div class="spin"></div><p>' + (s.state === "restarting" ? "Restarting…" : "Opening the codex…") + '</p>';
  else if (s.state === "failed") v.innerHTML = '<p><strong>The update didn’t work</strong></p><p class="small">' + s.error + '</p><div class="row"><button id="no">Open without updating</button><button class="go" id="go">Try again</button></div>';
  const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = () => { document.querySelectorAll("button").forEach(x => x.disabled = true); f(); }; };
  on("go", () => post("update")); on("no", () => post("cancel")); on("ok", () => post("restart"));
}
(async function poll() { try { show(await fetch("status", { cache: "no-store" }).then(r => r.json())); } catch (e) {} setTimeout(poll, 300); })();
</script></body></html>`;

// Ask in a little window of its own: Update or Cancel. Resolves (with what to do once the codex is up) when this
// version should start: Cancel, or the update failed and they chose to go on. After a good update it never resolves:
// the new version takes over.
function offerUpdate(found) {
  return new Promise(resolveStart => {
    let st = { state: "offer", from: num(VERSION), to: num(found.tag), notes: found.notes }, chosen = false;
    const json = (res, o) => { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o || {})); };
    const srv = http.createServer((req, res) => {
      const u = req.url.split("?")[0];
      if (u === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(PAGE); }
      if (u === "/icon.png") { res.writeHead(200, { "Content-Type": "image/png" }); return res.end(asset("icon-192.png") || ""); }
      if (u === "/status") return json(res, st);
      if (req.method !== "POST") { res.writeHead(404); return res.end(); }
      json(res);
      if (u === "/cancel" && (st.state === "offer" || st.state === "failed")) startHere();
      else if (u === "/update" && (st.state === "offer" || st.state === "failed")) download();
      else if (u === "/restart" && st.state === "done") restart();
    });
    // Cancel: start this version, and send the window to it once it's ready.
    function startHere() { if (chosen) return; chosen = true; st = { state: "starting" };
      resolveStart(async port => { st = { state: "open", url: codexUrl(port) }; await sleep(4000); srv.close(); }); }
    async function download() {
      st = { state: "downloading", to: num(found.tag), done: 0, total: found.asset.size };
      try { await downloadUpdate(found, n => { st.done = n; }); st = { state: "done", to: num(found.tag) }; }
      catch (e) { st = { state: "failed", error: e.message || String(e) }; }
    }
    // Swap the new version in and start it with no window of its own; once it's ready, send this window to it.
    async function restart() {
      st = { state: "restarting" };
      try { fs.unlinkSync(F("codex-port.txt")); } catch (e) {}
      try { swapIn(); } catch (e) { st = { state: "failed", error: e.message }; return; }
      const port = await waitForCodex(60);
      if (!port) { st = { state: "failed", error: "The new version didn't start. codex.log in the codex's folder says why." }; return; }
      st = { state: "open", url: codexUrl(port) }; await sleep(4000); process.exit(0);
    }
    srv.listen(0, "127.0.0.1", () => openWindow("http://127.0.0.1:" + srv.address().port + "/"));
  });
}

// ---------- starting the codex ----------
function startCodex() {
  const log = fs.createWriteStream(F("codex.log"), { flags: "w" }), w = (...a) => log.write(util.format(...a) + "\n");
  console.log = w; console.info = w; console.warn = w; console.error = w;
  w("  DnD Codex " + (VERSION === "0" ? "(test build)" : "build " + VERSION) + ", " + new Date().toString());
  process.on("uncaughtException", e => { w("  Something went wrong: " + (e && e.stack || e)); });
  try { fs.unlinkSync(F("codex-port.txt")); } catch (e) {}
  process.env.NO_BROWSER = "1"; process.env.CODEX_AUTOSTOP = "1"; process.env.CODEX_EXE = VERSION;
  if (KEEP_ARGS.some(a => a.toLowerCase() === "home")) process.env.FUNNEL = "off";
  global.CODEX_ASSET = asset; global.CODEX_UPDATER = runningCheck;
  const src = asset("server.js"); if (!src) { say("DnD Codex is damaged (it's missing a part). Download it again.", true); process.exit(1); }
  const m = new Module(F("server.js"), null); m.filename = F("server.js"); m.paths = Module._nodeModulePaths(DIR);
  try { m._compile(src.toString("utf8"), m.filename); }
  catch (e) { w("  Couldn't start: " + (e && e.stack || e)); say("DnD Codex didn't start. codex.log in its folder says why (opening it now).", true); showLog(); process.exit(1); }
}

(async () => {
  const UPDATED = ARGS.includes("--updated");
  if (UPDATED) await sleep(1500); // (the old version is letting go of its port)
  try { fs.unlinkSync(OLD); } catch (e) {} // (left from the last update)
  try { fs.unlinkSync(UPD + ".download"); } catch (e) {}
  // Already running? Just open another window.
  const was = readPort(); if (!UPDATED && await alive(was)) { if (!NO_WINDOW) openWindow(codexUrl(was)); return process.exit(0); }
  // A newer version? Offer it first (a quick look: if GitHub doesn't answer in a few seconds, it just starts).
  let found = null, thenOpen = null;
  if (!NO_WINDOW && !skip()) { try { found = await newer(4000); } catch (e) {} }
  if (found) thenOpen = await offerUpdate(found);
  startCodex();
  const port = await waitForCodex(60);
  if (!port) { say("DnD Codex didn't start. codex.log in its folder says why (opening it now).", true); showLog(); return; }
  if (thenOpen) thenOpen(port); else if (!NO_WINDOW) openWindow(codexUrl(port));
})();
