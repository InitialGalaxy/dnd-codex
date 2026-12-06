# DnD Codex.exe

How `DnD Codex.exe` is made. GitHub builds it (`.github/workflows/build-exe.yml`) every time the codex changes, on a
Windows computer, and puts it on the Releases page. You don't need to build it yourself.

- `main.js` is what runs when you open the exe: it starts the codex (the `server.js` and `DnD Codex.html` packed inside
  it) with no black window, opens it in its own window, and keeps itself up to date from the Releases page.
- It's Node.js's own "single executable application" feature: Node's program with the codex packed in
  (`sea-config.json` lists what goes in), then given the codex's icon, and marked as a window program (`gui.js`).
