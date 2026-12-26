/* Hexstead connections: links two copies of the game directly (WebRTC data channel). There is no game server.
   The two sides swap an invite and an answer as text, over any messenger. Knows nothing about the game itself. */
(function (root) {
'use strict';
const VERSION = 1, MARK = { i: 'HEXINVITE', a: 'HEXANSWER' };
/* Address helpers. Asked only when a link is made with stun = true; they tell a computer its own address and see no game data.
   The Windows app allows exactly these two names, see windows/Program.cs. */
const STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
const MAX = 400000, OPEN_MS = 30000, LOST_MS = 9000, NUDGE_MS = 3000, NUDGE_FOR = 20 * 60000;

/* Everything that arrives from outside goes through here. Markup is stripped, because names end up on the page. */
const clean = t => { if (typeof t !== 'string' || t.length > MAX) return null; try { return JSON.parse(t, (k, v) => k === '__proto__' ? undefined : typeof v === 'string' ? v.replace(/[<>"&]/g, '') : v); } catch (e) { return null; } };
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => x.toString(36).padStart(2, '0')).join('');

/* ---------- codes: plain letters, digits, + and /, so that no messenger turns parts into formatting; the dot shows that nothing was cut off ---------- */
async function through(stream, bytes) { const s = new Blob([bytes]).stream().pipeThrough(stream), r = s.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) throw new Error('too long'); parts.push(value); }
  const o = new Uint8Array(n); let at = 0; parts.forEach(p => { o.set(p, at); at += p.length; }); return o; }
async function encode(kind, data) { const u = await through(new CompressionStream('deflate'), new TextEncoder().encode(JSON.stringify(data))); return `${MARK[kind]}${VERSION} ` + btoa(String.fromCharCode(...u)).replace(/=+$/, '') + '.'; }
/* Returns { kind, data } or { err }: 'none' (no code in it), 'version', 'broken' (cut off or changed). */
async function decode(text) {
  const m = /HEX(INVITE|ANSWER)(\d+)([\sA-Za-z0-9+/]*)(\.?)/.exec(String(text)); if (!m) return { err: 'none' }; if (+m[2] !== VERSION) return { err: 'version' }; if (!m[4]) return { err: 'broken' };
  try { const u = await through(new DecompressionStream('deflate'), Uint8Array.from(atob(m[3].replace(/\s/g, '')), c => c.charCodeAt(0))), d = clean(new TextDecoder().decode(u));
    return d && typeof d.sdp === 'string' && typeof d.x === 'string' ? { kind: m[1] === 'INVITE' ? 'i' : 'a', data: d } : { err: 'broken' }; } catch (e) { return { err: 'broken' }; } }
const tidy = sdp => sdp.split('\r\n').filter(l => !/^a=candidate:.* tcp /i.test(l)).join('\r\n');

/* ---------- one link ----------
   state: making, code (waiting for the other side), linking, open, failed (never worked), lost (worked before), closed */
class Link {
  constructor(o) { this.stun = !!o.stun; this.x = null; this.state = 'making'; this.code = ''; this.on = o; this.timers = [];
    this.pc = new RTCPeerConnection({ iceServers: this.stun ? [{ urls: STUN }] : [] }); this.pc.onconnectionstatechange = () => this.watch(); }
  set(s) { if (this.state === s || this.state === 'closed') return; this.state = s; if (this.on.state) this.on.state(this, s); }
  later(f, ms, every) { const t = every ? setInterval(f, ms) : setTimeout(f, ms); this.timers.push([t, every]); return t; }
  quiet() { this.timers.forEach(([t, e]) => e ? clearInterval(t) : clearTimeout(t)); this.timers = []; }
  /* Waits for the addresses. "complete" never comes on some networks, so there is a limit. */
  gather() { const pc = this.pc; let found = false; return new Promise(r => { const end = () => { clearTimeout(t); r(); }, t = setTimeout(end, this.stun ? 5000 : 1500);
    pc.addEventListener('icecandidate', e => { if (!e.candidate) end(); else if (e.candidate.type === 'srflx' && !found) { found = true; setTimeout(end, 700); } });
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') end(); }); }); }
  async invite(info) { this.x = nonce(); this.channel(this.pc.createDataChannel('hexstead')); const g = this.gather(); await this.pc.setLocalDescription(await this.pc.createOffer()); await g; if (this.state === 'closed') return;
    this.code = await encode('i', { ...info, x: this.x, stun: this.stun ? 1 : 0, sdp: tidy(this.pc.localDescription.sdp) }); this.set('code'); }
  async accept(d) { this.set('linking'); await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); this.nudge(d.sdp); this.later(() => { if (this.state === 'linking') this.fail('failed'); }, OPEN_MS); }
  async answer(d, info) { this.x = d.x; this.pc.ondatachannel = e => this.channel(e.channel); await this.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); const g = this.gather(); await this.pc.setLocalDescription(await this.pc.createAnswer()); await g; if (this.state === 'closed') return;
    this.code = await encode('a', { ...info, x: this.x, sdp: tidy(this.pc.localDescription.sdp) }); this.set('code'); this.nudge(d.sdp); }
  /* A person needs a while to send the answer back. Browsers stop knocking after about 15 seconds, and then the own router closes the door again
     and shuts the other side out. Naming the addresses once more makes the browser knock again,
     but only if they look new: hence the changing number (the "foundation"). */
  nudge(sdp) { const c = sdp.split(/\r\n/).filter(l => /^a=candidate:/.test(l)).map(l => l.slice(2)), t0 = Date.now(); let n = 1000;
    this.later(() => { if (this.state === 'open' || Date.now() - t0 > NUDGE_FOR) return; c.forEach(x => this.pc.addIceCandidate({ candidate: x.replace(/candidate:\S+/, 'candidate:' + ++n), sdpMLineIndex: 0 }).catch(() => {})); }, NUDGE_MS, true); }
  channel(ch) { this.ch = ch; ch.onopen = () => { this.quiet(); this.set('open'); }; ch.onclose = () => this.fail('lost'); ch.onmessage = e => { const m = clean(e.data); if (!m || typeof m !== 'object') return; if (m.t === 'bye') return this.fail('lost'); if (this.on.message) this.on.message(this, m); }; }
  watch() { const s = this.pc.connectionState; clearTimeout(this.shaky); if (this.state !== 'open') return; if (s === 'failed' || s === 'closed') this.fail('lost'); else if (s === 'disconnected') this.shaky = setTimeout(() => this.fail('lost'), LOST_MS); }
  fail(s) { if (this.state === 'closed' || this.state === 'lost' || this.state === 'failed') return; if (s === 'lost' && this.state !== 'open') s = 'failed'; this.end(); this.set(s); }
  end() { this.quiet(); clearTimeout(this.shaky); try { if (this.ch) this.ch.onclose = null; this.pc.close(); } catch (e) {} }
  send(m) { if (this.state !== 'open') return false; try { this.ch.send(JSON.stringify(m)); return true; } catch (e) { return false; } }
  close() { this.send({ t: 'bye' }); const pc = this.pc; this.quiet(); clearTimeout(this.shaky); if (this.ch) this.ch.onclose = null; this.state = 'closed'; setTimeout(() => { try { pc.close(); } catch (e) {} }, 150); }
}
root.Net = { VERSION, Link, encode, decode, clean, STUN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
