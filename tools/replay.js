// Re-rates coach reports or saved mistakes with the current coach.
// jsc app/engine.js app/ai.js app/coach.js tools/replay.js -- <exported file or save.json>
const d = JSON.parse(readFile(arguments[0]));
for (const x of d.reports || []) { const s = JSON.parse(x.st), a = x.a;
  const r = a.t === 'answer' ? Coach.rateTrade(s, 0, a.from, a.give, a.get, !a.yes) : Coach.rate(s, 0, a, null);
  print(`#${x.id} ${x.date} ${x.title}: was ${x.score}, now ${r ? r.score : 'not rated'}\n  player says: ${x.note || '-'}\n  coach said:  ${x.lines.join(' ')}\n  coach now:   ${r ? r.lines.join(' ') : '-'}\n  best plans:  ${s.phase === 'main' ? AI.goals(s, 0).slice(0, 3).map(g => Coach.goalName(s, g) + ' ' + g.score.toFixed(2)).join(' | ') : s.phase}`); }
print(`${(d.reports || []).length} reports, ${(d.mistakes || []).length} open mistakes`);
