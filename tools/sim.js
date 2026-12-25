// Self-play checks. Run: jsc app/engine.js app/ai.js tools/sim.js -- <mode> <games> <seed>
const [mode, gs, sd] = arguments; const N = +(gs || 200); let seed = +(sd || 1);
const mk = (i, n) => HX.newGame({ seed: seed * 100003 + i * 7919, players: Array.from({ length: n || 4 }, (_, k) => ({ name: 'P' + k, bot: 0 })), map: i % 2 ? 'balanced' : 'random' });
const check = s => { // conservation of cards and pieces
  for (let r = 0; r < 5; r++) { let t = s.bank[r]; s.p.forEach(q => { t += q.res[r]; if (q.res[r] < 0) throw Error('negative'); }); if (t !== 19) throw Error('cards leak ' + r + ' ' + t); }
  s.p.forEach((q, p) => { const a = s.vo.filter((o, v) => o === p && s.vc[v] === 1).length, c = s.vo.filter((o, v) => o === p && s.vc[v] === 2).length, e = s.eo.filter(o => o === p).length;
    if (a + q.sl !== 5 || c + q.cl !== 4 || e + q.rl !== 15) throw Error('pieces leak'); });
};
if (mode === 'levels') {
  for (const [a, b] of [[0,1],[1,2],[2,3]]) { let w = 0, done = 0, turns = 0; const t0 = Date.now();
    for (let i = 0; i < N; i++) { const lv = i % 2 ? [a,b,a,b] : [b,a,b,a]; const s = AI.autoplay(mk(i), lv); check(s); if (s.winner >= 0) { done++; turns += s.turn; if (lv[s.winner] === b) w++; } }
    print(AI.LEVELS[b].name, 'beats', AI.LEVELS[a].name, (100 * w / done).toFixed(1) + '%', 'finished', done + '/' + N, 'avg turns', (turns / done).toFixed(0), 'ms/game', ((Date.now() - t0) / N).toFixed(0)); }
  print('illegal moves tried:', AI.autoplay.errs || 0, AI.autoplay.last || '');
}
if (mode === 'single') { for (let b = 0; b < 4; b++) { let w = 0; for (let i = 0; i < N; i++) { const lv = [b,b,b,b]; lv[i % 4] = 3; const s = AI.autoplay(mk(i), lv); if (s.winner === i % 4) w++; } print('1 Expert vs 3', AI.LEVELS[b].name, (100 * w / N).toFixed(1) + '%'); } }
if (mode === 'tweak') { // extra args: JSON of weight overrides; plays 2 tweaked vs 2 current experts
  const base = JSON.parse(JSON.stringify(AI.W)), alt = Object.assign({}, base, JSON.parse(arguments[3])); let w = 0, d = 0;
  for (let i = 0; i < N; i++) { const o = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]][i % 6]; const s = AI.autoplay(mk(i), [3,3,3,3], null, [0,1,2,3].map(k => o.includes(k) ? alt : base)); if (s.winner >= 0) { d++; if (o.includes(s.winner)) w++; } }
  print((100 * w / d).toFixed(1) + '%', arguments[3]);
}
if (mode === 'opening') { // does the opening score predict wins? noisy placement, expert play afterwards
  const b = [[0,0],[0,0],[0,0],[0,0]], save = AI.LEVELS[3].place;
  for (let i = 0; i < N; i++) { const s = mk(i); AI.LEVELS[3].place = 3; AI.autoplay(s, [3,3,3,3], x => x.phase === 'roll'); AI.LEVELS[3].place = save;
    const q = s.p.map((_, p) => { let t = 0; const e = HX.clone(s); for (let v = 0; v < 54; v++) if (e.vo[v] === p) { e.vo[v] = -1; } for (let v = 0; v < 54; v++) if (s.vo[v] === p) { t += AI.place(e, p, v, null, true).score; e.vo[v] = p; } return t; });
    const ord = [0,1,2,3].sort((x, y) => q[y] - q[x]); AI.autoplay(s, [3,3,3,3]); ord.forEach((p, k) => { b[k][1]++; if (s.winner === p) b[k][0]++; }); }
  print('win rate by opening-score rank (best to worst):', b.map(x => (100 * x[0] / x[1]).toFixed(0) + '%').join('  '));
}
