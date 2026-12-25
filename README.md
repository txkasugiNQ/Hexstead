# Hexstead

An offline strategy trainer for hex-island settling games. Open `Hexstead.app` to play.

- Progress is saved in `~/Library/Application Support/Hexstead/save.json`.
- `app/` is the game: `engine.js` (rules), `ai.js` (bots and evaluation), `coach.js` (ratings and explanations), `board.js` (artwork), `progress.js` (levels, daily tasks), `app.js` and `style.css` (screens).
- After changing anything in `app/`, run `./build.sh` to rebuild the app.
- `tools/` holds the checks. Example, from this folder:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc app/engine.js app/ai.js tools/sim.js -- levels 100 1`

## On another computer

Clone the repository first.

- **Mac:** install Apple's command line tools (`xcode-select --install`), then run `./build.sh`.
- **Windows:** download the repository (Code, then Download ZIP), unpack it and double-click `windows/Start Hexstead.cmd`, or open `windows/Hexstead.html` in Edge or Chrome. Not yet tested on a Windows machine. The browser keeps its own progress.
- **Linux:** open `windows/Hexstead.html` in a browser (not tested).

`windows/Hexstead.html` is generated from `app/` by `./build.sh`; do not edit it by hand.

Progress is not part of the repository. To move it, use Settings, Export progress, and import the file on the other computer.

## Notes for building a native Windows app

- `app/` is the whole game (plain HTML, CSS and JavaScript, no dependencies). Reuse it unchanged.
- `mac/` and `build.sh` are Mac only. A Windows wrapper replaces them.
- Saving: in a browser the game uses `localStorage`. The Mac wrapper instead passes the saved JSON in as `window.__SAVE__` and receives it through `window.webkit.messageHandlers.save` (see `app/progress.js` and `mac/main.swift`).
- Export and import work in any browser. The Mac wrapper shows its own save panel through `window.webkit.messageHandlers.exportFile`.
- `tools/replay.js` re-rates exported coach reports with the current coach.
- The scripts in `tools/` are written for Apple's `jsc` shell (`print`, `readFile`, `arguments`); on Windows they need small changes to run with Node.
- Keep it offline: no network requests.
