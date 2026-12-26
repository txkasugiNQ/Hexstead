/* Hexstead coach: rates a decision before it is applied and explains it in words. Fully local. */
(function (root) {
'use strict';
const X = root.HX, A = root.AI, topo = X.topo, PIPS = X.PIPS, RES = X.RES, COST = X.COST, sum = X.sum;
const CATS = { opening: 'Opening', expansion: 'Expansion', cities: 'Cities', bandit: 'Bandit', cards: 'Cards & tempo', trading: 'Trading' };
const LABELS = [[95, 'Excellent', 'a'], [84, 'Great', 'a'], [68, 'Good', 'b'], [48, 'Okay', 'c'], [28, 'Weak', 'd'], [0, 'Mistake', 'e']];
const label = q => LABELS.find(l => q >= l[0]);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const list = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const ord = n => n + (['th','st','nd','rd'][(n % 100 >> 3 ^ 1 && n % 10) || 0] || 'th');
const turns = t => t < 0.05 ? 'affordable now' : t >= 25 ? 'a very long time away' : t < 1.4 ? 'about 1 turn away' : 'about ' + Math.round(t) + ' turns away';
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

function spotName(s, v) {
  const h = topo(s).verts[v].h.map(i => s.hex[i]).filter(h => h.t >= 0).sort((a, b) => PIPS[b.n] - PIPS[a.n]).map(h => RES[h.t] + ' ' + h.n);
  return h.length ? h.join(' / ') : 'the wasteland corner';
}
const pipsAt = (s, v) => topo(s).verts[v].h.reduce((a, h) => a + PIPS[s.hex[h].n], 0);
const portName = t => t < 0 ? '3:1 harbor' : '2:1 ' + RES[t] + ' harbor';
function cards(c) { return list(c.map((n, r) => n ? n + ' ' + RES[r] : '').filter(Boolean)); }

/* score of a pick within a ranked list, 100 = the coach's first choice */
function inList(c, scores) {
  const a = scores.slice().sort((x, y) => y - x), b = a[0];
  if (c >= b - 1e-9) return 100;
  if (a.length >= 8) { const m = a[Math.floor(a.length / 2)]; return clamp(100 - 82 * (b - c) / Math.max(0.5, b - m), 4, 99); }
  return clamp(100 * Math.pow(Math.max(0, c) / Math.max(0.01, b), 1.35), 4, 99);
}
function make(cat, title, score, o) { score = Math.round(score); const l = label(score); return Object.assign({ cat, title, score, label: l[1], grade: l[2], lines: [], lesson: '', chosen: null, best: null, alts: [] }, o, { lines: (o.lines || []).map(t => t[0].toUpperCase() + t.slice(1)) }); }

const LESSONS = {
  prod: 'Count the dots first. Every dot is one of the 36 dice combinations, so 12 dots pay out on a third of all rolls.',
  variety: 'Aim to touch all five resources with your first two settlements. Whatever you lack, you buy at 4:1 or beg for.',
  combo: 'Pairs win games: wood with brick makes roads, wheat with ore makes cities. Try to own both halves of at least one pair.',
  dupe: 'Spread your numbers. Three different numbers pay out steadily; the same number twice gives feast or famine, and one bandit stops it all.',
  port: 'A harbor is only as good as the income feeding it. A 2:1 harbor shines once you own 8 or more dots of its resource.',
  room: 'Look one step ahead: a settlement with an open, high-dot neighbour spot is worth more than a boxed-in one.',
  city: 'Upgrade where the dots are. A city doubles that spot, so the best site gains the most, and wheat and ore come back as further cities.',
  road: 'Every road should have an address. Before you place one, name the crossing it leads to.',
  bandit: 'Put the bandit where it costs the leader the most dots, and never on your own land if you can help it.',
  tempo: 'Points and income early beat a perfect hand later. If you can build something that matters, build it.',
  hand: 'A big hand is a gamble: a 7 comes up on one roll in six, and everyone else rolls before you play again.',
  trade: 'A trade is good when it moves you closer than it moves them. The nearer they are to winning, the less you should help.',
  lock: 'A spot you can only get by winning a race comes first. Lock it with a road, then collect the safe spots later.',
  race: 'If a rival can reach a spot as fast as you, treat it as a race: go now, or pick a quieter target.'
};

/* ---------- placements ---------- */
function placeCompare(s, p, c, b, second) {
  const lines = [], w = [], board = A.boardPips(s), own = A.pipsOf(s, p);
  const good = [];
  if (c.raw >= 11) good.push(`${c.raw} dots, so it pays on roughly ${Math.round(c.raw / 36 * 100)}% of rolls`);
  const news = c.add.map((k, r) => k && !own[r] ? RES[r] : '').filter(Boolean);
  if (second && news.length) good.push(`it adds ${list(news)}, which you had none of`);
  else if (!second && news.length === 3) good.push('three different resources from one spot');
  if (c.parts.combo > 0) good.push((c.add[0] || own[0]) && (c.add[1] || own[1]) && !(own[0] && own[1]) ? 'wood and brick together, so you can make your own roads' : 'wheat and ore together, the engine for cities');
  const rare = board.indexOf(Math.min(...board)); if (c.add[rare] >= 3 && board[rare] <= 9) good.push(`${RES[rare]} is scarce here (only ${board[rare]} dots on the island)`);
  if (s.vport[c.v] != null) good.push(`it sits on a ${portName(s.vport[c.v])}`);
  lines.push(`You picked ${spotName(s, c.v)} (${c.raw} dots).` + (good.length ? ' Strong points: ' + good.slice(0, 3).join('; ') + '.' : ''));
  let lesson = 'prod';
  if (b.v !== c.v) {
    const diff = Object.keys(b.parts).map(k => [k, b.parts[k] - c.parts[k]]).filter(x => x[1] > 0.3).sort((x, y) => y[1] - x[1]);
    const say = { prod: () => b.raw > c.raw ? `it earns ${b.raw} dots instead of ${c.raw}` : 'its resources are worth more on this island',
      variety: () => { const m = b.add.map((k, r) => k && !own[r] && !c.add[r] ? RES[r] : '').filter(Boolean); return m.length ? `it brings in ${list(m)}` : 'it covers new resources more strongly'; },
      combo: () => 'it completes a building pair', dupe: () => { const d = dupes(s, p, c.v); return d.length ? `yours repeats the number ${list(d)}` : 'its numbers are better spread'; },
      port: () => `it includes a ${portName(s.vport[b.v])}`, room: () => 'it has better land left around it' };
    const why = diff.slice(0, 2).map(x => say[x[0]]());
    if (diff.length) lesson = diff[0][0];
    lines.push(`The coach’s pick was ${spotName(s, b.v)}` + (why.length ? `: ${list(why)}.` : ', by a hair.'));
    const up = Object.keys(c.parts).filter(k => c.parts[k] - b.parts[k] > 0.5);
    if (up.length && diff.length) { const n = { prod: 'income', variety: 'variety', combo: 'building pairs', dupe: 'number spread', port: 'harbor access', room: 'room to grow' }; lines.push(`Yours is better on ${list(up.map(k => n[k]))}, but not by enough.`); }
  } else lines.push('Nothing on the board was better.');
  if (second) { const tot = own.map((k, r) => k + c.add[r]), miss = RES.filter((_, r) => !tot[r]);
    lines.push(miss.length ? `Your opening now covers ${5 - miss.length} of 5 resources. Still missing: ${list(miss)}.` : 'Your opening now covers all five resources.'); }
  return { lines, lesson: LESSONS[lesson] };
}
function dupes(s, p, v) { const n = A.numbersOf(s, p), seen = {}, o = []; topo(s).verts[v].h.forEach(h => { const k = s.hex[h].n; if (k && (n[k] || seen[k]) && !o.includes(k)) o.push(k); seen[k] = 1; }); return o; }
const altPlaces = (s, r) => r.slice(0, 3).map(x => ({ v: x.v, name: spotName(s, x.v), note: `${x.raw} dots`, score: x.score }));

function rateOpening(s, p, v) {
  const r = A.rankPlaces(s, p, X.settleSpots(s, p)), i = r.findIndex(x => x.v === v), second = s.oi >= s.n;
  const cmp = placeCompare(s, p, r[i], r[0], second);
  return make('opening', second ? 'Second settlement' : 'First settlement', inList(r[i].score, r.map(x => x.score)),
    { lines: cmp.lines, lesson: cmp.lesson, chosen: { v }, best: { v: r[0].v }, rank: i + 1, of: r.length, alts: altPlaces(s, r) });
}
function rateOpeningRoad(s, p, e) {
  const r = A.rankSetupRoads(s, p), i = r.findIndex(x => x.e === e), c = r[i], b = r[0];
  let q = inList(c.score, r.map(x => x.score)); if (i && q < 25) q = 25; const lines = [];
  if (c.target >= 0) lines.push(`This road heads for ${spotName(s, c.target)} (${pipsAt(s, c.target)} dots), ${plural(c.d - 1, 'more road')} from settling.` + (c.hot ? ' That spot is so good it may be taken before you get there.' : ''));
  else { lines.push('There is no open spot worth settling in this direction.'); q = Math.min(q, 25); }
  if (i && b.target >= 0) lines.push(`Better was the road toward ${spotName(s, b.target)} (${pipsAt(s, b.target)} dots).`); else lines.push('That is the best direction from here.');
  return make('opening', s.oi >= s.n ? 'Second road' : 'First road', q, { lines, lesson: LESSONS.road, chosen: { e, to: c.target }, best: { e: b.e, to: b.target }, rank: i + 1, of: r.length });
}

/* ---------- mid-game ---------- */
const foesOf = (s, race) => list(race.rivals.map(q => s.p[q].name));
const isAre = race => race.rivals.length > 1 ? 'are' : 'is';
const lockMark = g => ({ e: g.race.edges[0], path: g.race.edges, to: g.v });
/* The best spot that can be locked in right now, if it is worth more than what p could simply settle. */
function lockable(gs) {
  const g = gs.find(x => x.kind === 'settle' && x.race); if (!g) return null;
  return gs.some(x => x.kind === 'settle' && x !== g && x.d === 0 && x.wait < 0.2 && x.place.score > g.place.score * 1.1) ? null : g;
}
function delayOf(s, p, top, cost) { const after = s.p[p].res.map((x, r) => x - cost[r]); if (after.some(x => x < 0)) return 0;
  return A.eta(after, A.liveRate(s, p), top.cost, X.rates(s, p), s.n) - top.eta; }
const goalName = (s, g) => g.kind === 'settle' ? `the settlement at ${spotName(s, g.v)}` : g.kind === 'city' ? `the city at ${spotName(s, g.v)}` : g.kind === 'dev' ? 'a charter card' : 'the Long Road';
const goalMark = (g, rc) => g.kind === 'long' ? { e: g.e } : g.v == null ? null : { v: g.v, path: g.d ? A.pathTo(rc, g.v) : null };

function rateSettle(s, p, v) {
  const gs = A.goals(s, p), now = gs.filter(g => g.kind === 'settle' && g.d === 0).sort((a, b) => b.place.score - a.place.score), c = now.find(g => g.v === v), b = now[0];
  let q = inList(c.value, now.map(g => g.value)); q = Math.max(q, 40); const lines = placeCompare(s, p, c.place, b.place, false).lines;
  if (now.length === 1) lines[1] = 'It was the only spot you could settle right now, and a new settlement is a point plus income.';
  const top = gs.find(g => g.kind !== 'settle' || g.v !== v); 
  if (top && top.eta > 0 && top.score > c.score * 1.3) { const d = delayOf(s, p, top, COST.settle); if (d > 1.5) { lines.push(`It does push back ${goalName(s, top)} by about ${Math.round(d)} turns.`); q -= Math.min(15, d * 4); } }
  let lesson = c.v === b.v ? LESSONS.tempo : LESSONS.prod, best = { v: b.v };
  const miss = lockable(gs);
  if (c.v !== b.v && c.wait - b.wait > 0.15 && c.value >= b.value * 0.75) { q = Math.max(q, 92); best = { v }; lesson = LESSONS.lock;
    lines.splice(1, lines.length - 1, `Right order: a rival could have taken this spot. ${spotName(s, b.v)} is safer and can wait.`); }
  else if (miss && miss.v !== v && (c.wait < 0.2 ? miss.place.score > c.place.score * 1.05 : miss.wait - c.wait >= 0.1 && miss.place.score > c.place.score * 1.15) && !A.bankPlan(s, p, COST.settle.map((x, r) => x + (r < 2 ? miss.race.edges.length : 0)))) {
    q = Math.min(q, 55); best = lockMark(miss); lesson = LESSONS.lock;
    lines.push(`${foesOf(s, miss.race)} ${isAre(miss.race)} racing you for ${spotName(s, miss.v)}, which is better. A road there would have locked it in. ${c.wait < 0.2 ? 'This spot was safe and could have waited.' : 'This spot was less urgent.'}`); }
  else if (c.wait > 0.3) lines.push('Good timing: a rival was close enough to take this spot.');
  return make('expansion', 'Settlement', q, { lines, lesson, chosen: { v }, best, rank: now.indexOf(c) + 1, of: now.length, alts: altPlaces(s, now.map(g => g.place)) });
}
function rateCity(s, p, v) {
  const r = A.goals(s, p).filter(g => g.kind === 'city').sort((a, b) => b.place.score - a.place.score), i = r.findIndex(g => g.v === v), c = r[i].place, b = r[0].place;
  let q = r.length === 1 ? 100 : inList(c.score, r.map(g => g.place.score)); q = Math.max(q, 35);
  const lines = [`You doubled ${spotName(s, v)}: +${c.raw} dots, about ${(c.raw / 36 * s.n).toFixed(1)} extra cards per round.`];
  if (r.length === 1) lines.push('It was your only settlement to upgrade.');
  else if (!i) lines.push(`That is the best of your ${r.length} settlements to upgrade.`);
  else { const why = []; if (b.raw > c.raw) why.push(`it gains ${b.raw} dots, not ${c.raw}`); const ho = b.add[3] + b.add[4] - c.add[3] - c.add[4]; if (ho > 1) why.push('it makes more wheat and ore, which pay for the next city'); if (c.robbed) why.push('yours has the bandit on it'); if (!why.length) why.push('its resources are worth more to you');
    lines.push(`${spotName(s, b.v)} was the stronger upgrade: ${list(why)}.`); }
  if (c.robbed && !i) lines.push('The bandit is sitting there now, but it will move.');
  return make('cities', 'City choice', q, { lines, lesson: LESSONS.city, chosen: { v }, best: { v: b.v }, rank: i + 1, of: r.length, alts: r.slice(0, 3).map(g => ({ v: g.v, name: spotName(s, g.v), note: `+${g.place.raw} dots`, score: g.place.score })) });
}
function planLine(s, g) { return `${spotName(s, g.v)} (${g.place.raw} dots, ${g.d ? plural(g.d, 'road') + ' away' : 'ready to settle'}, ${turns(g.eta)})`; }
function rateRoad(s, p, e, pin) {
  const gs = A.goals(s, p), rc = gs.rc, t = X.clone(s); t.eo[e] = p; const L = X.roadLen(t, p), nd = A.reach(t, p).d;
  const all = gs.filter(g => g.kind === 'settle' && g.d > 0), hit = all.filter(g => nd[g.v] < rc.d[g.v]), long = gs.find(g => g.kind === 'long');
  const takes = L >= 5 && s.lr !== p && L > (s.lr >= 0 ? s.p[s.lr].len : 4), b = all[0], c = hit[0], free = s.free > 0;
  const ready = gs.filter(g => g.kind === 'settle' && g.d === 0).sort((a, x) => x.score - a.score)[0]; const lines = []; let q, best = b ? { e: A.pathTo(rc, b.v)[0], to: b.v, path: A.pathTo(rc, b.v) } : null;
  // does this road win a race that is open right now?
  const won = gs.filter(g => g.kind === 'settle' && g.race).find(g => { if (g.race.edges[0] === e) return true; const x = A.afterRoads(s, p, g.v, [e]); return x.risk <= 0.3 && g.race.wait - x.risk >= 0.2; });
  const lock = lockable(gs);
  if (won && lock && !takes && won.place.score >= lock.place.score * 0.9) {
    const after = A.afterRoads(s, p, won.v, [e]), more = Math.min(after.d, won.race.d), foes = foesOf(s, won.race);
    lines.push(`This road wins you the race for ${spotName(s, won.v)} (${won.place.raw} dots): ` + (after.risk < 0.1 ? `${foes} ${isAre(won.race)} locked out.` : `you are now clearly ahead of ${foes}.`));
    if (after.d > 0) lines.push(`${plural(after.d, 'more road')} and you can settle it.`);
    if (ready && ready.v !== won.v) lines.push(ready.wait < 0.2 ? `${spotName(s, ready.v)} is not under threat, so it can wait.` : `Keep an eye on ${spotName(s, ready.v)}: a rival is near that one too.`);
    return make('expansion', free ? 'Free road' : 'Road and target', 100, { lines, lesson: LESSONS.lock, chosen: { e, to: won.v }, best: { e }, rank: 1, of: all.length, alts: [] });
  }
  if (takes) { q = 100; lines.push(`This road takes the Long Road award with ${L} segments: two points at once.`); best = { e }; }
  else if (c && (!b || c.score >= b.score * 0.999)) { q = 100; lines.push(`You are building toward ${planLine(s, c)}. That is the best target you have.`); }
  else if (c) { q = inList(c.score, all.map(g => g.score)); q = clamp(q, 15, 99); lines.push(`You are building toward ${planLine(s, c)}.`);
    const why = []; if (b.place.raw > c.place.raw) why.push(`${b.place.raw} dots instead of ${c.place.raw}`); if (b.d < c.d) why.push('it is closer'); if (c.riskP > b.riskP + 0.1) why.push('rivals are less likely to steal it'); if (b.place.parts.variety > c.place.parts.variety + 0.3) why.push('it adds a resource you lack'); if (!why.length) why.push('it suits your income better');
    lines.push(`A better target was ${planLine(s, b)}: ${list(why)}.`); }
  else if (long && L > s.p[p].len) { q = 72; lines.push(`This extends your road to ${L}. You are ${plural(long.d - 1, 'segment')} from the Long Road award.`); if (b && b.score > long.score) { q = 58; lines.push(`Settling ${planLine(s, b)} looks more valuable, though.`); } else best = { e: long.e }; }
  else if (L > s.p[p].len && s.lr === p) { q = 74; lines.push(`This stretches your Long Road to ${L}, which makes it harder to steal.`); }
  else { q = free ? 40 : 16; lines.push('This road does not bring you closer to any open spot, and it does not lengthen your longest path.'); if (b) lines.push(`Aim for ${planLine(s, b)} instead.`); }
  if (c && c.riskP > 0.4 && q > 30) lines.push(nd[c.v] === 0 ? 'You are in a race for it, so settle soon.' : 'Watch out: a rival can get there as fast as you.');
  if (!free && !takes && ready && ready.score > (c ? c.score : 0)) { const d = delayOf(s, p, ready, COST.road); if (d > 0.8) { q = Math.min(q, 46); lines.push(`You already have ${spotName(s, ready.v)} ready to settle. This road spends the wood and brick you need for it, about ${Math.round(d)} turn${Math.round(d) === 1 ? '' : 's'} of delay.`); best = { v: ready.v }; } }
  if (lock && !takes) { best = lockMark(lock); q = Math.min(q, 60); lines.push(`Right now one road could lock ${foesOf(s, lock.race)} out of ${spotName(s, lock.v)} (${lock.place.raw} dots). That chance will not wait.`); }
  if (pin != null && pin >= 0 && c) lines.push(nd[pin] < rc.d[pin] ? 'It fits the target you marked.' : 'Note: it does not lead to the target you marked.');
  return make('expansion', free ? 'Free road' : 'Road and target', q, { lines, lesson: c && c.riskP > 0.4 ? LESSONS.race : LESSONS.road, chosen: { e, to: c ? c.v : null }, best, rank: c ? all.indexOf(c) + 1 : null, of: all.length, alts: all.slice(0, 3).map(g => ({ v: g.v, name: spotName(s, g.v), note: `${g.place.raw} dots, ${g.d ? plural(g.d, 'road') : 'ready to settle'}`, score: g.score })) });
}
function rateTarget(s, p, v) {
  const gs = A.goals(s, p), all = gs.filter(g => g.kind === 'settle'), i = all.findIndex(g => g.v === v), c = all[i], b = all[0]; if (!c) return null;
  const lines = [`Your target: ${planLine(s, c)}.`];
  if (i) { const why = []; if (b.place.raw > c.place.raw) why.push(`${b.place.raw} dots against ${c.place.raw}`); if (b.d < c.d) why.push(`${plural(c.d - b.d, 'road')} fewer`); if (b.race) why.push('you can win that race right now'); else if (b.riskP + 0.1 < c.riskP) why.push('less risk of being blocked'); if (b.place.parts.variety > c.place.parts.variety + 0.3) why.push('a resource you lack'); if (!why.length) why.push('a better fit for your income'); lines.push(`The coach prefers ${planLine(s, b)}: ${list(why)}.`); }
  else lines.push('The coach agrees: best mix of value, distance and safety.');
  if (c.race) lines.push(`A road now would lock ${foesOf(s, c.race)} out of it.`); else if (c.riskP > 0.4) lines.push('A rival is likely to get there before you.');
  return make('expansion', 'Settlement target', inList(c.score, all.map(g => g.score)), { lines, lesson: c.riskP > 0.4 ? LESSONS.race : LESSONS.road, chosen: { v }, best: { v: b.v, path: b.race ? b.race.edges : b.d ? A.pathTo(gs.rc, b.v) : null }, rank: i + 1, of: all.length, alts: all.slice(0, 3).map(g => ({ v: g.v, name: spotName(s, g.v), note: `${g.place.raw} dots, ${g.d ? plural(g.d, 'road') : 'ready to settle'}`, score: g.score })) });
}
function rateDev(s, p) {
  const gs = A.goals(s, p), c = gs.find(g => g.kind === 'dev'), rest = gs.filter(g => g !== c), now = rest.find(g => g.eta === 0 && g.kind !== 'long' && !(g.kind === 'settle' && g.d)), top = rest[0]; const lines = [], n = sum(s.p[p].res); let q = 88, best = null;
  if (now && now.score > c.score) { q = clamp(75 * c.score / now.score, 15, 60); best = goalMark(now, gs.rc); lines.push(`You could have built ${goalName(s, now)} right now, which is worth more than a card.`); }
  else if (top && top.score > c.score * 0.6) { const d = delayOf(s, p, top, COST.dev);
    if (d > 1) { q = clamp(88 - d * 13 * Math.min(1.5, top.score / c.score), 25, 88); lines.push(`This sets back ${goalName(s, top)} by about ${Math.round(d)} turn${Math.round(d) === 1 ? '' : 's'}.`); best = q < 60 ? goalMark(top, gs.rc) : null; }
    else { q = 94; lines.push(`Good use of spare cards: it barely slows down ${goalName(s, top)}.`); } }
  else lines.push('With no strong building spot in reach, a card is a sensible buy.');
  if (c.armyNeed >= 1 && c.armyNeed <= 2) { q = Math.min(100, q + 6); lines.push(`You are ${plural(c.armyNeed, 'patrol')} from the Top Patrol award, and more than half the deck is patrols.`); }
  if (n >= X.limitOf(s)) { q = Math.min(100, q + 6); lines.push('It also gets you out of danger from a 7.'); }
  return make('cards', 'Charter card', q, { lines, lesson: LESSONS.tempo, best });
}
function rateBandit(s, p, h, who) {
  const r = A.rankRobber(s, p), i = r.findIndex(x => x.h === h), c = r[i], b = r[0]; let q = inList(c.score, r.map(x => x.score)); const nm = k => s.p[k].name, hx = x => s.hex[x].t < 0 ? 'the wasteland' : RES[s.hex[x].t] + ' ' + s.hex[x].n;
  const hurt = x => list(Object.keys(x.hit).map(k => `${nm(k)} loses ${plural(x.hit[k], 'dot')}`)); const lines = [];
  lines.push(`On ${hx(h)}: ` + (Object.keys(c.hit).length ? hurt(c) + '.' : 'nobody else loses income.'));
  if (c.self > 0) lines.push('It also blocks your own income there.');
  if (i && b.score - c.score > 0.3) lines.push(`${hx(b.h)[0].toUpperCase() + hx(b.h).slice(1)} was stronger: ${hurt(b)}.`); else if (!i) lines.push('That is the most damaging hex on the board.');
  if (who != null && who >= 0 && c.who >= 0 && who !== c.who) { q = Math.min(q, 84) - 6; lines.push(`Stealing from ${nm(c.who)} was better: ${X.vp(s, c.who, true)} points and ${plural(sum(s.p[c.who].res), 'card')} in hand.`); }
  const L = s.p.map((_, k) => k).filter(k => k !== p).sort((x, y) => X.vp(s, y, true) - X.vp(s, x, true))[0];
  if (!c.hit[L] && b.hit[L] && X.vp(s, L, true) >= 5) lines.push(`${nm(L)} is leading with ${X.vp(s, L, true)} points and was not touched.`);
  return make('bandit', 'Bandit move', q, { lines, lesson: LESSONS.bandit, chosen: { h }, best: { h: b.h }, rank: i + 1, of: r.length, alts: r.slice(0, 3).map(x => ({ h: x.h, name: hx(x.h), note: hurt(x) || 'no damage', score: x.score })) });
}
function rateDiscard(s, p, res) {
  const b = A.bestDiscard(s, p, sum(res)), v = c => 1 + 6 * A.tradeDelta(s, p, c, [0,0,0,0,0]), dv = Math.max(0, v(b) - v(res));
  const q = clamp(100 - dv * 60, 10, 100), top = A.goals(s, p)[0], lines = [`You gave up ${cards(res)}.`];
  if (q > 84) lines.push(top ? `You kept what you need for ${goalName(s, top)}.` : 'A fair choice.'); else lines.push(`Discarding ${cards(b)} would have kept you closer to ${goalName(s, top)}.`);
  return make('cards', 'Discard', q, { lines, lesson: LESSONS.hand });
}
function closer(s, p, give, get) { const a = A.goals(s, p)[0], h = s.p[p].res.map((x, r) => x - give[r] + get[r]); if (!a) return null; const e = A.eta(h, A.liveRate(s, p), a.cost, X.rates(s, p), s.n); return { g: a, d: a.eta - e, now: e === 0 && a.eta > 0 }; }
function rateTrade(s, p, other, give, get, declined) {
  const t = A.rateTrade(s, p, other, give, get), k = closer(s, p, give, get), nm = s.p[other].name; let q = clamp(62 + t.net * 480, 5, 100); const lines = [];
  if (k && k.now) lines.push(`You get ${cards(get)} for ${cards(give)}, and that makes ${goalName(s, k.g)} affordable now.`);
  else if (k && k.d > 0.3) lines.push(`You get ${cards(get)} for ${cards(give)}. It speeds up ${goalName(s, k.g)} by about ${k.d < 1.4 ? 'a turn' : Math.round(k.d) + ' turns'}.`);
  else if (k && k.d < -0.3) lines.push(`Giving ${cards(give)} slows down ${goalName(s, k.g)}.`); else lines.push(`Swapping ${cards(give)} for ${cards(get)} changes little for your main plan.`);
  if (t.them > 0.05) lines.push(`It helps ${nm} ${t.them > t.me ? 'more than you' : 'too'}` + (t.danger > 0.8 ? `, and at ${X.vp(s, other, true)} points that is dangerous.` : '.')); else lines.push(`${nm} gains little from it.`);
  if (declined) { q = clamp(100 - q + 24, 5, 100); lines.unshift(q >= 60 ? 'Right to say no.' : 'You could have taken this one.'); }
  return make('trading', declined ? 'Declined offer' : 'Trade', q, { lines, lesson: LESSONS.trade });
}
function rateBank(s, p, a) {
  const tr = X.rates(s, p), mk = (g, r) => { const x = [0,0,0,0,0], y = [0,0,0,0,0]; x[g] = tr[g]; y[r] = 1; return [x, y]; }; let bv = -9, bb = null;
  for (let g = 0; g < 5; g++) if (s.p[p].res[g] >= tr[g]) for (let r = 0; r < 5; r++) if (r !== g && s.bank[r]) { const d = A.tradeDelta(s, p, ...mk(g, r)); if (d > bv) { bv = d; bb = [g, r]; } }
  const [x, y] = mk(a.give, a.get), d = A.tradeDelta(s, p, x, y), k = closer(s, p, x, y); let q = clamp(72 + d * 260 - Math.max(0, bv - d) * 320, 8, 100); const lines = [];
  if (k && k.now) { lines.push(`${tr[a.give]} ${RES[a.give]} for 1 ${RES[a.get]}, and ${goalName(s, k.g)} is affordable at once.`); q = Math.max(q, 88); }
  else if (k && k.d > 0.2) lines.push(`${tr[a.give]} ${RES[a.give]} for 1 ${RES[a.get]} brings ${goalName(s, k.g)} closer.`); else { const h = s.p[p].res.map((v, i) => v - x[i] + y[i]), g2 = A.goals(s, p).slice(1).find(g => X.has(h, g.cost) && !X.has(s.p[p].res, g.cost));
    if (g2) { lines.push(`${tr[a.give]} ${RES[a.give]} for 1 ${RES[a.get]} makes ${goalName(s, g2)} affordable. It is not your fastest plan, but it uses spare cards.`); q = Math.max(q, 74); }
    else lines.push(`${tr[a.give]} ${RES[a.give]} for 1 ${RES[a.get]} does not get your main plan moving.`); }
  if (bb && bv - d > 0.03) lines.push(`Turning ${RES[bb[0]]} into ${RES[bb[1]]} was more useful.`);
  if (tr[a.give] === 4) lines.push('4:1 is expensive. Ask the other players first when nobody is about to win.');
  return make('trading', 'Bank trade', q, { lines, lesson: LESSONS.trade });
}
function rateEnd(s, p) { // only speaks up when something was missed
  const gs = A.goals(s, p), P = s.p[p], n = sum(P.res), can = g => X.has(P.res, g.cost) || A.bankPlan(s, p, g.cost);
  const m = gs.find(g => (g.kind === 'city' || (g.kind === 'settle' && g.d === 0)) && can(g)); const direct = m && X.has(P.res, m.cost);
  if (m) { const lines = [`You could have built ${goalName(s, m)} this turn${direct ? '' : ' with a bank trade'}: a point and +${m.place.raw} dots.`]; if (n >= X.limitOf(s)) lines.push(`You are also holding ${n} cards, so a 7 would cost you ${Math.floor(n / 2)}.`);
    return make(m.kind === 'city' ? 'cities' : 'expansion', 'Missed build', direct ? 14 : 34, { lines, lesson: LESSONS.tempo, best: goalMark(m, gs.rc) }); }
  const top = gs[0];
  if (top && top.race && X.has(P.res, COST.road)) return make('expansion', 'Missed road', 30, { lines: [`A road would have locked ${foesOf(s, top.race)} out of ${spotName(s, top.v)} (${top.place.raw} dots).`, 'By your next turn that chance may be gone.'], lesson: LESSONS.lock, best: lockMark(top) });
  if (top && top.kind === 'settle' && top.d > 0 && P.rl && X.has(P.res, COST.road)) return make('expansion', 'Missed road', 42, { lines: [`You had wood and brick to move toward ${planLine(s, top)}.`, top.riskP > 0.35 ? 'A rival can reach it too, so waiting is risky.' : 'Building now would not have cost you anything you need sooner.'], lesson: LESSONS.road, best: goalMark(top, gs.rc) });
  if (n >= X.limitOf(s)) { const d = gs.find(g => g.kind === 'dev' && can(g)); return make('cards', 'Big hand', d ? 34 : 55, { lines: [`You ended with ${n} cards. If anyone rolls a 7 you lose ${Math.floor(n / 2)}.`, d ? 'Buying a charter card would have trimmed the hand.' : 'A trade could have trimmed the hand.'], lesson: LESSONS.hand }); }
  return null;
}

/* Rate action a by player p in state s, before it is applied. */
function rate(s, p, a, pin) {
  switch (a.t) {
    case 'settle': return s.phase === 'setupV' ? rateOpening(s, p, a.v) : rateSettle(s, p, a.v);
    case 'road': return s.phase === 'setupE' ? rateOpeningRoad(s, p, a.e) : rateRoad(s, p, a.e, pin);
    case 'city': return rateCity(s, p, a.v);
    case 'dev': return rateDev(s, p);
    case 'robber': return rateBandit(s, p, a.h, a.who);
    case 'discard': return rateDiscard(s, p, a.res);
    case 'bank': return rateBank(s, p, a);
    case 'trade': return rateTrade(s, p, a.to, a.give, a.get);
    case 'end': return rateEnd(s, p);
    case 'target': return rateTarget(s, p, a.v);
  }
  return null;
}
/* Advice for the current moment. */
function hint(s, p) {
  if (s.phase === 'setupV') return { title: 'Best open spots', items: A.rankPlaces(s, p, X.settleSpots(s, p)).slice(0, 3).map(x => ({ mark: { v: x.v }, name: spotName(s, x.v), note: whyPlace(s, p, x) })) };
  if (s.phase === 'setupE') return { title: 'Where to point the road', items: A.rankSetupRoads(s, p).slice(0, 2).map(x => ({ mark: { e: x.e, to: x.target }, name: x.target < 0 ? 'Dead end' : 'Toward ' + spotName(s, x.target), note: x.target < 0 ? '' : `${pipsAt(s, x.target)} dots${x.hot ? ', but likely to be taken' : ''}` })) };
  if (s.phase === 'robber') return { title: 'Where to send the bandit', items: A.rankRobber(s, p).slice(0, 3).map(x => ({ mark: { h: x.h }, name: s.hex[x.h].t < 0 ? 'Wasteland' : RES[s.hex[x.h].t] + ' ' + s.hex[x.h].n, note: list(Object.keys(x.hit).map(k => `${s.p[k].name} −${x.hit[k]} dots`)) + (x.who >= 0 ? `. Steal from ${s.p[x.who].name}.` : '') })) };
  if (s.phase === 'discard') return { title: 'What to let go', items: [{ name: cards(A.bestDiscard(s, p, s.need[p])), note: 'Keeps your best plan alive.' }] };
  const P = s.p[p], gs = A.goals(s, p), seen = {}, items = [];
  for (const g of gs) { if ((seen[g.kind] || 0) >= 2 || items.length >= 3) continue; seen[g.kind] = (seen[g.kind] || 0) + 1;
    const miss = g.cost.map((c, r) => Math.max(0, c - P.res[r])), m = cards(miss);
    const bt = g.eta === 0 && m ? A.bestBank(s, p, g.cost) : null;
    const name = { settle: g.d ? 'Head for ' + spotName(s, g.v || 0) : 'Settle ' + spotName(s, g.v || 0), city: 'City at ' + spotName(s, g.v || 0), dev: 'Buy a charter card', long: 'Go for the Long Road' }[g.kind];
    let note = !m ? 'You can afford this now.' : bt ? `Affordable now: trade ${X.rates(s, p)[bt.give]} ${RES[bt.give]} for ${RES[bt.get]}.` : `Still needs ${m}, ${turns(g.eta)}.`;
    if (g.kind === 'settle') note = `${g.place.raw} dots${g.d ? ', ' + plural(g.d, 'road') + ' away' : ''}. ` + note; if (g.kind === 'city') note = `+${g.place.raw} dots. ` + note;
    if (g.riskP > 0.4) note += ' Contested.';
    if (g.race) items.push({ mark: { v: g.v, path: g.race.edges }, name: 'Lock in ' + spotName(s, g.v), note: `${g.place.raw} dots. A road now shuts out ${foesOf(s, g.race)}; safe spots can wait. ` + note });
    else items.push({ mark: goalMark(g, gs.rc), name, note }); }
  return { title: s.phase === 'roll' ? 'Plans to keep in mind' : 'Best plans right now', items };
}
function whyPlace(s, p, x) { const own = A.pipsOf(s, p), n = x.add.map((k, r) => k && !own[r] ? RES[r] : '').filter(Boolean), o = [`${x.raw} dots`]; if (sum(own) && n.length) o.push('adds ' + list(n)); if (s.vport[x.v] != null) o.push(portName(s.vport[x.v])); const d = dupes(s, p, x.v); if (d.length) o.push('repeats ' + list(d)); return o.join(', '); }

/* ---------- drills: positions taken from fresh bot games ---------- */
const DRILLS = {
  opening: { name: 'Opening spot', ask: 'Where do you place this settlement?', about: 'Read a fresh board and find the best crossing.' },
  target: { name: 'Settlement target', ask: 'Which spot should you build toward?', about: 'Weigh value, distance and rivals.' },
  city: { name: 'City choice', ask: 'Which settlement do you upgrade?', about: 'Find the upgrade that pays back most.' },
  bandit: { name: 'Bandit move', ask: 'Where do you send the bandit?', about: 'Hurt the right player in the right place.' }
};
function drill(kind, seed, names) {
  for (let i = 0; i < 60; i++) {
    const s = X.newGame({ seed: (seed + i * 7919) | 0, map: 'balanced', players: names.map((n, k) => ({ name: n, bot: k ? 2 : null })) }), lv = names.map(() => 2), at = 14 + Math.abs(seed + i) % 26;
    let opts = null;
    A.autoplay(s, lv, x => {
      if (x.cur !== 0) return false;
      if (kind === 'opening') { if (x.phase === 'setupV' && (x.oi >= x.n) === (Math.abs(seed + i) % 2 === 1)) { opts = X.settleSpots(x, 0); return true; } return false; }
      if (x.turn < at) return false;
      if (kind === 'bandit') { if (x.phase === 'robber') { opts = A.rankRobber(x, 0).map(r => r.h); return true; } return false; }
      if (x.phase !== 'main' || x.free) return false;
      if (kind === 'city') { const c = X.citySpots(x, 0); if (c.length >= 3 && x.p[0].cl) { opts = c; return true; } return false; }
      const g = A.goals(x, 0).filter(q => q.kind === 'settle'); if (g.length >= 4) { opts = g.map(q => q.v); return true; } return false;
    });
    if (opts && s.phase !== 'over') return { kind, s, opts };
  }
  return null;
}
function rateDrill(d, x) { return d.kind === 'opening' ? rateOpening(d.s, 0, x) : d.kind === 'target' ? rateTarget(d.s, 0, x) : d.kind === 'city' ? rateCity(d.s, 0, x) : rateBandit(d.s, 0, x, null); }

/* What could be clicked in a stored position, and how each choice rates. Null if it makes no fair puzzle. */
const replayAct = (s, a, k, i) => a.t === 'target' ? { t: 'target', v: i } : k === 'h' ? { t: 'robber', h: i, who: null } : k === 'e' ? { t: 'road', e: i } : { t: s.vo[i] === 0 ? 'city' : 'settle', v: i };
function replay(s, a) {
  const P = s.p[0], sp = { v: [], e: [], h: [] }; let ask;
  if (a.t === 'target') { sp.v = A.goals(s, 0).filter(g => g.kind === 'settle').map(g => g.v); ask = DRILLS.target.ask; }
  else if (s.phase === 'robber') { sp.h = A.rankRobber(s, 0).map(r => r.h); ask = DRILLS.bandit.ask; }
  else if (s.phase === 'setupV') { sp.v = X.settleSpots(s, 0); ask = DRILLS.opening.ask; }
  else if (s.phase === 'setupE') { sp.e = X.roadSpots(s, 0); ask = 'Where does this road go?'; }
  else if (s.free) { sp.e = X.roadSpots(s, 0); ask = 'Where does your free road go?'; }
  else if (s.phase === 'main') { ask = 'What do you build, and where?';
    if (P.sl && X.has(P.res, COST.settle)) sp.v = X.settleSpots(s, 0); if (P.cl && X.has(P.res, COST.city)) sp.v = sp.v.concat(X.citySpots(s, 0)); if (P.rl && X.has(P.res, COST.road)) sp.e = X.roadSpots(s, 0); }
  else return null;
  const q = []; for (const k of ['v', 'e', 'h']) for (const i of sp[k]) { const r = rate(s, 0, replayAct(s, a, k, i), null); if (r) q.push(r.score); }
  return q.length > 1 && Math.max(...q) >= 84 && Math.min(...q) < 60 ? { ask, spots: sp } : null;
}

/* Play one simulated game from s after action a; true if player p wins. */
function rollout(s, p, a, i) { const t = X.clone(s); t.rng = (i * 2654435761) | 0; for (let k = t.deck.length - 1; k > 0; k--) { const j = Math.floor(X.rnd(t) * (k + 1)), z = t.deck[k]; t.deck[k] = t.deck[j]; t.deck[j] = z; }
  if (!X.act(t, a).ok) return null; A.autoplay(t, t.p.map(() => 2)); return t.winner === p; }

root.Coach = { rateTrade, CATS, DRILLS, rate, hint, drill, rateDrill, replay, replayAct, rollout, label, spotName, goalName, cards, list, plural };
})(typeof globalThis !== 'undefined' ? globalThis : this);
