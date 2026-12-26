/* Runs inside the page: plays the own seat in a game with friends by clicking. await netPlay(level, stopTurn) */
window.netPlay = async (lv, stopTurn) => { const H = HexsteadDebug, wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], mem = {}; let idle = 0, blind = 0, tries = {}, turn = -1;
  const click = q => { const b = document.querySelector(q); if (!b || b.disabled) return false; b.click(); return true; }, hit = q => { const e = document.querySelector(q); if (!e) return false; e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; };
  const settled = async () => { for (let i = 0; i < 1500 && H.G && H.G.sent; i++) await wait(2); };
  for (let i = 0; i < 20000 && !H.G; i++) await wait(5);
  while (H.view === 'game' && H.G) { const G = H.G, s = G.s; if (stopTurn && s.turn >= stopTurn) return { turn: s.turn, errs };
    if (++idle > 15000) { errs.push('STUCK ' + JSON.stringify({ phase: s.phase, cur: s.cur, need: s.need, paused: G.paused })); return { errs }; }
    if (s.phase === 'over' || G.sent || G.paused) { await wait(2); continue; } if (s.turn !== turn) { turn = s.turn; tries = {}; }
    if (G.offer) { if (!(Math.random() < .5 && click('[data-a="answer:1"]'))) if (!click('[data-a="answer:0"]') && ++blind > 500) { errs.push('an offer without buttons: ' + document.body.innerText.slice(0, 200)); return { errs }; } await settled(); await wait(1); idle = 0; continue; }
    if (s.phase === 'discard' ? !G.disc : s.cur !== 0) { await wait(2); continue; } idle = 0;
    const a = AI.decide(s, 0, lv, mem), key = JSON.stringify(a) + JSON.stringify(s.p[0].res) + s.phase; tries[key] = (tries[key] || 0) + 1; if (tries[key] > 6) { errs.push('no effect: ' + key + ' ' + G.mode + ' ' + document.body.innerText.slice(0, 200)); return { errs }; }
    if (a.t === 'settle' || a.t === 'city') { if (s.phase === 'main' && G.mode !== a.t) click(`[data-a="mode:${a.t}"]`); hit(`.sv[data-v="${a.v}"]`); } else if (a.t === 'road') { if (s.phase === 'main' && !s.free && G.mode !== 'road') click('[data-a="mode:road"]'); hit(`.se[data-e="${a.e}"]`); }
    else if (a.t === 'robber') { hit(`.sh[data-h="${a.h}"]`); if (H.G.victim) click('[data-a^="steal:"]'); } else if (a.t === 'roll' || a.t === 'end') click('[data-a="primary"]'); else if (a.t === 'dev') click('[data-a="buy"]');
    else if (a.t === 'discard') { a.res.forEach((k, r) => { while (k-- > 0) click(`[data-a="disc:${r}:1"]`); }); click('[data-a="discard"]'); }
    else if (a.t === 'bank') { if (!H.G.trade) click('[data-a="trade"]'); for (let k = HX.rates(s, 0)[a.give]; k--;) click(`[data-a="give:${a.give}:1"]`); click(`[data-a="get:${a.get}:1"]`); click('[data-a="bankgo"]'); await settled(); if (H.G && H.G.trade) click('[data-a="trade"]'); }
    else if (a.t === 'offer') { if (!H.G.trade) click('[data-a="trade"]'); a.give.forEach((k, r) => { while (k--) click(`[data-a="give:${r}:1"]`); }); a.get.forEach((k, r) => { while (k--) click(`[data-a="get:${r}:1"]`); }); click('[data-a="propose"]'); await settled();
      for (let i = 0; i < 400; i++) { const t = H.G && H.G.trade; if (!t || !t.replies || t.replies.every(r => !r.wait) || t.replies.some(r => r.ok)) break; await wait(3); } if (!click('[data-a^="deal:"]') && !click('[data-a^="counter:"]')) click('[data-a="trade"]'); tries = {}; }
    else if (a.t === 'plenty') { click('[data-a="dev:plenty"]'); a.res.forEach((k, r) => { while (k--) click(`[data-a="plenty:${r}:1"]`); }); click('[data-a="plentygo"]'); } else if (a.t === 'monopoly') { click('[data-a="dev:monopoly"]'); click(`[data-a="mono:${a.r}"]`); } else click(`[data-a="dev:${a.t}"]`);
    await settled(); await wait(0); if (/undefined|NaN/.test(document.body.innerText)) { errs.push('bad text'); return { errs }; } }
  return { errs, end: document.querySelector('.resh') && document.querySelector('.resh').innerText.replace(/\s+/g, ' ') }; };
