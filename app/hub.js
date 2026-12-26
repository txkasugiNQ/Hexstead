/* Hexstead friends list: the line to the friends server (server/worker.js). It shows who is online and carries invites, never moves.
   It connects once Friends was opened, not for people who only play alone. Knows nothing about the page or the game. */
(function (root) {
'use strict';
const P = root.Progress, SERVER = typeof root.HEXSTEAD_HUB === 'string' ? root.HEXSTEAD_HUB : 'hexstead.hexstead.workers.dev'; // the address every copy starts with (HEXSTEAD_HUB is for the tests); a friend code or the settings can name another one
const WAIT = [2000, 4000, 8000, 15000, 30000, 60000], PING = 25000, MOST = 60;
let ws = null, state = 'off', on = {}, tries = 0, want = false, timer = null, beat = null, heard = 0;
const O = root.Hub = { change: () => {}, message: () => {}, asks: [], get server() { return server(); }, get state() { return state; } }; // state: off, linking, on, away (no answer, tries again), double (opened elsewhere)

/* Only Cloudflare's workers.dev names, the Windows app cannot look up any other. 127.0.0.1 is for the tests. */
function tidy(t) { const h = String(t).trim().toLowerCase().replace(/^(https?|wss?):\/\//, '').replace(/\/.*$/, ''); return /^([a-z0-9-]{1,63}\.){1,3}workers\.dev$/.test(h) || /^127\.0\.0\.1:\d+$/.test(h) ? h : null; }
const F = () => P.D.friends, server = () => F().server || SERVER, address = a => typeof a === 'string' && /^[0-9a-f]{20}$/.test(a);
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');
const list = () => F().list, find = a => list().find(f => f.a === a), byId = id => id && list().find(f => f.id === id);
const shown = () => list().map(f => f.a), changed = () => O.change();
function put(m) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; }

function start() { clearTimeout(timer); drop(); on = {}; O.asks = []; if (!server() || !P.D.settings.online || !P.named() || !(want || F().addr || list().length)) { state = 'off'; return changed(); }
  if (!F().key) { F().key = hex(32); P.save(true); } state = 'linking'; let w; try { w = ws = new WebSocket((/^127/.test(server()) ? 'ws://' : 'wss://') + server() + '/v1'); } catch (e) { return later(); } const slow = setTimeout(() => { if (ws === w && state !== 'on') { drop(); later(); } }, 12000);
  w.onopen = () => { if (ws === w) put({ t: 'in', key: F().key, name: P.D.name, friends: shown() }); };
  w.onmessage = e => { if (ws !== w) return; heard = Date.now(); if (e.data === 'pong') return; const m = root.Net.clean(e.data); if (m && typeof m === 'object') got(m); };
  w.onclose = e => { clearTimeout(slow); if (ws !== w) return; ws = null; clearInterval(beat); if (e.code === 4001) { state = 'double'; on = {}; O.asks = []; changed(); } else later(); }; changed(); }
function drop() { clearInterval(beat); if (!ws) return; const w = ws; ws = null; w.onclose = w.onmessage = w.onopen = null; try { w.close(); } catch (e) {} }
function later() { on = {}; O.asks = []; state = 'away'; clearTimeout(timer); timer = setTimeout(start, WAIT[Math.min(tries++, WAIT.length - 1)]); changed(); }
function got(m) {
  if (m.t === 'you' && address(m.a)) { F().addr = m.a; P.save(); tries = 0; state = 'on'; heard = Date.now(); clearInterval(beat); const w = ws; beat = setInterval(() => { if (ws !== w) return; if (Date.now() - heard > PING * 2.5) { drop(); later(); } else try { w.send('ping'); } catch (e) {} }, PING); changed(); }
  else if (m.t === 'list' && Array.isArray(m.on) && Array.isArray(m.ask)) { const ok = l => l.filter(x => x && address(x.a)).map(x => ({ a: x.a, n: String(x.n).slice(0, 14) || 'Friend' })); on = {}; ok(m.on).forEach(x => { on[x.a] = true; const f = find(x.a); if (f && f.name !== x.n) { f.name = x.n; P.save(); } }); O.asks = ok(m.ask).filter(x => !F().ignored.includes(x.a)); changed(); }
  else if (m.t === 'from' && find(m.a) && m.m && typeof m.m === 'object') O.message(m.a, m.m); else if (m.t === 'gone' && find(m.a)) { delete on[m.a]; changed(); } }

const tell = () => { P.save(true); put({ t: 'set', name: P.D.name, friends: shown() }); changed(); };
/* '' when it worked, otherwise the reason */
function add(a, name) { if (a === F().addr) return 'This is your own code. Send it to your friend, and paste theirs here.'; if (find(a)) return `${name} is already on your list.`; if (list().length >= MOST) return `Your list is full (${MOST} friends).`; F().ignored = F().ignored.filter(x => x !== a); list().push({ a, name: String(name).slice(0, 14) || 'Friend', id: null }); O.asks = O.asks.filter(x => x.a !== a); tell(); return ''; }
function remove(a) { F().list = list().filter(f => f.a !== a); ignore(a); delete on[a]; tell(); }
function ignore(a) { if (!F().ignored.includes(a)) F().ignored = F().ignored.concat(a).slice(-200); O.asks = O.asks.filter(x => x.a !== a); P.save(); changed(); }
function use(t) { const h = t ? tidy(t) : ''; if (h === null) return false; F().server = h; F().addr = null; P.save(true); tries = 0; want = true; start(); return true; }
function open() { if (want) return; want = true; if (state === 'off') start(); } // Friends was opened

/* A friend code never changes: it holds the address of a copy, its name and the server where it can be found. */
const code = () => F().addr && server() ? `HEXFRIEND1 ${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([F().addr, server(), P.D.name])))).replace(/=+$/, '')}.` : '';
function read(text) { const m = /HEXFRIEND1\s*([\sA-Za-z0-9+/]+)\./.exec(String(text)); if (!m) return null; try { const d = root.Net.clean(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\s/g, '')), c => c.charCodeAt(0)))), s = tidy(d[1]); return address(d[0]) && s ? { a: d[0], server: s, name: String(d[2]).slice(0, 14) } : null; } catch (e) { return null; } }

Object.assign(O, { start, open, stop: () => { clearTimeout(timer); drop(); state = 'off'; }, send: (a, m) => !!on[a] && put({ t: 'to', a, m }), online: a => !!on[a], find, byId, add, remove, ignore, use, tidy, code, read, tell });
})(typeof globalThis !== 'undefined' ? globalThis : this);
