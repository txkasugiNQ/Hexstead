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
- **Windows or Linux:** open `app/index.html` in a browser (not yet tested there). The browser keeps its own progress.

Progress is not part of the repository.
