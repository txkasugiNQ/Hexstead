/* Checks the rules of games with friends, without a page or a network. node tools/room-test.js [games] */
'use strict';
const fs = require('fs'), path = require('path'); ['engine', 'ai', 'coach', 'room'].forEach(f => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'app', f + '.js'), 'utf8')));
const { Room, view, valid, rate } = Rooms, N = +(process.argv[2] || 12), X = HX, sum = X.sum; let checks = 0; const ok = (what, x, more) => { checks++; if (!x) throw new Error('FAILED: ' + what + ' ' + JSON.stringify(more === undefined ? '' : more)); };
const person = (i, on = true) => ({ id: 'p' + i, name: 'P' + i, r: 1000, n: 0, on }), bot = lv => ({ name: 'B' + lv, bot: lv });
const total = s => { for (let r = 0; r < 5; r++) ok('19 cards of each kind', s.bank[r] + s.p.reduce((a, q) => a + q.res[r], 0) === 19 && s.p.every(q => q.res[r] >= 0)); };

/* What a seat is told must not depend on what it cannot see: change every secret and compare. */
function noLeak(room, k) { const a = room.s, b = X.clone(a), R = Math.random; if (a.phase === 'over' || !a.turn) return;
  b.seed = b.rng = Math.floor(R() * 1e9); b.bag = b.bag.map(() => [1, 1]); const pool = [], hid = a.deck.slice(); b.p.forEach((q, i) => { if (i === k) return; q.res.forEach((c, r) => { while (c--) pool.push(r); }); ['dev', 'fresh'].forEach(f => q[f].forEach((c, r) => { while (c--) hid.push(r); })); });
  const mix = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }; mix(pool); mix(hid);
  b.p.forEach((q, i) => { if (i === k) return; let n = sum(q.res); q.res = [0, 0, 0, 0, 0]; while (n--) q.res[pool.pop()]++; ['dev', 'fresh'].forEach(f => { let m = sum(q[f]); q[f] = [0, 0, 0, 0, 0]; while (m--) q[f][hid.pop()]++; }); }); b.deck = hid;
  const x = JSON.stringify(view(a, k)), y = JSON.stringify(view(b, k)); ok('a view holds nothing secret', x === y, { k, turn: a.turn }); }

/* Plays through the message interface only, with what the seat is told. */
function play(seats, seed) { return new Promise((done, fail) => {
  const mem = seats.map(() => ({})), last = {}; let id = 0, moves = 0, trades = 0; const room = Room.create({ gid: 'g' + seed, seed, map: 'balanced', shape: Object.keys(X.SHAPES)[seed % 6], limit: X.LIMITS[(seed >> 1) % 6], target: 10, dice: seed % 2 ? 'balanced' : 'random', seats, delay: () => 0, wait: 50, send: (k, m) => { const t = JSON.stringify(m); try { ok('everyone is on the same map', m.view.shape === room.s.shape && m.view.limit === room.s.limit && m.view.vo.length === X.topo(room.s).verts.length); ok('own hand is right', m.view.p[0].res.join() === room.s.p[k].res.join() && m.view.p.every((q, i) => sum(q.res) === sum(room.s.p[(i + k) % seats.length].res))); noLeak(room, k); } catch (e) { fail(e); } setImmediate(() => { try { got(k, JSON.parse(t)); } catch (e) { fail(e); } }); } });
  const real = room.tick.bind(room); room.tick = () => { total(room.s); real(); };
  function got(k, m) { last[k] = m; if (m.nack != null && !/offer is gone/.test(m.err)) throw new Error('refused: ' + m.err); /* another player may have been faster */ const s = m.view; m.ev.forEach(e => { if (e.e === 'trade') trades++; if (e.e === 'dev') ok('bought cards stay secret', e.p === 0 ? e.c >= 0 : e.c === -1); if (e.e === 'robber' && e.who >= 0) ok('stolen cards stay secret', e.p === 0 || e.who === 0 ? e.r >= 0 : e.r === -1); });
    if (s.phase === 'over') { room.stop(); return done({ room, last, moves, trades }); } if (last[k + 'busy'] && m.ack == null && m.nack == null) return; last[k + 'busy'] = false; if (m.paused) return;
    const send = a => { last[k + 'busy'] = true; moves++; room.act(k, a, ++id); };
    if (m.offer && m.offer.ask) return send({ t: 'answer', oid: m.offer.id, yes: Math.random() < .5 && X.has(s.p[0].res, m.offer.get) });
    if (m.offer && m.offer.p === 0) { const i = m.offer.ans.findIndex((x, i) => i && (x === true || Array.isArray(x))); if (i > 0) return send({ t: 'deal', to: i }); if (m.offer.ans.slice(1).some(x => x === null)) return; return send({ t: 'end' }); }
    if (m.offer) return; if (s.phase === 'discard' ? !s.need[0] : s.cur !== 0) return; const a = AI.decide(s, 0, 2, mem[k]); if (a.t === 'plenty' || a.t === 'monopoly') checks++; send(a); }
  room.start(); setTimeout(() => fail(new Error('stuck: ' + JSON.stringify({ phase: room.s.phase, cur: room.s.cur, turn: room.s.turn, offer: room.offer }))), 40000).unref(); }); }

(async () => {
  /* bad input */
  for (const a of [null, 5, 'roll', {}, { t: 'trade', to: 1, give: [0, 0, 0, 0, 0], get: [19, 0, 0, 0, 0] }, { t: 'settle', v: 54 }, { t: 'road', e: 72 }, { t: 'settle', v: '3' }, { t: 'road', e: -1 }, { t: 'road', e: 1.5 }, { t: 'robber', h: 19 }, { t: 'plenty', res: [3, -1, 0, 0, 0] }, { t: 'plenty', res: [2, 0, 0, 0] }, { t: 'monopoly', r: 'x' }, { t: 'bank', give: 0, get: 7 }, { t: '__proto__' }]) ok('refuses ' + JSON.stringify(a), valid(a) === null);
  ok('moves are checked against the map in play', valid({ t: 'settle', v: 60 }, { shape: 'big' }) && valid({ t: 'robber', h: 28 }, { shape: 'big' }) && !valid({ t: 'robber', h: 29 }, { shape: 'big' }) && !valid({ t: 'settle', v: 60 }, { shape: 'classic' }) && !valid({ t: 'settle', v: 60 }, { shape: '__proto__' }));
  { const sent = [], r = Room.create({ gid: 'x', seed: 3, map: 'random', target: 10, dice: 'random', seats: [person(0), person(1), bot(1)], send: (k, m) => sent.push([k, m]), delay: () => 1e6 }); r.start(); const c = r.s.cur, o = [0, 1].find(k => k !== c), v = X.settleSpots(r.s, c)[0], before = JSON.stringify(r.s);
    ok('only the player whose turn it is may move', !r.act(o, { t: 'settle', v }, 1) && JSON.stringify(r.s) === before && sent[sent.length - 1][1].nack === 1);
    if (r.person(c)) { r.link(o, false); ok('paused while someone is away', r.paused() && !r.act(c, { t: 'settle', v }, 2) && JSON.stringify(r.s) === before); r.sub(o, 2); ok('a bot can fill in', !r.paused() && r.act(c, { t: 'settle', v }, 3)); r.link(o, true); ok('the seat goes back to its player', r.person(o)); } r.stop(); }
  { const r = Room.create({ gid: 'y', seed: 4, map: 'random', target: 10, dice: 'random', seats: [person(0), person(1), person(2)], send: () => {}, delay: () => 1e6 }), s = r.s; s.phase = 'main'; s.turn = 9; s.cur = 1; s.rolled = true; const g = (p, a) => { a.forEach((n, i) => { s.p[p].res[i] += n; s.bank[i] -= n; }); }; g(1, [2, 0, 0, 0, 0]); g(2, [0, 1, 0, 0, 0]);
    ok('an offer needs the cards', !r.act(1, { t: 'offer', give: [3, 0, 0, 0, 0], get: [0, 1, 0, 0, 0] }, 1)); ok('no negative offers', !r.act(1, { t: 'offer', give: [1, -1, 0, 0, 0], get: [0, 0, 0, 0, 1] }, 1)); ok('offer', r.act(1, { t: 'offer', give: [1, 0, 0, 0, 0], get: [0, 1, 0, 0, 0] }, 2));
    ok('no deal before an answer', !r.act(1, { t: 'deal', to: 1 }, 3)); const oid = r.offer.id; r.act(0, { t: 'answer', oid, yes: true }, 4); ok('nobody can accept without the cards', r.offer.ans[0] === false); ok('only asked once', !r.act(0, { t: 'answer', oid, yes: true }, 5)); r.act(2, { t: 'answer', oid, yes: true }, 6); ok('others cannot close it', !r.act(0, { t: 'deal', to: 2 }, 7)); ok('deal', r.act(1, { t: 'deal', to: 1 }, 8) && s.p[1].res.join() === '1,1,0,0,0' && s.p[2].res.join() === '1,0,0,0,0' && !r.offer); total(s); r.stop(); }
  /* rating */
  const S = [person(0), person(1), person(2), { id: null, name: 'Bot' }]; ok('rating: winner up, last down, bots ignored', rate(S, [10, 8, 4, 9], 0).join() === '20,0,-20,0', rate(S, [10, 8, 4, 9], 0)); ok('rating: no change alone', rate([person(0), bot(1)], [10, 2], 0).join() === '0,0'); ok('rating: beating a stronger friend pays more', rate([{ ...person(0), r: 900 }, { ...person(1), r: 1200 }], [10, 5], 0)[0] > 30);
  /* full games */
  const mixes = [[person(0), person(1)], [person(0), person(1), person(2)], [person(0), person(1), person(2), person(3)], [person(0), person(1), bot(2), bot(1)], [person(0), person(1), person(2), bot(3)]]; let moves = 0, trades = 0; const wins = {};
  await Promise.all(Array.from({ length: N }, async (_, i) => { const r = await play(mixes[i % 5], 100 + i); moves += r.moves; trades += r.trades; ok('a winner', r.room.s.winner >= 0); const w = `${r.room.s.n}p seat ${r.room.s.winner}`; wins[w] = (wins[w] || 0) + 1; }));
  console.log(`room-test: ${checks} checks passed, ${N} games, ${moves} moves, ${trades} trades seen`); if (N > 20) console.log(wins); process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
