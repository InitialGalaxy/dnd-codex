// DnD Codex.exe: the whole codex in one program (Node.js is built in, nothing to install).
// Double-click it: it starts the codex in the background (no black window) and opens it in its own window. Open it again
// while it runs and you just get another window. It stops by itself a couple of minutes after every codex window closes.
// Everything it keeps (library.json, images, backups, passwords, codex.log) sits in the folder next to it.
// "DnD Codex.exe home" starts it for home Wi-Fi only (no internet door).
// Updates: while it runs it checks GitHub every few hours and downloads a newer version next to itself
// (DnD Codex.update.exe); the next time it's opened, it swaps that in first.
"use strict";
const sea = require("node:sea"), Module = require("module"), path = require("path"), fs = require("fs"), https = require("https"),
  http = require("http"), crypto = require("crypto"), cp = require("child_process"), util = require("util");
const EXE = process.execPath, DIR = path.dirname(EXE), F = n => path.join(DIR, n);
const asset = n => { try { return Buffer.from(sea.getAsset(n)); } catch (e) { return null; } };
const VERSION = String(asset("version.txt") || "0").trim(), REPO = "InitialGalaxy/dnd-codex";
const ARGS = process.argv.slice(2).filter(a => a !== EXE);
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
function openWindow(port) {
  const url = "http://localhost:" + port + "/", b = browser();
  if (b) cp.spawn(b, ["--app=" + url], { detached: true, stdio: "ignore" }).unref();
  else cp.spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}
const readPort = () => { try { return fs.readFileSync(F("codex-port.txt"), "utf8").trim(); } catch (e) { return ""; } };
const alive = port => new Promise(res => { if (!port) return res(false);
  const r = http.get({ host: "127.0.0.1", port, path: "/", timeout: 1500 }, x => { x.resume(); res(true); }); r.on("error", () => res(false)); r.on("timeout", () => { r.destroy(); res(false); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- updates ----------
const UPD = F("DnD Codex.update.exe"), UPD_TAG = F("DnD Codex.update.txt"), OLD = F("DnD Codex.old.exe");
function get(url, opts) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "dnd-codex", Accept: (opts && opts.accept) || "application/vnd.github+json" } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(res.headers.location, opts)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error("GitHub said " + res.statusCode)); }
      if (opts && opts.to) { // stream to a file, hashing as it goes
        const h = crypto.createHash("sha256"), out = fs.createWriteStream(opts.to); let n = 0;
        res.on("data", d => { h.update(d); n += d.length; }); res.pipe(out); out.on("finish", () => resolve({ sha256: h.digest("hex"), size: n })); res.on("error", reject); out.on("error", reject);
      } else { const parts = []; res.on("data", d => parts.push(d)); res.on("end", () => resolve(Buffer.concat(parts))); res.on("error", reject); }
    });
    req.setTimeout((opts && opts.timeout) || 10000, () => req.destroy(new Error("GitHub didn't answer in time")));
    req.on("error", reject);
  });
}
const num = t => parseInt(String(t || "").replace(/\D+/g, ""), 10) || 0;
let busy = null;
// Is a newer version out? If so, download it (once) next to this one. Answers ["DnD Codex.exe"] when one is ready.
async function check() {
  if (busy) return busy;
  busy = (async () => {
    const rel = JSON.parse(String(await get(`https://api.github.com/repos/${REPO}/releases/latest`)));
    if (num(rel.tag_name) <= num(VERSION)) return [];
    let have = ""; try { have = fs.readFileSync(UPD_TAG, "utf8").trim(); } catch (e) {}
    if (have === rel.tag_name && fs.existsSync(UPD)) return ["DnD Codex.exe"];
    const a = (rel.assets || []).find(x => /\.exe$/i.test(x.name)); if (!a) return [];
    const tmp = UPD + ".download"; try { fs.unlinkSync(UPD_TAG); } catch (e) {}
    const got = await get(a.browser_download_url, { to: tmp, timeout: 120000, accept: "application/octet-stream" });
    const want = String(a.digest || "").replace(/^sha256:/, "");
    if ((want && got.sha256 !== want) || got.size !== a.size) { try { fs.unlinkSync(tmp); } catch (e) {} throw new Error("the update didn't download cleanly"); }
    fs.renameSync(tmp, UPD); fs.writeFileSync(UPD_TAG, rel.tag_name);
    console.log("  Downloaded DnD Codex " + rel.tag_name + ": it'll be used next time the codex opens.");
    return ["DnD Codex.exe"];
  })().finally(() => { busy = null; });
  return busy;
}
const skip = () => fs.existsSync(F("no-auto-update.txt")) || /^(1|yes|on|true)$/i.test(String(process.env.CODEX_NO_AUTOUPDATE || ""));

// Swap in a downloaded update: this program renames itself out of the way (Windows allows that while it runs),
// puts the new one in its place, starts it, and steps aside.
function swapIn() {
  let tag = ""; try { tag = fs.readFileSync(UPD_TAG, "utf8").trim(); } catch (e) { return false; }
  if (!fs.existsSync(UPD) || num(tag) <= num(VERSION)) return false;
  try { try { fs.unlinkSync(OLD); } catch (e) {} fs.renameSync(EXE, OLD); }
  catch (e) { return false; }
  try { fs.renameSync(UPD, EXE); } catch (e) { try { fs.renameSync(OLD, EXE); } catch (e2) {} return false; }
  try { fs.unlinkSync(UPD_TAG); } catch (e) {}
  try { fs.writeFileSync(F("codex-updated.txt"), new Date().toISOString()); } catch (e) {}
  cp.spawn(EXE, ARGS, { detached: true, stdio: "ignore", cwd: DIR }).unref();
  return true;
}

(async () => {
  try { fs.unlinkSync(OLD); } catch (e) {} // (left from the last update)
  // Already running? Just open another window.
  const was = readPort(); if (await alive(was)) { openWindow(was); return process.exit(0); }
  if (swapIn()) return process.exit(0);

  // Start the codex. Its messages go to codex.log.
  const log = fs.createWriteStream(F("codex.log"), { flags: "w" }), w = (...a) => log.write(util.format(...a) + "\n");
  console.log = w; console.info = w; console.warn = w; console.error = w;
  w("  DnD Codex " + (VERSION === "0" ? "(test build)" : "version " + VERSION) + ", " + new Date().toString());
  process.on("uncaughtException", e => { w("  Something went wrong: " + (e && e.stack || e)); });
  try { fs.unlinkSync(F("codex-port.txt")); } catch (e) {}
  process.env.NO_BROWSER = "1"; process.env.CODEX_AUTOSTOP = "1"; process.env.CODEX_EXE = VERSION;
  if (ARGS.some(a => a.toLowerCase() === "home")) process.env.FUNNEL = "off";
  global.CODEX_ASSET = asset; global.CODEX_UPDATER = { check, skip };
  const src = asset("server.js"); if (!src) { say("DnD Codex is damaged (it's missing a part). Download it again.", true); return process.exit(1); }
  const m = new Module(F("server.js"), null); m.filename = F("server.js"); m.paths = Module._nodeModulePaths(DIR);
  try { m._compile(src.toString("utf8"), m.filename); }
  catch (e) { w("  Couldn't start: " + (e && e.stack || e)); say("DnD Codex didn't start. codex.log in its folder says why (opening it now).", true); cp.spawn("notepad.exe", [F("codex.log")], { detached: true, stdio: "ignore" }).unref(); return process.exit(1); }

  // Wait for it to be ready, then open the window.
  for (let i = 0; i < 240; i++) { await sleep(250); const p = readPort(); if (p && await alive(p)) { openWindow(p); return; } }
  say("DnD Codex didn't start. codex.log in its folder says why (opening it now).", true);
  cp.spawn("notepad.exe", [F("codex.log")], { detached: true, stdio: "ignore" }).unref();
})();
