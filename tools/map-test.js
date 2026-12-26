/* Checks every map and the discard limit, without a page. node tools/map-test.js [games per map] [map ...] */
'use strict';
const fs = require('fs'), path = require('path'); ['engine', 'ai', 'coach'].forEach(f => (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'app', f + '.js'), 'utf8')));
const X = HX, sum = X.sum, N = +(process.argv[2] || 20), only = process.argv.slice(3); let checks = 0; const ok = (what, x, more) => { checks++; if (!x) throw new Error('FAILED: ' + what + ' ' + JSON.stringify(more === undefined ? '' : more)); };
const mk = (shape, seed, n, o) => X.newGame({ seed, shape, players: Array.from({ length: n }, (_, k) => ({ name: 'P' + k })), ...o }), red = n => n === 6 || n === 8, median = a => a.sort((x, y) => x - y)[a.length >> 1];

ok('unknown maps and limits fall back', ['nope', '__proto__', 'constructor', null, 5].every(s => mk(s, 1, 2, { limit: 3 }).shape === 'classic') && mk('lagoon', 1, 2, { limit: 3 }).limit === 8 && X.topo({}) === X.T && X.topo({ shape: 'constructor' }) === X.T);
/* a 7 with exactly l - 1 and l cards, for every limit, and a save from before the setting */
for (const l of X.LIMITS.concat([undefined])) { const from = l === 0 ? 99 : l || 8; for (const have of [7, 8, 9, 10, 11, 12, 13, 19]) { let hit = false; for (let k = 0; k < 400 && !hit; k++) { const s = mk('classic', 5, 2, { limit: l }); if (l === undefined) { delete s.limit; delete s.shape; } s.phase = 'roll'; s.turn = 1; s.cur = 0; s.rng = k * 7919; s.p[1].res = [have, 0, 0, 0, 0]; s.bank[0] -= have; X.act(s, { t: 'roll' }); if (s.dice[0] + s.dice[1] !== 7) continue; hit = true;
  ok(`limit ${l}, ${have} cards`, have >= from ? s.phase === 'discard' && s.need[1] === Math.floor(have / 2) : s.phase === 'robber' && !s.need[1], [s.phase, s.need]); } ok('a 7 came up', hit); } }

for (const id of only.length ? only : Object.keys(X.SHAPES)) {
  const T = X.topo({ shape: id }), H = T.hexes.length, V = T.verts.length, E = T.edges.length, holes = id === 'lagoon' ? 1 : 0;
  ok(id + ': one connected piece', V - E + H === 1 - holes, [V, E, H]); const seen = new Set([0]), q = [0]; while (q.length) T.hexes[q.pop()].nb.forEach(j => { if (!seen.has(j)) { seen.add(j); q.push(j); } }); ok(id + ': every hex can be reached', seen.size === H);
  ok(id + ': the shore is a closed walk', T.coast.every((e, i) => { const a = T.edges[e], b = T.edges[T.coast[(i + 1) % T.coast.length]]; return a.h.length === 1 && [a.a, a.b].some(v => v === b.a || v === b.b); }) && new Set(T.coast).size === T.coast.length);
  let slow = 0, flat = 0; const t0 = Date.now(), M = 60;
  for (let i = 0; i < M; i++) { const bal = i % 2 === 1, t = Date.now(), s = mk(id, 31 + i * 977, 4, { map: bal ? 'balanced' : 'random' }); slow = Math.max(slow, Date.now() - t); const w = s.hex.filter(h => h.t < 0);
    ok(id + ': wasteland has no number, the rest has one', w.length >= 1 && s.hex.every(h => (h.t < 0) === !h.n) && s.hex.length === H); ok(id + ': bandit starts in the wasteland', s.hex[s.robber].t < 0);
    ok(id + ': 6 and 8 never touch', T.hexes.every((h, a) => !red(s.hex[a].n) || h.nb.every(b => !red(s.hex[b].n)))); const c = [0, 0, 0, 0, 0]; s.hex.forEach(h => { if (h.t >= 0) c[h.t]++; }); ok(id + ': a fair share of every resource', Math.max(...c) - Math.min(...c) <= 1, c);
    const pv = s.ports.flatMap(p => [T.edges[p.e].a, T.edges[p.e].b]); ok(id + ': harbors on the shore, none shares a crossing', new Set(pv).size === pv.length && s.ports.every(p => T.coast.includes(p.e)) && [0, 1, 2, 3, 4].every(r => s.ports.some(p => p.t === r)));
    if (bal) { let bad = 0; T.hexes.forEach((h, a) => h.nb.forEach(b => { if (s.hex[a].n && s.hex[a].n === s.hex[b].n) bad++; })); T.verts.forEach(v => { if (sum(v.h.map(h => X.PIPS[s.hex[h].n])) > 12) bad++; }); if (!bad) flat++; } }
  ok(id + ': balanced islands are balanced', flat === M / 2, flat);
  const made = ((Date.now() - t0) / M).toFixed(0), rounds = [], wins = [0, 0, 0, 0], sevens = {}; let texts = 0, over = 0;
  for (let i = 0; i < N; i++) { const n = 2 + i % 3, lim = X.LIMITS[i % X.LIMITS.length], s = mk(id, 500 + i * 7919, n, { map: i % 2 ? 'balanced' : 'random', limit: lim }), mem = s.p.map(() => ({})); let g = 0;
    while (s.phase !== 'over' && g++ < 6000 && s.turn < 400) { const p = s.phase === 'discard' ? s.need.findIndex(x => x) : s.cur; let a = AI.decide(s, p, 2 + (p + i) % 2, mem[p]); if (a.t === 'offer') { for (let q = 0; q < n; q++) if (q !== p && AI.wantsTrade(s, q, p, a.get, a.give, 2)) { a = { t: 'trade', to: q, give: a.give, get: a.get }; break; } if (a.t === 'offer') continue; }
      if (g % 9 === 0 || a.t === 'robber') { const r = Coach.rate(s, p, a, null), h = p === s.cur ? Coach.hint(s, p) : null, t = (r ? r.lines.join(' ') : '') + (h ? h.items.map(x => x.name + x.note).join() : ''); texts++; ok(id + ': the coach makes sense', !/undefined|NaN|null/.test(t) && (!r || (r.score >= 0 && r.score <= 100)), t); }
      const o = X.act(s, a); ok(id + ': bots only make legal moves', o.ok, [o.err, a]); }
    ok(id + ': every game has a winner', s.winner >= 0, { seed: i, turn: s.turn }); over++; rounds.push(Math.ceil(s.turn / n)); if (n === 4) wins[s.winner]++;
    for (let r = 0; r < 5; r++) ok('19 cards of each kind', s.bank[r] + s.p.reduce((a, q) => a + q.res[r], 0) === 19); }
  console.log(`${id.padEnd(9)} ${H} hexes, ${V} crossings, shore ${T.coast.length}; new island ${made} ms (slowest ${slow}); ${over} games, ${median(rounds)} rounds, ${texts} coach texts`);
}
console.log(`map-test: ${checks} checks passed`);
