// Runs the coach on every decision of bot games, prints samples and score spread. jsc engine ai coach coach-test -- <games> <print>
const N = +(arguments[0] || 10), show = +(arguments[1] || 0), agg = {}; let printed = {}, bad = 0;
for (let g = 0; g < N; g++) { const s = HX.newGame({ seed: 900 + g, players: ['You', 'Mara', 'Otto', 'Ines'].map(n => ({ name: n })) }), mem = [{}, {}, {}, {}]; let k = 0;
  while (s.phase !== 'over' && k++ < 4000) { let p = s.cur; if (s.phase === 'discard') p = s.need.findIndex(x => x); const lv = [1, 3, 0, 2][p]; let a = AI.decide(s, p, lv, mem[p]);
    if (a.t === 'offer') { for (let q = 0; q < 4; q++) if (q !== p && AI.wantsTrade(s, q, p, a.get, a.give, 2)) { a = { t: 'trade', to: q, give: a.give, get: a.get }; break; } if (a.t === 'offer') continue; }
    const before = JSON.stringify(s), h = p === 0 && k % 5 === 0 ? Coach.hint(s, p) : null, r = Coach.rate(s, p, a, null); if (JSON.stringify(s) !== before) throw Error('coach changed the state on ' + a.t);
    if (r) { const key = r.title; (agg[key] = agg[key] || [[], [], [], []])[lv].push(r.score); const txt = r.lines.join(' '); const hs = h ? h.items.map(i => i.name + i.note).join() : ''; if (/undefined|NaN|null|  /.test(txt + hs)) { bad++; bad < 9 && print('BAD', txt, hs); } if (!(r.score >= 0 && r.score <= 100)) throw Error('score ' + key + r.score);
      printed[key] = printed[key] || 0; if (printed[key] < show && Math.random() < 0.3) { printed[key]++; print(`[${key}] ${r.label} ${r.score} (${r.rank}/${r.of})\n   ` + r.lines.join('\n   ')); } }
    const o = HX.act(s, a); if (!o.ok) throw Error(o.err); } }
print('\naverage score by bot level (Rookie/Casual/Skilled/Expert):'); for (const k in agg) print(k.padEnd(20), agg[k].map(a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0).padStart(4) + ' (' + a.length + ')' : '-').join('  ')); print('bad texts', bad);
for (const k in Coach.DRILLS) { let ok = 0; const t = Date.now(); for (let i = 0; i < 12; i++) { const d = Coach.drill(k, 5000 + i * 31, ['You', 'A', 'B', 'C']); if (d) { ok++; d.opts.forEach(x => Coach.rateDrill(d, x)); } } print('drill', k, ok + '/12', ((Date.now() - t) / 12).toFixed(0) + 'ms'); }
