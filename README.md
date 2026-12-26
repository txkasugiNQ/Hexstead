# Hexstead

An offline strategy trainer for hex-island settling games, with games against friends over a direct connection. Open `Hexstead.app` (Mac) or `Hexstead.exe` (Windows) to play.

- Progress is saved in `~/Library/Application Support/Hexstead/save.json` on a Mac and in `%APPDATA%\Hexstead\save.json` on Windows.
- `app/` is the game: `engine.js` (rules), `ai.js` (bots and evaluation), `coach.js` (ratings and explanations), `board.js` (artwork), `progress.js` (levels, daily tasks, friends rating), `net.js` (direct connection), `hub.js` (friends list, line to the friends server), `room.js` (the table: rules for several computers), `friends.js` (invites, seats), `app.js` and `style.css` (screens).
- After changing anything in `app/`, run `./build.sh` (Mac) or `build.ps1` (Windows) to rebuild the app.
- `tools/` holds the checks. Example, from this folder:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc app/engine.js app/ai.js tools/sim.js -- levels 100 1`

## Setting up a game

These settings exist for games against bots and with friends (there the host chooses, and everyone at the table sees it).

- **Map:** Classic, Lagoon, Crescent, Narrows, Long Coast or Big Island. A map is a drawing of its hexes in `SHAPES` in `engine.js`; everything else (crossings, roads, shore, harbors, land and numbers) follows from it. To add one, add a drawing with at least 19 hexes and run `node tools/map-test.js`.
- **Discard on a 7:** from how many cards on a player loses half the hand: 8 (the usual rule), 9, 10, 11, 12, or never.

The name is asked for once, at the first start, and then belongs to that copy of the game. It is stored with the progress, survives a reset and can be changed in Settings.

## On another computer

Clone the repository first.

- **Mac:** install Apple's command line tools (`xcode-select --install`), then run `./build.sh`.
- **Windows:** download the repository (Code, then Download ZIP), unpack it, open a terminal in the folder and run `powershell -ExecutionPolicy Bypass -File build.ps1`. This creates `Hexstead.exe`, a single file that you can move anywhere and start with a double-click. See below.
- **Windows, without building:** double-click `windows/Start Hexstead.cmd`, or open `windows/Hexstead.html` in Edge or Chrome. The browser keeps its own progress.
- **Linux:** open `windows/Hexstead.html` in a browser (not tested).

`windows/Hexstead.html` is generated from `app/` by `./build.sh`; do not edit it by hand.

Progress is not part of the repository. To move it, use Settings, Export progress, and import the file on the other computer.

## The Windows app

- `windows/Program.cs` is the counterpart of `mac/main.swift`: a window with WebView2 around the unchanged files of `app/`, which are embedded in the exe.
- Building needs no SDK. `build.ps1` uses the C# compiler that is part of Windows 10 and 11 (C# 5) and downloads Microsoft's WebView2 library once into `build/`. Playing alone needs no network.
- The exe needs 64-bit Windows and the WebView2 Runtime, which is part of Windows 11 and of up-to-date Windows 10. If it is missing, the app says where to get it.
- The exe is not signed. If it was downloaded, Windows may warn at the first start: More info, Run anyway.
- `node tools/test-windows.js` starts the exe and plays, exports, closes, reopens and imports. It stops if there is progress in `%APPDATA%\Hexstead`. GitHub runs the build and this test after each change (Actions, "Windows app") and attaches the finished `Hexstead.exe` to the run.
- `tools/make-icon.py` draws `windows/hexstead.ico`.

## Playing with friends

2 to 4 people, each with their own copy of the same version. There is no game server and no account.

**With the friends list:** swap friend codes once, then see who is online and invite with a click. Someone who drops out is called back without a code. This needs a small free server that one of you sets up, see [server/README.md](server/README.md). Without it, or if it is down, codes work for every game:

1. The host opens Friends, picks the map and the rules, sets a seat to Friend and creates an invite, a text of about 700 characters. Send it over any messenger.
2. The friend pastes it under Join a game and sends the answer code back. The host pastes that, and the computers are linked.
3. Free seats can be filled with bots. After a game the table stays open; Rematch starts the next one as soon as everyone has clicked it.

- **Connection:** first without any outside service (same Wi-Fi, or IPv6 on both sides). If that fails, the host can create an invite with the address helper: a public STUN service (Google, Cloudflare) tells a computer its own internet address and sees no game data. Settings has a switch for it. Some networks block direct links even then; a VPN such as Tailscale helps there.
- **Someone drops out:** the game waits, or the host lets a bot play. A new invite brings the person back to the same seat. The host can also save, close and continue later.
- **Saved on every computer:** result, coach review of the own moves, friends rating (Elo, starts at 1000, bots do not count) and the record against each friend. Whoever was away gets the result at the next connection.
- **Trust:** the host's computer rolls the dice and holds all cards. Guests are only sent what they may see, but a host could read the save file. Everyone keeps their own rating file.

How it works: the friends server only carries the invite and the answer, the same texts that can be sent by hand. `Room` in `room.js` runs the real game on the host. Every seat, the host's own included, gets a view from `view()`, in which it is player 0 and other hands are only a guess with the right size. Actions from other computers pass `valid()`, texts pass `clean()` in `net.js`.

Checks: `node tools/map-test.js` (every map, the discard limit), `node tools/room-test.js` (rules, secrets, rating) and `node tools/friends-test.js` (several copies play through the real screens; needs Playwright), `node tools/hub-test.js` (friends server, see `server/README.md`). `tools/test-windows.js` lets the exe play against Edge.

## Notes on the code

- `app/` is the whole game (plain HTML, CSS and JavaScript, no dependencies) and is shared by both apps.
- Saving: in a browser the game uses `localStorage`. The Mac and Windows apps instead pass the saved JSON in as `window.__SAVE__` and receive it through `window.webkit.messageHandlers.save` (see `app/progress.js`).
- Export and import work in any browser. The apps show their own save dialog through `window.webkit.messageHandlers.exportFile`.
- `tools/replay.js` re-rates exported coach reports with the current coach.
- The other scripts in `tools/` are written for Apple's `jsc` shell (`print`, `readFile`, `arguments`); on Windows they need small changes to run with Node.
- Keep it offline: no network requests, except the direct connections of games with friends and the friends server, if one was entered.
