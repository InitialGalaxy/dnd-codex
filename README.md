# DnD Codex

A D&D lore, character and virtual-tabletop app that runs on your own computer. Your players join from
their phones or laptops through a web browser, with nothing to install.

- **On your phone:** https://initialgalaxy.github.io/dnd-codex/ is the web version. It keeps your library on the
  phone, works offline, and syncs with your private library repository using a key only you have. Without the
  key it's an empty codex.
- **Your campaign data is never in this repository.** `library.json`, `images/`, `backups/` and
  `codex-config.json` stay on your computer, and git ignores them.

## Getting started

### The easy way: DnD Codex.exe

1. Download **DnD-Codex.exe** from the [Releases page](https://github.com/InitialGalaxy/dnd-codex/releases/latest).
   Nothing else is needed (no Node.js).
2. Put it in your DnD Codex folder (the one with `library.json`), or a new folder for a fresh start.
3. Double-click it. The first time, Windows may say "Windows protected your PC": click **More info**, then
   **Run anyway**. Windows may also ask whether it can use the network: tick **Private networks** and click
   **Allow**, or phones won't be able to connect.
4. Right-click it in the taskbar while it's open and choose **Pin to taskbar**.

It opens in its own window, with no black window, and stops by itself a couple of minutes after every codex window
has been closed. Open it again while it runs and you just get another window. It keeps itself up to date: when you
open it and a newer version is out, it asks first (Update or Cancel), shows the download, and restarts into the new one. `codex.log` says what it's doing.
Put an empty file called `no-auto-update.txt` next to it to stop that.

If you used the folder version before, the exe takes over the same `library.json`, pictures, backups and passwords.
Once it works, you can delete the old program files (`server.js`, `DnD Codex.html`, the `.bat` and `.vbs` files,
`codex-update.js`, `dict-en.txt`) and your old taskbar shortcut.

### The folder version (needs Node.js)

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. Download this repository (Code → Download ZIP) and unzip it into a folder.
3. Double-click **Make taskbar shortcut** once, then pin the DnD Codex shortcut it makes
   (right-click the desktop shortcut → Show more options → Pin to taskbar).
4. Click it to start. The codex opens in its own window. It stops by itself a couple of minutes after every
   codex window (yours and the players') has been closed. If something goes wrong, `codex.log` says why.

The first time, Windows may ask whether Node.js can use the network. Tick **Private networks** and click
**Allow**, or phones won't be able to connect.

You can also start it with **Start DnD Codex**, which keeps a black window open while you play. Closing that
window stops the codex.

## Updating

The codex updates itself: each time it starts, it checks GitHub and installs a newer version first. While it runs it checks every few hours, and tells you if an update is out (close it and open it again to get it). You can still double-click **Update Codex** (with the codex closed) to update by hand; it also updates the Start files. It downloads the newest version from GitHub and replaces the program files.
Close the codex first. Your library, pictures, backups and passwords are never touched.

## Players on your home Wi-Fi

The **Library file** page in the codex shows a link like `http://192.168.1.20:3210/`. Players type it into
their browser. Changes on any device appear on the others straight away.

Can't connect from a phone? Check that:
- the phone is on the same Wi-Fi as this computer (not mobile data or a guest network)
- this computer's Wi-Fi is set to **Private network** in Windows settings
- Node.js is allowed through the firewall (Windows Security → Firewall → Allow an app through firewall →
  tick **Private** for Node.js)

## Players from anywhere (Tailscale Funnel)

Players get a normal https link that works on mobile data or at a friend's house. Only this computer needs
Tailscale.

1. Install Tailscale from https://tailscale.com/download and sign in.
2. Start the codex. The first time, Tailscale opens a page asking you to turn on Funnel (and HTTPS
   certificates if needed). Approve it, and the codex carries on by itself.
3. In the codex, go to **Library file** and set a GM password and a player password.
4. Copy the **From anywhere** link from the Library file page and send it to your players with the player
   password.

The link only works while the codex is running. For home Wi-Fi only, use
**Start DnD Codex (home Wi-Fi only)**.

**Safety:** from the internet, everyone must sign in. Players need the player password, and the GM view needs
the GM password. Five wrong passwords lock that device out for 15 minutes, and lots of wrong passwords from
different places pause internet sign-ins for 15 minutes. Once a player password is set, players on your home
Wi-Fi need it too.

## GM and players

This computer is always the GM. Other devices are asked who's joining:
- **Player:** sees everything except entries, books and character sheets hidden from players, and can only
  change their own characters.
- **GM:** everything. Needs the GM password, set under Library file → GM password for other devices.

The **Switch** button at the top of another device signs it out so you can choose again.

## Sync with GitHub (optional)

Keeps your library and pictures in a private GitHub repository, so the phone version and other computers can
load it without this computer being on. Set it up under **Library file → Sync with GitHub**, which explains how
to make the key. The key stays in `codex-config.json` and only ever goes to GitHub.

## What each file does

**The app** (what Update Codex copies into your folder)

| File | What it does |
|---|---|
| `DnD Codex.html` | The codex itself: every page, the tabletop, the built-in SRD rules and monsters. |
| `DnD-Codex.exe` (Releases page) | All of the below in one program, with Node.js built in. `exe/` holds how it's made. |
| `server.js` | The small program that runs the codex on your computer, shares it with players' devices, keeps your library saved, makes the daily backups and syncs with GitHub. |
| `DnD Codex.vbs` | What the taskbar shortcut runs: starts `server.js` with no black window and opens the codex in its own window. |
| `DnD Codex.ico` | The shortcut's icon. |
| `codex-update.js` | Checks GitHub for a newer version each time the codex starts and installs it first (skipped when offline, or when a file called `no-auto-update.txt` is in the folder). |
| `Make taskbar shortcut.bat` | Makes the DnD Codex shortcut on your desktop and in the Start menu, ready to pin. |
| `Start DnD Codex.bat` | Starts the codex with a black window that shows the links for players. Close it to stop. |
| `Start DnD Codex (home Wi-Fi only).bat` | The same, without the from-anywhere internet link. |
| `Update Codex.bat` | Downloads the newest version from GitHub and replaces the files in this table. |
| `dict-en.txt` | The English word list the spell checker uses. |
| `README.md` | This guide. |

**Made on your computer** (never uploaded here)

| File | What it is |
|---|---|
| `library.json` | Everything in your codex. |
| `images/` | Your pictures. |
| `backups/` | A dated copy of `library.json` from each day; the last 14 are kept. |
| `codex-config.json` | The GM and player passwords (scrambled), who's signed in, and your GitHub key. |
| `github-base.json` | Your library as it was at the last GitHub sync, used to combine changes. |
| `codex.log` | What happened the last time the taskbar shortcut started the codex. |
| `codex-port.txt` | Which port the running codex is on, so the taskbar shortcut can find it. Removed when it stops. |

**The phone version** (served by GitHub Pages at the link above, so they have to stay at the top level)

| File | What it does |
|---|---|
| `index.html` | The phone version of the codex. |
| `sw.js` | Lets the phone version open with no internet. |
| `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | Its name and icons when it's added to a phone's home screen. |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are. |

**For making changes** (`source/`)

The code is plain JavaScript in `source/`, joined into one file by `build.py`. The top-level `server.js` and the
phone-version files are build output copied from `source/`; change them there.

| Area | Files |
|---|---|
| App shell | `shell.html` (layout and styles), `app.js` (routing, library pages, settings), `widgets.js`, `richtext.js`, `localfs.js` (local folder, web version and GitHub sync) |
| Library | `classes.js`, `feats.js`, `homebrew.js`, `sbform.js`, `loot.js`, `partset.js`, `importbar.js`, `docmd.js`, `mapparser.js` (Azgaar import) |
| Books | `bookedit.js`, `bookside.js`, `booklib.js`, `bookmigrate.js`, `handout.js`, `srd_books.js` |
| Characters | `characters.js`, `mechanics.js` (what features do to the numbers), `backgrounds.js` (backgrounds, race and background pickers, the level-up bar), `quickchar.js`, `multiclass.js`, `levelup.js`, `inventory.js`, `itemres.js`, `proficiency.js`, `summons.js`, `shapeshift.js`, `spells.js`, `spellbook.js`, `aoe.js`, `encounters.js` |
| Tabletop | `vtt.js` (maps, tokens, walls, lighting, turn order), `travel.js` (travel maps), `vehicles.js`, `ships.js`, `campaigns.js` |
| Generators | `gen.js` (buildings), `builder.js` (custom buildings and map editing), `furniture.js`, `rooms.js`, `village.js`, `town.js` (towns and cities), `live.js` (drawing live maps), `particles.js` (the particle engine), `fx_presets.js` (its presets), `effects.js` (the effects editor and creatures' effects) |
| Rules data | `srd_*.js`, `phb_subclasses.js`, `gen_room_catalog.js` (SRD 5.1 content is CC-BY-4.0) |
| Server | `server/server.js` → copied to `server.js` |
| Phone version | `web/make_web.py` (builds `index.html`), `web/sw.js`, `web/manifest.webmanifest`, `web/icon-*.png` → copied to the top level |
| Tests | `test/` (Playwright browser tests) |

**Releasing a change**

1. In `source/`: `python3 build.py`, then `python3 web/make_web.py`.
2. Copy `DnD Codex.html` and `web/index.html` (as `index.html`) to the top level, with `server/server.js` as
   `server.js` and `web/sw.js` as `sw.js`.
3. Commit and push. **Update Codex** picks it up on the next run.
