/* Hexstead strategy brain: position evaluation shared by the bots and the coach. */
(function (root) {
'use strict';
const X = root.HX, topo = X.topo, PIPS = X.PIPS, COST = X.COST, sum = X.sum, has = X.has;

/* Weights. Tuned by self-play (tools/sim.js). Unit of placement scores: "pips of production". */
const W = {
  base: [1.0, 1.0, 0.85, 1.15, 1.1],
  scar: 0.35,        // how much board scarcity shifts a resource's worth
  fresh: 1.3,        // first source of a resource
  sat: 0.07,         // worth lost per pip already owned of that resource
  dupe: 0.35,        // same number again
  port3: 0.8, port2: 0.16, port2min: 0.3,
  room: 0.12,        // best follow-up spot
  combo: 0.8,        // wood+brick or wheat+ore completed
  prodVP: 0.15,      // VP worth of one pip at the start of the game
  etaC: 1.0,
  devV: 0.9, armyV: 1.0, longV: 1.5, risk: 0.6, urgency: 1.0
};

/* ---------- basics ---------- */
function pipsOf(s, p) { // production pips by resource
  const T = topo(s), o = [0,0,0,0,0];
  for (let h = 0; h < s.hex.length; h++) { const H = s.hex[h]; if (H.t < 0) continue; const vs = T.hexes[h].v;
    for (let k = 0; k < 6; k++) if (s.vo[vs[k]] === p) o[H.t] += PIPS[H.n] * s.vc[vs[k]]; }
  return o;
}
function liveRate(s, p) { // cards per roll, robbed hex mostly discounted
  const T = topo(s), o = [0,0,0,0,0];
  for (let h = 0; h < s.hex.length; h++) { const H = s.hex[h]; if (H.t < 0) continue; const vs = T.hexes[h].v, f = (h === s.robber ? 0.4 : 1) / 36;
    for (let k = 0; k < 6; k++) if (s.vo[vs[k]] === p) o[H.t] += PIPS[H.n] * s.vc[vs[k]] * f; }
  return o;
}
function boardPips(s) { const o = [0,0,0,0,0]; s.hex.forEach(h => { if (h.t >= 0) o[h.t] += PIPS[h.n]; }); return o; }
function resWorth(s) {
  const key = W.scar + '|' + W.base.join();
  if (s._rw && s._rwk === key) return s._rw;
  const b = boardPips(s), k = sum(b) / 58, avg = [13, 9.7, 13, 13, 9.7].map(x => x * k); // typical board, and larger maps in proportion
  const w = b.map((x, r) => W.base[r] * (1 + W.scar * Math.max(-0.6, Math.min(0.8, avg[r] / Math.max(3, x) - 1))));
  Object.defineProperty(s, '_rw', { value: w, enumerable: false, configurable: true });
  Object.defineProperty(s, '_rwk', { value: key, enumerable: false, configurable: true });
  return w;
}
function numbersOf(s, p) {
  const T = topo(s), o = new Array(13).fill(0);
  for (let v = 0; v < s.vo.length; v++) if (s.vo[v] === p) T.verts[v].h.forEach(h => { if (s.hex[h].n) o[s.hex[h].n]++; });
  return o;
}

/* ---------- worth of a crossing for a player, split into explainable parts ---------- */
function place(s, p, v, ctx, shallow) {
  const T = topo(s), w = resWorth(s), own = ctx ? ctx.own : pipsOf(s, p), nums = ctx ? ctx.nums : numbersOf(s, p);
  const add = [0,0,0,0,0], seen = {};
  let prod = 0, raw = 0, dupe = 0;
  const hs = T.verts[v].h;
  for (let i = 0; i < hs.length; i++) {
    const H = s.hex[hs[i]]; if (H.t < 0) continue;
    const k = PIPS[H.n]; raw += k; add[H.t] += k;
    prod += k * w[H.t] * Math.max(0.55, 1 - W.sat * own[H.t]);
    if (nums[H.n] || seen[H.n]) dupe -= W.dupe * (k / 3);
    seen[H.n] = 1;
  }
  let variety = 0, combo = 0;
  for (let r = 0; r < 5; r++) if (add[r] && !own[r]) variety += W.fresh * Math.min(1, 0.4 + add[r] / 5) * w[r];
  const h2 = r => own[r] > 0 || add[r] > 0, h1 = r => own[r] > 0;
  if (h2(0) && h2(1) && !(h1(0) && h1(1))) combo += W.combo;
  if (h2(3) && h2(4) && !(h1(3) && h1(4))) combo += W.combo;
  let port = 0; const pt = s.vport[v];
  if (pt != null) port = pt < 0 ? W.port3 : W.port2min + W.port2 * (own[pt] + add[pt]);
  let room = 0;
  if (!shallow) {
    let best = 0; const n1 = T.verts[v].n;
    for (let i = 0; i < n1.length; i++) { const u = n1[i]; if (s.vo[u] >= 0) continue; const n2 = T.verts[u].n;
      for (let j = 0; j < n2.length; j++) { const x = n2[j]; if (x === v || !X.openSpot(s, x)) continue;
        const q = place(s, p, x, { own, nums }, true).score; if (q > best) best = q; } }
    room = W.room * best;
  }
  return { v, score: prod + variety + combo + dupe + port + room, raw, add, parts: { prod, variety, combo, dupe, port, room } };
}
function rankPlaces(s, p, spots) {
  const ctx = { own: pipsOf(s, p), nums: numbersOf(s, p) };
  return spots.map(v => place(s, p, v, ctx)).sort((a, b) => b.score - a.score);
}

/* ---------- distances over the road network ---------- */
function reach(s, p) { // roads needed to reach each crossing + how to get there
  const T = topo(s), d = new Array(s.vo.length).fill(99), from = new Array(s.vo.length).fill(-1), q = [];
  for (let v = 0; v < s.vo.length; v++) if (s.vo[v] === p || (X.touches(s, p, v))) { d[v] = 0; if (s.vo[v] < 0 || s.vo[v] === p) q.push(v); }
  for (let i = 0; i < q.length; i++) {
    const v = q[i], es = T.verts[v].e;
    for (let j = 0; j < es.length; j++) { const e = es[j]; if (s.eo[e] >= 0) continue;
      const E = T.edges[e], u = E.a === v ? E.b : E.a;
      if (d[u] > d[v] + 1) { d[u] = d[v] + 1; from[u] = e; if (s.vo[u] < 0) q.push(u); } }
  }
  return { d, from, T };
}
function pathTo(rc, v) {
  const path = []; let g = 0;
  while (rc.d[v] > 0 && rc.from[v] >= 0 && g++ < 20) { const e = rc.from[v]; path.push(e); const E = rc.T.edges[e]; v = E.a === v ? E.b : E.a; }
  return path.reverse();
}

/* ---------- time to afford: in the player's own turns ---------- */
function eta(hand, rate, cost, trade, n) {
  const need0 = coverable(hand, cost, trade);
  if (need0) return 0;
  const f = t => { let def = 0, sur = 0;
    for (let r = 0; r < 5; r++) { const h = hand[r] + rate[r] * n * t - cost[r];
      if (h < 0) def -= h; else sur += h / (trade[r] + 0.3); }
    return sur - def; };
  let lo = 0, hi = 30; if (f(hi) < 0) return 30;
  for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (f(m) >= 0) hi = m; else lo = m; }
  return Math.max(0.4, hi);
}
function coverable(hand, cost, trade) {
  let def = 0, sur = 0;
  for (let r = 0; r < 5; r++) { const h = hand[r] - cost[r]; if (h < 0) def -= h; else sur += Math.floor(h / trade[r]); }
  return sur >= def;
}

/* ---------- goals ---------- */
/* ---------- races for a crossing ---------- */
const spotCost = d => [1 + d, 1 + d, 1, 1, 0];
function rivalHand(s, q) { // only public information: card count and production
  const rate = liveRate(s, q), n = sum(s.p[q].res), t = sum(rate) || 1;
  return { hand: rate.map(x => n * x / t), rate, trade: X.rates(s, q) };
}
/* Chance that a rival gets v first. Distance alone, or also who can pay sooner when `mine` (turns) and `foes` are given. */
function contest(s, p, v, d, reaches, mine, foes) {
  let risk = 0;
  for (let q = 0; q < s.n; q++) { if (q === p || !s.p[q].sl) continue; const od = reaches[q].d[v]; if (od > 4 || od > s.p[q].rl) continue;
    let r = od < d ? 0.6 : od === d ? (d === 0 ? 0.35 : 0.42) : od === d + 1 ? 0.22 : 0.06;
    if (foes) { const f = foes[q] || (foes[q] = rivalHand(s, q)); const lead = eta(f.hand, f.rate, spotCost(od), f.trade, s.n) - mine;
      r *= Math.max(0.35, Math.min(1.4, 2 / (1 + Math.exp(lead)))); }
    risk = 1 - (1 - risk) * (1 - Math.min(0.92, r)); }
  return risk;
}
function roadsNow(s, p, hand, trade) { // how many roads (at most 2) p can put down this very turn
  if (s.cur !== p || (s.phase !== 'main' && s.phase !== 'roll')) return 0;
  const free = s.free || 0; let k = Math.min(free, 2);
  while (k < 2 && coverable(hand, [k - free + 1, k - free + 1, 0, 0, 0], trade)) k++;
  return Math.min(k, s.p[p].rl);
}
/* The race for v as it would look with these roads of p on the board. */
function afterRoads(s, p, v, edges, ctx) {
  ctx = ctx || { hand: s.p[p].res, rate: liveRate(s, p), trade: X.rates(s, p), foes: {} };
  const pay = Math.max(0, edges.length - (s.free || 0)), hand = ctx.hand.map((x, r) => r < 2 ? x - pay : x);
  edges.forEach(e => { s.eo[e] = p; });
  const rcs = s.p.map((q, i) => reach(s, i)), d = rcs[p].d[v], mine = eta(hand, ctx.rate, spotCost(d), ctx.trade, s.n);
  const risk = contest(s, p, v, d, rcs, mine, ctx.foes);
  edges.forEach(e => { s.eo[e] = -1; });
  return { edges, d, risk, turns: mine, dist: rcs.map(r => r.d[v]) };
}
/* Can p settle the matter now? Returns the roads that lock rivals out of v, or null. */
function secure(s, p, v, wait, k, ctx) {
  const T = topo(s), near = e => Math.hypot(T.edges[e].x - T.verts[v].x, T.edges[e].y - T.verts[v].y) < 3.2;
  const open = () => { const o = []; for (let e = 0; e < s.eo.length; e++) if (near(e) && X.canRoad(s, p, e)) o.push(e); return o; };
  let best = null;
  const take = c => { if (!best || c.risk < best.risk - 1e-9 || (c.risk < best.risk + 1e-9 && (c.d < best.d || (c.d === best.d && c.edges.length < best.edges.length)))) best = c; };
  const first = open().map(e => afterRoads(s, p, v, [e], ctx)); first.forEach(take);
  if (k > 1 && !(best && best.risk < 0.05)) for (const f of first) { const e1 = f.edges[0]; s.eo[e1] = p; const next = open(); s.eo[e1] = -1;
    for (const e2 of next) take(afterRoads(s, p, v, [e1, e2], ctx)); }
  if (!best || best.risk > 0.3 || wait - best.risk < 0.2) return null;
  const rivals = []; for (let q = 0; q < s.n; q++) if (q !== p && s.p[q].sl && ctx.reaches[q].d[v] <= ctx.reaches[p].d[v] + 1) rivals.push(q);
  return rivals.length ? { edges: best.edges, risk: best.risk, wait, gain: wait - best.risk, d: best.d, turns: best.turns, rivals } : null;
}
function leaderVP(s, p) { let m = 0; for (let q = 0; q < s.n; q++) if (q !== p) m = Math.max(m, X.vp(s, q, true)); return m; }
function goals(s, p, opt) {
  opt = opt || {};
  const P = s.p[p], hand = opt.hand || P.res, trade = X.rates(s, p), rate = liveRate(s, p), n = s.n;
  const mine = X.vp(s, p), left = s.target - mine;
  const prog = Math.max(mine, leaderVP(s, p)) / s.target;            // 0..1 how late the game is
  const prodW = W.prodVP * Math.max(0.05, 1 - prog * 1.02);
  const out = [], push = (g) => {
    g.eta = eta(hand, rate, g.cost, trade, n);
    if (g.vpNow >= left) g.value += 6;                                // wins the game
    if (g.race) g.eta = g.race.turns;
    g.score = g.value * (1 - (g.riskP || 0) * W.risk * Math.min(1, g.eta / 4 + (g.d ? 0.25 : 0))) / (g.eta + W.etaC);
    if (g.race) g.score *= 1 + W.urgency * g.race.gain;               // only winnable now, safe spots can wait
    out.push(g); };
  const rcs = opt.reaches || s.p.map((q, i) => reach(s, i)), rc = rcs[p];
  // settlements
  if (P.sl > 0) {
    const ctx = { own: pipsOf(s, p), nums: numbersOf(s, p) };
    const ctx2 = { hand, rate, trade, foes: {}, reaches: rcs }, k = roadsNow(s, p, hand, trade), found = [];
    for (let v = 0; v < s.vo.length; v++) { const d = rc.d[v]; if (d > 4 || d > P.rl || !X.openSpot(s, v)) continue;
      const pl = place(s, p, v, ctx), mineT = eta(hand, rate, spotCost(d), trade, n);
      found.push({ kind: 'settle', v, d, cost: spotCost(d), place: pl, wait: contest(s, p, v, d, rcs), riskP: contest(s, p, v, d, rcs, mineT, ctx2.foes), vpNow: d === 0 ? 1 : 0, value: 1 + pl.score * prodW, mineT }); }
    if (k) found.filter(g => g.wait >= 0.2 && !(g.d === 0 && g.mineT === 0)).sort((a, b) => b.value - a.value).slice(0, 5).forEach(g => {
      g.race = secure(s, p, g.v, g.wait, k, ctx2);
      if (g.race) { g.riskP = g.race.risk; const extra = g.race.edges.length - (g.d - g.race.d); if (extra > 0) g.cost = spotCost(g.d + extra); } });
    found.forEach(push);
  }
  // cities
  if (P.cl > 0) for (const v of X.citySpots(s, p)) {
    const c = cityWorth(s, p, v); push({ kind: 'city', v, d: 0, cost: COST.city, place: c, vpNow: 1, value: 1 + c.score * prodW }); }
  // development cards
  if (s.deck.length) {
    const cur = s.la >= 0 ? s.p[s.la].knights : 0, mineK = P.knights + P.dev[0] + P.fresh[0];
    const need = s.la === p ? 99 : Math.max(3, cur + 1) - mineK;
    let val = W.devV - 0.12 * (P.dev[0] + P.fresh[0] + P.dev[2] + P.dev[3] + P.dev[4]);
    if (need >= 1 && need <= 3) val += W.armyV * [0, 0.5, 0.28, 0.12][need];
    if (left <= 2) val += 0.25;
    push({ kind: 'dev', d: 0, cost: COST.dev, vpNow: 0, value: Math.max(0.15, val), armyNeed: need });
  }
  // longest road
  if (s.lr !== p && P.rl > 0) {
    const h = s.lr >= 0 ? s.p[s.lr].len : 4, need = Math.max(5, h + 1) - P.len;
    if (need >= 1 && need <= 3 && need <= P.rl) {
      const ex = extend(s, p, Math.min(need, 2));
      if (ex && ex.gain >= Math.min(need, 2)) push({ kind: 'long', e: ex.e, d: need, cost: [need, need, 0, 0, 0], vpNow: need === 1 ? 2 : 0,
        value: W.longV * (need === 3 ? 0.6 : need === 2 ? 0.85 : 1) + (s.lr >= 0 && X.vp(s, s.lr, true) >= s.target - 3 ? 0.6 : 0) }); }
  }
  out.sort((a, b) => b.score - a.score);
  out.rc = rc; out.rcs = rcs;
  return out;
}
function cityWorth(s, p, v) {
  const T = topo(s), w = resWorth(s), own = pipsOf(s, p), add = [0,0,0,0,0]; let raw = 0, prod = 0, robbed = 0;
  T.verts[v].h.forEach(h => { const H = s.hex[h]; if (H.t < 0) return; const k = PIPS[H.n]; add[H.t] += k; raw += k;
    let q = k * w[H.t] * (H.t >= 3 ? 1.12 : 1) * Math.max(0.6, 1 - W.sat * 0.6 * own[H.t]);
    if (s.robber === h) { q *= 0.75; robbed = k; } prod += q; });
  return { v, score: prod, raw, add, robbed, parts: { prod } };
}
function extend(s, p, depth) { // best way to lengthen the longest path
  const base = s.p[p].len; let best = null;
  const go = (d, first) => { for (const e of X.roadSpots(s, p)) {
    s.eo[e] = p; const L = X.roadLen(s, p) - base;
    if (!best || L > best.gain) best = { gain: L, e: first == null ? e : first };
    if (d > 1 && L >= depth - d + 1 && best.gain < depth) go(d - 1, first == null ? e : first);
    s.eo[e] = -1; if (best.gain >= depth) return; } };
  const ph = s.phase; s.phase = 'main'; go(depth, null); s.phase = ph;
  return best;
}

/* ---------- robber ---------- */
function threat(s, q) { return 0.5 + X.vp(s, q, true) / s.target * 1.5; }
function rankRobber(s, p) {
  const T = topo(s), out = [];
  for (let h = 0; h < s.hex.length; h++) { if (h === s.robber) continue;
    const H = s.hex[h], k = H.t >= 0 ? PIPS[H.n] : 0, w = H.t >= 0 ? resWorth(s)[H.t] : 0;
    let dmg = 0, self = 0; const hit = {};
    T.hexes[h].v.forEach(v => { const q = s.vo[v]; if (q < 0) return; const x = k * w * s.vc[v];
      if (q === p) self += x; else { dmg += x * threat(s, q); hit[q] = (hit[q] || 0) + k * s.vc[v]; } });
    const tg = X.robTargets(s, h, p);
    let who = -1, sb = -1;
    tg.forEach(q => { const c = sum(s.p[q].res), b = (Math.min(c, 5) * 0.12 + 1) * threat(s, q); if (b > sb) { sb = b; who = q; } });
    out.push({ h, who, score: dmg - self * 1.6 + (who >= 0 ? sb * 1.4 : 0), dmg, self, hit, tg, pips: k });
  }
  return out.sort((a, b) => b.score - a.score);
}

/* ---------- opening roads ---------- */
function rankSetupRoads(s, p) {
  const T = topo(s), v0 = s.lastV, ctx = { own: pipsOf(s, p), nums: numbersOf(s, p) };
  const open = []; for (let v = 0; v < s.vo.length; v++) if (X.openSpot(s, v)) open.push({ v, q: place(s, p, v, ctx, true).score });
  open.sort((a, b) => b.q - a.q);
  const coming = s.order.length - s.oi - 1, hot = new Set(open.slice(0, coming).map(o => o.v));
  return T.verts[v0].e.filter(e => s.eo[e] < 0).map(e => {
    const E = T.edges[e], u = E.a === v0 ? E.b : E.a; let best = { score: 0, v: -1 };
    const seen = {};
    const look = (x, d) => { if (x === v0 || seen[x] || !X.openSpot(s, x)) return; seen[x] = 1;
      let q = place(s, p, x, ctx, true).score * (d === 1 ? 1 : 0.62);
      if (hot.has(x)) q *= 0.55;
      for (let o = 0; o < s.n; o++) if (o !== p) { const near = T.verts[x].n.some(y => X.touches(s, o, y)); if (near) { q *= 0.8; break; } }
      if (q > best.score) best = { score: q, v: x, hot: hot.has(x), d: d + 1 }; };
    if (s.vo[u] < 0) T.verts[u].n.forEach(x => { look(x, 1); if (s.vo[x] < 0) T.verts[x].n.forEach(y => { if (y !== u) look(y, 2); }); });
    return { e, score: best.score, target: best.v, hot: best.hot, d: best.d };
  }).sort((a, b) => b.score - a.score);
}

/* ---------- discards ---------- */
function bestDiscard(s, p, k) {
  const g = goals(s, p).slice(0, 3), res = s.p[p].res.slice(), out = [0,0,0,0,0], w = resWorth(s), rate = liveRate(s, p);
  for (let i = 0; i < k; i++) { let br = -1, bv = 1e9;
    for (let r = 0; r < 5; r++) { if (!res[r]) continue;
      let keep = 0.15 * w[r] - rate[r] * 0.5 - 0.06 * res[r];
      g.forEach((q, j) => { if (res[r] <= q.cost[r]) keep += [1, 0.45, 0.25][j]; });
      if (keep < bv) { bv = keep; br = r; } }
    res[br]--; out[br]++; }
  return out;
}

/* ---------- trades ---------- */
function best(s, p, hand) { const g = goals(s, p, { hand }); return g.length ? g.slice(0, 3).reduce((a, x, i) => a + x.score * [1, 0.35, 0.15][i], 0) + sum(hand) * 0.004 : 0; }
function tradeDelta(s, p, give, get) { const a = s.p[p].res, b = a.map((x, r) => x - give[r] + get[r]); return best(s, p, b) - best(s, p, a); }
function rateTrade(s, p, other, give, get) {
  const me = tradeDelta(s, p, give, get), them = tradeDelta(s, other, get, give);
  const t = X.vp(s, other, true), danger = t >= s.target - 2 ? 1.6 : t >= s.target - 3 ? 0.9 : 0.4;
  return { me, them, net: me - Math.max(0, them) * danger, danger };
}
function bestBank(s, p, cost) { // one bank trade that moves toward a cost
  const P = s.p[p], tr = X.rates(s, p); let give = -1, m = -1, get = -1, gd = 0;
  for (let r = 0; r < 5; r++) { const d = cost[r] - P.res[r]; if (d > gd && s.bank[r]) { gd = d; get = r; }
    const sur = P.res[r] - cost[r]; if (sur >= tr[r] && sur / tr[r] > m) { m = sur / tr[r]; give = r; } }
  return give >= 0 && get >= 0 ? { t: 'bank', give, get } : null;
}

/* ---------- bots ---------- */
const LEVELS = [
  { name: 'Rookie', noise: 0.75, place: 3.0, trade: 0, bank: 0.35, rob: 6, lazy: 0.3 },
  { name: 'Casual', noise: 0.38, place: 1.5, trade: 0.4, bank: 0.8, rob: 3, lazy: 0.1 },
  { name: 'Skilled', noise: 0.2, place: 0.9, trade: 0.8, bank: 1, rob: 0.8, lazy: 0 },
  { name: 'Expert', noise: 0, place: 0, trade: 1, bank: 1, rob: 0, lazy: 0 }
];
let R = Math.random;
const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += R(); return (u - 2) * 1.73; };
const pick = (list, noise) => { if (!noise) return list[0]; let b = null, bs = -1e9; list.forEach(o => { const q = o.score + gauss() * noise; if (q > bs) { bs = q; b = o; } }); return b; };

function wantsTrade(s, p, from, give, get, lv) { // would bot p accept "p gives `give`, receives `get`" from player `from`
  if (!has(s.p[p].res, give)) return false;
  const L = LEVELS[lv];
  if (X.vp(s, from, true) >= s.target - 2 && lv >= 1) return false;
  if (sum(get) < sum(give) && lv >= 2) { const t = rateTrade(s, p, from, give, get); return t.net > 0.02; }
  const t = rateTrade(s, p, from, give, get);
  return t.me + gauss() * L.noise * 0.04 > (lv >= 2 ? 0.012 + Math.max(0, t.them) * t.danger * 0.35 : 0);
}
function proposeTrade(s, p, lv, goal) {
  const P = s.p[p]; let get = -1, gd = 0;
  for (let r = 0; r < 5; r++) { const d = goal.cost[r] - P.res[r]; if (d > gd) { gd = d; get = r; } }
  if (get < 0) return null;
  const opts = [];
  for (let r = 0; r < 5; r++) { if (r === get) continue; const sur = P.res[r] - goal.cost[r];
    if (sur >= 1) { opts.push([r, 1, sur]); if (sur >= 3) opts.push([r, 2, sur - 2]); } }
  opts.sort((a, b) => a[1] - b[1] || b[2] - a[2]);
  for (const o of opts) { const give = [0,0,0,0,0], g = [0,0,0,0,0]; give[o[0]] = o[1]; g[get] = 1; 
    if (tradeDelta(s, p, give, g) > 0.01) return { give, get: g }; }
  return null;
}
function useDev(s, p, lv, gs) {
  const P = s.p[p]; if (s.played || s.free) return null;
  const top = gs[0];
  if (P.dev[0]) {
    const own = topo(s).hexes[s.robber].v.some(v => s.vo[v] === p), cur = s.la >= 0 ? s.p[s.la].knights : 0;
    const army = s.la !== p && P.knights + 1 >= Math.max(3, cur + 1);
    if (own || army || P.dev[0] >= 2 || (lv >= 2 && P.knights + P.dev[0] >= Math.max(3, cur + 1) - 1) || R() < (lv >= 2 ? 0.25 : 0.12)) return { t: 'knight' };
  }
  if (s.phase !== 'main' || !top) return null;
  const miss = top.cost.map((c, r) => Math.max(0, c - P.res[r])), m = sum(miss);
  if (P.dev[3] && m > 0 && m <= 2) { const res = miss.slice(); let k = m; for (const r of [4,3,1,0,2]) while (k < 2 && P.res[r] < 3) { res[r]++; k++; }
    if (k === 2 && res.every((x, r) => s.bank[r] >= x)) return { t: 'plenty', res }; }
  if (P.dev[2] && P.rl && ((top.kind === 'settle' && top.d >= 1) || top.kind === 'long' || P.dev[2] > 1)) { if (X.roadSpots(s, p).length) return { t: 'roads' }; }
  if (P.dev[4]) { let br = -1, bv = 0;
    for (let r = 0; r < 5; r++) { let c = 0; s.p.forEach((q, i) => { if (i !== p) c += lv >= 3 ? q.res[r] : sum(q.res) / 5; }); const v = c + (miss[r] ? Math.min(c, miss[r]) * 0.8 : 0); if (v > bv) { bv = v; br = r; } }
    if (bv >= 4 || (m && miss[br] === m && bv >= 3)) return { t: 'monopoly', r: br }; }
  return null;
}
/* Next action for the bot to act. May return {t:'offer'} — the driver resolves it with other players. */
function decide(s, p, lv, mem) {
  const L = LEVELS[lv]; mem = mem || {};
  switch (s.phase) {
    case 'setupV': return { t: 'settle', v: pick(rankPlaces(s, p, X.settleSpots(s, p)), L.place).v };
    case 'setupE': return { t: 'road', e: pick(rankSetupRoads(s, p), L.place).e };
    case 'discard': return { t: 'discard', p, res: lv === 0 ? randomDiscard(s, p) : bestDiscard(s, p, s.need[p]) };
    case 'robber': { const o = pick(rankRobber(s, p), L.rob); return { t: 'robber', h: o.h, who: o.who }; }
  }
  if (s.free) return freeRoad(s, p, L);
  if (s.phase === 'roll') {
    if (s.p[p].dev[0] && !s.played) { const own = topo(s).hexes[s.robber].v.some(v => s.vo[v] === p); if (own && lv >= 1) return { t: 'knight' }; }
    return { t: 'roll' };
  }
  const P = s.p[p];
  let gs = goals(s, p);
  if (L.noise) { if (!mem.nz || mem.turn !== s.turn) { mem.nz = {}; mem.turn = s.turn; }
    gs.forEach(g => { const k = g.kind + (g.v == null ? '' : g.v); if (!(k in mem.nz)) mem.nz[k] = Math.max(0.05, 1 + gauss() * L.noise); if (g.value < 5) g.score *= mem.nz[k]; }); gs.sort((a, b) => b.score - a.score); }
  if (mem.turn2 !== s.turn) { mem.turn2 = s.turn; mem.offers = 0; mem.lazy = R() < L.lazy; }
  const dv = useDev(s, p, lv, gs); if (dv) return dv;
  if (!gs.length || mem.lazy) return { t: 'end' };
  const top = gs[0], tr = X.rates(s, p);
  // build the top goal, or anything that does not slow it down
  const over = sum(P.res) >= X.limitOf(s);
  for (let i = 0; i < Math.min(gs.length, 8); i++) { const g = gs[i];
    if (i > 0 && g.score < top.score * 0.25 && !over) continue;
    const a = step(s, p, g, gs.rc, tr, L); if (!a) continue;
    if (i === 0) return a;
    const after = spend(s, p, a); if (!after) continue;
    const e2 = eta(after, liveRate(s, p), top.cost, tr, s.n);
    if (e2 - top.eta < (over ? 1.5 : 0.35) || g.value > 5) return a; }
  if (L.trade && mem.offers < (lv >= 2 ? 2 : 1) && R() < L.trade) { mem.offers++; const o = proposeTrade(s, p, lv, top); if (o) return { t: 'offer', give: o.give, get: o.get }; }
  if (over && L.bank === 1) { const b = bestBank(s, p, top.cost); if (b) return b; }
  return { t: 'end' };
}
function spend(s, p, a) { const h = s.p[p].res.slice(); const c = a.t === 'bank' ? null : COST[a.t]; if (!c) { h[a.give] -= X.rates(s, p)[a.give]; h[a.get]++; return h; } return h.map((x, r) => x - c[r]); }
function step(s, p, g, rc, tr, L) {
  const P = s.p[p];
  if (g.race && g.race.gain >= 0.3) { if (has(P.res, COST.road)) return { t: 'road', e: g.race.edges[0] }; if (R() < L.bank) { const b = bestBank(s, p, COST.road); if (b) return b; } }
  if (g.kind === 'settle' && g.d > 0) { if (has(P.res, COST.road)) return { t: 'road', e: pathTo(rc, g.v)[0] };
    if (g.eta === 0 && R() < L.bank) return bestBank(s, p, COST.road); return null; }
  if (g.kind === 'long') { if (has(P.res, COST.road)) return { t: 'road', e: g.e }; if (g.eta === 0 && R() < L.bank) return bestBank(s, p, COST.road); return null; }
  if (has(P.res, g.cost)) return g.kind === 'dev' ? { t: 'dev' } : { t: g.kind, v: g.v };
  if (g.eta === 0 && R() < L.bank) return bestBank(s, p, g.cost);
  return null;
}
function freeRoad(s, p, L) {
  const gs = goals(s, p), rc = gs.rc;
  for (const g of gs) { if (g.race) return { t: 'road', e: g.race.edges[0] }; if (g.kind === 'long') return { t: 'road', e: g.e }; if (g.kind === 'settle' && g.d > 0) return { t: 'road', e: pathTo(rc, g.v)[0] }; }
  const ex = extend(s, p, 1); return { t: 'road', e: ex ? ex.e : X.roadSpots(s, p)[0] };
}
function randomDiscard(s, p) { const res = s.p[p].res.slice(), o = [0,0,0,0,0]; let k = s.need[p]; while (k) { const r = Math.floor(R() * 5); if (res[r]) { res[r]--; o[r]++; k--; } } return o; }
function bankPlan(s, p, cost) { return coverable(s.p[p].res, cost, X.rates(s, p)); }

/* Play a full game without UI (tuning, drills). stop(s) may end it early. */
function autoplay(s, levels, stop, W2) {
  const mems = s.p.map(() => ({})); let g = 0;
  while (s.phase !== 'over' && g++ < 6000 && s.turn < 400) {
    if (stop && stop(s)) break;
    let p = s.cur; if (s.phase === 'discard') p = s.need.findIndex(x => x > 0);
    if (W2) Object.assign(W, W2[p]);
    let a = decide(s, p, levels[p], mems[p]);
    if (a.t === 'offer') { let done = false;
      for (let k = 1; k < s.n && !done; k++) { const q = (p + k) % s.n; if (wantsTrade(s, q, p, a.get, a.give, levels[q])) done = X.act(s, { t: 'trade', to: q, give: a.give, get: a.get }).ok; }
      continue; }
    const r = X.act(s, a);
    if (!r.ok) { autoplay.errs = (autoplay.errs || 0) + 1; autoplay.last = r.err + ' ' + JSON.stringify(a) + ' ' + s.phase; if (s.phase === 'main') X.act(s, { t: 'end' }); else break; }
  }
  return s;
}
root.AI = { W, LEVELS, pipsOf, liveRate, boardPips, resWorth, numbersOf, place, rankPlaces, reach, pathTo, eta, goals, cityWorth, extend, threat, rankRobber, afterRoads,
  rankSetupRoads, bestDiscard, tradeDelta, rateTrade, bestBank, wantsTrade, proposeTrade, decide, autoplay, bankPlan, contest, setRandom: f => { R = f; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
