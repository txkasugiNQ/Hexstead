/* Hexstead progress: XP, levels, daily tasks, skills, history. Saved locally only. */
(function (root) {
'use strict';
const KEY = 'hexstead-save';
const fresh = () => ({ v: 1, name: 'You', xp: 0, skills: {}, games: [], reviews: [], daily: null, streak: { n: 0, last: null, best: 0 }, totals: { drills: 0 }, drillBest: {},
  settings: { sound: true, speed: 'normal', coach: 'live', offers: true, helper: 'ask', online: true }, setup: { bots: [1, 1, 1], map: 'balanced', shape: 'classic', limit: 8, target: 10, dice: 'random' }, game: null, mistakes: [], mastered: 0, reports: [],
  /* friends: own id and rating, people met; key: secret for the friends server, addr: public address made from it, list: { a: address, name, id }, ignored: addresses that were turned down; hosted: the unfinished game run here; table: own notes on the unfinished game with friends; pending: results that did not reach a player yet */
  friends: { key: null, addr: null, server: '', list: [], ignored: [], id: null, rating: 1000, n: 0, met: {}, setup: { seats: ['f', 'x', 'x'], map: 'balanced', shape: 'classic', limit: 8, target: 10, dice: 'random' } }, hosted: null, table: null, pending: {} });
let D = fresh();
const native = root.webkit && root.webkit.messageHandlers && root.webkit.messageHandlers.save;
function load() { let raw = null; try { raw = native ? root.__SAVE__ : localStorage.getItem(KEY); if (typeof raw === 'string') raw = JSON.parse(raw); } catch (e) { raw = null; }
  if (valid(raw)) adopt(raw); else { P.D = D; daily(); } }
const valid = r => !!r && r.v === 1 && typeof r.xp === 'number' && Array.isArray(r.games) && Array.isArray(r.reviews) && !!r.totals && !!r.streak;
function adopt(raw) { const f = fresh(); P.oldSave = !raw.mistakes; D = Object.assign(f, raw, { settings: Object.assign(f.settings, raw.settings), setup: Object.assign(f.setup, raw.setup), friends: Object.assign(f.friends, raw.friends, { setup: Object.assign(f.friends.setup, raw.friends && raw.friends.setup) }) }); ['list', 'ignored'].forEach(k => { if (!Array.isArray(D.friends[k])) D.friends[k] = []; }); P.D = D; daily(); }
/* Reads an exported file. Markup is stripped, because parts of a save are shown on the page. */
function parse(text) { let r; try { r = JSON.parse(text, (k, v) => typeof v === 'string' ? v.replace(/[<>]/g, '') : v); } catch (e) { return null; }
  if (!valid(r)) return null; if (r.game) r.game.log = []; if (r.table) r.table.log = []; return r; }
let timer = null;
function save(now) { clearTimeout(timer); const go = () => { const t = JSON.stringify(D); try { if (native) native.postMessage(t); else localStorage.setItem(KEY, t); } catch (e) { D.reviews = D.reviews.slice(0, 2); try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e2) { console.error('save failed', e2); } } }; if (now) go(); else timer = setTimeout(go, 250); }

const need = l => 80 + 40 * (l - 1);
function level(xp) { let l = 1; while (xp >= need(l)) { xp -= need(l); l++; } return { l, into: xp, need: need(l), title: title(l) }; }
const TITLES = [[1, 'Castaway'], [3, 'Homesteader'], [5, 'Pathfinder'], [8, 'Trader'], [12, 'Surveyor'], [16, 'Master Builder'], [21, 'Harbor Warden'], [27, 'Island Steward'], [35, 'Grand Surveyor']];
const title = l => TITLES.filter(t => l >= t[0]).pop()[1];
const nextTitle = l => TITLES.find(t => t[0] > l);

const TASKS = [
  { id: 'play', text: 'Finish a game', goal: 1, ev: 'game', xp: 30, k: 'e' },
  { id: 'win', text: 'Win a game', goal: 1, ev: 'win', xp: 60, k: 'h' },
  { id: 'eight', text: 'Reach 8 points or more in a game', goal: 1, ev: 'eight', xp: 35, k: 'm' },
  { id: 'hardbot', text: 'Finish a game with a Skilled or Expert bot', goal: 1, ev: 'hardbot', xp: 40, k: 'm' },
  { id: 'acc', text: 'Finish a game with a decision score of 80+', goal: 1, ev: 'acc80', xp: 45, k: 'h' },
  { id: 'open', text: 'Score 85+ on both opening settlements in one game', goal: 1, ev: 'open85', xp: 45, k: 'h' },
  { id: 'cities', text: 'Build 3 cities', goal: 3, ev: 'city', xp: 35, k: 'm' },
  { id: 'roads', text: 'Make 5 roads rated Good or better', goal: 5, ev: 'goodroad', xp: 30, k: 'm' },
  { id: 'trade', text: 'Complete 3 trades with other players', goal: 3, ev: 'trade', xp: 25, k: 'e' },
  { id: 'bandit', text: 'Make 2 bandit moves rated Great or better', goal: 2, ev: 'greatbandit', xp: 30, k: 'm' },
  { id: 'drill5', text: 'Solve 5 drills', goal: 5, ev: 'drill', xp: 25, k: 'e' },
  { id: 'drill90', text: 'Score 90+ on 3 drills', goal: 3, ev: 'drill90', xp: 35, k: 'm' },
  { id: 'island', text: 'Finish today’s island', goal: 1, ev: 'island', xp: 45, k: 'm' },
  { id: 'award', text: 'Hold the Long Road or Top Patrol at the end of a game', goal: 1, ev: 'award', xp: 40, k: 'h' }
];
const today = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayPlus = n => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
const daySeed = d => { let h = 2166136261; for (const c of 'hexstead' + d) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
const dayGap = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
function daily() { const t = today(); if (D.daily && D.daily.date === t) return D.daily;
  const r = { rng: daySeed(t) }, one = k => { const l = TASKS.filter(x => x.k === k); return l[Math.floor(root.HX.rnd(r) * l.length)]; };
  D.daily = { date: t, tasks: ['e', 'm', 'h'].map(k => ({ id: one(k).id, n: 0, done: false })), bonus: false, island: false };
  if (D.streak.last && dayGap(D.streak.last, t) > 1) D.streak.n = 0;
  save(); return D.daily; }
const task = id => TASKS.find(t => t.id === id);

/* returns notices to show */
function track(ev, n) { const out = [], d = daily(); 
  d.tasks.forEach(t => { const T = task(t.id); if (t.done || T.ev !== ev) return; t.n = Math.min(T.goal, t.n + (n || 1));
    if (t.n >= T.goal) { t.done = true; out.push({ kind: 'task', text: T.text, xp: T.xp }); addXP(T.xp, out);
      if (D.streak.last !== d.date) { D.streak.n = D.streak.last && dayGap(D.streak.last, d.date) === 1 ? D.streak.n + 1 : 1; D.streak.last = d.date; D.streak.best = Math.max(D.streak.best, D.streak.n); } } });
  if (!d.bonus && d.tasks.every(t => t.done)) { d.bonus = true; out.push({ kind: 'task', text: 'All daily tasks done', xp: 50 }); addXP(50, out); }
  save(); return out; }
function addXP(x, out) { const a = level(D.xp).l; D.xp += x; const b = level(D.xp); if (b.l > a && out) out.push({ kind: 'level', l: b.l, title: b.title, newTitle: title(a) !== b.title }); save(); }
function skill(cat, q) { const a = D.skills[cat] = D.skills[cat] || []; a.push(q); if (a.length > 40) a.shift(); }
const skillAvg = c => { const a = D.skills[c]; return a && a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; };
/* Own mistakes come back as drills: solve once, then again two days later, and it is mastered. */
function addMistake(m) { if (D.mistakes.some(x => x.st === m.st)) return; D.mistakes.push(Object.assign({ id: Date.now() + '-' + D.mistakes.length, date: today(), due: today(), hits: 0, tried: 0 }, m)); if (D.mistakes.length > 50) D.mistakes.shift(); save(); }
const dueMistakes = () => D.mistakes.filter(x => x.due <= today()).sort((x, y) => x.tried - y.tried || x.was - y.was);
function solveMistake(id, ok) { const x = D.mistakes.find(q => q.id === id); if (!x) return ''; x.tried++; let r = 'again';
  if (!ok) x.hits = 0; else if (++x.hits >= 2) { D.mistakes = D.mistakes.filter(q => q !== x); D.mastered++; r = 'mastered'; } else { x.due = dayPlus(2); r = 'later'; }
  save(); return r; }
function report(x) { D.reports.push(Object.assign({ id: Date.now(), date: today() }, x)); if (D.reports.length > 40) D.reports.shift(); save(true); }
/* ---------- friends ---------- */
function me() { const f = D.friends; if (!f.id) { f.id = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join(''); save(true); } return { id: f.id, name: D.name, r: f.rating, n: f.n }; }
/* Books one finished game. seats, pts and winner count from the own player (0). Returns the rating change. */
function friendGame(seats, pts, winner) { const f = D.friends, dr = root.Rooms.rate(seats, pts, winner), val = i => i === winner ? 1e6 : pts[i];
  seats.forEach((q, i) => { if (!i || !q.id) return; const m = f.met[q.id] = Object.assign({ n: 0, up: 0, down: 0 }, f.met[q.id]); m.name = q.name; m.n++; m.r = q.r + dr[i]; m.last = today(); if (val(0) > val(i)) m.up++; if (val(0) < val(i)) m.down++; });
  f.rating += dr[0]; f.n++; save(); return dr[0]; }
/* The name belongs to this copy of the game: asked for once at the first start, then kept, also when everything else is reset. */
const named = () => !!D.name && D.name !== 'You';
function rename(t) { t = String(t).replace(/[<>"&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim(); if (!t || t.toLowerCase() === 'you') return false; D.name = t; save(true); return true; }
function reset() { const g = D.settings, n = D.name; D = fresh(); D.settings = g; D.name = n; P.D = D; daily(); save(true); }
const P = root.Progress = { load, save, level, nextTitle, TASKS, task, daily, today, daySeed, track, addXP, skill, skillAvg, reset, D, parse, adopt, addMistake, dueMistakes, solveMistake, report, me, friendGame, named, rename };
})(typeof globalThis !== 'undefined' ? globalThis : this);
