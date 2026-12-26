/* Checks the friends server (server/worker.js) in Cloudflare's own runtime.
     cd server && npm install && npx wrangler dev --port 8787        then, in another window: node tools/hub-test.js [address]
   With the address of a running server it checks that one. Behind a proxy: NODE_USE_ENV_PROXY=1. */
'use strict';
const at = process.argv[2] || '127.0.0.1:8787', url = `${/^127/.test(at) ? 'ws' : 'wss'}://${at}/v1`, wait = ms => new Promise(r => setTimeout(r, ms)), key = c => c.repeat(64); let checks = 0;
const ok = (what, x, more) => { checks++; if (!x) throw new Error('FAILED: ' + what + ' ' + JSON.stringify(more === undefined ? '' : more)); console.log('ok   ' + what); };
const until = async (what, f, ms = 5000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('timed out: ' + what); await wait(10); } ok(what, true); };
async function copy(k, name, friends) { const ws = new WebSocket(url), c = { ws, name, got: [], list: null, code: null, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) }; ws.onmessage = e => { if (e.data === 'pong') { c.pong = true; return; } const m = JSON.parse(e.data); c.got.push(m); if (m.t === 'you') c.a = m.a; if (m.t === 'list') c.list = m; }; ws.onclose = e => { c.code = e.code; };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('no server at ' + url)); }); if (k) { c.send({ t: 'in', key: key(k), name, friends: friends || [] }); for (let i = 0; i < 300 && !c.list; i++) await wait(10); } return c; }
const on = c => c.list.on.map(x => x.n).sort().join(), ask = c => c.list.ask.map(x => x.n).sort().join();
(async () => {
  const a = await copy('a', 'Anna'); ok('a copy gets its address, not its key', /^[0-9a-f]{20}$/.test(a.a) && !a.a.includes('aaaaaaaa')); const b = await copy('b', 'Ben', [a.a]);
  await until('Anna is asked', () => ask(a) === 'Ben' && !on(a)); ok('Ben does not see her yet', !on(b) && !ask(b));
  b.send({ t: 'to', a: a.a, m: 'x' }); await until('nothing gets through before she agrees', () => b.got.some(m => m.t === 'gone')); ok('she heard nothing', !a.got.some(m => m.t === 'from'));
  a.send({ t: 'set', name: 'Anna', friends: [b.a] }); await until('friends after she agrees', () => on(a) === 'Ben' && on(b) === 'Anna' && !ask(a));
  a.send({ t: 'to', a: b.a, m: { k: 'invite', code: 'x'.repeat(9000) } }); await until('an invite arrives with its true sender', () => b.got.some(m => m.t === 'from' && m.a === a.a && m.m.code.length === 9000));
  const c = await copy('c', '<b>Cleo', [a.a, b.a]); await until('markup in names is removed', () => ask(a) === 'bCleo'); c.send({ t: 'to', a: b.a, m: 1 }); await until('a stranger gets nothing through', () => c.got.some(m => m.t === 'gone'));
  a.send({ t: 'set', name: 'Anna', friends: [] }); await until('taken off the list: gone for both', () => !on(b) && !on(a) && ask(a) === 'Ben,bCleo'); a.send({ t: 'set', name: 'Anna', friends: [b.a] }); await until('and back again', () => on(b) === 'Anna');
  a.send('ping'); await until('heartbeat', () => a.pong); const a2 = await copy('a', 'Anna 2', [b.a]); await until('the newest copy replaces the older one', () => a.code === 4001 && on(b) === 'Anna 2'); ok('same key, same address', a2.a === a.a);
  a2.ws.close(); await until('leaving is noticed', () => !on(b)); for (const m of ['', '{', 'null', '5', '{"t":"to"}', { t: 'set', friends: 'x' }, { t: 'in', key: 'b' }]) b.send(m); await wait(150); ok('nonsense does no harm', b.code === null);
  const d = await copy(null); d.send({ t: 'set', friends: [b.a] }); d.send({ t: 'to', a: b.a, m: 1 }); d.send({ t: 'in', key: 'short' }); await until('no way in without a key', () => d.code === 4003); const e = await copy('e', 'Eve'); e.send('x'.repeat(20000)); await until('no giant messages', () => e.code === 4002); const f = await copy('f', 'Flo'); for (let i = 0; i < 60; i++) f.send('{}'); await until('no flood', () => f.code === 4002);
  console.log(`hub-test: ${checks} checks passed`); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
