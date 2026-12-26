/* Hexstead interface and game loop. */
(function () {
'use strict';
const X = HX, C = Coach, P = Progress, B = Board, F = Friends, RES = X.RES, sum = X.sum, $ = q => document.querySelector(q);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ic = B.icon, NM = ['Mara', 'Otto', 'Ines', 'Teo', 'Runa', 'Pia', 'Bjarne', 'Lio'], cap = t => t[0].toUpperCase() + t.slice(1);
const CARD = { knight: ['Patrol', 'Move the bandit and steal a card. Most patrols (3+) holds Top Patrol, worth 2 points.'], vp: ['Landmark', 'Worth 1 point. Stays hidden from the others.'], roads: ['Road Crew', 'Build 2 roads for free.'], plenty: ['Windfall', 'Take any 2 resources from the bank.'], monopoly: ['Embargo', 'Name a resource. Everyone hands you all of theirs.'] };
const COSTS = { road: 'wood, brick', settle: 'wood, brick, sheep, wheat', city: '2 wheat, 3 ore', dev: 'sheep, wheat, ore' };
let view = 'home', G = null, Rv = null, Dr = null, tm = null, Rp = null, Im = null;

/* ---------- sound ---------- */
let ac = null;
function snd(k) { if (!P.D.settings.sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime;
  const tone = (f, at, d, v, ty) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = ty || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + .008); g.gain.exponentialRampToValueAtTime(.0001, t + at + d); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d); };
  if (k === 'place') { tone(210, 0, .12, .13, 'triangle'); tone(320, .04, .1, .07); } else if (k === 'roll') [0, .06, .13, .2].forEach((a, i) => tone(500 - i * 60, a, .05, .05, 'square')); else if (k === 'turn') { tone(520, 0, .16, .07); tone(690, .1, .22, .07); } else if (k === 'win') [440, 554, 659, 880].forEach((f, i) => tone(f, i * .12, .35, .08)); else if (k === 'bad') tone(140, 0, .25, .1, 'sawtooth'); else if (k === 'good') { tone(700, 0, .1, .05); tone(1050, .07, .18, .05); } } catch (e) {} }

/* ---------- shell ---------- */
function toast(html, cls) { const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.innerHTML = html; $('#toasts').append(d); setTimeout(() => d.classList.add('out'), 3600); setTimeout(() => d.remove(), 4000); }
function notify(l) { l.forEach(n => toast(n.kind === 'level' ? `<b>Level ${n.l}</b>${n.newTitle ? 'You are now a ' + n.title : 'Keep it up'}` : `<b>Task done, +${n.xp} XP</b>${esc(n.text)}`, n.kind)); if (l.length) snd('good'); return l; }
const track = (e, n) => notify(P.track(e, n));
const logo = `<svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><path d="M20 2l16 9v18l-16 9-16-9V11z" fill="#1C4E5B"/><path d="M11 27V17l9-7 9 7v10z" fill="#fff"/><path d="M17 27v-7h6v7z" fill="#E9B949"/></svg>`;
function nav() { const L = P.level(P.D.xp); return `<header class="nav"><button class="brand" data-a="go:home">${logo}<span>Hexstead</span></button><nav>${[['home', 'Play'], ['friends', 'Friends'], ['drill', 'Drills'], ['progress', 'Progress'], ['help', 'Rules'], ['settings', 'Settings']].map(([k, n]) => `<button data-a="go:${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('')}</nav><div class="lv" title="${L.into} of ${L.need} XP"><b>${L.l}</b><div><span>${P.named() ? `${esc(P.D.name)}<em>${L.title}</em>` : L.title}</span><i><u style="width:${L.into / L.need * 100}%"></u></i></div></div></header>`; }
const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-a="${name}:${v}" class="${String(val) === String(v) ? 'on' : ''}" aria-pressed="${String(val) === String(v)}">${t}</button>`).join('')}</div>`;
/* what a game can be set to, for bots and for friends */
const limitText = l => l ? `On a 7, everyone with ${l} or more cards discards half.` : 'Nobody has to discard on a 7.';
const rules = (k, S) => `<div class="optrow maprow"><label>Map</label><div class="maps" role="group">${Object.keys(X.SHAPES).map(m => `<button data-a="${k}shape:${m}" class="${S.shape === m ? 'on' : ''}" aria-pressed="${S.shape === m}">${B.mini(m)}<span>${X.SHAPES[m].name}</span></button>`).join('')}</div></div><p class="tip opt">${X.SHAPES[X.shapeOf(S.shape)].about}</p>
    <div class="optrow"><label>Land and numbers</label>${seg(k + 'map', S.map, [['balanced', 'Balanced'], ['random', 'Wild']])}</div><div class="optrow"><label>Points to win</label>${seg(k + 'target', S.target, [[8, '8'], [10, '10'], [12, '12']])}</div><div class="optrow"><label>Dice</label>${seg(k + 'dice', S.dice, [['random', 'Random'], ['balanced', 'Even spread']])}</div>
    <div class="optrow"><label>Discard on a 7</label>${seg(k + 'limit', S.limit, X.LIMITS.map(l => [l, l ? l + '+' : 'Never']))}</div><p class="tip opt">${limitText(S.limit)}${S.limit === 8 ? ' This is the usual rule.' : ''}</p>`;
const gradeOf = q => C.label(q)[2];
const badge = (q, big) => `<span class="score g-${gradeOf(q)}${big ? ' big' : ''}">${q}</span>`;

function render() {
  const app = $('#app'), ae = document.activeElement, typing = ae && /^(rpt|fc-\w+|nm)$/.test(ae.id) ? { id: ae.id, v: ae.value, a: ae.selectionStart, b: ae.selectionEnd } : null; document.body.dataset.view = view; paint();
  const sc = app.querySelector('.feed'), keep = sc ? sc.scrollTop : 0;
  app.innerHTML = !P.named() ? welcome() : view === 'game' ? gameView() : nav() + `<main class="${view}">` + ({ home, friends: F.page, drill: drillView, progress: progressView, review: reviewView, help: helpView, settings: settingsView })[view]() + '</main>';
  if (typing) { const t = document.getElementById(typing.id); if (t) { if (t.id === 'nm' || t.id === 'fc-s') t.value = typing.v; t.focus(); t.setSelectionRange(typing.a, typing.b); } }
  if (keep && view === 'review') { const n = app.querySelector('.feed'); if (n) n.scrollTop = keep; }
}
const paint = () => { const [seat, n] = view === 'game' && G && G.net ? [G.seat, G.s.n] : view === 'review' && Rv && Rv.net ? [Rv.net.seat, Rv.p.length] : [0, 4]; B.tint(seat, n); };
function go(v) { clearTimeout(tm); if (G && G.net && v !== 'game') { persist(); F.leave(); G = null; } view = v; Rp = null; settingsView.rename = false; if (v !== 'settings') Im = null; if (v === 'drill' && (!Dr || Dr.kind === 'mistakes')) newDrill(Dr ? 'mistakes' : 'opening'); if (v === 'friends') Hub.open(); render(); if (v === 'game') tick(); window.scrollTo(0, 0); }

/* ---------- name: asked once at the first start, shown everywhere afterwards ---------- */
function welcome() { return `<main class="welcome"><section class="setup">${logo}<h1>Welcome to Hexstead</h1><p class="lead">What is your name? Your friends see it at the table, and your games, rating and level are saved under it on this computer. You only enter it once.</p><div class="row"><input id="nm" maxlength="14" placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false"><button class="btn pri" data-a="name:save">Save name</button></div></section></main>`; }
function nameBox() { return settingsView.rename ? `<div class="optrow"><label for="nm">Your name</label><input id="nm" maxlength="14" value="${esc(P.D.name)}"><button class="btn pri" data-a="name:save">Save</button><button class="btn ghost" data-a="name:keep">Cancel</button></div><p class="tip">Friends keep their record against you, also under a new name.</p>` : `<div class="optrow"><label>Your name</label><b>${esc(P.D.name)}</b><button class="link" data-a="name:edit">Change</button></div>`; }

/* ---------- home ---------- */
function home() {
  const S = P.D.setup, d = P.daily(), g = P.D.game;
  const resume = g ? `<section class="resume"><div><b>Game in progress</b><span>${X.vp(g.s, 0)} of ${g.s.target} points, round ${Math.max(1, Math.ceil(g.s.turn / g.s.n))}</span></div><button class="btn pri" data-a="resume">Continue</button><button class="btn ghost" data-a="drop">Discard</button></section>` : '';
  const bots = [0, 1, 2].map(i => { const v = S.bots[i]; return `<div class="botrow"><i class="chip" style="background:${B.PCOL[i + 1]}"></i><span>Opponent ${i + 1}</span>${seg('bot' + i, v == null ? 'x' : v, [[0, 'Rookie'], [1, 'Casual'], [2, 'Skilled'], [3, 'Expert']].concat(i === 2 ? [['x', 'None']] : []))}</div>`; }).join('');
  const cats = Object.keys(C.CATS).map(k => { const q = P.skillAvg(k); return `<div class="skill"><span>${C.CATS[k]}</span><i><u style="width:${q || 0}%"></u></i><b>${q == null ? '–' : q}</b></div>`; }).join('');
  const weak = Object.keys(C.CATS).filter(k => (P.D.skills[k] || []).length >= 3).sort((a, b) => P.skillAvg(a) - P.skillAvg(b))[0];
  return `${resume}<div class="cols"><section class="setup"><h1>Settle the island. Learn why you won.</h1><p class="lead">Play a full game against bots. The coach rates your decisions and explains each one.</p>
    ${bots}${rules('', S)}<div class="optrow"><label>Coach</label>${seg('coach', P.D.settings.coach, [['live', 'After every move'], ['after', 'After the game']])}</div>
    <div class="startrow"><button class="btn pri xl" data-a="start">Start game</button><button class="btn xl" data-a="start:island">Play today’s island${d.island ? ' again' : ''}</button><button class="btn xl" data-a="go:friends">Play with friends</button></div></section>
    <aside class="side"><section><h2>Daily tasks <small>${P.D.streak.n ? P.D.streak.n + '-day streak' : 'finish one to start a streak'}</small></h2>${taskList(d)}</section><section><h2>Your skills</h2>${cats}<p class="tip">${weak ? `Lowest right now: ${C.CATS[weak]}. ${({ opening: 'Try the opening drill.', expansion: 'Try the target drill.', cities: 'Try the city drill.', bandit: 'Try the bandit drill.' })[weak] || 'Use hints in your next game to see what the coach would do.'}` : 'Skills fill in as you play games and solve drills.'}</p>${P.dueMistakes().length ? `<p class="tip"><button class="link" data-a="kind:mistakes">Solve ${C.plural(P.dueMistakes().length, 'mistake')} from your games</button></p>` : ''}</section></aside></div>`;
}
const taskList = d => d.tasks.map(t => { const T = P.task(t.id); return `<div class="task ${t.done ? 'done' : ''}"><i class="tick">${t.done ? '✓' : ''}</i><div><span>${T.text}</span>${T.goal > 1 ? `<i class="bar"><u style="width:${t.n / T.goal * 100}%"></u></i>` : ''}</div><b>${T.goal > 1 && !t.done ? t.n + '/' + T.goal : '+' + T.xp + ' XP'}</b></div>`; }).join('') + `<p class="tip">${d.bonus ? 'All done for today. New tasks tomorrow.' : 'Finish all three for 50 extra XP.'}</p>`;

/* ---------- game ---------- */
function start(island) {
  const S = P.D.setup, lv = S.bots.filter(x => x != null), seed = island ? P.daySeed(P.today()) : (Math.random() * 2 ** 31) | 0, pool = NM.slice().sort(() => Math.random() - .5);
  const s = X.newGame({ seed, map: S.map, shape: S.shape, limit: S.limit, target: S.target, dice: S.dice, players: [{ name: P.D.name, bot: null }].concat(lv.map((l, i) => ({ name: pool[i], bot: l }))) });
  G = { s, island: !!island, recs: [], log: [], mem: s.p.map(() => ({})), pin: -1, cities: 0 }; ui(); go('game'); persist();
}
function ui() { Object.assign(G, { mode: null, marks: null, tab: G.tab || 'coach', trade: null, offer: null, disc: null, victim: null, pick: null, hint: null, undo: null, fresh: {}, rolled: 0, gains: {}, busy: false, help: false }); }
function persist() { if (G && G.net) { P.D.table = G.s.phase === 'over' ? null : { gid: G.gid, recs: G.recs, log: G.log.slice(-60) }; P.save(); return; } if (!G || G.s.phase === 'over') P.D.game = null; else P.D.game = { s: G.s, island: G.island, recs: G.recs, log: G.log.slice(-60), pin: G.pin, mem: G.s.p.map(() => ({})), hinted: G.hinted }; P.save(); }
const delay = () => ({ normal: 720, fast: 280, instant: 40 })[P.D.settings.speed];
const nm = p => p === 0 ? 'You' : esc(G.s.p[p].name), who = p => `<b style="color:${B.PCOL[p]}">${nm(p)}</b>`;
const icons = c => c.map((n, r) => n ? `<em>${n > 1 ? n : ''}${ic(RES[r], 16)}</em>` : '').join('');
function say(h) { G.log.push(h); if (G.log.length > 160) G.log.shift(); }

function apply(a) { // applies any action, writes the log and effects
  const r = X.act(G.s, a); if (!r.ok) { toast(esc(r.err), 'warn'); return r; }
  tell(r.ev); return r;
}
function tell(ev) { // writes the log and plays the effects
  G.fresh = {};
  ev.forEach(e => { const w = e.p != null && e.p >= 0 ? who(e.p) : '', v = (you, they) => e.p === 0 ? you : they;
    switch (e.e) {
      case 'settle': say(`${w} built a settlement`); G.fresh.v = e.v; snd('place'); if (G.pin === e.v) G.pin = -1; break;
      case 'road': say(`${w} built a road`); G.fresh.e = e.at; snd('place'); break;
      case 'city': say(`${w} built a city`); G.fresh.v = e.v; snd('place'); break;
      case 'roll': say(`${w} rolled <b>${e.n}</b>`); snd('roll'); G.rolled = e.n; G.gains = {}; setTimeout(() => { if (G) G.rolled = 0; }, 1500); break;
      case 'gain': say(`${w} got ${icons(e.res)}`); G.gains[e.p] = e.res; break;
      case 'discard': say(`${w} discarded ${icons(e.res)}`); break;
      case 'robber': say(`${w} moved the bandit` + (e.who >= 0 ? ` and stole ${e.p === 0 || e.who === 0 ? ic(RES[e.r], 16) : 'a card'} from ${who(e.who)}` : '')); if (e.who === 0) snd('bad'); break;
      case 'dev': say(`${w} bought a charter card` + (e.p === 0 ? `: <b>${CARD[X.DEV[e.c]][0]}</b>` : '')); if (e.p === 0) toast(`<b>${CARD[X.DEV[e.c]][0]}</b>${CARD[X.DEV[e.c]][1]}`); break;
      case 'knight': case 'roads': case 'plenty': case 'monopoly': say(`${w} played <b>${CARD[e.e][0]}</b>` + (e.e === 'plenty' ? ' ' + icons(e.res) : e.e === 'monopoly' ? ` and took ${e.n} ${ic(RES[e.r], 16)}` : '')); break;
      case 'bank': say(`${w} traded ${e.k} ${ic(RES[e.give], 16)} for ${ic(RES[e.get], 16)} at the bank`); break;
      case 'trade': say(`${w} traded ${icons(e.give)} to ${who(e.to)} for ${icons(e.get)}`); break;
      case 'longest': say(e.p >= 0 ? `${w} ${v('take', 'takes')} the <b>Long Road</b> (+2)` : 'Nobody holds the Long Road now'); break;
      case 'army': say(`${w} ${v('take', 'takes')} <b>Top Patrol</b> (+2)`); break;
      case 'turn': if (e.p === 0) snd('turn'); break;
      case 'win': say(`${w} ${v('win', 'wins')} the game`); snd(e.p === 0 ? 'win' : 'bad'); break;
    } });
}
const snap = s => ({ vo: s.vo.slice(), vc: s.vc.slice(), eo: s.eo.slice(), robber: s.robber });
const REPLAY = ['settle', 'road', 'city', 'robber', 'target', 'end'];
function keepMistake(rec) { if (rec.hinted || rec.retry || rec.r.score >= 60 || !rec.st || !rec.a || !REPLAY.includes(rec.a.t)) return;
  setTimeout(() => { try { if (C.replay(JSON.parse(rec.st), rec.a)) P.addMistake({ st: rec.st, a: rec.a, turn: rec.turn, was: rec.r.score, title: rec.r.title }); } catch (e) { console.error('mistake', e); } }, 60); }
function record(s, r, a) {
  if (!r) return; Rp = null; const rec = { turn: s.turn, r, snap: snap(s), a, hinted: !!G.hinted, retry: !!G.retrying, st: JSON.stringify(s) }; if (G.net) { G.recs.push(rec); return; } keepMistake(rec); // with friends the coach only takes notes, see finish()
  G.recs.push(rec); G.hinted = false; G.retrying = false;
  praise(rec).forEach(x => track(x));
  G.marks = P.D.settings.coach === 'live' && r.score < 95 && (r.best || r.chosen) ? 'last' : null; if (P.D.settings.coach === 'live') G.tab = 'coach';
}
const praise = ({ r, hinted, retry }) => hinted || retry ? [] : r.title === 'Road and target' && r.score >= 68 ? ['goodroad'] : r.cat === 'bandit' && r.score >= 84 ? ['greatbandit'] : [];
function human(a) { // every player move goes through here
  if (G.net) return netAct(a);
  const s = G.s, op = s.phase === 'setupV' || s.phase === 'setupE'; let r = null, before = null;
  try { r = C.rate(s, 0, a, G.pin); } catch (e) { console.error('coach', e); }
  if (['settle', 'road', 'city'].includes(a.t)) before = JSON.stringify(s); else if (r || a.t === 'end') before = null;
  const st = r ? X.clone(s) : null, res = apply(a); if (!res.ok) return false;
  Rp = null; if (r) record(st, r, a); else if (a.t !== 'end') G.marks = null;
  if (a.t === 'end' && !r) G.marks = null;
  G.undo = before && !(op && a.t === 'road') && s.phase !== 'over' ? before : null;
  if (a.t === 'city') track('city'); if (a.t === 'trade') track('trade');
  G.mode = null; G.hint = null; if (s.free > 0) G.mode = 'road';
  G.trade = null; persist(); render(); tick(); return true;
}
function actor() { const s = G.s; if (s.phase === 'discard') { const b = s.need.findIndex((x, i) => x && i > 0); return b > 0 ? b : 0; } return s.cur; }
function tick() {
  clearTimeout(tm); if (view !== 'game' || !G || Rp) return; const s = G.s; // the game waits while a coach report is being written
  if (s.phase === 'over') { tm = setTimeout(finish, 900); return; } if (G.net) return; // the host runs the bots
  const p = actor(); if (p === 0) { if (s.phase === 'discard' && !G.disc) { G.disc = [0,0,0,0,0]; render(); } return; }
  if (G.offer) return;
  tm = setTimeout(() => botStep(p), s.phase === 'discard' ? 60 : s.phase[0] === 's' ? delay() * .7 : delay());
}
function botStep(p) {
  const s = G.s, lv = s.p[p].bot; let a;
  try { a = AI.decide(s, p, lv, G.mem[p]); } catch (e) { console.error('bot', e); a = s.phase === 'main' ? { t: 'end' } : null; }
  if (!a) return;
  if (a.t === 'offer') return botOffer(p, a);
  const r = apply(a); if (!r.ok) { console.error('bot move refused', a, r.err); if (s.phase === 'main') apply({ t: 'end' }); }
  G.undo = null; persist(); render(); tick();
}
function botOffer(p, a) {
  const s = G.s, m = G.mem[p]; say(`${who(p)} offers ${icons(a.give)} for ${icons(a.get)}`);
  if (P.D.settings.offers && X.has(s.p[0].res, a.get) && m.asked !== s.turn) { m.asked = s.turn; G.offer = { p, give: a.give, get: a.get }; snd('turn'); render(); return; }
  otherBots(p, a); render(); tick();
}
function otherBots(p, a) { const s = G.s; for (let k = 1; k < s.n; k++) { const q = (p + k) % s.n; if (q !== 0 && AI.wantsTrade(s, q, p, a.get, a.give, s.p[q].bot)) { apply({ t: 'trade', to: q, give: a.give, get: a.get }); persist(); return; } } }
function answer(yes) {
  const o = G.offer, s = G.s; if (!o) return; if (G.net) return netAct({ t: 'answer', oid: o.id, yes }); G.offer = null; const act = { t: 'answer', yes, from: o.p, give: o.get, get: o.give }; const r = C.rateTrade(s, 0, o.p, o.get, o.give, !yes), st = X.clone(s);
  if (yes) { if (apply({ t: 'trade', to: 0, give: o.give, get: o.get }).ok) { record(st, r, act); track('trade'); } } else { if (r.score < 40) record(st, r, act); otherBots(o.p, o); }
  persist(); render(); tick();
}
/* player's own trade offers */
function propose() {
  const s = G.s, t = G.trade; if (G.net) { t.edited = false; return netAct({ t: 'offer', give: t.give, get: t.get }); } G.busy = true; t.replies = 'wait'; render();
  setTimeout(() => { if (!G || G.trade !== t) return; G.busy = false; const key = q => q + '|' + t.give + '|' + t.get; G.no = G.no && G.no.turn === s.turn ? G.no : { turn: s.turn };
    t.replies = s.p.map((_, q) => q).slice(1).map(q => { const lv = s.p[q].bot; if (!X.has(s.p[q].res, t.get)) return { q, ok: false, why: 'does not have that' };
      if (!(key(q) in G.no)) G.no[key(q)] = !AI.wantsTrade(s, q, 0, t.get, t.give, lv); if (!G.no[key(q)]) return { q, ok: true };
      for (let r = 0; r < 5; r++) { const g = t.give.slice(); g[r]++; if (t.get[r] || s.p[0].res[r] < g[r]) continue; if (AI.wantsTrade(s, q, 0, t.get, g, lv)) return { q, ok: false, counter: g }; }
      return { q, ok: false, why: X.vp(s, 0, true) >= s.target - 2 && lv ? 'you are too close to winning' : 'not interested' }; });
    render(); }, Math.min(500, delay()));
}

/* ---------- games with friends: moves go to the host, and every answer brings the whole view of this seat ---------- */
const still = () => !G.paused && F.linked(); // the game is running
function netAct(a) { if (!still()) return false; if (G.sent) { if (a.t === 'bank' && G.queue.length < 9) G.queue.push(a); return false; }
  G.sent = { id: ++G.nid, a, st: X.clone(G.s) }; if (!F.act(a, G.sent.id)) { G.sent = null; return false; } G.mode = null; if (a.t !== 'offer') G.victim = null; render(); return true; }
/* What the coach would say about it, kept for the review. Other hands are only known by size, so a hand that just paid must have held those cards. */
function note(s, f, a) { try { const r = f(s); if (r) record(s, r, a); } catch (e) { console.error('coach', e); } }
function held(s, q, c) { s = X.clone(s); const h = s.p[q].res; c.forEach((n, r) => { while (h[r] < n) { const m = h.map((x, i) => i === r ? -9 : x - c[i]), k = m.indexOf(Math.max(...m)); h[k]--; h[r]++; } }); return s; }
function netState(m) {
  if (P.D.games.some(g => g.gid === m.gid)) { F.got(m.gid); return; }
  if (m.late) { const old = P.D.table && P.D.table.gid === m.gid ? P.D.table : null, keep = G; G = { net: true, gid: m.gid, s: m.view, seat: m.seat, seats: m.seats, recs: old ? old.recs : [], log: [] }; const nm = m.seats.slice(1).filter(q => q.id).map(q => esc(q.name)).join(', '); finish(true); G = keep; toast(`<b>Result added</b>Your last game with ${nm} was finished without you.`); render(); return; }
  if (!G || !G.net || G.gid !== m.gid) { if (G && G.net && G.s.phase === 'over') finish(); const old = P.D.table && P.D.table.gid === m.gid ? P.D.table : null;
    G = { net: true, gid: m.gid, s: m.view, recs: old ? old.recs : [], log: old ? old.log : [], mem: [], pin: -1, nid: 0, sent: null, queue: [] }; ui(); G.tab = 'log'; view = 'game'; Rp = null; clearTimeout(tm); snd('turn'); }
  const old = G.s, s = G.s = m.view, q = G.sent; Object.assign(G, { seat: m.seat, seats: m.seats, paused: m.paused }); paint(); tell(m.ev);
  if (q && (m.ack === q.id || m.nack === q.id)) { G.sent = null; const a = q.a;
    if (m.nack != null) { G.queue = []; if (a.t !== 'answer') toast(esc(m.err), 'warn'); else if (a.yes) toast('That offer is already gone.'); }
    else if (a.t === 'answer') { if (!a.yes && G.offer) { const o = G.offer; note(held(q.st, o.p, o.give), x => { const r = C.rateTrade(x, 0, o.p, o.get, o.give, true); return r.score < 40 ? r : null; }, { t: 'answer', yes: false, from: o.p, give: o.get, get: o.give }); } }
    else if (!['offer', 'deal', 'cancel'].includes(a.t)) note(q.st, x => C.rate(x, 0, a.t === 'discard' ? { ...a, p: 0 } : a, -1), a.t === 'discard' ? { ...a, p: 0 } : a); }
  else if (m.nack != null) toast(esc(m.err), 'warn');
  m.ev.forEach(e => { if (e.e === 'city' && e.p === 0) track('city'); if (e.e !== 'trade' || (e.p !== 0 && e.to !== 0)) return; track('trade'); const o = e.p === 0 ? e.to : e.p, give = e.p === 0 ? e.give : e.get, get = e.p === 0 ? e.get : e.give;
    note(held(old, o, get), x => C.rateTrade(x, 0, o, give, get), e.p === 0 ? { t: 'trade', to: o, give, get } : { t: 'answer', yes: true, from: o, give, get }); });
  /* open questions on the screen */
  const o = m.offer, had = G.offer && G.offer.id; G.offer = o && o.ask && P.D.settings.offers ? { p: o.p, give: o.give, get: o.get, id: o.id } : null; if (G.offer && had !== o.id) snd('turn'); if (o && o.ask && !P.D.settings.offers && s.p[o.p].bot != null && !G.sent) netAct({ t: 'answer', oid: o.id, yes: false }); else if (o && o.ask && !G.offer) G.offer = { p: o.p, give: o.give, get: o.get, id: o.id };
  const my = s.cur === 0; if (!my || s.phase !== 'main' || m.ev.some(e => e.e === 'trade')) G.trade = null; if (G.trade && !G.trade.edited) G.trade.replies = o && o.p === 0 ? o.ans.map((x, i) => i ? { q: i, ok: x === true, counter: Array.isArray(x) ? x : null, wait: x === null, why: x === false ? 'declined' : esc(String(x)) } : null).filter(Boolean) : null;
  if (!my) { G.mode = G.pick = G.victim = null; } else if (s.phase !== 'robber') G.victim = null; if (my && s.free) G.mode = 'road'; else if (G.mode === 'road' && !X.has(s.p[0].res, X.COST.road)) G.mode = null;
  G.disc = s.phase === 'discard' && s.need[0] ? (G.disc && !X.has(s.p[0].res, G.disc) ? null : G.disc) || [0, 0, 0, 0, 0] : null;
  if (!G.sent && G.queue.length) netAct(G.queue.shift()); persist(); render(); tick();
}
function netLost() { if (G && G.net) { G.sent = null; G.queue = []; G.offer = null; } }
function seatNote(i) { const q = G.s.p[i], e = G.seats[i]; return !i ? 'You' : q.bot != null ? AI.LEVELS[q.bot].name + ' bot' : e.on ? '' : e.sub != null ? 'away, bot plays' : 'away'; }

function primary() { if (view !== 'game' || !G) return; const s = G.s; if (s.cur !== 0 || G.offer || G.disc) return; if (s.phase === 'roll' && !s.free) human({ t: 'roll' }); else if (s.phase === 'main' && !s.free) { G.mode = null; human({ t: 'end' }); } }

function spots() {
  const s = G.s; if (G.net && (!still() || G.sent)) return {}; if (s.cur !== 0 && !G.mode) return {}; if (s.phase === 'over') return {};
  if (G.mode === 'target') return { v: AI.goals(s, 0).filter(g => g.kind === 'settle').map(g => g.v) };
  if (s.cur !== 0) return {};
  if (s.phase === 'setupV') return { v: X.settleSpots(s, 0) }; if (s.phase === 'setupE') return { e: X.roadSpots(s, 0) };
  if (s.phase === 'robber' && !G.victim) return { h: s.hex.map((_, i) => i).filter(i => i !== s.robber) };
  if (s.free || G.mode === 'road') return { e: X.roadSpots(s, 0) }; if (G.mode === 'settle') return { v: X.settleSpots(s, 0) }; if (G.mode === 'city') return { v: X.citySpots(s, 0) };
  return {};
}
function boardClick(k, i) {
  if (view === 'drill') return answerDrill(k, i); if (view !== 'game' || !G) return; const s = G.s;
  if (G.mode === 'target') { const r = C.rate(s, 0, { t: 'target', v: i }); G.pin = i; G.mode = null; record(s, r, { t: 'target', v: i }); G.undo = null; persist(); render(); return; }
  if (k === 'v') return human({ t: s.phase === 'setupV' || G.mode === 'settle' ? 'settle' : 'city', v: i });
  if (k === 'e') return human({ t: 'road', e: i });
  const tg = X.robTargets(s, i, 0); if (tg.length > 1) { G.victim = { h: i, tg }; render(); } else human({ t: 'robber', h: i, who: tg.length ? tg[0] : -1 });
}
function marksOf(r, on) { if (!r || !on) return []; const o = []; const same = r.best && r.chosen && ['v', 'e', 'h'].every(k => r.best[k] === r.chosen[k]); if (r.best && !same) o.push(Object.assign({ kind: 'best' }, r.best)); if (r.chosen) o.push(Object.assign({ kind: same ? 'best' : 'you' }, r.chosen)); return o; }

function prompt() {
  const s = G.s; if (G.mode === 'target') return 'Mark the spot you are building toward'; if (s.phase === 'over') return s.winner === 0 ? 'You win!' : nm(s.winner) + ' wins';
  if (s.phase === 'discard') return s.need[0] ? `Discard ${s.need[0]} cards` : 'Others are discarding'; if (s.cur !== 0) return `${nm(s.cur)} is playing`;
  if (s.phase === 'setupV') return s.oi >= s.n ? 'Place your second settlement. It pays its resources right away.' : 'Place your first settlement'; if (s.phase === 'setupE') return 'Place a road from it'; if (s.phase === 'robber') return G.victim ? 'Steal from whom?' : 'Move the bandit';
  if (s.free) return `Place ${s.free} free road${s.free > 1 ? 's' : ''}`; if (s.phase === 'roll') return 'Your turn. Roll the dice.'; if (G.mode) return { road: 'Choose where the road goes', settle: 'Choose a spot to settle', city: 'Choose a settlement to upgrade' }[G.mode]; return 'Build, trade or end your turn';
}
const die = n => `<svg viewBox="0 0 40 40" class="die"><rect x="1.500" y="1.500" width="37" height="37" rx="9"/>${[[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]][n].map(i => `<circle cx="${11 + i % 3 * 9}" cy="${11 + Math.floor(i / 3) * 9}" r="3.300"/>`).join('')}</svg>`;

function gameView() {
  const s = G.s, me = s.p[0], my = s.cur === 0, main = my && s.phase === 'main' && !s.free, last = G.recs[G.recs.length - 1], live = P.D.settings.coach === 'live';
  let marks = G.hint && G.hint.items[G.hint.on || 0] && G.hint.items[G.hint.on || 0].mark ? [Object.assign({ kind: 'best' }, G.hint.items[G.hint.on || 0].mark)] : marksOf(last && last.r, G.marks === 'last');
  if (G.pin >= 0) { if (X.openSpot(s, G.pin)) marks = marks.concat([{ kind: 'pin', v: G.pin }]); else G.pin = -1; }
  const board = B.draw(s, { spots: spots(), marks, rolled: G.rolled, fresh: G.fresh });
  const hand = me.res.map((n, r) => `<button class="rc r-${RES[r]} ${n ? '' : 'none'}" data-a="hand:${r}" title="${cap(RES[r])}: ${n}" ${G.trade || G.disc ? '' : 'tabindex="-1"'}>${ic(RES[r], 26)}<b>${n}</b></button>`).join('');
  const devs = X.DEV.map((d, i) => { const n = me.dev[i] + me.fresh[i]; if (!n) return ''; const can = i !== 1 && my && me.dev[i] && !s.played && !s.free && (s.phase === 'main' || s.phase === 'roll') && !(i > 2 && s.phase === 'roll' && 0); return `<button class="dc ${can ? '' : 'off'}" ${can ? `data-a="dev:${d}"` : ''} title="${CARD[d][1]}${me.fresh[i] && !me.dev[i] && i !== 1 ? ' Playable from your next turn.' : ''}">${CARD[d][0]}${n > 1 ? ` <b>×${n}</b>` : ''}</button>`; }).join('');
  const bld = [['road', 'Road', me.rl, X.roadSpots], ['settle', 'Settlement', me.sl, X.settleSpots], ['city', 'City', me.cl, X.citySpots]].map(([k, n, left, f]) => { const ok = main && left && X.has(me.res, X.COST[k]) && f(s, 0).length; return `<button class="bb ${G.mode === k ? 'on' : ''}" ${ok ? '' : 'disabled'} data-a="mode:${k}" title="${n}: ${COSTS[k]}. ${left} left.">${bicon(k)}<span>${n}</span><small>${left}</small></button>`; }).join('') +
    `<button class="bb" ${main && s.deck.length && X.has(me.res, X.COST.dev) ? '' : 'disabled'} data-a="buy" title="Charter card: ${COSTS.dev}. ${s.deck.length} left.">${ic('card', 26)}<span>Card</span><small>${s.deck.length}</small></button><button class="bb ${G.trade ? 'on' : ''}" ${main && sum(me.res) ? '' : 'disabled'} data-a="trade" title="Trade with players or the bank">${ic('any', 26)}<span>Trade</span></button>`;
  const prim = my && s.phase === 'roll' && !s.free ? '<button class="btn pri big" data-a="primary">Roll dice</button>' : `<button class="btn pri big" data-a="primary" ${main ? '' : 'disabled'}>End turn</button>`;
  const pl = s.p.map((q, i) => { const n = sum(q.res), g = G.gains[i]; return `<div class="pl ${s.cur === i ? 'cur' : ''}"><i class="chip" style="background:${B.PCOL[i]}"></i><div class="pn"><b>${esc(q.name)}</b><span>${G.net ? seatNote(i) : q.bot == null ? (q.name === 'You' ? '' : 'You') : AI.LEVELS[q.bot].name}</span></div><div class="pg">${g ? icons(g) : ''}</div><div class="ps"><span title="Resource cards" class="${n >= X.limitOf(s) ? 'warn' : ''}">${n}<small>cards</small></span><span title="Charter cards">${sum(q.dev) + sum(q.fresh)}<small>charter</small></span><span title="Patrols played" class="${s.la === i ? 'held' : ''}">${q.knights}<small>patrol</small></span><span title="Longest road" class="${s.lr === i ? 'held' : ''}">${q.len}<small>road</small></span></div><strong title="${i ? 'Visible points' : 'Points'}">${X.vp(s, i, i > 0)}</strong></div>`; }).join('');
  return `<div class="game"><section class="sea"><div class="top"><button class="btn ghost sm" data-a="leave">‹ Menu</button><div class="prompt ${my || G.mode === 'target' ? 'me' : ''}">${prompt()}</div><span class="round">Round ${Math.max(1, Math.ceil(s.turn / s.n))} · first to ${s.target}${X.limitOf(s) === 8 ? '' : ` · <span title="${limitText(s.limit)}">${s.limit ? `7: discard from ${s.limit}` : '7: no discards'}</span>`}</span></div><div class="bw">${board}${s.dice ? `<div class="dice" aria-label="Rolled ${s.dice[0] + s.dice[1]}">${die(s.dice[0])}${die(s.dice[1])}</div>` : ''}${pop()}</div>
    <div class="dock"><div class="hand">${hand}</div>${devs ? `<div class="devs">${devs}</div>` : ''}<div class="builds">${bld}</div>${prim}</div></section>
    <aside class="rail"><div class="pls">${pl}</div>${G.net ? F.subs(G.seats) : ''}<div class="tabs">${G.net ? '' : `<button data-a="tab:coach" class="${G.tab === 'coach' ? 'on' : ''}">Coach</button>`}<button data-a="tab:log" class="${G.tab === 'log' ? 'on' : ''}">Log</button><button data-a="tab:bank" class="${G.tab === 'bank' ? 'on' : ''}">Bank</button></div><div class="feed">${G.tab === 'log' ? `<ol class="log">${G.log.slice(-60).reverse().map(l => `<li>${l}</li>`).join('')}</ol>` : G.tab === 'bank' ? bankTab() : coachTab(last, live)}</div></aside></div>`;
}
const bicon = k => k === 'road' ? `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 19L19 5" stroke="${B.PCOL[0]}" stroke-width="5" stroke-linecap="round"/></svg>` : k === 'settle' ? `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 21V11l8-7 8 7v10z" fill="${B.PCOL[0]}"/><path d="M10 21v-6h4v6z" fill="#fff"/></svg>` : `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M2 21V12l5-5 5 5V4l2-2h6l2 2v17z" fill="${B.PCOL[0]}"/><path d="M15 6h2v3h-2zM15 12h2v3h-2zM5 15h4v6H5z" fill="#fff"/></svg>`;
function bankTab() { const s = G.s, rt = X.rates(s, 0); return `<div class="bank">${RES.map((r, i) => `<div>${ic(r, 22)}<span>${cap(r)}</span><b>${s.bank[i]} left</b><em>you pay ${rt[i]}:1</em></div>`).join('')}<div>${ic('card', 22)}<span>Charter cards</span><b>${s.deck.length} left</b><em></em></div></div><p class="tip">Harbors lower your rate. Build on one to use it.</p>`; }
const reportUI = (src, rec) => Rp && Rp.rec === rec ? `<div class="rep"><label for="rpt">What would you have done, and why?</label><textarea id="rpt" rows="3" maxlength="600" placeholder="Optional">${esc(Rp.text)}</textarea><div class="row"><button class="btn sm pri" data-a="repsave">Save report</button><button class="btn sm ghost" data-a="repno">Cancel</button></div></div>` : rec.st ? `<div class="acts">${rec.reported ? '<span class="mut">Reported. You can export it in Settings.</span>' : `<button class="link quiet" data-a="rep:${src}">The coach is wrong here</button>`}</div>` : '';
function card(rec, o) { const r = rec.r; o = o || {}; return `<article class="rate g-${r.grade}"><header>${badge(r.score, 1)}<div><h3>${r.title}</h3><span>${r.label}${r.rank && r.of > 1 ? `, ranked ${r.rank} of ${r.of}` : ''}${rec.hinted ? ', with a hint' : rec.retry ? ', retry' : ''}</span></div></header>${r.lines.map(l => `<p>${esc(l)}</p>`).join('')}${r.lesson && (r.score < 84 || o.full) ? `<p class="lesson">${r.lesson}</p>` : ''}${o.extra || ''}</article>`; }
function coachTab(last, live) {
  const s = G.s, my = s.cur === 0 || (s.phase === 'discard' && s.need[0]), h = G.hint; let o = '';
  if (h) o += `<article class="hint"><h3>${h.title}</h3>${h.items.map((x, i) => `<button data-a="hintsel:${i}" class="${(h.on || 0) === i ? 'on' : ''}"><b>${esc(cap(x.name))}</b><span>${esc(x.note)}</span></button>`).join('')}</article>`;
  const canPin = s.turn > 0 && s.phase !== 'over' && !G.offer && s.p[0].sl > 0 && (s.cur === 0 && ['main', 'roll'].includes(s.phase)) && !s.free;
  o = `<div class="ctools"><button class="btn sm" data-a="hint" ${my && s.phase !== 'over' ? '' : 'disabled'}>Hint</button><button class="btn sm ${G.mode === 'target' ? 'on' : ''}" data-a="target" ${canPin ? '' : 'disabled'}>${G.pin >= 0 ? 'Change target' : 'Mark target'}</button></div>` + o;
  if (!live) return o + `<p class="tip">The coach is taking notes. You will see every rating after the game.</p>`;
  if (!last) return o + `<p class="tip">${h ? '' : 'Make a move and the coach will rate it here: your settlements, the spot you build toward, city upgrades, bandit moves, trades and discards.'}</p>`;
  const same = last.r.best && last.r.chosen, ex = `<div class="acts">${last.r.best || last.r.chosen ? `<button class="link" data-a="marks">${G.marks === 'last' ? 'Hide on island' : 'Show on island'}</button>` : ''}${G.undo && last.r.score < 84 ? '<button class="link" data-a="retry">Take back and try again</button>' : ''}</div>`;
  return o + card(last, { extra: ex + reportUI('live', last) }) + (G.recs.length > 1 ? `<div class="prev">${G.recs.slice(0, -1).reverse().slice(0, 12).map(x => `<details><summary>${badge(x.r.score)}<span>${x.r.title}</span><small>${x.turn ? 'round ' + Math.ceil(x.turn / s.n) : 'opening'}</small></summary>${x.r.lines.map(l => `<p>${esc(l)}</p>`).join('')}</details>`).join('')}</div>` : '');
}
function stepper(kind, arr, max) { return `<div class="steps">${RES.map((r, i) => `<div class="st"><button data-a="${kind}:${i}:1" ${max && arr[i] >= max[i] ? 'disabled' : ''} aria-label="More ${r}">+</button><span class="r-${r} ${arr[i] ? 'has' : ''}">${ic(r, 24)}<b>${arr[i]}</b></span><button data-a="${kind}:${i}:-1" ${arr[i] ? '' : 'disabled'} aria-label="Less ${r}">−</button></div>`).join('')}</div>`; }
function bankDeal() { const s = G.s, t = G.trade, i = t.give.findIndex(x => x), n = sum(t.get); if (i < 0 || !n || t.give.filter(x => x).length !== 1 || t.get[i]) return null; return t.give[i] === X.rates(s, 0)[i] * n && t.get.every((k, r) => s.bank[r] >= k) ? { give: i } : null; }
function pop() {
  const s = G.s, net = G.net && s.phase !== 'over' ? F.missing(G.seats, G.paused) : ''; let b = '';
  if (G.net && G.help) b = `<h3>Leave this game?</h3><p>${F.hosting ? 'It is saved here and stops for everyone. You can continue it from Friends.' : 'The others wait for you, or the host lets a bot play. To come back you need a new invite.'}</p><div class="row"><button class="btn pri" data-a="go:friends">${F.hosting ? 'Save and leave' : 'Leave'}</button><button class="btn" data-a="unhelp">Keep playing</button></div>`;
  else if (net) b = net;
  else if (G.offer) { const o = G.offer; b = `<h3>${who(o.p)} wants to trade</h3><div class="deal"><div><small>You get</small>${icons(o.give)}</div><div><small>You give</small>${icons(o.get)}</div></div><div class="row"><button class="btn pri" data-a="answer:1" ${X.has(s.p[0].res, o.get) && !G.sent ? '' : 'disabled'}>Accept</button><button class="btn" data-a="answer:0">Decline</button></div>`; }
  else if (G.disc && s.need[0]) { const n = sum(G.disc); b = `<h3>A 7 was rolled. Discard ${s.need[0]} of your ${sum(s.p[0].res)} cards.</h3>${stepper('disc', G.disc, s.p[0].res)}<div class="row"><button class="btn pri" data-a="discard" ${n === s.need[0] ? '' : 'disabled'}>Discard ${n} of ${s.need[0]}</button></div>`; }
  else if (G.victim) b = `<h3>Steal a card from</h3><div class="row">${G.victim.tg.map(q => `<button class="btn" data-a="steal:${q}"><i class="chip" style="background:${B.PCOL[q]}"></i>${nm(q)} (${sum(s.p[q].res)} cards, ${X.vp(s, q, true)} points)</button>`).join('')}<button class="btn ghost" data-a="unvictim">Back</button></div>`;
  else if (G.pick) { const k = G.pick; b = k.kind === 'monopoly' ? `<h3>Embargo: which resource?</h3><div class="row">${RES.map((r, i) => `<button class="btn" data-a="mono:${i}">${ic(r, 22)}${cap(r)}</button>`).join('')}</div><button class="btn ghost" data-a="unpick">Cancel</button>` : `<h3>Windfall: take 2 resources</h3>${stepper('plenty', k.res, sum(k.res) >= 2 ? k.res : s.bank)}<div class="row"><button class="btn pri" data-a="plentygo" ${sum(k.res) === 2 ? '' : 'disabled'}>Take them</button><button class="btn ghost" data-a="unpick">Cancel</button></div>`; }
  else if (G.trade) { const t = G.trade, ok = sum(t.give) && sum(t.get), bd = bankDeal();
    b = `<h3>Trade</h3><div class="tw"><div><small>You give</small>${stepper('give', t.give, s.p[0].res.map((n, i) => t.get[i] ? 0 : n))}</div><div><small>You get</small>${stepper('get', t.get, t.give.map(n => n ? 0 : 9))}</div></div><div class="row"><button class="btn pri" data-a="propose" ${ok && !G.busy ? '' : 'disabled'}>Offer to players</button><button class="btn" data-a="bankgo" ${bd ? '' : 'disabled'}>Trade with bank</button><button class="btn ghost" data-a="trade">Close</button></div>${t.replies === 'wait' ? '<p class="tip">Waiting for answers…</p>' : t.replies ? `<div class="replies">${t.replies.map(r => `<div>${who(r.q)}${r.ok ? `<button class="btn sm pri" data-a="deal:${r.q}">Accept deal</button>` : r.counter ? `<span>wants ${icons(r.counter)}</span><button class="btn sm" data-a="counter:${r.q}">Agree</button>` : `<span>${r.wait ? 'is thinking…' : r.why}</span>`}</div>`).join('')}</div>` : `<p class="tip">Your bank rates: ${X.rates(s, 0).map((k, i) => RES[i] + ' ' + k + ':1').join(', ')}.</p>`}`; }
  else if (G.help) b = `<h3>Leave this game?</h3><p>It is saved. You can continue it from the menu.</p><div class="row"><button class="btn pri" data-a="go:home">Save and leave</button><button class="btn" data-a="unhelp">Keep playing</button></div>`;
  return b ? `<div class="pop">${b}</div>` : '';
}

/* ---------- end of game ---------- */
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function finish(late) {
  clearTimeout(tm); const s = G.s, net = G.net, won = s.winner === 0, pts = s.p.map((_, i) => X.vp(s, i)), place = 1 + pts.filter((v, i) => i && (v > pts[0] || i === s.winner)).length, cnt = G.recs.filter(r => !r.hinted && !r.retry), cats = {};
  Object.keys(C.CATS).forEach(k => { const a = cnt.filter(r => r.r.cat === k).map(r => r.r.score); if (a.length) { cats[k] = Math.round(mean(a)); a.forEach(q => P.skill(k, q)); } });
  const acc = cnt.length ? Math.round(mean(Object.values(cats))) : null, lv = s.p.slice(1).map(q => q.bot).filter(l => l != null), al = mean(lv), out = [], x0 = P.D.xp;
  const xp = [['Finished the game', 30], [`${pts[0]} points`, pts[0] * 3]]; if (won) xp.push(['Victory', net ? 110 : Math.round([40, 70, 110, 160][Math.floor(al)] + (al % 1) * 40)]); if (acc != null) xp.push([`Decision score ${acc}`, Math.round(acc * .5)]);
  P.addXP(xp.reduce((a, x) => a + x[1], 0), out);
  const t = (e, n) => out.push(...P.track(e, n)); t('game'); if (won) t('win'); if (pts[0] >= 8) t('eight'); if (lv.some(l => l >= 2)) t('hardbot'); if (acc >= 80) t('acc80'); if (s.lr === 0 || s.la === 0) t('award'); if (G.island) { t('island'); P.daily().island = true; }
  const op = cnt.filter(r => / settlement$/.test(r.r.title) && r.r.cat === 'opening'); if (op.length === 2 && op.every(r => r.r.score >= 85)) t('open85');
  let dr = 0; if (net) { G.recs.forEach(r => { keepMistake(r); praise(r).forEach(x => t(x)); }); dr = P.friendGame(G.seats, pts, s.winner); }
  Rv = { id: Date.now(), date: P.today(), won, place, pts, lv, acc, cats, xp, gained: P.D.xp - x0, hex: s.hex, shape: s.shape, ports: s.ports, turns: Math.ceil(s.turn / s.n), hist: s.hist, target: s.target,
    p: s.p.map((q, i) => ({ name: q.name, bot: q.bot, vp: pts[i], got: q.act, exp: q.exp, blocked: q.blocked, lost: q.lost, stolen: q.stolen })), recs: G.recs.map(r => ({ turn: r.turn, r: r.r, snap: r.snap, hinted: r.hinted, retry: r.retry, st: r.st, a: r.a })), final: snap(s), at: 0, net: net ? { seat: G.seat, dr, r: P.D.friends.rating } : null };
  P.D.games.push({ id: Rv.id, date: Rv.date, won, place, vp: pts[0], lv, acc, xp: Rv.gained, turns: Rv.turns, ...(net ? { gid: G.gid, dr, net: s.p.slice(1).filter(q => q.bot == null).map(q => q.name) } : {}) }); if (P.D.games.length > 300) P.D.games.shift();
  P.D.reviews.unshift(Rv); P.D.reviews = P.D.reviews.slice(0, 6); if (net) { P.D.table = null; F.got(G.gid); } else P.D.game = null; G = null; P.save(true); if (!late) go('review'); notify(out);
}
function rematchBtn() { const a = F.after(); return a ? `<span class="mut">${a.text}</span><button class="btn ${a.mine ? '' : 'pri'}" data-a="f:again">${a.mine ? 'Cancel rematch' : 'Rematch'}</button><button class="btn" data-a="go:friends">Back to the table</button>` : `<button class="btn pri" data-a="go:friends">${F.active ? 'Back to the table' : 'Friends'}</button>`; }
function reviewView() {
  const R = Rv; if (!R) return '<p>No game to review yet.</p>'; const n = R.recs.length, cur = R.recs[R.at], s = { hex: R.hex, shape: R.shape, ports: R.ports }; const nmE = i => i ? esc(R.p[i].name) : 'You';
  const w = R.p.findIndex((q, i) => R.won ? i === 0 : i && q.vp >= R.target), me = R.p[0], luck = me.got + me.blocked - me.exp;
  const worst = R.recs.map((r, i) => [r.r.score, i]).filter(x => x[0] < 60 && !R.recs[x[1]].retry).sort((a, b) => a[0] - b[0]).slice(0, 3);
  return `<section class="res"><div class="resh"><h1>${R.won ? 'You won' : `${nmE(w < 0 ? 1 : w)} won. You came ${['', 'first', 'second', 'third', 'fourth'][R.place]}.`}</h1><p>${R.pts[0]} points in ${R.turns} rounds. ${R.acc == null ? '' : `Decision score <b>${R.acc}</b>.`} <b>+${R.gained} XP</b> <span class="mut">(${R.xp.map(x => x[0] + ' +' + x[1]).join(', ')}${R.gained > R.xp.reduce((a, x) => a + x[1], 0) ? ', daily tasks' : ''})</span>${R.net ? ` Friends rating <b>${R.net.r}</b> <span class="mut">(${R.net.dr >= 0 ? '+' : '−'}${Math.abs(R.net.dr)})</span>` : ''}</p></div>${R.net ? `${rematchBtn()}` : '<button class="btn pri" data-a="start">Play again</button>'}<button class="btn" data-a="go:home">Menu</button></section>
  <div class="rv"><section class="rvb">${B.draw(Object.assign(s, cur ? cur.snap : R.final), { marks: cur ? marksOf(cur.r, true) : [] })}<div class="legend"><span><i class="k you"></i>your choice</span><span><i class="k best"></i>coach’s pick</span></div></section>
  <section class="rvs">${cur ? `<div class="step"><button class="btn sm" data-a="rv:${R.at - 1}" ${R.at ? '' : 'disabled'}>‹ Previous</button><span>Decision ${R.at + 1} of ${n}, ${cur.turn ? 'round ' + Math.ceil(cur.turn / R.p.length) : 'opening'}</span><button class="btn sm" data-a="rv:${R.at + 1}" ${R.at < n - 1 ? '' : 'disabled'}>Next ›</button></div>${card(cur, { full: 1, extra: (cur.st && / settlement$/.test(cur.r.title) && cur.r.cat === 'opening' && cur.r.best.v !== cur.r.chosen.v ? simBox('rv', cur) : '') + reportUI('rv', cur) })}` : ''}
  ${worst.length ? `<h2>Learn from these first</h2><div class="worst">${worst.map(([q, i]) => `<button data-a="rv:${i}">${badge(q)}<span>${R.recs[i].r.title}</span></button>`).join('')}</div>` : ''}
  <h2>All decisions</h2><div class="feed strip">${R.recs.map((r, i) => `<button data-a="rv:${i}" class="g-${r.r.grade} ${i === R.at ? 'on' : ''}" title="${r.r.title}: ${r.r.score}">${r.r.score}</button>`).join('')}</div></section></div>
  <div class="cols3"><section><h2>By skill</h2>${Object.keys(R.cats).map(k => `<div class="skill"><span>${C.CATS[k]}</span><i><u style="width:${R.cats[k]}%"></u></i><b>${R.cats[k]}</b></div>`).join('')}</section><section><h2>Dice</h2>${diceChart(R.hist)}</section><section><h2>Luck</h2><p class="lk"><b>${luck >= 0 ? '+' : '−'}${Math.abs(luck).toFixed(1)}</b> cards against the odds. ${Math.abs(luck) < 4 ? 'The dice were fair to you.' : luck > 0 ? 'The dice helped you.' : 'The dice were against you.'}</p><table><tr><th></th><th>Points</th><th>Cards rolled</th><th>Expected</th><th>Blocked</th></tr>${R.p.map((q, i) => `<tr><td><i class="chip" style="background:${B.PCOL[i]}"></i>${nmE(i)}</td><td>${q.vp}</td><td>${q.got}</td><td>${q.exp.toFixed(0)}</td><td>${q.blocked}</td></tr>`).join('')}</table></section></div>`;
}
function diceChart(h) { const n = sum(h), m = Math.max(...h, ...X.PIPS.map((k, i) => (i === 7 ? 6 : k) / 36 * n)) || 1; let o = ''; for (let i = 2; i < 13; i++) { const e = (i === 7 ? 6 : X.PIPS[i]) / 36 * n; o += `<div class="db" title="${i}: rolled ${h[i]} times, expected ${e.toFixed(1)}"><b>${h[i]}</b><div><u style="height:${h[i] / m * 100}%"></u><s style="bottom:${e / m * 100}%"></s></div><span>${i}</span></div>`; } return `<div class="dc2">${o}</div><p class="tip">Bars: rolls in this game. Line: what the odds predict.</p>`; }

/* ---------- simulation check ---------- */
let sim = null;
function simBox(k, o) { const S = sim && sim.o === o ? sim : null; if (!S) return `<div class="acts"><button class="link" data-a="sim:${k}">Test it: play both options out 150 times</button></div>`;
  const pc = x => Math.round(100 * x.w / Math.max(1, x.n)), a = pc(S.a), b = pc(S.b), mg = Math.round(196 * Math.sqrt(.25 / Math.max(1, S.a.n)));
  return `<div class="sim"><div><span>Your spot</span><i><u style="width:${a}%"></u></i><b>${a}%</b></div><div><span>Coach’s spot</span><i><u style="width:${b}%"></u></i><b>${b}%</b></div><p class="tip">${S.done ? `Wins when Skilled bots play all sides, ${S.a.n} games each. ${Math.abs(a - b) <= mg * 1.4 ? 'The gap is within chance, so treat the two as close.' : a > b ? 'Your spot did better here. The coach’s estimate is not perfect.' : 'The coach’s spot holds up.'}` : `Playing game ${S.a.n + S.b.n} of 300…`}</p></div>`; }
function runSim(o) { const st = JSON.parse(o.st), c = { o, a: { w: 0, n: 0 }, b: { w: 0, n: 0 }, done: false }; sim = c; const A1 = { t: 'settle', v: o.r.chosen.v }, A2 = { t: 'settle', v: o.r.best.v };
  const go2 = () => { if (sim !== c || (view !== 'review' && view !== 'drill')) return; const t = performance.now(); while (performance.now() - t < 60 && c.a.n < 150) { c.a.w += C.rollout(st, 0, A1, c.a.n + 1) ? 1 : 0; c.a.n++; c.b.w += C.rollout(st, 0, A2, c.b.n + 1) ? 1 : 0; c.b.n++; } c.done = c.a.n >= 150; const el = $('.sim'); if (el) el.outerHTML = simBox('', o); if (!c.done) setTimeout(go2, 12); };
  render(); setTimeout(go2, 20); }

/* ---------- drills ---------- */
function newDrill(kind) {
  const base = { res: null, count: Dr ? Dr.count : 0, tot: Dr ? Dr.tot : 0, kind }; sim = null; Rp = null;
  if (kind !== 'mistakes') { const d = C.drill(kind, (Math.random() * 1e9) | 0, ['You', 'Mara', 'Otto', 'Ines']); Dr = Object.assign(base, d, { kind, ask: C.DRILLS[kind].ask, spots: kind === 'bandit' ? { h: d.opts } : { v: d.opts } }); return; }
  for (const m of P.dueMistakes()) { const s = JSON.parse(m.st), r = C.replay(s, m.a); if (r) { Dr = Object.assign(base, { m, s, ask: r.ask, spots: r.spots }); return; } P.D.mistakes = P.D.mistakes.filter(x => x !== m); }
  Dr = Object.assign(base, { empty: true });
}
function answerDrill(k, i) { if (!Dr || Dr.res || Dr.empty) return; const m = Dr.m, a = m ? C.replayAct(Dr.s, m.a, k, i) : { t: { opening: 'settle', target: 'target', city: 'city', bandit: 'robber' }[Dr.kind], [k]: i }, r = C.rate(Dr.s, 0, a, null);
  Dr.res = { r, a, turn: Dr.s.turn, st: JSON.stringify(Dr.s) }; if (m) Dr.out = P.solveMistake(m.id, r.score >= 84); Dr.count++; Dr.tot += r.score; P.D.totals.drills++; P.skill(r.cat, r.score); const x = 2 + Math.round(r.score / 12), out = []; P.addXP(x, out); notify(out); Dr.xp = x; track('drill'); if (r.score >= 90) track('drill90'); snd(r.score >= 68 ? 'good' : 'place'); render(); }
function drillView() {
  const d = Dr, due = P.dueMistakes().length, later = P.D.mistakes.length - due;
  const kinds = `<div class="kinds"><button data-a="kind:mistakes" class="wide ${d.kind === 'mistakes' ? 'on' : ''}"><b>Your mistakes${due ? ` <em>${due} open</em>` : ''}</b><span>Weak moves from your own games, until you solve them.${later ? ` ${later} come${later === 1 ? 's' : ''} back later.` : ''}${P.D.mastered ? ` ${P.D.mastered} mastered.` : ''}</span></button>${Object.keys(C.DRILLS).map(x => `<button data-a="kind:${x}" class="${x === d.kind ? 'on' : ''}"><b>${C.DRILLS[x].name}</b><span>${C.DRILLS[x].about}</span></button>`).join('')}</div>`;
  if (d.empty) return `<div class="rv"><section class="rvs">${kinds}<h1>No open mistakes</h1><p class="lead">${later ? 'You solved everything that is due. The rest comes back in a day or two to check that it stuck.' : 'Play a game first. Moves rated below 60 land here, unless you used a hint.'}</p><button class="btn pri" data-a="go:home">Play a game</button></section></div>`;
  const s = d.s, m = d.m, hand = s.turn && s.phase !== 'robber', simOk = d.res && d.res.r.cat === 'opening' && d.res.a.t === 'settle' && d.res.r.best.v !== d.res.r.chosen.v;
  const msg = { again: 'Not solved yet. It stays on your list.', later: 'Solved. It comes back in two days to check that it stuck.', mastered: 'Mastered. This one is off your list.' }[d.out];
  return `<div class="rv"><section class="rvb">${B.draw(s, { spots: d.res ? {} : d.spots, marks: d.res ? marksOf(d.res.r, true) : [] })}<div class="legend">${s.p.map((q, i) => `<span><i class="chip" style="background:${B.PCOL[i]}"></i>${i ? esc(q.name) : 'You'}${s.turn ? ` ${X.vp(s, i, true)} pts, ${sum(q.res)} cards` : ''}</span>`).join('')}</div></section>
  <section class="rvs">${kinds}<h1>${d.ask}</h1>${m ? `<p class="lead">From your game on ${m.date}, ${m.turn ? 'round ' + Math.ceil(m.turn / s.n) : 'opening'}. You scored ${m.was} here (${esc(m.title.toLowerCase())}).</p>` : ''}${hand ? `<p class="lead">Your hand: ${icons(s.p[0].res) || 'empty'}</p>` : ''}${d.res ? card(d.res, { full: 1, extra: `${d.res.r.alts.length ? `<ol class="alts">${d.res.r.alts.map(a => `<li><b>${esc(cap(a.name))}</b><span>${esc(a.note)}</span></li>`).join('')}</ol>` : ''}${simOk ? simBox('dr', d.res) : ''}${reportUI('dr', d.res)}` }) + (m ? `<p class="solve ${d.out}">${msg}</p>` : '') + `<div class="row"><button class="btn pri big" data-a="next">${m ? 'Next mistake' : 'Next position'}</button><span class="mut">+${d.xp} XP</span></div>` : '<p class="tip">Click a highlighted spot on the island. No timer, so count the dots.</p>'}${d.count ? `<p class="tip">This session: ${d.count} answered, average ${Math.round(d.tot / d.count)}.</p>` : ''}</section></div>`;
}

/* ---------- progress, help, settings ---------- */
function progressView() {
  const D = P.D, L = P.level(D.xp), nx = P.nextTitle(L.l), gs = D.games, wins = gs.filter(g => g.won).length, a = gs.filter(g => g.acc != null).slice(-30);
  const by = [0,1,2,3].map(l => { const x = gs.filter(g => !g.net && Math.max(...g.lv) === l); return [AI.LEVELS[l].name, x.filter(g => g.won).length, x.length]; });
  return `<div class="lvhead"><div class="ring" style="--p:${L.into / L.need * 100}"><b>${L.l}</b></div><div><h1>${L.title}</h1><p>${L.need - L.into} XP to level ${L.l + 1}${nx ? `. Next title: ${nx[1]} at level ${nx[0]}` : ''}.</p></div><dl><div><dt>Games</dt><dd>${gs.length}</dd></div><div><dt>Wins</dt><dd>${wins}</dd></div><div><dt>Drills</dt><dd>${D.totals.drills}</dd></div><div><dt>Best streak</dt><dd>${D.streak.best}</dd></div></dl></div>
  <div class="cols"><section><h2>Decision score by game</h2>${a.length > 1 ? line(a) : '<p class="tip">Finish two games to see your trend.</p>'}<h2>Games</h2>${gs.length ? `<table class="hist"><tr><th>Date</th><th>Result</th><th>Points</th><th>Opponents</th><th>Score</th><th>XP</th><th></th></tr>${gs.slice().reverse().slice(0, 25).map(g => `<tr><td>${g.date}</td><td>${g.won ? 'Won' : ['', '1st', '2nd', '3rd', '4th'][g.place]}</td><td>${g.vp}</td><td>${(g.net || []).map(esc).concat(g.lv.map(l => AI.LEVELS[l].name)).join(', ')}</td><td>${g.acc == null ? '–' : badge(g.acc)}</td><td>+${g.xp}</td><td>${D.reviews.some(r => r.id === g.id) ? `<button class="link" data-a="open:${g.id}">Review</button>` : ''}</td></tr>`).join('')}</table><p class="tip">Full reviews are kept for your last 6 games.</p>` : '<p class="tip">No games yet.</p>'}</section>
  <aside class="side"><section><h2>Skills</h2>${Object.keys(C.CATS).map(k => { const q = P.skillAvg(k); return `<div class="skill"><span>${C.CATS[k]}</span><i><u style="width:${q || 0}%"></u></i><b>${q == null ? '–' : q}</b></div>`; }).join('')}<p class="tip">Average of your last 40 rated decisions in each skill.</p></section><section><h2>Wins by toughest bot</h2>${by.map(b => `<div class="skill"><span>${b[0]}</span><i><u style="width:${b[2] ? b[1] / b[2] * 100 : 0}%"></u></i><b>${b[1]}/${b[2]}</b></div>`).join('')}</section><section><h2>Daily tasks</h2>${taskList(P.daily())}</section></aside></div>`;
}
function line(a) { const W = 640, H = 190, x = i => 34 + i * (W - 60) / (a.length - 1), y = q => 12 + (100 - q) * (H - 40) / 100; return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Decision score by game">${[0, 50, 100].map(q => `<line x1="34" x2="${W - 26}" y1="${y(q)}" y2="${y(q)}" class="gr"/><text x="26" y="${y(q) + 4}" text-anchor="end">${q}</text>`).join('')}<polyline points="${a.map((g, i) => x(i) + ',' + y(g.acc)).join(' ')}"/>${a.map((g, i) => `<g class="pt"><circle cx="${x(i)}" cy="${y(g.acc)}" r="14" fill="transparent"/><circle class="d" cx="${x(i)}" cy="${y(g.acc)}" r="4.500"/><title>${g.date}: score ${g.acc}, ${g.won ? 'won' : 'place ' + g.place}</title></g>`).join('')}<text x="${x(a.length - 1)}" y="${y(a[a.length - 1].acc) - 12}" text-anchor="end" class="lbl">${a[a.length - 1].acc}</text></svg>`; }
function helpView() { return `<article class="doc"><h1>How to play</h1><p>Be the first to reach 10 points, or whatever you set before the game. Settlements are worth 1, cities 2. The Long Road (5 or more connected roads) and Top Patrol (3 or more patrols played) are worth 2 each. Landmark cards are worth 1.</p><h2>Your turn</h2><ol><li>Roll the dice. Every settlement next to a hex with that number earns 1 resource, every city 2.</li><li>Trade with players, or with the bank at 4:1. Harbors improve that to 3:1 or 2:1.</li><li>Build, then end your turn.</li></ol><h2>Costs</h2><table class="hist">${[['Road', 'road'], ['Settlement', 'settle'], ['City', 'city'], ['Charter card', 'dev']].map(([n, k]) => `<tr><td>${n}</td><td>${icons(X.COST[k])}</td></tr>`).join('')}</table><p>Settlements must be at least two edges apart from every other settlement and connect to your own road.</p><h2>Rolling a 7</h2><p>Anyone with 8 or more cards discards half. You can raise that number or turn it off before a game. The roller moves the bandit, which blocks a hex, and steals a card from a neighbour.</p><h2>Charter cards</h2><table class="hist">${X.DEV.map(d => `<tr><td>${CARD[d][0]}</td><td>${CARD[d][1]}</td></tr>`).join('')}</table><p>You can play one per turn, but not on the turn you bought it.</p><h2>How the coach rates</h2><p>For each decision the coach scores every legal option and compares yours with the best. It counts dots, how scarce a resource is on this island, which resources and numbers you already have, harbors, room to grow, how many turns a plan takes, how close rivals are, who can pay first, and whether a road right now would lock them out of a spot. Dots are the small marks under each number: one dot is one of the 36 dice combinations. The weights were tuned by letting bots play thousands of games. The coach is a strong guide, not a perfect one.</p><h2>Playing with friends</h2><p>Add each other once with a friend code, then invite whoever is online with a click. Without the friends list, the host sends an invite code and the friend sends an answer code back. Either way the computers are linked directly. After a game, a rematch starts as soon as everyone has clicked Rematch. The host’s computer rolls the dice and checks every move, and nobody else’s cards are sent to you. Offers go to everyone at the table, and you pick who gets the deal. Hints, ratings and taking back are off until the game is over. If someone drops out, the game waits, or a bot plays until they are back.</p><h2>Shortcuts</h2><p><kbd>Space</kbd> roll or end turn, <kbd>R</kbd> road, <kbd>S</kbd> settlement, <kbd>C</kbd> city, <kbd>D</kbd> charter card, <kbd>T</kbd> trade, <kbd>H</kbd> hint, <kbd>Esc</kbd> cancel. In a review, use the arrow keys.</p></article>`; }
const brief = d => `level ${P.level(d.xp).l}, ${C.plural(d.games.length, 'game')}${d.game ? ', one in progress' : ''}`;
function dataBox() { const n = P.D.reports.length;
  const imp = Im && Im.d ? `<p><b>Replace your progress on this computer?</b> Here: ${brief(P.D)}. In the file: ${brief(Im.d)}.</p><div class="row"><button class="btn pri" data-a="importgo">Replace with the file</button><button class="btn" data-a="importno">Keep mine</button></div>` : `<div class="row"><button class="btn" data-a="export">Export progress</button><button class="btn" data-a="import">Import progress</button>${Im && Im.undo ? '<button class="btn ghost" data-a="importundo">Undo import</button>' : ''}</div>`;
  return `<p>To move to another computer, export here and import the file there. It holds your levels, games, skills, mistakes and the game in progress.</p>${imp}<input type="file" id="imp" accept=".json,application/json" hidden>
  <h2>Coach reports</h2><p>${n ? `${C.plural(n, 'report')} saved, each with the exact position.` : 'When a rating looks wrong, use “The coach is wrong here” below it. The exact position is saved here.'}</p>${n ? '<div class="row"><button class="btn" data-a="exportrep">Export reports</button><button class="btn ghost" data-a="clearrep">Delete reports</button></div>' : ''}`; }
function settingsView() { const S = P.D.settings; return `<article class="doc"><h1>Settings</h1>${nameBox()}<div class="optrow"><label>Bot speed</label>${seg('speed', S.speed, [['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']])}</div><div class="optrow"><label>Coach</label>${seg('coach', S.coach, [['live', 'After every move'], ['after', 'After the game']])}</div><div class="optrow"><label>Sound</label>${seg('sound', S.sound, [[true, 'On'], [false, 'Off']])}</div><div class="optrow"><label>Bots offer you trades</label>${seg('offers', S.offers, [[true, 'On'], [false, 'Off']])}</div><h2>Games with friends</h2><div class="optrow"><label>Address helper</label>${seg('helper', S.helper, [['ask', 'Only if needed'], ['always', 'Always'], ['never', 'Never']])}</div><p class="tip">Hexstead first links the computers without any outside service. If that fails, it can ask a public service (Google or Cloudflare) for your internet address and try again. No game data goes there. For invites to friends on your list it asks right away, unless you choose Never.</p>${hubBox(S)}<h2>Your data</h2><p>Everything is stored on this computer. Games with friends send your name, your rating and your moves directly to their computers. Once you have opened Friends, the friends server also knows your name, your friends list and your internet address while Hexstead is open. It stores nothing, and you can turn the friends list off above.</p>${dataBox()}<h2>Reset</h2>${settingsView.ask ? '<p><b>Delete all levels, games and skills?</b> Only your name stays. This cannot be undone.</p><div class="row"><button class="btn danger" data-a="reset:1">Delete everything</button><button class="btn" data-a="reset:0">Keep it</button></div>' : '<button class="btn" data-a="reset">Reset progress</button>'}</article>`; }

function hubBox(S) { const h = Hub.server; return `<h2>Friends list</h2><div class="optrow"><label>Friends list</label>${seg('online', S.online, [[true, 'On'], [false, 'Off']])}</div><div class="optrow"><label for="fc-s">Friends server</label><input id="fc-s" value="${esc(h)}" placeholder="name.workers.dev" spellcheck="false" autocomplete="off"><button class="btn" data-a="hub">Save</button></div><p class="tip">${!h ? 'One of you sets up the server once, for free. Everyone else gets the address with the friend code.' : !S.online ? 'You are offline for your friends and get no invites.' : { on: 'Connected. Your friends see you online while Hexstead is open.', linking: 'Connecting…', away: 'No answer from this address. Hexstead keeps trying.', double: 'Hexstead is open with your name somewhere else.', off: 'Connects when you open Friends for the first time.' }[Hub.state]}</p>`; }

/* ---------- files ---------- */
const nativeFile = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.exportFile;
function saveFile(name, text) { if (nativeFile) return nativeFile.postMessage({ name, text }); const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), l = document.createElement('a'); l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast(`<b>File saved</b>${esc(name)}`); }
window.hexsteadExported = ok => toast(ok ? '<b>File saved</b>' : 'The file could not be saved.', ok ? '' : 'warn');
function swapped() { F.leave(); Hub.start(); G = Rv = Dr = Rp = null; P.save(true); if (P.oldSave) seedMistakes(); }
function readImport(text) { const d = P.parse(text); if (!d) { toast('This is not a Hexstead progress file.', 'warn'); return; } Im = { d }; render(); }
/* Saves from before mistake drills existed: take what the stored reviews still hold. */
function seedMistakes() { P.D.reviews.forEach(R => R.recs.forEach(keepMistake)); }

/* ---------- input ---------- */
const bump = (a, i, d, mx) => { a[i] = Math.max(0, Math.min(mx == null ? 19 : mx, a[i] + d)); };
const edit = () => { const t = G.trade, l = t.replies; t.replies = null; t.edited = true; if (G.net && l) netAct({ t: 'cancel' }); }; // a changed offer is a new one
const on = {
  f: (...x) => F.on(...x), online: v => { setS('online', v); Hub.start(); }, hub: () => { if (Hub.use($('#fc-s').value.trim())) toast('<b>Saved</b>'); else toast('This does not look right. The address ends in workers.dev.', 'warn'); render(); },
  name: k => { const e = $('#nm'), first = !P.named(); if (k === 'save' && !P.rename(e.value)) { toast('Please enter a name.', 'warn'); e.focus(); return; } settingsView.rename = k === 'edit'; if (k === 'save') { if (first) Hub.start(); else Hub.tell(); } render(); if (k === 'edit') { $('#nm').focus(); $('#nm').select(); } else if (k === 'save' && first) toast(`<b>Hello ${esc(P.D.name)}</b>Everything is saved under this name from now on.`); },
  go: v => go(v), start: k => start(k === 'island'), resume: () => { G = P.D.game; ui(); if (G.s.free) G.mode = 'road'; go('game'); }, drop: () => { P.D.game = null; G = null; P.save(); render(); },
  leave: () => { G.help = true; render(); }, unhelp: () => { G.help = false; render(); }, tab: t => { G.tab = t; render(); }, primary,
  mode: m => { G.mode = G.mode === m ? null : m; G.trade = null; G.marks = null; G.hint = null; render(); }, buy: () => human({ t: 'dev' }),
  hint: () => { if (G.hint) G.hint = null; else { G.hint = C.hint(G.s, 0); G.hinted = true; G.tab = 'coach'; } render(); }, hintsel: i => { G.hint.on = +i; render(); },
  target: () => { G.mode = G.mode === 'target' ? null : 'target'; G.marks = null; G.hint = null; render(); }, marks: () => { G.marks = G.marks ? null : 'last'; render(); },
  retry: () => { if (!G.undo) return; const n = G.recs.length; G.s = JSON.parse(G.undo); G.undo = null; G.retrying = true; G.marks = null; G.fresh = {}; say('You took the move back'); if (G.s.phase === 'main') G.mode = null; persist(); render(); },
  trade: () => { const l = G.trade && G.trade.replies; G.trade = G.trade ? null : { give: [0,0,0,0,0], get: [0,0,0,0,0] }; G.mode = null; if (G.net && l) netAct({ t: 'cancel' }); render(); },
  give: (i, d) => { bump(G.trade.give, i, +d, G.s.p[0].res[i]); edit(); render(); }, get: (i, d) => { bump(G.trade.get, i, +d); edit(); render(); }, propose,
  deal: q => { if (G.net) return netAct({ t: 'deal', to: +q }); const t = G.trade; human({ t: 'trade', to: +q, give: t.give, get: t.get }); }, counter: q => { if (G.net) return netAct({ t: 'deal', to: +q }); const t = G.trade; human({ t: 'trade', to: +q, give: t.replies.find(r => r.q === +q).counter, get: t.get }); },
  bankgo: () => { const b = bankDeal(), t = G.trade, l = []; if (!b) return; t.get.forEach((n, r) => { while (n--) l.push(r); }); l.forEach(r => human({ t: 'bank', give: b.give, get: r })); },
  hand: i => { if (G.trade && !G.trade.get[i]) on.give(i, 1); else if (G.disc) on.disc(i, 1); }, disc: (i, d) => { if (+d > 0 && sum(G.disc) >= G.s.need[0]) return; bump(G.disc, i, +d, G.s.p[0].res[i]); render(); },
  discard: () => { const d = G.disc; if (G.net) return netAct({ t: 'discard', res: d }); G.disc = null; human({ t: 'discard', p: 0, res: d }); }, answer: y => answer(y === '1'),
  steal: q => { const h = G.victim.h; G.victim = null; human({ t: 'robber', h, who: +q }); }, unvictim: () => { G.victim = null; render(); },
  dev: k => { if (k === 'monopoly' || k === 'plenty') { G.pick = { kind: k, res: [0,0,0,0,0] }; G.trade = null; render(); } else human({ t: k }); }, unpick: () => { G.pick = null; render(); }, mono: r => { G.pick = null; human({ t: 'monopoly', r: +r }); },
  plenty: (i, d) => { if (+d > 0 && sum(G.pick.res) >= 2) return; bump(G.pick.res, i, +d); render(); }, plentygo: () => { const r = G.pick.res; G.pick = null; human({ t: 'plenty', res: r }); },
  rv: i => { if (i >= 0 && i < Rv.recs.length) { Rv.at = +i; sim = null; render(); } }, open: id => { Rv = P.D.reviews.find(r => r.id === +id); go('review'); }, sim: k => runSim(k === 'rv' ? Rv.recs[Rv.at] : Dr.res),
  kind: k => { newDrill(k); if (view !== 'drill') go('drill'); else render(); },
  rep: src => { Rp = { rec: src === 'live' ? G.recs[G.recs.length - 1] : src === 'rv' ? Rv.recs[Rv.at] : Dr.res, src, text: '' }; clearTimeout(tm); render(); $('#rpt').focus(); },
  repno: () => { Rp = null; render(); tick(); },
  repsave: () => { const { rec, text } = Rp, r = rec.r; rec.reported = true; P.report({ note: text.trim(), turn: rec.turn, title: r.title, score: r.score, lines: r.lines, chosen: r.chosen, best: r.best, a: rec.a, st: rec.st }); Rp = null; toast('<b>Report saved</b>Export it in Settings to pass it on.'); render(); tick(); },
  export: () => saveFile(`hexstead-progress-${P.today()}.json`, JSON.stringify(P.D)),
  exportrep: () => saveFile(`hexstead-coach-reports-${P.today()}.json`, JSON.stringify({ hexsteadReports: 1, reports: P.D.reports }, null, 1)),
  clearrep: () => { P.D.reports = []; P.save(true); render(); },
  import: () => $('#imp').click(),
  importgo: () => { const old = JSON.stringify(P.D), n = P.D.name; P.adopt(Im.d); if (!P.named()) P.D.name = n; swapped(); Im = { undo: old }; render(); toast('<b>Progress imported</b>'); }, importno: () => { Im = null; render(); },
  importundo: () => { P.adopt(JSON.parse(Im.undo)); swapped(); Im = null; render(); toast('Your previous progress is back.'); }, next: () => { newDrill(Dr.kind); render(); },
  reset: k => { if (k === '1') { F.leave(); Hub.stop(); P.reset(); Hub.start(); G = Rv = Dr = null; Im = null; settingsView.ask = false; } else settingsView.ask = k !== '0'; render(); }
};
const setS = (k, v) => { P.D.settings[k] = v === 'true' ? true : v === 'false' ? false : v; P.save(); render(); }, setU = (k, v) => { P.D.setup[k] = isNaN(+v) ? v : +v; P.save(); render(); };
['speed', 'coach', 'sound', 'offers', 'helper'].forEach(k => { on[k] = v => setS(k, v); }); ['map', 'shape', 'limit', 'dice'].forEach(k => { on[k] = v => setU(k, v); });
[0, 1, 2].forEach(i => { on['bot' + i] = v => { P.D.setup.bots[i] = v === 'x' ? null : +v; P.save(); render(); }; });
const tgt = on.target; on.target = v => v ? setU('target', v) : tgt();
document.addEventListener('click', e => { const sp = e.target.closest('.sv,.se,.sh'); if (sp) { const k = sp.classList[0][1]; return boardClick(k, +sp.dataset[k]); } const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [f, ...x] = b.dataset.a.split(':'); if (on[f]) on[f](...x); });
document.addEventListener('input', e => { if (e.target.id === 'rpt' && Rp) Rp.text = e.target.value; if (/^fc-/.test(e.target.id)) F.input(e.target.id, e.target.value); });
document.addEventListener('focusin', e => { if (e.target.matches('.code[readonly]')) e.target.select(); });
document.addEventListener('change', e => { if (e.target.id === 'imp' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; f.text().then(readImport, () => toast('The file could not be read.', 'warn')); return; } });
document.addEventListener('keydown', e => { if (e.target.id === 'nm' && e.key === 'Enter') { on.name('save'); return; } if (e.target.id === 'fc-s' && e.key === 'Enter') { on.hub(); return; } if (e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
  if (view === 'review' && Rv) { if (k === 'arrowright') on.rv(Rv.at + 1); if (k === 'arrowleft') on.rv(Rv.at - 1); return; }
  if (view === 'drill' && k === ' ' && Dr && Dr.res) { e.preventDefault(); on.next(); return; } if (view !== 'game' || !G) return;
  const c = a => { const b = document.querySelector(`[data-a="${a}"]`); if (b && !b.disabled) b.click(); };
  if (k === ' ') { e.preventDefault(); if (!e.repeat) c('primary'); } else if (k === 'r') c('mode:road'); else if (k === 's') c('mode:settle'); else if (k === 'c') c('mode:city'); else if (k === 'd') c('buy'); else if (k === 't') c('trade'); else if (k === 'h') c('hint'); else if (k === 'escape') { G.mode = G.s.free ? 'road' : null; if (G.net && G.trade && G.trade.replies) netAct({ t: 'cancel' }); G.trade = G.pick = G.hint = G.victim = null; G.help = false; render(); } });
window.addEventListener('error', e => { console.error(e.message); }); window.hexsteadClosing = () => { if (G && G.net) persist(); F.leave(); Hub.stop(); }; window.addEventListener('beforeunload', () => { hexsteadClosing(); P.save(true); });
F.init({ render, toast, esc, seg, rules, limitText, snd, delay, state: m => { try { netState(m); } catch (e) { console.error('table', e); } }, lost: netLost, open: () => { if (view !== 'friends') go('friends'); }, changed: () => { if (view === 'friends' || view === 'settings' || (view === 'game' && G && G.net)) render(); }, botNames: () => NM.slice().sort(() => Math.random() - .5) });
P.load(); if (P.oldSave) seedMistakes(); render(); if (!P.named()) $('#nm').focus(); Hub.start();
window.HexsteadDebug = { get G() { return G; }, on, boardClick, spots, go, F, get view() { return view; } };
})();
