/* Hexstead rooms: one computer (the host) runs the real game and tells every seat only what it may see.
   No page and no connection in here: messages go out through o.send(seat, message) and come in through act(seat, ...). */
(function (root) {
'use strict';
const X = root.HX, A = root.AI, sum = X.sum, RES5 = [0, 1, 2, 3, 4];
const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const cards = c => Array.isArray(c) && c.length === 5 && c.every(x => int(x, 0, 19));

/* ---------- what a seat may see ----------
   The seat itself becomes player 0, as the screens expect. Other hands keep their size, but the kinds are a guess from public production. */
function spread(s, p) { const n = sum(s.p[p].res), w = A.liveRate(s, p), t = sum(w) || 1, q = w.map(x => (sum(w) ? x / t : .2) * n), o = q.map(Math.floor);
  RES5.slice().sort((a, b) => (q[b] - o[b]) - (q[a] - o[a])).forEach(r => { if (sum(o) < n) o[r]++; }); return o; }
const DECK = [14, 5, 2, 2, 2];
function view(s, k) {
  const v = X.clone(s), n = s.n, m = i => i < 0 ? i : (i - k + n) % n, turn = a => a.slice(k).concat(a.slice(0, k)), hide = s.phase !== 'over';
  v.seed = v.rng = 0; v.bag = [];
  if (hide) { const left = DECK.map((c, i) => c - s.p[k].dev[i] - s.p[k].fresh[i]); s.p.forEach(q => { left[0] -= q.knights; });
    v.deck = []; left.forEach((c, i) => { while (c-- > 0) v.deck.push(i); }); while (v.deck.length > s.deck.length) v.deck.splice(Math.floor(v.deck.length / 2), 1);
    v.p.forEach((q, i) => { if (i === k) return; if (s.turn) q.res = spread(s, i); q.dev = [sum(q.dev), 0, 0, 0, 0]; q.fresh = [sum(q.fresh), 0, 0, 0, 0]; }); } // starting cards are public
  v.p = turn(v.p); v.need = turn(v.need); v.order = v.order.map(m); v.vo = v.vo.map(m); v.eo = v.eo.map(m);
  ['cur', 'lr', 'la', 'winner'].forEach(x => { v[x] = m(v[x]); }); return v;
}
function viewEvents(ev, n, k) { const m = i => i < 0 ? i : (i - k + n) % n;
  return ev.map(e => { const o = X.clone(e); ['p', 'who', 'to', 'from'].forEach(x => { if (o[x] != null) o[x] = m(o[x]); }); if (o.e === 'dev' && o.p !== 0) o.c = -1; if (o.e === 'robber' && o.p !== 0 && o.who !== 0) o.r = -1; return o; }); }

/* Actions come from other computers, so check every value before the engine sees it. Trades with players have their own way. */
function valid(a, s) { const T = X.topo(s || {}); if (!a || typeof a !== 'object') return null; switch (a.t) {
  case 'settle': case 'city': return int(a.v, 0, T.verts.length - 1) ? { t: a.t, v: a.v } : null;
  case 'road': return int(a.e, 0, T.edges.length - 1) ? { t: 'road', e: a.e } : null;
  case 'robber': return int(a.h, 0, T.hexes.length - 1) && (a.who == null || int(a.who, -1, 3)) ? { t: 'robber', h: a.h, who: a.who == null ? -1 : a.who } : null;
  case 'discard': case 'plenty': return cards(a.res) ? { t: a.t, res: a.res.slice() } : null;
  case 'monopoly': return int(a.r, 0, 4) ? { t: 'monopoly', r: a.r } : null;
  case 'bank': return int(a.give, 0, 4) && int(a.get, 0, 4) ? { t: 'bank', give: a.give, get: a.get } : null;
  case 'roll': case 'dev': case 'knight': case 'roads': case 'end': return { t: a.t }; } return null; }

/* ---------- friends rating ----------
   Elo between the people at the table; bots do not count. Every computer works it out from the same numbers. */
const START = 1000;
function rate(seats, pts, winner) { const h = seats.map((q, i) => i).filter(i => seats[i].id), val = i => i === winner ? 1e6 : pts[i];
  return seats.map((q, i) => { if (!q.id || h.length < 2) return 0; const K = q.n < 10 ? 40 : 24; let d = 0;
    h.forEach(j => { if (j !== i) d += (val(i) > val(j) ? 1 : val(i) < val(j) ? 0 : .5) - 1 / (1 + Math.pow(10, (seats[j].r - q.r) / 400)); }); return Math.round(K * d / (h.length - 1)); }); }

/* ---------- the room ----------
   seats: { id, name, r, n } for people (id null for bots), on: connected, sub: level of the bot that plays for them or null */
class Room {
  constructor(o) { Object.assign(this, { gid: o.gid, s: o.s, seats: o.seats, send: o.send, delay: o.delay || (() => 700), onChange: o.onChange || (() => {}), mem: o.s.p.map(() => ({})), offer: null, oid: 0, no: {}, tm: null, dead: false, wait: o.wait || 20000 }); }
  static create(o) { const s = X.newGame({ seed: o.seed, map: o.map, shape: o.shape, limit: o.limit, target: o.target, dice: o.dice, players: o.seats.map(q => ({ name: q.name, bot: q.id ? null : q.bot })) }); return new Room({ ...o, s, seats: o.seats.map(q => ({ id: q.id || null, name: q.name, r: q.r, n: q.n, on: !!q.on, sub: null })) }); }
  save() { return { gid: this.gid, s: this.s, seats: this.seats.map(q => ({ ...q, on: false })) }; }
  bot(k) { return this.s.p[k].bot != null ? this.s.p[k].bot : this.seats[k].sub; }
  away() { return this.seats.map((q, i) => i).filter(i => this.seats[i].id && !this.seats[i].on && this.seats[i].sub == null); }
  paused() { return this.s.phase !== 'over' && this.away().length > 0; }
  person(k) { return this.bot(k) == null; }

  offerFor(k) { const o = this.offer, n = this.s.n; if (!o) return null; const m = i => (i - k + n) % n, ans = Array(n).fill(null); Object.keys(o.ans).forEach(q => { ans[m(+q)] = o.ans[q]; });
    return { id: o.id, p: m(o.p), give: o.give, get: o.get, ask: k !== o.p && o.asked.includes(k) && !(k in o.ans), ans }; }
  /* One message carries everything a seat needs, so a late or returning player is up to date at once. */
  message(k, ev, more) { const n = this.s.n, turn = a => a.slice(k).concat(a.slice(0, k));
    return { t: 'state', gid: this.gid, seat: k, view: view(this.s, k), ev: viewEvents(ev || [], n, k), offer: this.offerFor(k), paused: this.paused(), seats: turn(this.seats).map(q => ({ id: q.id, name: q.name, r: q.r, n: q.n, on: q.on, sub: q.sub })), ...more }; }
  tell(k, ev, more) { if (this.seats[k].id && this.seats[k].on) this.send(k, this.message(k, ev, more)); }
  all(ev, from, more) { this.seats.forEach((q, k) => this.tell(k, ev, k === from ? more : null)); this.onChange(this); }
  start() { this.all([]); this.tick(); }
  stop() { this.dead = true; clearTimeout(this.tm); clearTimeout(this.offerTm); }

  /* a seat did something; id comes back as "ack" or "nack" */
  act(k, a, id) {
    if (this.dead || !this.seats[k]) return false; const s = this.s, no = err => { this.tell(k, [], { nack: id, err }); return false; };
    if (this.paused()) return no('The game is paused until everyone is back.'); if (!this.person(k)) return no('A bot is playing for you.');
    if (a && (a.t === 'offer' || a.t === 'answer' || a.t === 'deal' || a.t === 'cancel')) return this.trade(k, a, id, no);
    const b = valid(a, s); if (!b) return no('That move is not possible.');
    if (b.t === 'discard') b.p = k; else if (s.phase === 'discard' || s.cur !== k) return no('It is not your turn.');
    if (b.t === 'robber' && b.who >= 0) b.who = b.who < s.n ? (b.who + k) % s.n : -1;
    const r = X.act(s, b); if (!r.ok) return no(r.err); this.drop(); this.all(r.ev, k, { ack: id }); this.tick(); return true;
  }
  drop() { this.offer = null; clearTimeout(this.offerTm); }
  trade(k, a, id, no) {
    const s = this.s, o = this.offer, n = s.n;
    if (a.t === 'answer') { if (!o || a.oid !== o.id || !o.asked.includes(k) || k in o.ans) return no('That offer is gone.'); const yes = a.yes === true && X.has(s.p[k].res, o.get); o.ans[k] = yes;
      if (!this.person(o.p)) return this.botAnswered(k, yes, id); this.all([], k, { ack: id }); return true; }
    if (s.cur !== k || s.phase !== 'main' || s.free) return no('You can’t trade right now.');
    if (a.t === 'cancel') { this.drop(); this.all([], k, { ack: id }); return true; }
    if (a.t === 'offer') { if (!cards(a.give) || !cards(a.get) || !sum(a.give) || !sum(a.get) || a.give.some((x, r) => x && a.get[r])) return no('Both sides have to give something.'); if (!X.has(s.p[k].res, a.give)) return no('You don’t have those cards.');
      this.drop(); const of = this.offer = { id: ++this.oid, p: k, give: a.give.slice(), get: a.get.slice(), ans: {}, asked: [] };
      for (let q = 0; q < n; q++) if (q !== k) { if (this.person(q)) of.asked.push(q); else of.ans[q] = this.botReply(q, k, of.give, of.get); } this.all([], k, { ack: id }); return true; }
    if (!o || o.p !== k || !int(a.to, 1, n - 1)) return no('That offer is gone.'); const to = (a.to + k) % n, ans = o.ans[to]; if (ans !== true && !Array.isArray(ans)) return no('They have not accepted.');
    const r = X.act(s, { t: 'trade', to, give: ans === true ? o.give : ans, get: o.get }); if (!r.ok) return no(r.err); this.drop(); this.all(r.ev, k, { ack: id }); this.tick(); return true;
  }
  /* true, a counter offer (what the bot wants instead), or the reason why not */
  botReply(q, p, give, get) { const s = this.s, lv = this.bot(q); if (!X.has(s.p[q].res, get)) return 'does not have that'; if (this.no.turn !== s.turn) this.no = { turn: s.turn };
    const key = [q, give, get].join('|'); if (!(key in this.no)) this.no[key] = !A.wantsTrade(s, q, p, get, give, lv); if (!this.no[key]) return true;
    for (let r = 0; r < 5; r++) { const g = give.slice(); g[r]++; if (get[r] || s.p[p].res[r] < g[r]) continue; if (A.wantsTrade(s, q, p, get, g, lv)) return g; }
    return X.vp(s, p, true) >= s.target - 2 && lv ? 'thinks you are too close to winning' : 'is not interested'; }

  /* ---------- bots ---------- */
  tick() { clearTimeout(this.tm); const s = this.s; if (this.dead || s.phase === 'over' || this.paused()) return; if (this.offer && !this.person(this.offer.p)) return;
    const p = s.phase === 'discard' ? s.need.findIndex((x, i) => x && !this.person(i)) : s.cur; if (p < 0 || this.person(p)) return;
    this.tm = setTimeout(() => this.botStep(p), s.phase === 'discard' ? 60 : this.delay()); }
  botStep(p) { const s = this.s; if (this.dead || this.paused() || this.person(p)) return; let a; try { a = A.decide(s, p, this.bot(p), this.mem[p]); } catch (e) { console.error('bot', e); a = s.phase === 'main' ? { t: 'end' } : null; }
    if (!a) return; if (a.t === 'offer') return this.botOffer(p, a);
    let r = X.act(s, a); if (!r.ok) { console.error('bot move refused', a, r.err); if (s.phase === 'main') r = X.act(s, { t: 'end' }); } this.drop(); this.all(r.ev); this.tick(); }
  botOffer(p, a) { const s = this.s, m = this.mem[p], ask = s.p.map((_, q) => q).filter(q => q !== p && this.person(q) && X.has(s.p[q].res, a.get)); this.drop();
    if (!ask.length || m.asked === s.turn) return this.botsTrade(p, a); m.asked = s.turn; const o = this.offer = { id: ++this.oid, p, give: a.give, get: a.get, ans: {}, asked: ask };
    this.offerTm = setTimeout(() => { if (this.offer === o && !this.dead) this.botsTrade(p, a); }, this.wait); this.all([]); }
  botAnswered(k, yes, id) { const o = this.offer, s = this.s; if (yes) { const r = X.act(s, { t: 'trade', to: k, give: o.give, get: o.get }); this.drop(); this.all(r.ev, k, { ack: id }); this.tick(); return true; }
    if (o.asked.every(q => q in o.ans || !this.person(q))) this.botsTrade(o.p, o, k, id); else this.all([], k, { ack: id }); return true; }
  botsTrade(p, a, k, id) { const s = this.s; let ev = []; this.drop(); for (let i = 1; i < s.n && !ev.length; i++) { const q = (p + i) % s.n; if (!this.person(q) && A.wantsTrade(s, q, p, a.get, a.give, this.bot(q))) ev = X.act(s, { t: 'trade', to: q, give: a.give, get: a.get }).ev; }
    this.all(ev, k, { ack: id }); this.tick(); }

  /* ---------- people come and go ---------- */
  link(k, on, who) { const q = this.seats[k]; if (who) { Object.assign(q, { id: who.id, name: who.name, r: who.r, n: who.n }); this.s.p[k].name = who.name; } q.on = on; if (on) q.sub = null; this.settle(); }
  sub(k, lv) { if (this.seats[k].on) return; this.seats[k].sub = lv; this.settle(); }
  /* An open question to someone who left would never be answered. */
  settle() { const o = this.offer; if (o && (this.paused() || (!this.person(o.p) && o.asked.every(q => q in o.ans || !this.person(q))))) this.drop(); this.all([]); this.tick(); }
}
root.Rooms = { Room, view, viewEvents, valid, rate, START };
})(typeof globalThis !== 'undefined' ? globalThis : this);
