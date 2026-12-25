# Hexstead

An offline strategy trainer for hex-island settling games. Open `Hexstead.app` (Mac) or `Hexstead.exe` (Windows) to play.

- Progress is saved in `~/Library/Application Support/Hexstead/save.json` on a Mac and in `%APPDATA%\Hexstead\save.json` on Windows.
- `app/` is the game: `engine.js` (rules), `ai.js` (bots and evaluation), `coach.js` (ratings and explanations), `board.js` (artwork), `progress.js` (levels, daily tasks), `app.js` and `style.css` (screens).
- After changing anything in `app/`, run `./build.sh` (Mac) or `build.ps1` (Windows) to rebuild the app.
- `tools/` holds the checks. Example, from this folder:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc app/engine.js app/ai.js tools/sim.js -- levels 100 1`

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
- Building needs no SDK. `build.ps1` uses the C# compiler that is part of Windows 10 and 11 (C# 5) and downloads Microsoft's WebView2 library once into `build/`. Playing needs no network.
- The exe needs 64-bit Windows and the WebView2 Runtime, which is part of Windows 11 and of up-to-date Windows 10. If it is missing, the app says where to get it.
- The exe is not signed. If it was downloaded, Windows may warn at the first start: More info, Run anyway.
- `node tools/test-windows.js` starts the exe and plays, exports, closes, reopens and imports. It stops if there is progress in `%APPDATA%\Hexstead`. GitHub runs the build and this test after each change (Actions, "Windows app") and attaches the finished `Hexstead.exe` to the run.
- `tools/make-icon.py` draws `windows/hexstead.ico`.

## Notes on the code

- `app/` is the whole game (plain HTML, CSS and JavaScript, no dependencies) and is shared by both apps.
- Saving: in a browser the game uses `localStorage`. The Mac and Windows apps instead pass the saved JSON in as `window.__SAVE__` and receive it through `window.webkit.messageHandlers.save` (see `app/progress.js`).
- Export and import work in any browser. The apps show their own save dialog through `window.webkit.messageHandlers.exportFile`.
- `tools/replay.js` re-rates exported coach reports with the current coach.
- The other scripts in `tools/` are written for Apple's `jsc` shell (`print`, `readFile`, `arguments`); on Windows they need small changes to run with Node.
- Keep it offline: no network requests.
