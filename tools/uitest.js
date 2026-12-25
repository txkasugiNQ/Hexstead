/* Paste into the page: plays the human seat through the real UI handlers. await uiPlay(level, games) */
window.uiPlay = async (lv, games, stopTurn) => { const H = HexsteadDebug, wait = ms => new Promise(r => setTimeout(r, ms)), out = []; const errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ')); ce(...a); };
  const click = q => { const b = document.querySelector(q); if (!b || b.disabled) return false; b.click(); return true; };
  for (let g = 0; g < games; g++) { if (!H.G) { H.go('home'); click('[data-a="start"]'); } const mem = {}; let n = 0, idle = 0;
    while (H.view === 'game' && n++ < 20000) { const G = H.G, s = G && G.s; if (!s || s.phase === 'over') { await wait(20); continue; } if (stopTurn && s.turn >= stopTurn && s.cur === 0 && s.phase === 'main') return { stopped: s.turn, errs };
      if (G.offer) { click(`[data-a="answer:${Math.random() < .5 ? 1 : 0}"]`); continue; }
      if (s.phase === 'discard' ? !(s.need[0] && G.disc) : s.cur !== 0) { await wait(3); if (++idle > 4000) { errs.push('STUCK ' + s.phase + ' cur ' + s.cur); return { errs }; } continue; } idle = 0;
      const a = AI.decide(s, 0, lv, mem), sp = (k, i) => { const e = document.querySelector(`.s${k}[data-${k}="${i}"]`); if (!e) { errs.push(`no spot ${k}${i} in ${s.phase}/${G.mode}`); return; } e.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
      const before = JSON.stringify(s) + G.mode;
      if (a.t === 'settle') { if (s.phase === 'main') click('[data-a="mode:settle"]'); sp('v', a.v); } else if (a.t === 'city') { click('[data-a="mode:city"]'); sp('v', a.v); } else if (a.t === 'road') { if (s.phase === 'main' && !s.free) click('[data-a="mode:road"]'); sp('e', a.e); }
      else if (a.t === 'robber') { sp('h', a.h); if (H.G.victim) click(`[data-a="steal:${a.who}"]`); } else if (a.t === 'roll') click('[data-a="primary"]'); else if (a.t === 'end') { if (Math.random() < .15 && click('[data-a="target"]')) { const t = document.querySelector('.sv'); if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true })); else H.G.mode = null; } click('[data-a="primary"]'); } else if (a.t === 'dev') click('[data-a="buy"]');
      else if (a.t === 'discard') { a.res.forEach((k, r) => { while (k--) click(`[data-a="disc:${r}:1"]`); }); click('[data-a="discard"]'); }
      else if (a.t === 'bank') { click('[data-a="trade"]'); for (let k = HX.rates(s, 0)[a.give]; k--;) click(`[data-a="give:${a.give}:1"]`); click(`[data-a="get:${a.get}:1"]`); click('[data-a="bankgo"]'); }
      else if (a.t === 'offer') { click('[data-a="trade"]'); a.give.forEach((k, r) => { while (k--) click(`[data-a="give:${r}:1"]`); }); a.get.forEach((k, r) => { while (k--) click(`[data-a="get:${r}:1"]`); }); click('[data-a="propose"]'); await wait(70); if (!click('[data-a^="deal:"]') && !click('[data-a^="counter:"]')) click('[data-a="trade"]'); continue; }
      else if (a.t === 'plenty') { click('[data-a="dev:plenty"]'); a.res.forEach((k, r) => { while (k--) click(`[data-a="plenty:${r}:1"]`); }); click('[data-a="plentygo"]'); } else if (a.t === 'monopoly') { click('[data-a="dev:monopoly"]'); click(`[data-a="mono:${a.r}"]`); } else click(`[data-a="dev:${a.t}"]`);
      if (JSON.stringify(s) + H.G?.mode === before && H.G && H.G.s === s) { errs.push('no effect: ' + JSON.stringify(a) + ' ' + s.phase + ' free' + s.free); return { errs, out }; }
      await wait(0); }
    const t = document.querySelector('.resh'); out.push(t ? t.innerText.replace(/\n/g, ' ') : H.view); if (/undefined|NaN/.test(document.body.innerText)) errs.push('bad text in ' + H.view); }
  console.error = ce; return { out, errs }; };
