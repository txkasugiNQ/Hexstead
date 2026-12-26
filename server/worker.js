/* Hexstead friends server: tells friends who is online and passes their invites on. It stores nothing and sees no moves,
   the games themselves run directly between the computers. Runs on Cloudflare's free plan, see README.md.

   Every copy of the game has a secret key; its address is a hash of that key, so nobody can pretend to be someone else.
   Two copies are friends when each has the other on its list. Everything is worked out from who is connected right now. */
import { DurableObject } from 'cloudflare:workers';

const FRIENDS = 60, PEOPLE = 300, SIZE = 16000, RATE = 40; // most friends per copy, copies online, length of a message, messages in 10 seconds
const address = x => typeof x === 'string' && /^[0-9a-f]{20}$/.test(x);
const hash = async t => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hexstead ' + t))), b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
const nameOf = x => (typeof x === 'string' ? x.replace(/[<>"&]/g, '').trim().slice(0, 14) : '') || 'Friend';
const listOf = x => Array.isArray(x) ? [...new Set(x.filter(address))].slice(0, FRIENDS) : [];

export default {
  fetch(req, env) {
    if (new URL(req.url).pathname !== '/v1' || req.headers.get('Upgrade') !== 'websocket') return new Response('The Hexstead friends server is running. Enter this address in Hexstead under Settings, Friends list.\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    return env.HUB.get(env.HUB.idFromName('all')).fetch(req);
  }
};

export class Hub extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.count = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } // answered without waking the hub up
  /* Who a connection is lives in its attachment { a: address, n: name, f: friends }, because the hub forgets everything else while it sleeps. */
  all() { return this.ctx.getWebSockets().map(ws => ({ ws, ...ws.deserializeAttachment() })).filter(x => x.a); }
  say(ws, m) { try { ws.send(JSON.stringify(m)); } catch (e) { /* just closing */ } }

  async fetch() {
    if (this.ctx.getWebSockets().length >= PEOPLE) return new Response('full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, text) {
    const now = Date.now(), c = this.count.get(ws) || { n: 0, t: now }; if (now - c.t > 10000) { c.n = 0; c.t = now; } this.count.set(ws, c);
    if (typeof text !== 'string' || text.length > SIZE || ++c.n > RATE) return this.end(ws, 4002, 'too much');
    let m; try { m = JSON.parse(text); } catch (e) { return; } if (!m || typeof m !== 'object') return; const me = ws.deserializeAttachment();
    if (m.t === 'in' && !me) { if (typeof m.key !== 'string' || !/^[0-9a-f]{64}$/.test(m.key)) return this.end(ws, 4003, 'no key');
      const a = await hash(m.key), old = this.all().filter(x => x.a === a); old.forEach(x => { x.ws.serializeAttachment(null); this.end(x.ws, 4001, 'opened elsewhere'); }); // the newest copy counts
      const x = { a, n: nameOf(m.name), f: listOf(m.friends) }; ws.serializeAttachment(x); this.say(ws, { t: 'you', a }); this.tell(a, x.f); }
    else if (m.t === 'set' && me) { const x = { a: me.a, n: nameOf(m.name), f: listOf(m.friends) }; ws.serializeAttachment(x); this.tell(me.a, me.f.concat(x.f)); }
    else if (m.t === 'to' && me && address(m.a)) { const o = this.all().find(x => x.a === m.a); if (o && o.f.includes(me.a) && me.f.includes(o.a)) this.say(o.ws, { t: 'from', a: me.a, m: m.m }); else this.say(ws, { t: 'gone', a: m.a }); }
  }
  /* Sends a fresh list to a and to everyone it could concern: on = friends online, ask = people who added me and wait for my answer. */
  tell(a, near) { const all = this.all(), brief = x => ({ a: x.a, n: x.n });
    all.filter(x => x.a === a || near.includes(x.a) || x.f.includes(a)).forEach(x => { const by = all.filter(o => o.a !== x.a && o.f.includes(x.a)); this.say(x.ws, { t: 'list', on: by.filter(o => x.f.includes(o.a)).map(brief), ask: by.filter(o => !x.f.includes(o.a)).slice(0, 20).map(brief) }); }); }
  end(ws, code, why) { try { ws.close(code, why); } catch (e) { /* already closed */ } this.left(ws); }
  left(ws) { const me = ws.deserializeAttachment(); this.count.delete(ws); if (!me) return; ws.serializeAttachment(null); this.tell(me.a, me.f); }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch (e) { /* already closed */ } this.left(ws); }
  async webSocketError(ws) { this.left(ws); }
}
