// Positions where one road locks every rival out of a good spot: does the coach approve of it?
// jsc app/engine.js app/ai.js app/coach.js tools/race-test.js -- <games> <examples> [urgency]
if (arguments[2]) AI.W.urgency = +arguments[2];
const N = +(arguments[0] || 250), show = +(arguments[1] || 0), T = HX.T;
const res = { lock: [0, 0, 0], block: [0, 0, 0], dilemma: [0, 0, 0] }; let shown = 0, settleN = 0, settleOk = 0;
for (let g = 0; g < N; g++) {
  const base = HX.newGame({ seed: 4000 + g, map: 'balanced', players: ['You', 'Mara', 'Otto', 'Ines'].map(n => ({ name: n })) }); let found = {};
  AI.autoplay(base, [2,2,2,2], s => {
    if (s.cur !== 0 || s.phase !== 'main' || s.free || !s.p[0].rl) return false;
    const x = HX.clone(s); for (let r = 0; r < 5; r++) { x.bank[r] += x.p[0].res[r]; x.p[0].res[r] = 0; } (g % 2 ? [1,1,0,0,0] : [1,1,1,1,0]).forEach((k, r) => { x.p[0].res[r] = k; x.bank[r] -= k; });
    const before = [0,1,2,3].map(q => AI.reach(x, q).d);
    for (const e of HX.roadSpots(x, 0)) {
      const t = HX.clone(x); t.eo[e] = 0; const after = [0,1,2,3].map(q => AI.reach(t, q).d);
      for (let v = 0; v < 54; v++) {
        if (!HX.openSpot(x, v) || after[0][v] > 0) continue;
        if (before[0][v] === 0 && HX.has(x.p[0].res, HX.COST.settle)) continue; // then just settle it
        const threat = [1,2,3].filter(q => before[q][v] <= 1); if (!threat.length || threat.some(q => after[q][v] < 3)) continue;
        const spot = AI.place(x, 0, v).score, ready = HX.settleSpots(x, 0).filter(u => u !== v).map(u => AI.place(x, 0, u).score).sort((a, b) => b - a)[0];
        if (spot < 7 || (ready != null && spot < ready * 1.1)) continue;
        const kind = before[0][v] === 0 ? 'block' : ready != null ? 'dilemma' : 'lock'; if (found[kind]) continue; found[kind] = 1;
        const r = Coach.rate(x, 0, { t: 'road', e }), hint = AI.goals(x, 0)[0];
        res[kind][0]++; if (r.score >= 84) res[kind][1]++; if (hint.v === v) res[kind][2]++;
        if (kind === 'dilemma') { const u = HX.settleSpots(x, 0).filter(u => u !== v)[0]; const rs = Coach.rate(x, 0, { t: 'settle', v: u }); settleN++; if (rs.score < 68) settleOk++; }
        if (shown < show && r.score < 84) { shown++; print(`[${kind}] ${r.score} ${r.label}: ${r.lines.join(' ')}`); }
      }
    }
    return false; });
}
print('kind      cases  road rated 84+  coach\'s top plan is that spot');
for (const k in res) print(k.padEnd(10) + String(res[k][0]).padStart(4) + String(res[k][1]).padStart(12) + String(res[k][2]).padStart(18));
print('safe settlement taken instead of winning the race, rated below 68:', settleOk + '/' + settleN);
