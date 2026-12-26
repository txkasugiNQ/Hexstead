/* Hexstead rules engine. Pure state + actions, no DOM. State is plain JSON. */
(function (root) {
'use strict';
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const COST = { road: [1,1,0,0,0], settle: [1,1,1,1,0], city: [0,0,0,2,3], dev: [0,0,1,1,1] };
const DEV = ['knight', 'vp', 'roads', 'plenty', 'monopoly'];
const PIPS = [0,0,1,2,3,4,5,0,5,4,3,2,1];

/* ---------- maps ----------
   Each map is drawn with one x per hex; the rows are offset by half a hex, so neighbours sit two columns apart. ports: how many harbors. */
const SHAPES = {
  classic: { name: 'Classic', about: 'The round island. Short ways, everyone meets in the middle.', rows: ['  x x x  ', ' x x x x ', 'x x x x x', ' x x x x ', '  x x x  '] },
  lagoon: { name: 'Lagoon', about: 'Water in the middle. Roads run around it, and it is easy to get cut off.', rows: ['  x x x x  ', ' x x x x x ', 'x x     x x', ' x x x x x ', '  x x x x  '] },
  crescent: { name: 'Crescent', about: 'Two arms around a bay, with a long coast and many harbors in reach.', rows: ['   x x x x x   ', '  x x x x x x  ', ' x x       x x ', 'x x         x x'] },
  narrows: { name: 'Narrows', about: 'Two halves with one crossing between them. Whoever holds it decides who gets through.', rows: [' x x     x x ', 'x x x   x x x', ' x x x x x x ', 'x x x   x x x'] },
  coast: { name: 'Long Coast', about: 'A narrow strip of land. Only two directions to grow, so the opening counts double.', rows: [' x x x x x x ', 'x x x x x x x', ' x x x x x x '] },
  big: { name: 'Big Island', about: 'Half as much land again. Room for everyone, best with 3 or 4 players.', ports: 11, rows: ['  x x x x x  ', ' x x x x x x ', 'x x x x x x x', ' x x x x x x ', '  x x x x x  '] }
};
const shapeOf = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(SHAPES, id) ? id : 'classic';

/* ---------- topology (hexes, crossings, edges of a map; never changes) ---------- */
function build(rows) {
  const S3 = Math.sqrt(3), hexes = [], verts = [], edges = [], vk = {}, ek = {}, mid = (rows[0].length - 1) / 2, mr = (rows.length - 1) / 2;
  rows.forEach((row, i) => { for (let c = 0; c < row.length; c++) if (row[c] === 'x') { const r = i - mr, q = (c - mid - r) / 2; hexes.push({ q, r, x: S3 * (q + r / 2), y: 1.5 * r, v: [], e: [], nb: [] }); } });
  hexes.forEach((h, hi) => {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 180 * (60 * k - 90), x = h.x + Math.cos(a), y = h.y + Math.sin(a);
      const key = Math.round(x * 100) + ',' + Math.round(y * 100);
      if (!(key in vk)) { vk[key] = verts.length; verts.push({ x, y, h: [], e: [], n: [] }); }
      h.v.push(vk[key]); verts[vk[key]].h.push(hi);
    }
    for (let k = 0; k < 6; k++) {
      const a = h.v[k], b = h.v[(k + 1) % 6], key = Math.min(a, b) + '-' + Math.max(a, b);
      if (!(key in ek)) {
        ek[key] = edges.length;
        edges.push({ a: Math.min(a, b), b: Math.max(a, b), h: [] });
        verts[a].e.push(ek[key]); verts[b].e.push(ek[key]);
        verts[a].n.push(b); verts[b].n.push(a);
      }
      h.e.push(ek[key]); edges[ek[key]].h.push(hi);
    }
  });
  edges.forEach(e => { e.x = (verts[e.a].x + verts[e.b].x) / 2; e.y = (verts[e.a].y + verts[e.b].y) / 2;
    if (e.h.length === 2) { hexes[e.h[0]].nb.push(e.h[1]); hexes[e.h[1]].nb.push(e.h[0]); } });
  /* the outer shore as a closed walk; the shore of a lagoon is a shorter walk and gets no harbors */
  const ang = i => Math.atan2(edges[i].y, edges[i].x), shore = edges.map((e, i) => i).filter(i => edges[i].h.length === 1).sort((i, j) => ang(i) - ang(j)), seen = new Set(); let coast = [];
  shore.forEach(i0 => { if (seen.has(i0)) return; const walk = []; let i = i0, v = edges[i0].b, area = 0;
    do { seen.add(i); walk.push(i); const u = v, e = verts[u].e.find(k => k !== i && edges[k].h.length === 1); v = edges[e].a === u ? edges[e].b : edges[e].a; area += verts[u].x * verts[v].y - verts[v].x * verts[u].y; i = e; } while (i !== i0);
    if (area < 0) walk.push(...walk.splice(1).reverse()); if (walk.length > coast.length) coast = walk; });
  return { hexes, verts, edges, coast };
}
const tops = Object.create(null), topo = s => tops[s.shape] || (tops[shapeOf(s.shape)] = tops[shapeOf(s.shape)] || build(SHAPES[shapeOf(s.shape)].rows));

/* ---------- random ---------- */
function rnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
const sum = a => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i]; return t; };

/* ---------- setup ---------- */
function classicLand(s, balanced) { // kept as it always was, so that a seed still gives the same island
  const T = topo(s);
  const land = [0,0,0,0,3,3,3,3,2,2,2,2,1,1,1,4,4,4,-1];
  const nums = [2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12];
  for (let tries = 0; ; tries++) {
    const L = shuffle(s, land.slice()), N = shuffle(s, nums.slice());
    let k = 0;
    const hex = L.map(t => ({ t, n: t < 0 ? 0 : N[k++] }));
    let ok = true;
    const red = n => n === 6 || n === 8;
    for (let i = 0; i < 19 && ok; i++) for (const j of T.hexes[i].nb) {
      if (j < i) continue;
      if (red(hex[i].n) && red(hex[j].n)) { ok = false; break; }
      if (balanced && hex[i].n && hex[i].n === hex[j].n) { ok = false; break; }
    }
    if (ok && balanced && tries < 3000) {
      // no resource gets starved or flooded, no crossing worth more than 12 pips, no big same-terrain clumps
      const p = [0,0,0,0,0], c = [0,0,0,0,0];
      hex.forEach(h => { if (h.t >= 0) { p[h.t] += PIPS[h.n]; c[h.t]++; } });
      for (let r = 0; r < 5 && ok; r++) { const avg = p[r] / c[r]; if (avg < 2.3 || avg > 4) ok = false; }
      for (let v = 0; v < 54 && ok; v++) if (sum(T.verts[v].h.map(h => PIPS[hex[h].n])) > 12) ok = false;
      for (let i = 0; i < 19 && ok; i++) if (T.hexes[i].nb.filter(j => hex[j].t === hex[i].t).length > 1) ok = false;
    }
    if (ok) return hex;
  }
}
/* Any other map: the same mix of land and numbers, stretched to its size, then swapped around until nothing is wrong with it. */
function land(s, balanced) {
  const T = topo(s), n = T.hexes.length, waste = n > 25 ? 2 : 1, red = x => x === 6 || x === 8, any = k => Math.floor(rnd(s) * k);
  const kinds = [0,0,0,0,3,3,3,3,2,2,2,2,1,1,1,4,4,4].concat([1,4,0,3,2,1,4,0,3,2].slice(0, n - waste - 18)), nums = [2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12].concat([9,5,10,4,6,8,3,11,2,12].slice(0, n - waste - 18));
  const flaws = hex => { let bad = 0; const p = [0,0,0,0,0], c = [0,0,0,0,0];
    hex.forEach((H, i) => { let same = 0; T.hexes[i].nb.forEach(j => { const J = hex[j]; if (J.t === H.t) same++; if (j < i) return; if (red(H.n) && red(J.n)) bad += 100; else if (balanced && H.n && H.n === J.n) bad += 3; }); if (balanced && same > 1) bad += same - 1; if (H.t >= 0) { p[H.t] += PIPS[H.n]; c[H.t]++; } });
    if (balanced) { for (let r = 0; r < 5; r++) { const avg = p[r] / c[r]; bad += Math.max(0, 2.3 - avg, avg - 4) * 5; } T.verts.forEach(v => { bad += Math.max(0, sum(v.h.map(h => PIPS[hex[h].n])) - 12); }); }
    return bad; };
  let best = null, least = 1e9;
  for (let round = 0; round < 6 || least >= 100; round++) {
    const N = shuffle(s, nums.slice()); let k = 0; const hex = shuffle(s, kinds.concat(new Array(waste).fill(-1))).map(t => ({ t, n: t < 0 ? 0 : N[k++] })); let now = flaws(hex);
    for (let i = 0; i < 2500 && now; i++) { const a = any(n), b = any(n), A = hex[a], B = hex[b]; if (a === b) continue; // swap two numbers, or two whole hexes
      if (A.n && B.n && rnd(s) < .5) { hex[a] = { t: A.t, n: B.n }; hex[b] = { t: B.t, n: A.n }; } else { hex[a] = B; hex[b] = A; }
      const next = flaws(hex); if (next <= now) now = next; else { hex[a] = A; hex[b] = B; } }
    if (now < least) { least = now; best = hex; } if (!least) break;
  }
  return best;
}
/* Harbors spread evenly along the shore, never two on one crossing or in one another's way. */
function harbors(s, count) {
  const T = topo(s), L = T.coast.length, sea = T.coast.map(e => { const E = T.edges[e], h = T.hexes[E.h[0]]; return { x: E.x + (E.x - h.x) * .716, y: E.y + (E.y - h.y) * .716 }; }), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let tries = 0; ; tries++) { const from = Math.floor(rnd(s) * L), at = [];
    for (let i = 0; i < count; i++) { const want = from + i * L / count; let k = -1; for (const d of [0, 1, -1, 2, -2]) { const j = ((Math.floor(want) + d) % L + L) % L;
      if (at.every(o => { const w = Math.abs(o - j); return Math.min(w, L - w) >= 2 && gap(sea[o], sea[j]) > (tries < 100 ? 1.2 : .7); })) { k = j; break; } } if (k < 0) break; at.push(k); }
    if (at.length === count) return at.map(j => T.coast[j]); }
}
function makeBoard(s, balanced) {
  const T = topo(s), types = [-1,-1,-1,-1,0,1,2,3,4]; let where;
  if (s.shape === 'classic') { s.hex = classicLand(s, balanced); shuffle(s, types); const gaps = [3,4,3,3,4,3,3,4,3]; let at = Math.floor(rnd(s) * 30); where = types.map((t, i) => { const e = T.coast[at % 30]; at += gaps[i]; return e; }); }
  else { s.hex = land(s, balanced); if (SHAPES[s.shape].ports === 11) types.push(-1, 2); shuffle(s, types); where = harbors(s, types.length); }
  s.ports = []; s.vport = new Array(T.verts.length).fill(null);
  types.forEach((t, i) => { const e = where[i]; s.ports.push({ e, t }); s.vport[T.edges[e].a] = t; s.vport[T.edges[e].b] = t; });
  s.robber = s.hex.findIndex(h => h.t < 0);
}

/* A 7 takes half the hand of everyone holding at least this many cards. 0: nobody ever discards. Saves from before this setting have none: 8. */
const LIMITS = [8, 9, 10, 11, 12, 0], limitOf = s => s.limit === 0 ? Infinity : s.limit || 8;

function newGame(o) {
  const s = { v: 1, seed: o.seed | 0, rng: o.seed | 0, n: o.players.length, target: o.target || 10, diceMode: o.dice || 'random', bag: [], shape: shapeOf(o.shape), limit: LIMITS.includes(o.limit) ? o.limit : 8 };
  const T = topo(s); makeBoard(s, o.map === 'balanced');
  s.vo = new Array(T.verts.length).fill(-1); s.vc = new Array(T.verts.length).fill(0); s.eo = new Array(T.edges.length).fill(-1);
  s.bank = [19,19,19,19,19];
  s.deck = shuffle(s, [].concat(new Array(14).fill(0), new Array(5).fill(1), [2,2,3,3,4,4]));
  s.p = o.players.map(p => ({ name: p.name, bot: p.bot == null ? null : p.bot, res: [0,0,0,0,0], dev: [0,0,0,0,0], fresh: [0,0,0,0,0],
    knights: 0, rl: 15, sl: 5, cl: 4, len: 0, got: [0,0,0,0,0], exp: 0, act: 0, blocked: 0, stolen: 0, lost: 0 }));
  const first = o.first == null ? Math.floor(rnd(s) * s.n) : o.first, ord = [];
  for (let i = 0; i < s.n; i++) ord.push((first + i) % s.n);
  s.order = ord.concat(ord.slice().reverse()); s.oi = 0; s.cur = s.order[0];
  s.phase = 'setupV'; s.lastV = -1; s.turn = 0; s.rolled = false; s.played = false; s.free = 0;
  s.lr = -1; s.la = -1; s.need = new Array(s.n).fill(0); s.dice = null; s.hist = new Array(13).fill(0); s.winner = -1;
  return s;
}

/* ---------- queries ---------- */
function openSpot(s, v) {
  if (s.vo[v] >= 0) return false;
  const n = topo(s).verts[v].n;
  for (let i = 0; i < n.length; i++) if (s.vo[n[i]] >= 0) return false;
  return true;
}
function touches(s, p, v) { const e = topo(s).verts[v].e; for (let i = 0; i < e.length; i++) if (s.eo[e[i]] === p) return true; return false; }
function canRoad(s, p, e) {
  if (s.eo[e] >= 0) return false;
  const E = topo(s).edges[e];
  for (const v of [E.a, E.b]) {
    if (s.vo[v] === p) return true;
    if (s.vo[v] < 0 && touches(s, p, v)) return true;
  }
  return false;
}
function settleSpots(s, p) {
  const out = [];
  for (let v = 0; v < s.vo.length; v++) if (openSpot(s, v) && (s.phase === 'setupV' || touches(s, p, v))) out.push(v);
  return out;
}
function roadSpots(s, p) {
  const out = [];
  if (s.phase === 'setupE') return topo(s).verts[s.lastV].e.filter(e => s.eo[e] < 0);
  for (let e = 0; e < s.eo.length; e++) if (canRoad(s, p, e)) out.push(e);
  return out;
}
function citySpots(s, p) { const o = []; for (let v = 0; v < s.vo.length; v++) if (s.vo[v] === p && s.vc[v] === 1) o.push(v); return o; }
function has(res, cost) { for (let i = 0; i < 5; i++) if (res[i] < cost[i]) return false; return true; }
function rates(s, p) {
  const r = [4,4,4,4,4];
  for (let v = 0; v < s.vo.length; v++) if (s.vo[v] === p && s.vport[v] != null) {
    const t = s.vport[v];
    if (t < 0) { for (let i = 0; i < 5; i++) if (r[i] > 3) r[i] = 3; } else r[t] = 2;
  }
  return r;
}
function vp(s, p, open) {
  let t = 0;
  for (let v = 0; v < s.vo.length; v++) if (s.vo[v] === p) t += s.vc[v];
  if (s.lr === p) t += 2;
  if (s.la === p) t += 2;
  return open ? t : t + s.p[p].dev[1] + s.p[p].fresh[1];
}
function roadLen(s, p) {
  const T = topo(s), mine = [];
  for (let e = 0; e < s.eo.length; e++) if (s.eo[e] === p) mine.push(e);
  if (!mine.length) return 0;
  const used = new Set(); let best = 0;
  const go = (v, len) => {
    if (len > best) best = len;
    if (len && s.vo[v] >= 0 && s.vo[v] !== p) return;
    const es = T.verts[v].e;
    for (let i = 0; i < es.length; i++) { const e = es[i];
      if (s.eo[e] !== p || used.has(e)) continue;
      used.add(e); const E = T.edges[e]; go(E.a === v ? E.b : E.a, len + 1); used.delete(e);
    }
  };
  const vs = new Set(); mine.forEach(e => { vs.add(T.edges[e].a); vs.add(T.edges[e].b); });
  vs.forEach(v => go(v, 0));
  return best;
}
function robTargets(s, h, me) {
  const o = [];
  topo(s).hexes[h].v.forEach(v => { const q = s.vo[v]; if (q >= 0 && q !== me && sum(s.p[q].res) > 0 && !o.includes(q)) o.push(q); });
  return o;
}

/* ---------- mutation ---------- */
function give(s, p, r, n) { n = Math.min(n, s.bank[r]); s.bank[r] -= n; s.p[p].res[r] += n; return n; }
function pay(s, p, cost) { for (let r = 0; r < 5; r++) { s.p[p].res[r] -= cost[r]; s.bank[r] += cost[r]; } }
function updateRoads(s, ev) {
  let best = 0;
  s.p.forEach((q, i) => { q.len = roadLen(s, i); if (q.len > best) best = q.len; });
  const old = s.lr;
  if (best < 5) s.lr = -1;
  else if (old < 0 || s.p[old].len < best) {
    const top = s.p.map((q, i) => i).filter(i => s.p[i].len === best);
    s.lr = top.length === 1 ? top[0] : -1;
  }
  if (s.lr !== old) ev.push({ e: 'longest', p: s.lr, from: old });
}
function rollDice(s) {
  if (s.diceMode === 'balanced') {
    if (s.bag.length < 6) { s.bag = []; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) s.bag.push([a, b]); shuffle(s, s.bag); }
    return s.bag.pop();
  }
  return [1 + Math.floor(rnd(s) * 6), 1 + Math.floor(rnd(s) * 6)];
}
function produce(s, n, ev) {
  const T = topo(s), want = s.p.map(() => [0,0,0,0,0]);
  for (let h = 0; h < s.hex.length; h++) {
    if (s.hex[h].n !== n) continue;
    T.hexes[h].v.forEach(v => { const o = s.vo[v]; if (o < 0) return;
      if (s.robber === h) s.p[o].blocked += s.vc[v]; else want[o][s.hex[h].t] += s.vc[v]; });
  }
  for (let r = 0; r < 5; r++) {
    const tot = want.reduce((a, w) => a + w[r], 0);
    if (tot > s.bank[r]) { const who = want.filter(w => w[r] > 0); if (who.length > 1) want.forEach(w => { w[r] = 0; }); }
  }
  want.forEach((w, p) => { const got = w.map((k, r) => k ? give(s, p, r, k) : 0);
    if (sum(got)) { got.forEach((k, r) => { s.p[p].got[r] += k; }); s.p[p].act += sum(got); ev.push({ e: 'gain', p, res: got }); } });
}
function expected(s, p) {
  const T = topo(s); let t = 0;
  for (let h = 0; h < s.hex.length; h++) { const H = s.hex[h]; if (H.t >= 0) T.hexes[h].v.forEach(v => { if (s.vo[v] === p) t += PIPS[H.n] * s.vc[v]; }); }
  return t / 36;
}
function afterRobber(s) { s.phase = s.rolled ? 'main' : 'roll'; }
function checkFree(s) { if (s.free > 0 && (!s.p[s.cur].rl || !roadSpots(s, s.cur).length)) s.free = 0; }

function act(s, a) {
  const T = topo(s), ev = [], bad = err => ({ ok: false, err, ev }), P = s.p[s.cur], me = s.cur;
  if (s.phase === 'over') return bad('The game is over.');
  switch (a.t) {
    case 'settle':
      if (s.phase === 'setupV') {
        if (!openSpot(s, a.v)) return bad('Settlements need two edges of distance.');
        s.vo[a.v] = me; s.vc[a.v] = 1; P.sl--; s.lastV = a.v; s.phase = 'setupE';
        ev.push({ e: 'settle', p: me, v: a.v });
        if (s.oi >= s.n) { const g = [0,0,0,0,0]; T.verts[a.v].h.forEach(h => { const t = s.hex[h].t; if (t >= 0) g[t] += give(s, me, t, 1); }); ev.push({ e: 'gain', p: me, res: g, start: true }); }
        break;
      }
      if (s.phase !== 'main' || s.free) return bad('You can’t build a settlement right now.');
      if (!P.sl) return bad('No settlements left. Upgrade one to a city first.');
      if (!has(P.res, COST.settle)) return bad('Not enough resources for a settlement.');
      if (!openSpot(s, a.v) || !touches(s, me, a.v)) return bad('You can’t settle there.');
      pay(s, me, COST.settle); s.vo[a.v] = me; s.vc[a.v] = 1; P.sl--;
      ev.push({ e: 'settle', p: me, v: a.v }); updateRoads(s, ev); break;
    case 'road':
      if (s.phase === 'setupE') {
        if (s.eo[a.e] >= 0 || !T.verts[s.lastV].e.includes(a.e)) return bad('The road must touch your new settlement.');
        s.eo[a.e] = me; P.rl--; P.len = 1; ev.push({ e: 'road', p: me, at: a.e });
        s.oi++;
        if (s.oi >= s.order.length) { s.phase = 'roll'; s.cur = s.order[0]; s.turn = 1; } else { s.cur = s.order[s.oi]; s.phase = 'setupV'; }
        break;
      }
      if (!s.free && s.phase !== 'main') return bad('You can’t build a road right now.');
      if (!P.rl) return bad('No roads left.');
      if (!s.free && !has(P.res, COST.road)) return bad('Not enough resources for a road.');
      if (!canRoad(s, me, a.e)) return bad('Roads must connect to your network.');
      if (s.free) s.free--; else pay(s, me, COST.road);
      s.eo[a.e] = me; P.rl--; ev.push({ e: 'road', p: me, at: a.e }); updateRoads(s, ev); checkFree(s); break;
    case 'city':
      if (s.phase !== 'main' || s.free) return bad('You can’t build a city right now.');
      if (!P.cl) return bad('No cities left.');
      if (s.vo[a.v] !== me || s.vc[a.v] !== 1) return bad('Pick one of your settlements.');
      if (!has(P.res, COST.city)) return bad('Not enough resources for a city.');
      pay(s, me, COST.city); s.vc[a.v] = 2; P.cl--; P.sl++; ev.push({ e: 'city', p: me, v: a.v }); break;
    case 'roll': {
      if (s.phase !== 'roll' || s.free) return bad('You can’t roll right now.');
      s.dice = rollDice(s); s.rolled = true;
      const n = s.dice[0] + s.dice[1]; s.hist[n]++;
      s.p.forEach((q, i) => { q.exp += expected(s, i); });
      ev.push({ e: 'roll', p: me, d: s.dice.slice(), n });
      if (n === 7) {
        s.p.forEach((q, i) => { const k = sum(q.res); s.need[i] = k >= limitOf(s) ? Math.floor(k / 2) : 0; });
        s.phase = s.need.some(x => x) ? 'discard' : 'robber';
      } else { produce(s, n, ev); s.phase = 'main'; }
      break;
    }
    case 'discard': {
      if (s.phase !== 'discard' || !s.need[a.p]) return bad('Nothing to discard.');
      if (sum(a.res) !== s.need[a.p] || a.res.some(x => x < 0) || !has(s.p[a.p].res, a.res)) return bad('Discard exactly ' + s.need[a.p] + ' cards.');
      pay(s, a.p, a.res); s.need[a.p] = 0; s.p[a.p].lost += sum(a.res); ev.push({ e: 'discard', p: a.p, res: a.res });
      if (!s.need.some(x => x)) s.phase = 'robber';
      break;
    }
    case 'robber': {
      if (s.phase !== 'robber') return bad('You can’t move the robber right now.');
      if (a.h === s.robber || !s.hex[a.h]) return bad('The robber must move to a different hex.');
      const tg = robTargets(s, a.h, me);
      const who = tg.length ? (a.who != null && a.who >= 0 ? a.who : tg[0]) : -1;
      if (tg.length && !tg.includes(who)) return bad('Pick a player next to that hex.');
      s.robber = a.h; let r = -1;
      if (who >= 0) {
        let k = Math.floor(rnd(s) * sum(s.p[who].res));
        for (r = 0; r < 5; r++) { k -= s.p[who].res[r]; if (k < 0) break; }
        s.p[who].res[r]--; P.res[r]++; P.stolen++; s.p[who].lost++;
      }
      ev.push({ e: 'robber', p: me, h: a.h, who, r }); afterRobber(s); break;
    }
    case 'dev': {
      if (s.phase !== 'main' || s.free) return bad('You can’t buy a card right now.');
      if (!s.deck.length) return bad('The deck is empty.');
      if (!has(P.res, COST.dev)) return bad('Not enough resources for a card.');
      pay(s, me, COST.dev); const c = s.deck.pop(); P.fresh[c]++; ev.push({ e: 'dev', p: me, c }); break;
    }
    case 'knight': case 'roads': case 'plenty': case 'monopoly': {
      const c = DEV.indexOf(a.t);
      if ((s.phase !== 'main' && s.phase !== 'roll') || s.free) return bad('You can’t play a card right now.');
      if (s.played) return bad('Only one card per turn.');
      if (!P.dev[c]) return bad(P.fresh[c] ? 'A card can’t be played the turn you buy it.' : 'You don’t have that card.');
      if (a.t === 'roads' && (!P.rl || !roadSpots(s, me).length)) return bad('No place to build a road.');
      if (a.t === 'plenty' && (a.res.some(x => x < 0) || sum(a.res) !== 2)) return bad('Pick two resources.');
      P.dev[c]--; s.played = true; ev.push({ e: a.t, p: me, r: a.r, res: a.res });
      if (a.t === 'knight') {
        P.knights++;
        if (P.knights >= 3 && s.la !== me && (s.la < 0 || P.knights > s.p[s.la].knights)) { ev.push({ e: 'army', p: me, from: s.la }); s.la = me; }
        s.phase = 'robber';
      } else if (a.t === 'roads') { s.free = Math.min(2, P.rl); checkFree(s); }
      else if (a.t === 'plenty') a.res.forEach((k, r) => { if (k) give(s, me, r, k); });
      else { let t = 0; s.p.forEach((q, i) => { if (i !== me) { t += q.res[a.r]; q.lost += q.res[a.r]; q.res[a.r] = 0; } }); P.res[a.r] += t; ev[ev.length - 1].n = t; }
      break;
    }
    case 'bank': {
      if (s.phase !== 'main' || s.free) return bad('You can’t trade right now.');
      const k = rates(s, me)[a.give];
      if (a.give === a.get || P.res[a.give] < k) return bad('You need ' + k + ' ' + RES[a.give] + '.');
      if (!s.bank[a.get]) return bad('The bank is out of ' + RES[a.get] + '.');
      P.res[a.give] -= k; s.bank[a.give] += k; give(s, me, a.get, 1); ev.push({ e: 'bank', p: me, give: a.give, get: a.get, k }); break;
    }
    case 'trade': // current player gives a.give to a.to and receives a.get
      if (s.phase !== 'main' || s.free) return bad('You can’t trade right now.');
      if (a.to === me || !sum(a.give) || !sum(a.get)) return bad('Both sides have to give something.');
      if (!has(P.res, a.give) || !has(s.p[a.to].res, a.get)) return bad('Someone is missing those cards.');
      for (let r = 0; r < 5; r++) { const d = a.get[r] - a.give[r]; P.res[r] += d; s.p[a.to].res[r] -= d; }
      ev.push({ e: 'trade', p: me, to: a.to, give: a.give, get: a.get }); break;
    case 'end':
      if (s.phase !== 'main') return bad('Finish what you’re doing first.');
      s.free = 0;
      for (let i = 0; i < 5; i++) { P.dev[i] += P.fresh[i]; P.fresh[i] = 0; }
      s.cur = (s.cur + 1) % s.n; s.turn++; s.rolled = false; s.played = false; s.phase = 'roll'; s.dice = null;
      ev.push({ e: 'turn', p: s.cur }); break;
    default: return bad('Unknown action ' + a.t);
  }
  if (s.phase !== 'setupV' && s.phase !== 'setupE' && vp(s, s.cur) >= s.target) { s.winner = s.cur; s.phase = 'over'; ev.push({ e: 'win', p: s.cur }); }
  return { ok: true, ev };
}
const clone = s => JSON.parse(JSON.stringify(s));

root.HX = { RES, COST, DEV, PIPS, T: topo({}), SHAPES, shapeOf, topo, LIMITS, limitOf, rnd, shuffle, sum, newGame, act, clone, openSpot, touches, canRoad, settleSpots, roadSpots, citySpots, has, rates, vp, roadLen, robTargets, expected };
})(typeof globalThis !== 'undefined' ? globalThis : this);
