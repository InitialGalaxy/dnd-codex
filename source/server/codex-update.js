// DnD Codex updater: checks GitHub for a newer version of the codex's own files and, run on its own
// ("node codex-update.js", which the Start files do before the codex starts), downloads them.
// Only the program's files are touched: never library.json, images, backups or passwords.
// It skips itself when offline (the codex just starts as it is), and when a file called no-auto-update.txt is in the folder.
// The server also uses check() now and then, to tell the GM when an update is out.
"use strict";
const https = require("https"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const REPO = "InitialGalaxy/dnd-codex", BRANCH = "main", DIR = __dirname;
// The files it keeps up to date. (The .bat files aren't: Windows reads a running .bat as it goes, so changing one
// mid-run breaks it. "Update Codex.bat" still updates those.)
const FILES = ["DnD Codex.html", "server.js", "codex-update.js", "dict-en.txt", "README.md", "DnD Codex.ico", "icon-192.png", "icon-512.png", "manifest.webmanifest"];

function get(url, timeout) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "dnd-codex-updater", Accept: "application/vnd.github+json" } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(res.headers.location, timeout)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error("GitHub said " + res.statusCode)); }
      const parts = []; res.on("data", d => parts.push(d)); res.on("end", () => resolve(Buffer.concat(parts))); res.on("error", reject);
    });
    req.setTimeout(timeout || 8000, () => req.destroy(new Error("GitHub didn't answer in time")));
    req.on("error", reject);
  });
}
// Git's name for a file's contents (what GitHub lists), so a file here can be compared without downloading it.
const blobSha = buf => crypto.createHash("sha1").update("blob " + buf.length + "\0").update(buf).digest("hex");
const localSha = name => { try { return blobSha(fs.readFileSync(path.join(DIR, name))); } catch (e) { return ""; } };

// Which of the files differ from GitHub's: [{ name, sha, url }].
async function check() {
  const list = JSON.parse(String(await get(`https://api.github.com/repos/${REPO}/contents?ref=${BRANCH}`, 6000)));
  return list.filter(f => f.type === "file" && FILES.includes(f.name) && f.sha !== localSha(f.name)).map(f => ({ name: f.name, sha: f.sha, url: f.download_url }));
}
// Download them; each is checked against GitHub's listing before it replaces the old one (so a half-download never does).
async function apply(todo) {
  const done = [];
  for (const f of todo) {
    const buf = await get(f.url, 60000);
    if (blobSha(buf) !== f.sha) throw new Error(f.name + " didn't download cleanly (GitHub may still be updating: it'll try again next start)");
    const p = path.join(DIR, f.name), tmp = p + ".download"; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, p); done.push(f.name);
  }
  return done;
}
const skip = () => fs.existsSync(path.join(DIR, "no-auto-update.txt")) || fs.existsSync(path.join(DIR, ".git")) || /^(1|yes|on|true)$/i.test(String(process.env.CODEX_NO_AUTOUPDATE || ""));

module.exports = { check, apply, skip };

if (require.main === module) {
  (async () => {
    if (skip()) return;
    console.log("\n  Checking for a DnD Codex update...");
    try {
      const todo = await check();
      if (!todo.length) { console.log("  DnD Codex is up to date."); return; }
      const done = await apply(todo);
      console.log("  Updated DnD Codex (" + done.join(", ") + ").");
      try { fs.writeFileSync(path.join(DIR, "codex-updated.txt"), new Date().toISOString()); } catch (e) {}
    } catch (e) { console.log("  Couldn't check for an update (" + e.message + "). Starting as it is."); }
  })().finally(() => process.exit(0));
}
