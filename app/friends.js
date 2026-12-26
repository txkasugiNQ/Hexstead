/* Hexstead with friends: the table (who sits where), invites, and the traffic between the computers.
   One computer hosts and runs the Room; the others send moves and get back what they may see. */
(function (root) {
'use strict';
const P = root.Progress, { Link, decode } = root.Net, { Room } = root.Rooms, LV = root.AI.LEVELS, $ = q => document.querySelector(q);
/* S: null, { role: 'host', links, room } or { role: 'guest', L, from, lobby }. A link: { cfg, seat, L, who, text, err } */
let U = null, S = null, inv = { text: '', err: '' }, ask = false;
const init = o => { U = o; };
const draw = () => U.render(), esc = t => U.esc(t);
const named = () => { if (P.D.name && P.D.name !== 'You') return true; U.toast('Enter your name first, so your friends know who you are.', 'warn'); const e = $('#nm'); if (e) e.focus(); return false; };
const ERR = { none: 'There is no code in this text.', broken: 'This code is not complete. Copy the whole message, up to the dot at the end.', version: 'This code is from another version of Hexstead. Everyone needs the same version.', kind_i: 'This is an answer code. Here you need the invite from your friend.', kind_a: 'This is an invite. Here you need the answer your friend sent back.', other: 'This answer belongs to another invite. Send the code above and use the answer to it.' };

async function copy(text, msg) { let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = 0; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (e2) {} t.remove(); } if (ok) U.toast(msg); return ok; }

/* ---------- hosting ---------- */
const cfg = () => P.D.friends.setup, linkAt = i => S && S.links && S.links.find(l => l.cfg === i), live = l => !!l && l.L.state === 'open' && !!l.who;
function host() { if (!S || S.role !== 'host') { leave(); S = { role: 'host', links: [], room: null }; } }
function cut(l) { l.L.close(); S.links = S.links.filter(x => x !== l); }
async function invite(i, stun) { if (!named()) return; host(); const old = linkAt(i); if (old) cut(old); const s = S, l = { cfg: i, seat: S.room ? i + 1 : -1, who: null, text: '', err: '' }; S.links.push(l);
  l.L = new Link({ stun: stun || P.D.settings.helper === 'always', state: (L, st) => { if (S === s && S.links.includes(l)) moved(l, st); }, message: (L, m) => { if (S === s && S.links.includes(l)) heard(l, m); } }); draw();
  try { await l.L.invite({ n: P.D.name }); } catch (e) { console.error('invite', e); l.L.fail('failed'); return; } if (l.L.state === 'code' && await copy(l.L.code, '<b>Invite copied</b>Send it to your friend.')) l.copied = true; draw(); }
async function answered(l, text) { l.text = text; l.err = ''; if (!text.trim()) return draw(); const d = await decode(text); if (!S || !S.links.includes(l) || l.text !== text || l.L.state !== 'code') return;
  if (d.err) { l.err = ERR[d.err]; return draw(); } if (d.kind !== 'a') { l.err = ERR.kind_a; return draw(); }
  if (d.data.x !== l.L.x) { const o = S.links.find(q => q.L.x === d.data.x && q.L.state === 'code'); if (!o) { l.err = ERR.other; return draw(); } l.text = ''; l = o; } // pasted at another seat
  try { await l.L.accept(d.data); l.text = ''; } catch (e) { console.error('answer', e); l.err = ERR.broken; l.L.fail('failed'); } draw(); }
function moved(l, st) { if (st === 'lost') { const nm = l.who && l.who.name; if (S.room && l.seat > 0 && l.who) S.room.link(l.seat, false); if (nm) U.toast(`<b>${esc(nm)} left</b>The connection is gone.`, 'warn'); l.who = null; if (!S.room) lobby(); } draw(); }
const num = (x, a, b, d) => Number.isInteger(x) ? Math.max(a, Math.min(b, x)) : d;
function heard(l, m) {
  if (m.t === 'hello' && !l.who) { const w = { id: typeof m.id === 'string' ? m.id.slice(0, 40) : '', name: (typeof m.name === 'string' && m.name.trim().slice(0, 14)) || 'Friend', r: num(m.r, 100, 4000, 1000), n: num(m.n, 0, 1e6, 0) };
    if (!/^[0-9a-f]{8,}$/.test(w.id) || w.id === P.me().id || S.links.some(x => x !== l && live(x) && x.who.id === w.id)) { l.L.send({ t: 'no', why: 'This player already sits at the table. If you copied your progress from there, reset it in Settings on one computer.' }); setTimeout(() => { if (S && S.links.includes(l)) { cut(l); draw(); } }, 400); return; }
    l.who = w; U.snd('good'); U.toast(`<b>${esc(w.name)} is here</b>`); (P.D.pending[w.id] || []).forEach(r => l.L.send({ ...r, late: true }));
    if (S.room) { const q = S.room.seats; let k = q.findIndex((x, i) => i && x.id === w.id && !x.on); if (k > 0 && k !== l.seat) { const o = S.links.find(x => x !== l && x.seat === k); if (o) cut(o); l.seat = k; l.cfg = k - 1; } else if (k < 0) k = l.seat;
      const other = q[k].id !== w.id; if (!q[k].id || q[k].on) { l.L.send({ t: 'no', why: 'There is no free seat in this game.' }); return; } S.room.link(k, true, other ? w : null); } else lobby(); draw(); }
  else if (m.t === 'act' && l.who && S.room && l.seat > 0) S.room.act(l.seat, m.a, m.id);
  else if (m.t === 'got' && l.who) { const a = P.D.pending[l.who.id]; if (a) { P.D.pending[l.who.id] = a.filter(r => r.gid !== m.gid); if (!P.D.pending[l.who.id].length) delete P.D.pending[l.who.id]; P.save(); } }
}
function table() { const c = cfg(), me = P.me(); return [{ name: me.name, r: me.r, kind: 'host' }].concat(c.seats.map((v, i) => { if (v === 'x') return null; if (v !== 'f') return { name: LV[v].name + ' bot', kind: 'bot' }; const l = linkAt(i); return live(l) ? { name: l.who.name, r: l.who.r, id: l.who.id, kind: 'friend' } : { name: 'Free seat', kind: 'open' }; })).filter(Boolean); }
function lobby() { if (S && S.role === 'host' && !S.room) S.links.forEach(l => { if (live(l)) l.L.send({ t: 'lobby', host: P.D.name, seats: table(), map: cfg().map, target: cfg().target }); }); }
const canStart = () => !!S && S.role === 'host' && !S.room && cfg().seats.some(v => v === 'f') && cfg().seats.every((v, i) => v !== 'f' || live(linkAt(i)));
function run(room) { S.room = room; room.delay = U.delay; room.send = (k, m) => { if (k === 0) { const t = JSON.stringify(m); setTimeout(() => U.state(JSON.parse(t)), 0); } else { const l = S && S.links.find(x => x.seat === k); if (l) l.L.send(m); } };
  room.onChange = r => { if (r.s.phase !== 'over') { P.D.hosted = r.save(); P.save(); return; }
    /* over: keep every result until its player confirms it, then the table is free for the next game */
    r.stop(); r.seats.forEach((q, k) => { if (k && q.id) (P.D.pending[q.id] = (P.D.pending[q.id] || []).slice(-4)).push(r.message(k, [])); }); P.D.hosted = null; P.save(true); if (S && S.room === r) { S.room = null; lobby(); } };
  room.start(); }
function start() { if (!canStart()) return; const c = cfg(), order = [0, 1, 2].filter(i => c.seats[i] !== 'x'); S.links.forEach(l => { l.cfg = order.indexOf(l.cfg); }); c.seats = order.map(i => c.seats[i]).concat(['x', 'x', 'x']).slice(0, 3); // no gaps: seat i is player i + 1
  const me = P.me(), bots = U.botNames(), seats = [{ id: me.id, name: me.name, r: me.r, n: me.n, on: true }]; S.links = S.links.filter(l => { if (live(l) && c.seats[l.cfg] === 'f') return true; l.L.close(); return false; });
  c.seats.forEach((v, i) => { if (v === 'x') return; if (v === 'f') { const l = linkAt(i); l.seat = seats.length; seats.push({ ...l.who, on: true }); } else seats.push({ name: bots.pop(), bot: v }); });
  run(Room.create({ gid: me.id.slice(0, 8) + '-' + Date.now().toString(36), seed: (Math.random() * 2 ** 31) | 0, map: c.map, target: c.target, dice: c.dice, seats })); }
/* An unfinished game: opens paused, everyone comes back with a new invite. */
function resume() { const h = P.D.hosted; if (!h) return; host(); S.links.slice().forEach(cut); const seats = h.seats.map((q, i) => ({ ...q, on: i === 0 })); cfg().seats = [1, 2, 3].map(i => !seats[i] ? 'x' : seats[i].id ? 'f' : h.s.p[i].bot); run(new Room({ gid: h.gid, s: h.s, seats, send: () => {} })); }

/* ---------- joining ---------- */
async function join(text) { inv.text = text; inv.err = ''; if (!text.trim()) return draw(); const d = await decode(text); if (inv.text !== text) return; if (d.err) { inv.err = ERR[d.err]; return draw(); } if (d.kind !== 'i') { inv.err = ERR.kind_i; return draw(); } if (!named()) return;
  if (S && S.role === 'guest') S.L.close(); else leave(); const s = S = { role: 'guest', from: String(d.data.n || 'your friend').slice(0, 14), lobby: null };
  s.L = new Link({ stun: d.data.stun === 1 && P.D.settings.helper !== 'never', message: (L, m) => { if (S === s) told(m); }, state: (L, st) => { if (S !== s) return;
    if (st === 'open') { const me = P.me(); L.send({ t: 'hello', id: me.id, name: me.name, r: me.r, n: me.n }); U.snd('good'); } if (st === 'lost') { s.lobby = null; U.lost(); U.toast('<b>Connection lost</b>Ask for a new invite to go on.', 'warn'); } draw(); } });
  inv.text = ''; draw(); try { await s.L.answer(d.data, { n: P.D.name }); if (S === s && s.L.state === 'code') await copy(s.L.code, '<b>Answer copied</b>Send it back to ' + esc(s.from) + '.'); } catch (e) { console.error('join', e); if (S === s) { S = null; inv.err = ERR.broken; } } draw(); }
function told(m) { if (m.t === 'lobby' && Array.isArray(m.seats)) { S.lobby = { host: String(m.host), target: num(m.target, 1, 99, 10), map: m.map === 'random' ? 'random' : 'balanced', seats: m.seats.slice(0, 4).map(q => ({ name: String(q && q.name), r: num(q && q.r, 0, 9999, null), kind: String(q && q.kind), id: q && q.id })) }; draw(); }
  else if (m.t === 'state' && m.view) { if (!m.late) S.lobby = null; U.state(m); } else if (m.t === 'no') { U.toast(esc(String(m.why).slice(0, 200)), 'warn'); S.L.close(); S = null; draw(); } }

/* ---------- used by the game ---------- */
function act(a, id) { if (!S) return false; if (S.role === 'guest') return S.L.send({ t: 'act', a, id }); const r = S.room; if (!r) return false; setTimeout(() => r.act(0, JSON.parse(JSON.stringify(a)), id), 0); return true; }
function got(gid) { if (S && S.role === 'guest') S.L.send({ t: 'got', gid }); }
function leave() { if (!S) return; const s = S; S = null; if (s.role === 'host') { if (s.room) { s.room.stop(); if (s.room.s.phase !== 'over') P.D.hosted = s.room.save(); } s.links.forEach(l => l.L.close()); } else s.L.close(); inv = { text: '', err: '' }; P.save(true); }
const linked = () => !!S && (S.role === 'host' || S.L.state === 'open');

/* ---------- screens ---------- */
const codeBox = (id, code, what) => `<textarea class="code" id="${id}" readonly rows="3" aria-label="${what}">${esc(code)}</textarea><button class="btn sm" data-a="f:copy:${id}">Copy ${what.toLowerCase()}</button>`;
const pasteBox = (id, text, err, hint) => `<div class="paste"><textarea class="code" id="${id}" rows="2" placeholder="${hint}" aria-label="${hint}" spellcheck="false">${esc(text)}</textarea><button class="btn sm" data-a="f:paste:${id}">Paste</button></div>${err ? `<p class="bad" role="alert">${err}</p>` : ''}`;
const HELP = 'It asks a public service (Google or Cloudflare) for your internet address. No game data goes there.';
function linkBox(i) { const l = linkAt(i), st = l ? l.L.state : 'none', can = P.D.settings.helper !== 'never';
  if (st === 'none' || st === 'closed') return `<button class="btn" data-a="f:invite:${i}">Create invite</button>`; if (st === 'making') return '<p class="tip">Creating the invite…</p>';
  if (st === 'code') return `<ol class="steps2"><li><span>Send this invite to your friend, for example over WhatsApp or Discord. It contains your internet address, so send it only to them.</span>${codeBox('fc-i' + i, l.L.code, 'Invite')}</li><li><span>Your friend sends an answer back. Paste it here.</span>${pasteBox('fc-a' + i, l.text, l.err, 'Answer code')}</li></ol><p class="tip">The invite works once and only while Hexstead stays open.</p>`;
  if (st === 'linking' || (st === 'open' && !l.who)) return '<p class="tip">Connecting. This can take up to 30 seconds…</p>';
  if (st === 'open') return `<p class="here"><i class="tick">✓</i><b>${esc(l.who.name)}</b><span class="mut">rating ${l.who.r}</span></p>`;
  if (st === 'lost') return `<p class="tip">The connection was lost. Send a new invite.</p><button class="btn" data-a="f:invite:${i}">Create new invite</button>`;
  return `<p><b>No connection.</b> ${l.L.stun ? 'The internet connection of one of you blocks direct links. In the same Wi-Fi it works. Otherwise a free VPN such as Tailscale on both computers helps, then create a new invite.' : 'That is normal for many internet connections.' + (can ? ' With the address helper it usually works. ' + HELP : ' The address helper is turned off in Settings.')}</p><div class="row">${can && !l.L.stun ? `<button class="btn pri" data-a="f:invite:${i}:1">New invite with address helper</button>` : ''}<button class="btn" data-a="f:invite:${i}">Try again${l.L.stun ? '' : ' without it'}</button></div>`; }
function joinBox() { const g = S && S.role === 'guest' ? S : null, st = g && g.L.state, again = `<p class="tip">Got a new invite?</p>${pasteBox('fc-j', inv.text, inv.err, 'Invite code')}`;
  if (!g || st === 'lost' || st === 'failed' || st === 'closed') return pasteBox('fc-j', inv.text, inv.err, 'Invite code'); if (st === 'making') return '<p class="tip">Creating your answer…</p>';
  if (st === 'code') return `<p>Send this answer back to <b>${esc(g.from)}</b>. The game connects as soon as they paste it. Keep Hexstead open.</p>${codeBox('fc-g', g.L.code, 'Answer')}${again}`; return '<p class="tip">Connecting…</p>'; }
const seatList = l => `<ul class="seats">${l.map(q => `<li class="${q.kind}"><b>${esc(q.name)}</b><span>${q.kind === 'bot' ? '' : q.r ? 'rating ' + q.r : ''}${q.kind === 'host' ? ', host' : ''}</span></li>`).join('')}</ul>`;
function record() { const f = P.D.friends, l = Object.values(f.met).sort((a, b) => b.n - a.n), gs = P.D.games.filter(g => g.net).slice(-6).reverse();
  return `<section><h2>Friends rating</h2><p class="lk"><b>${f.rating}</b> <span class="mut">${f.n ? 'after ' + root.Coach.plural(f.n, 'game') : 'Everyone starts at 1000.'}</span></p><p class="tip">Counts only against people, separate from your level. If you leave and a bot finishes for you, the game still counts.</p></section>
  <section><h2>Your friends</h2>${l.length ? `<table><tr><th></th><th>Games</th><th>You ahead</th><th>They ahead</th><th>Rating</th></tr>${l.slice(0, 20).map(m => `<tr><td>${esc(m.name)}</td><td>${m.n}</td><td>${m.up}</td><td>${m.down}</td><td>${m.r}</td></tr>`).join('')}</table>` : '<p class="tip">Fills in after your first game together.</p>'}</section>
  ${gs.length ? `<section><h2>Last games</h2><table>${gs.map(g => `<tr><td>${g.date}</td><td>${g.won ? 'Won' : ['', '1st', '2nd', '3rd', '4th'][g.place]} with ${g.vp}</td><td>${g.net.map(esc).join(', ')}</td><td>${g.dr >= 0 ? '+' : '−'}${Math.abs(g.dr)}</td></tr>`).join('')}</table></section>` : ''}`; }
function page() {
  const c = cfg(), h = P.D.hosted, g = S && S.role === 'guest' ? S : null, seg = U.seg; let main;
  if (g && g.L.state === 'open') main = `<h1>At the table of ${esc(g.lobby ? g.lobby.host : g.from)}</h1>${g.lobby ? seatList(g.lobby.seats) + `<p class="tip">First to ${g.lobby.target} points on a ${g.lobby.map === 'random' ? 'wild' : 'balanced'} island.</p>` : ''}<p>${esc(g.from)} starts the game. You can look around until then.</p><div class="row"><button class="btn" data-a="f:leave">Leave the table</button></div>`;
  else { const started = S && S.role === 'host', free = c.seats.some((v, i) => v === 'f' && !live(linkAt(i)));
    main = `<h1>Play with friends</h1><p class="lead">2 to 4 players, each with Hexstead on their own computer. No account and no game server. One of you hosts, and the host’s computer must stay on during the game.</p><div class="optrow"><label for="nm">Your name</label><input id="nm" maxlength="14" value="${P.D.name === 'You' ? '' : esc(P.D.name)}" placeholder="Name"></div>
    ${h && !(S && S.room) ? `<div class="resume"><div><b>Unfinished game</b><span>With ${h.seats.slice(1).map(q => esc(q.name)).join(', ')}, round ${Math.max(1, Math.ceil(h.s.turn / h.s.n))}</span></div>${ask ? '<button class="btn danger" data-a="f:drop:1">Delete it for everyone</button><button class="btn" data-a="f:drop:0">Keep it</button>' : '<button class="btn pri" data-a="f:resume">Continue</button><button class="btn ghost" data-a="f:drop">Discard</button>'}</div>` : ''}
    ${g ? '' : `<h2 class="part">Host a game</h2>${c.seats.map((v, i) => `<div class="fseat"><div class="botrow"><i class="chip" style="background:${root.Board.PCOL[i + 1]}"></i><span>Seat ${i + 2}</span>${seg('f:seat:' + i, v, [['f', 'Friend'], [0, 'Rookie'], [1, 'Casual'], [2, 'Skilled'], [3, 'Expert'], ['x', 'None']])}</div>${v === 'f' ? `<div class="flink">${linkBox(i)}</div>` : ''}</div>`).join('')}
    <div class="optrow"><label>Island</label>${seg('f:map', c.map, [['balanced', 'Balanced'], ['random', 'Wild']])}</div><div class="optrow"><label>Points to win</label>${seg('f:target', c.target, [[8, '8'], [10, '10'], [12, '12']])}</div><div class="optrow"><label>Dice</label>${seg('f:dice', c.dice, [['random', 'Random'], ['balanced', 'Even spread']])}</div>
    <div class="startrow"><button class="btn pri xl" data-a="f:start" ${canStart() ? '' : 'disabled'}>Start game</button>${started && S.links.some(live) ? '<button class="btn ghost" data-a="f:leave">Close the table</button>' : ''}</div>${canStart() ? '' : `<p class="tip">${free ? 'Every friend seat needs someone before you can start.' : 'Set at least one seat to Friend.'}</p>`}${h ? '<p class="tip">Starting a new game deletes the unfinished one.</p>' : ''}`}
    ${started && S.links.some(live) ? '' : `<h2 class="part">Join a game</h2><p>${g ? '' : 'Paste the invite your friend sent you.'}</p>${joinBox()}${P.D.table && !h ? '<p class="tip">You have an unfinished game. It goes on when the host invites you again.</p>' : ''}${g ? '<div class="row"><button class="btn ghost" data-a="f:leave">Cancel</button></div>' : ''}`}
    <p class="tip">The coach stays silent during games with friends. Afterwards you get your own review.</p>`; }
  return `<div class="cols"><section class="setup">${main}</section><aside class="side">${record()}</aside></div>`; }
/* Shown over the island when someone is missing. seats: from the own player on, seat: own place at the table */
function missing(seats, paused) {
  if (!S) return `<h3>Not connected</h3><p>Paste a new invite from the host to go on.</p>${joinBox()}<div class="row"><button class="btn ghost" data-a="leave">Leave</button></div>`;
  if (S && S.role === 'guest' && S.L.state !== 'open') return `<h3>No connection to ${esc(S.from)}</h3><p>The game is saved there. Ask for a new invite and paste it here.</p>${joinBox()}<div class="row"><button class="btn ghost" data-a="leave">Leave</button></div>`; if (!paused) return '';
  const out = seats.map((q, i) => i).filter(i => seats[i].id && !seats[i].on && seats[i].sub == null), names = out.map(i => esc(seats[i].name)).join(' and ');
  if (S.role === 'guest') return `<h3>Waiting for ${names}</h3><p class="tip">The game goes on when everyone is back or the host lets a bot play.</p>`;
  return `<h3>Waiting for ${names}</h3>${out.map(i => `<div class="fback"><div class="row"><b>${esc(seats[i].name)}</b><button class="btn sm" data-a="f:sub:${i}">Let a bot play</button></div>${linkBox(i - 1)}</div>`).join('')}<div class="row"><button class="btn ghost" data-a="leave">Save and leave</button></div>`; }
/* people a bot plays for: the host can bring them back at any time */
const subs = seats => S && S.role === 'host' && S.room ? seats.map((q, i) => i).filter(i => q0(seats[i])).map(i => `<div class="fback"><b>${esc(seats[i].name)}</b> <span class="mut">A bot plays for them.</span>${linkBox(i - 1)}</div>`).join('') : '';
const q0 = q => q.id && !q.on && q.sub != null;

const on = {
  invite: (i, stun) => invite(+i, stun === '1'), copy: id => copy($('#' + id).value, '<b>Copied</b>'), start, resume: () => { if (named()) { resume(); } }, leave: () => { leave(); draw(); },
  drop: k => { if (k === '1') { P.D.hosted = P.D.table = null; P.save(true); } ask = k == null; draw(); },
  paste: async id => { try { const t = await navigator.clipboard.readText(); if (t.trim()) input(id, t); else U.toast('The clipboard is empty.', 'warn'); } catch (e) { const t = $('#' + id); if (t) t.focus(); U.toast('Press Ctrl+V to paste (Cmd+V on a Mac).'); } },
  seat: (i, v) => { const l = linkAt(+i); if (l && v !== 'f') cut(l); cfg().seats[+i] = v === 'f' || v === 'x' ? v : +v; P.save(); lobby(); draw(); }, sub: i => { const l = linkAt(+i - 1); if (l) cut(l); if (S && S.room) S.room.sub(+i, 2); }
};
['map', 'target', 'dice'].forEach(k => { on[k] = v => { cfg()[k] = isNaN(+v) ? v : +v; P.save(); lobby(); draw(); }; });
function input(id, text) { if (id === 'fc-j') return join(text); const m = /^fc-a(\d)$/.exec(id), l = m && linkAt(+m[1]); if (l) answered(l, text); }
root.Friends = { init, on: (k, ...x) => { if (on[k]) on[k](...x); }, input, page, missing, subs, act, got, leave, linked, get active() { return !!S; }, get hosting() { return !!S && S.role === 'host'; }, get S() { return S; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
