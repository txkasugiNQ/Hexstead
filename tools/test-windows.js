/* Starts the real Hexstead.exe and uses it: play, export, close, reopen, import. Run on Windows after build.ps1:
     node tools/test-windows.js        (Node 22 or newer)
   It uses the real save folder, so it refuses to run where progress exists. */
'use strict';
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), exe = path.join(root, 'Hexstead.exe'), out = path.join(root, 'build', 'test'), port = 9333;
const folder = path.join(process.env.APPDATA, 'Hexstead'), save = path.join(folder, 'save.json');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (what, f, ms = 20000) => { const end = Date.now() + ms; let v, last; do { try { v = await f(); if (v) return v; } catch (e) { last = e; } await wait(100); } while (Date.now() < end); throw new Error('Timed out: ' + what + (last ? ' (' + last.message + ')' : '')); };
const check = (what, ok, more) => { if (!ok) throw new Error('FAILED: ' + what + (more === undefined ? '' : ' ' + JSON.stringify(more))); console.log('ok   ' + what); };
const ps = script => { const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('PowerShell: ' + r.stderr + r.stdout); return r.stdout.trim(); };

/* Fills in the open Windows file dialog: sets the file name and presses the default button (or Cancel). */
const dialog = (file, id = 1) => ps(`$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class W {
  delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, P p, IntPtr l);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  static bool Is(IntPtr h, string c) { var s = new StringBuilder(99); GetClassName(h, s, 99); return IsWindowVisible(h) && s.ToString() == c; }
  public static IntPtr Edit(IntPtr d) { IntPtr r = IntPtr.Zero; EnumChildWindows(d, (h, l) => { if (r == IntPtr.Zero && Is(h, "Edit")) r = h; return true; }, IntPtr.Zero); return r; }
  public static IntPtr Dialog() { IntPtr r = IntPtr.Zero; EnumWindows((h, l) => { if (Is(h, "#32770") && Edit(h) != IntPtr.Zero) r = h; return true; }, IntPtr.Zero); return r; }
}
'@
for ($i = 0; $i -lt 100 -and ($d = [W]::Dialog()) -eq 0; $i++) { Start-Sleep -Milliseconds 100 }
if ($d -eq 0) { throw 'no file dialog' }
Start-Sleep -Milliseconds 700
$e = [W]::Edit($d)
[void][W]::SendMessage($e, 0xB1, 0, -1) # select all, then type
foreach ($c in '${file}'.ToCharArray()) { [void][W]::SendMessage($e, 0x102, [int]$c, 1) }
Start-Sleep -Milliseconds 300
[void][W]::PostMessage([W]::GetDlgItem($d, ${id}), 0xF5, 0, 0)
for ($i = 0; $i -lt 50 -and [W]::Dialog() -ne 0; $i++) { Start-Sleep -Milliseconds 100 }
if ([W]::Dialog() -ne 0) { throw 'the file dialog did not close' }`);

/* What is on the screen when something goes wrong: window texts, the web view's command line, a screenshot. */
const diagnose = () => ps(`Get-Process Hexstead -ErrorAction SilentlyContinue | ForEach-Object { "Hexstead pid $($_.Id) window '$($_.MainWindowTitle)'" }
Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine }
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$all = [Windows.Automation.Condition]::TrueCondition
foreach ($p in Get-Process Hexstead -ErrorAction SilentlyContinue) {
  $c = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ProcessIdProperty, $p.Id)
  [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $c) | ForEach-Object { $_.FindAll('Descendants', $all) } | Select-Object -First 40 | ForEach-Object { "  $($_.Current.ClassName): $($_.Current.Name)" }
}
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height
[Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $b.Size); $i.Save('${path.join(out, 'failure.png')}')`);

async function attach(port, part) {
  const t = await until('page', async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url.includes(part)), 25000);
  const ws = new WebSocket(t.webSocketDebuggerUrl), open = new Map(); let n = 0;
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (open.has(d.id)) { open.get(d.id)(d); open.delete(d.id); } };
  const send = (method, params) => new Promise(r => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async js => { const { result: r } = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(js.slice(0, 80) + ': ' + (r.exceptionDetails.exception.description || r.exceptionDetails.text)); return r.result.value; };
  await until('game loaded', () => run('!!window.HexsteadDebug'));
  return { ws, run, shot: async f => fs.writeFileSync(path.join(out, f), Buffer.from((await send('Page.captureScreenshot', {})).result.data, 'base64')) };
}
async function start(more = '') {
  const p = spawn(exe, [], { env: { ...process.env, HEXSTEAD_BROWSER_ARGS: '--remote-debugging-port=' + port + more }, stdio: 'ignore' });
  p.on('exit', c => { p.code = c; }); const g = await attach(port, 'index.html');
  return { ...g, p,
    close: async () => { ps(`if (-not (Get-Process -Id ${p.pid}).CloseMainWindow()) { throw 'no window' }`); await until('exit', () => p.code !== undefined); g.ws.close(); return p.code; } };
}
const click = a => `document.querySelector('[data-a="${a}"]').click()`;
const text = 'document.body.innerText', state = 'JSON.stringify(Progress.D)';

(async () => {
  if (fs.existsSync(save)) throw new Error(save + ' exists. This test would change your progress, so it stops here.');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'Export mit Ümläut.json'), changed = path.join(out, 'import.json');

  const hosts = l => fs.appendFileSync(path.join(process.env.SystemRoot, 'System32', 'drivers', 'etc', 'hosts'), `\r\n127.0.0.1 ${l}\r\n`); // only on GitHub, on a machine that is thrown away
  if (process.env.GITHUB_ACTIONS) hosts('hexstead.hexstead.workers.dev'); // the test must not show up on the real friends server
  let g = await start();
  check('first start without a save', await g.run('window.__SAVE__ === undefined'));
  check('nothing is loaded from the network', await g.run(`new Promise(r => { const i = new Image(); i.onload = () => r(false); i.onerror = () => r(true); i.src = 'https://github.com/favicon.ico'; })`));
  await g.shot('1-start.png');
  check('asks for a name first', await g.run(`!!document.querySelector('.welcome')`)); await g.run(`document.querySelector('#nm').value = 'Jörg ✓'; ` + click('name:save'));
  check('the name is in the save file', await until('save.json', () => fs.existsSync(save) && JSON.parse(fs.readFileSync(save, 'utf8')).name === 'Jörg ✓'));
  await g.run(`Progress.D.setup.shape = 'narrows'; Progress.D.setup.limit = 9; Progress.D.settings.speed = 'instant'; Progress.save()`);
  await g.run(fs.readFileSync(path.join(root, 'tools', 'uitest.js'), 'utf8'));
  const played = await g.run('uiPlay(1, 1, 3)');
  check('played to turn ' + played.stopped, played.stopped >= 3 && !played.errs.length, played);
  await g.shot('2-game.png');
  const turn = await g.run('HexsteadDebug.G.s.turn');

  await g.run(`HexsteadDebug.go('settings')`);
  check('playing alone does not connect to the friends server', await g.run(`Hub.state === 'off' && Hub.server === 'hexstead.hexstead.workers.dev'`));
  await g.run(click('export')); dialog('', 2); await wait(300);
  check('export can be cancelled', !(await g.run(text)).includes('File saved'));
  await g.run(click('export')); dialog(file);
  await until('message after export', async () => (await g.run(text)).includes('File saved'));
  check('export writes the progress', fs.readFileSync(file, 'utf8') === await g.run(state));

  const again = spawn(exe, [], { stdio: 'ignore' }); let second; again.on('exit', c => { second = c; });
  await until('second start ends by itself', () => second !== undefined); check('second start only shows the first window', g.p.code === undefined);

  await g.run(`Progress.D.xp = 77`); // not saved yet: closing has to do it
  const before = await g.run(state);
  check('closes cleanly', await g.close() === 0);
  check('save.json holds everything on closing', fs.readFileSync(save, 'utf8') === before);

  g = await start();
  check('progress is back after reopening', await g.run(state) === before);
  check('and so is the name, without asking again', await g.run(`Progress.D.name === 'Jörg ✓' && !document.querySelector('.welcome') && document.body.innerText.includes('Jörg ✓')`));
  await g.run(click('resume')); check('on the chosen map', await g.run(`HexsteadDebug.G.s.shape === 'narrows' && HexsteadDebug.G.s.limit === 9`));
  check('the game goes on at the same turn', await g.run('HexsteadDebug.G.s.turn') === turn && await g.run('HexsteadDebug.view') === 'game');
  await g.shot('3-reopened.png');

  fs.writeFileSync(changed, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), name: 'Import ß', xp: 500 }));
  await g.run(`HexsteadDebug.go('settings')`);
  await g.run(click('import')); dialog(changed);
  await until('question before replacing', () => g.run(`!!document.querySelector('[data-a="importgo"]')`));
  await g.run(click('importgo'));
  check('import replaces the progress', await g.run(`Progress.D.name + Progress.D.xp`) === 'Import ß500');
  await g.shot('4-imported.png');
  await g.close();
  g = await start();
  check('imported progress is back after reopening', await g.run(`Progress.D.name + Progress.D.xp`) === 'Import ß500');
  await g.close();

  /* a game with a friend: the exe hosts, Edge with the browser version joins */
  g = await start();
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].map(d => path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(f => fs.existsSync(f)), dir = path.join(out, 'edge');
  const e = spawn(edge, ['--headless=new', '--no-first-run', '--remote-debugging-port=9444', '--user-data-dir=' + dir, 'file:///' + path.join(root, 'windows', 'Hexstead.html').replace(/\\/g, '/').replace(/ /g, '%20')], { stdio: 'ignore' }), f = await attach(9444, 'Hexstead.html');
  const type = (q, t) => `(() => { const e = document.querySelector('${q}'); e.value = ${JSON.stringify(t)}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`, value = q => `(document.querySelector('${q}') || {}).value`;
  const found = await g.run(`(async () => { const o = {}; for (const stun of [false, true]) { const L = new Net.Link({ stun }); await L.invite({ n: 'x' }); o[stun] = (await Net.decode(L.code)).data.sdp.match(/a=candidate.*/g).map(l => l.split(' ')).map(l => l[7] + (/\\.local$/.test(l[4]) ? ' hidden' : '')); L.close(); } return o; })()`);
  console.log('     addresses found', JSON.stringify(found)); check('invites hold the real address, and no outside address without the helper', found.false.length && found.false.every(t => t === 'host'), found); check('the address helper can be reached', found.true.includes('srflx'), found);
  for (const [x, n] of [[g, 'Wirt'], [f, 'Gast']]) await x.run(`Progress.D.name = '${n}'; Progress.D.settings.speed = 'instant'; HexsteadDebug.go('friends'); ` + fs.readFileSync(path.join(root, 'tools', 'friends-play.js'), 'utf8'));
  await g.run(click('f:invite:0')); await f.run(type('#fc-j', await until('invite', () => g.run(value('#fc-i0'))))); const answer = await until('answer', () => f.run(value('#fc-g')));
  ps(`Set-Clipboard -Value '${answer}'`); await g.run(click('f:paste:fc-a0')); await until('connected after using the Paste button', () => g.run(`!!document.querySelector('.here')`)); check('the exe and Edge are linked', true);
  await g.run(click('f:shape:crescent') + ';' + click('f:limit:9')); await until('the guest sees map and limit', () => f.run(`/Crescent.*9 or more cards/s.test(document.body.innerText)`)); await g.shot('5-table.png'); await g.run(click('f:start')); const mid = await Promise.all([g.run('netPlay(2, 6)'), f.run('netPlay(2, 6)')]); await g.shot('6-friends.png');
  const ends = await Promise.all([g.run('netPlay(2)'), f.run('netPlay(2)')]); check('a game with a friend to the end', [...mid, ...ends].every(x => !x.errs.length), ends); await wait(300);
  const rating = x => x.run('JSON.stringify([Progress.D.friends.rating, Progress.D.friends.n])'), r1 = JSON.parse(await rating(g)), r2 = JSON.parse(await rating(f)); check('both sides booked the same result', r1[1] === 1 && r2[1] === 1 && r1[0] + r2[0] === 2000 && r1[0] !== 1000, [r1, r2]);
  await g.shot('7-review.png'); await g.close(); await until('Edge notices that the exe is closed', () => f.run(`HexsteadDebug.F.S.L.state === 'lost'`)); f.ws.close(); e.kill();
  g = await start(); check('rating and result are back after reopening', JSON.stringify(r1) === await rating(g) && await g.run('Progress.D.games.some(x => x.net && x.net[0] === "Gast")')); await g.close();

  /* the friends list: the real server code under a workers.dev name on this computer. Changes the hosts file, so only on GitHub. */
  if (process.env.GITHUB_ACTIONS) { const name = 'hexstead-test.workers.dev', flags = ['--ignore-certificate-errors', '--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets']; hosts(name);
    const log = fs.openSync(path.join(out, 'server.log'), 'w'); spawn('npx wrangler dev --ip 127.0.0.1 --port 443 --local-protocol https', { cwd: path.join(root, 'server'), shell: true, stdio: ['ignore', log, log] });
    await until('friends server', () => new Promise(r => { const q = require('https').get({ host: '127.0.0.1', port: 443, rejectUnauthorized: false }, a => { a.resume(); r(a.statusCode === 200); }); q.on('error', () => r(false)); }), 60000);
    g = await start(' ' + flags.join(' ')); const e = spawn(edge, ['--headless=new', '--no-first-run', '--remote-debugging-port=9445', '--user-data-dir=' + dir + '2', ...flags, 'file:///' + path.join(root, 'windows', 'Hexstead.html').replace(/\\/g, '/').replace(/ /g, '%20')], { stdio: 'ignore' }), f = await attach(9445, 'Hexstead.html');
    await f.run(`Progress.rename('Freund'); Hub.use('${name}'); HexsteadDebug.go('friends')`); await g.run(`HexsteadDebug.go('settings'); document.querySelector('#fc-s').value = '${name}'; ` + click('hub')); await until('the exe reaches the friends server', () => g.run(`Hub.state === 'on'`)); check('the exe reaches the friends server', true);
    await f.run(`HexsteadDebug.F.input('fc-f', ${JSON.stringify(await g.run('Hub.code()'))})`); await until('request', () => g.run('Hub.asks.length === 1')); await g.run(`HexsteadDebug.go('friends')`); await g.run(`document.querySelector('[data-a^="f:agree"]').click()`); await until('both online', async () => await g.run(`!!document.querySelector('.frow .dot.on')`) && await f.run(`!!document.querySelector('.frow .dot.on')`)); check('friends after one code', true); await g.shot('8-friends-list.png');
    await g.run(`document.querySelector('[data-a^="f:ring"]').click()`); await until('invite', () => f.run(`!!document.querySelector('.call')`)); await f.run(click('f:yes')); await until('linked', () => g.run(`!!document.querySelector('.here')`), 40000); check('invited and linked without a code', true); await g.close(); f.ws.close(); e.kill();
    g = await start(' ' + flags.join(' ')); await until('online again by itself', () => g.run(`Hub.state === 'on' && Progress.D.friends.list[0].name === 'Freund'`)); check('the friends list is back after reopening', true); await g.close(); }

  fs.writeFileSync(save, '{"v":1,"xp":');
  g = await start();
  check('a damaged save is kept', fs.readdirSync(folder).some(f => f.startsWith('save-damaged-')) && await g.run('window.__SAVE__ === undefined'));
  await g.close();
  fs.rmSync(folder, { recursive: true });
  console.log('All checks passed.'); process.exit(0);
})().catch(e => { try { console.log(diagnose()); } catch (x) { console.log(x.message); }
  console.log((process.env.GITHUB_ACTIONS ? '::error::' : '') + e.message.replace(/\r?\n/g, ' | ')); process.exit(1); });
