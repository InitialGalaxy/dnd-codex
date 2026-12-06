// Marks a Windows program as a "window" program instead of a console one, so DnD Codex.exe opens with no black window.
// (It changes one number in the file's header: the subsystem, 3 = console, 2 = windows.)
const fs = require("fs"), f = process.argv[2], b = fs.readFileSync(f), pe = b.readUInt32LE(0x3c);
if (b.toString("latin1", pe, pe + 4) !== "PE\0\0") throw new Error("not a Windows program: " + f);
const sub = pe + 4 + 20 + 68; console.log("subsystem was", b.readUInt16LE(sub)); b.writeUInt16LE(2, sub); fs.writeFileSync(f, b);
