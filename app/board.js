/* Hexstead board drawing: an island on a survey chart. Returns SVG strings. */
(function (root) {
'use strict';
const X = root.HX, U = 100;
const LAND = ['#4E8C68', '#C9765A', '#A9CB7C', '#E8C35C', '#8F9BAB'], WASTE = '#DCCFAE';
const DARK = ['#2F6A4B', '#A4553B', '#7FA653', '#C2952B', '#66738A'];
const SEAT = ['#2B5FD9', '#C9304F', '#7A3FB8', '#28343C'], PCOL = SEAT.slice();
/* With friends everyone keeps one colour on all screens, although each screen counts from its own player. */
const tint = (seat, n) => { for (let i = 0; i < 4; i++) PCOL[i] = seat && i < n ? SEAT[(i + seat) % n] : SEAT[i]; };
const pt = (x, y) => (x * U).toFixed(1) + ',' + (y * U).toFixed(1);
const hexPts = (h, k) => [0,1,2,3,4,5].map(i => { const a = Math.PI / 180 * (60 * i - 90); return pt(h.x + Math.cos(a) * k, h.y + Math.sin(a) * k); }).join(' ');

/* small icons, 24x24, own drawings */
const ICON = {
  wood: '<g fill="#3E7D59"><path d="M12 2l6 8h-3l4 6H5l4-6H6z"/><rect x="10.5" y="16" width="3" height="6" rx="1" fill="#6B4A32"/></g>',
  brick: '<g fill="#C0603F"><rect x="2" y="13" width="9" height="6" rx="1.4"/><rect x="13" y="13" width="9" height="6" rx="1.4" fill="#A94F32"/><rect x="7.5" y="5" width="9" height="6" rx="1.4" fill="#D27A59"/></g>',
  sheep: '<g><path d="M6 17a4 4 0 0 1-1-7.6A4.4 4.4 0 0 1 12.6 7 4 4 0 0 1 18 11a3.4 3.4 0 0 1-1 6z" fill="#F4F6EE" stroke="#83A85A" stroke-width="1.4"/><ellipse cx="19" cy="10.6" rx="2.5" ry="3" fill="#4B5B44"/><path d="M8 17v4M14 17v4" stroke="#4B5B44" stroke-width="1.8" stroke-linecap="round"/></g>',
  wheat: '<g fill="#D7A32C"><path d="M11.2 9h1.6v13h-1.6z"/><ellipse cx="12" cy="4.6" rx="2" ry="3.2"/><ellipse cx="8.2" cy="8.6" rx="1.8" ry="3.2" transform="rotate(-32 8.2 8.6)"/><ellipse cx="15.8" cy="8.6" rx="1.8" ry="3.2" transform="rotate(32 15.8 8.6)"/><ellipse cx="8.2" cy="14" rx="1.8" ry="3.2" transform="rotate(-32 8.2 14)"/><ellipse cx="15.8" cy="14" rx="1.8" ry="3.2" transform="rotate(32 15.8 14)"/></g>',
  ore: '<g><path d="M3 18L8 7l5-2 6 5 2 8-4 3H6z" fill="#76849A"/><path d="M8 7l5-2 1 7-5 3z" fill="#A9B4C4"/><path d="M14 12l5-2 2 8-4 3z" fill="#5B687E"/></g>',
  any: '<path d="M4 9h13l-3-3.4M20 15H7l3 3.4" fill="none" stroke="#2A5563" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  card: '<g><rect x="5" y="2.5" width="14" height="19" rx="2.4" fill="#2A6470"/><path d="M12 7l4 2.3v4.6L12 16.2l-4-2.300V9.300z" fill="#E9B949"/></g>'
};
const icon = (k, sz, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" width="${sz || 24}" height="${sz || 24}" aria-hidden="true">${ICON[k]}</svg>`;

/* terrain pictures, drawn around (0,0) in a 170-unit-wide hex, leaving the middle for the marker */
function scene(t) {
  const d = DARK[t];
  if (t === 0) { const tree = (x, y, k) => `<path d="M${x} ${y - 26 * k}l${13 * k} ${20 * k}h${-6 * k}l${9 * k} ${16 * k}h${-32 * k}l${9 * k} ${-16 * k}h${-6 * k}z"/>`; return `<g fill="${d}">${tree(0, -46, .95)}${tree(-34, -34, .75)}${tree(34, -34, .75)}${tree(-46, 34, .7)}${tree(46, 34, .7)}${tree(-18, 62, .6)}${tree(18, 62, .6)}</g>`; }
  if (t === 1) { const b = (x, y) => `<rect x="${x}" y="${y}" width="24" height="11" rx="2.500"/>`; return `<g fill="${d}">${b(-12, -70)}${b(-26, -56)}${b(2, -56)}${b(-40, -42)}${b(-12, -42)}${b(16, -42)}</g><g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round" opacity=".7"><path d="M-54 46q18-12 36 0t36 0 36 0M-28 64q14-9 28 0t28 0"/></g>`; }
  if (t === 2) { const s = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-12 7a8 8 0 0 1 0-15A9 9 0 0 1 3-12 8 8 0 0 1 13-4 7 7 0 0 1 11 7z" fill="#F7F8F0"/><ellipse cx="16" cy="-5" rx="5" ry="6" fill="#55664A"/><path d="M-6 7v8M6 7v8" stroke="#55664A" stroke-width="3.500" stroke-linecap="round"/></g>`; return `<g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round"><path d="M-62-22q30-24 62-8M12-34q26-16 50 6M-52 60q26-18 54-4"/></g>${s(-18, -50, .95)}${s(24, 56, .85)}`; }
  if (t === 3) { let o = ''; for (const [y, n] of [[-54, 3], [-34, 5], [40, 5], [60, 3]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 23; if (y === -34 && i === 2) continue; o += `<path d="M${x} ${y + 9}v-14m0 4q-8-2-8-10 8 1 8 10zm0 0q8-2 8-10-8 1-8 10z"/>`; } return `<g fill="${d}" stroke="${d}" stroke-width="2.500" stroke-linejoin="round">${o}</g>`; }
  if (t === 4) return `<path d="M-58-24L-26-66-4-38 18-74 58-24z" fill="${d}"/><path d="M-26-66l9 12-9 6-10-5zM18-74l12 15-11 8-12-8z" fill="#EEF2F6"/><path d="M-44 58l16-20 14 13 13-16 26 23z" fill="${d}" opacity=".75"/>`;
  return `<g fill="none" stroke="#B9A878" stroke-width="5" stroke-linecap="round"><path d="M-54-32q26-18 54 0t54 0M-46 46q22-14 46 0t46 0M-22 64q12-8 24 0t22 0"/></g><path d="M-8-44v-22M-8-54l-11-8M-8-58l10-8" stroke="#8F7E54" stroke-width="4.500" stroke-linecap="round" fill="none"/>`;
}
function marker(n) { // number marker: a small hexagonal survey plate
  const hot = n === 6 || n === 8, c = hot ? '#C22F3C' : '#20353E', k = X.PIPS[n]; let dots = '';
  for (let i = 0; i < k; i++) dots += `<circle cx="${(i - (k - 1) / 2) * 7.4}" cy="15" r="2.600"/>`;
  return `<path class="plate" d="M-15-27h30l16 27-16 27h-30l-16-27z" transform="scale(.97)"/><text y="6" class="num" fill="${c}">${n}</text><g fill="${c}">${dots}</g>`;
}
function house(c) { return `<path d="M-15 14v-17l15-15 15 15v17z" fill="${c}" stroke="#fff" stroke-width="4.500" stroke-linejoin="round" paint-order="stroke"/><path d="M-15-3l15-15 15 15z" fill="#fff" opacity=".28"/><rect x="-4" y="3" width="8" height="11" rx="1.500" fill="#fff" opacity=".85"/>`; }
function city(c) { return `<path d="M-23 17v-24l11-11 11 11v-19l5-5h13l5 5v43z" fill="${c}" stroke="#fff" stroke-width="4.500" stroke-linejoin="round" paint-order="stroke"/><path d="M-23-7l11-11 11 11z" fill="#fff" opacity=".28"/><g fill="#fff" opacity=".85"><rect x="6" y="-20" width="5" height="8" rx="1"/><rect x="14" y="-20" width="5" height="8" rx="1"/><rect x="6" y="-6" width="5" height="8" rx="1"/><rect x="14" y="-6" width="5" height="8" rx="1"/><rect x="-16" y="4" width="8" height="13" rx="1.500"/></g>`; }
const bandit = `<g class="bandit"><ellipse cy="33" rx="24" ry="6" fill="#0d1b21" opacity=".25"/><path d="M0-38C15-38 18-20 17-9l8 41H-25l8-41C-18-20-15-38 0-38z" fill="#1F2A31" stroke="#fff" stroke-width="4" paint-order="stroke"/><path d="M-11-17q11-8 22 0-2 9-11 9t-11-9z" fill="#F3D9B8"/><path d="M-12-18h24v5h-24z" fill="#C22F3C"/><circle cx="-5" cy="-15.500" r="1.700" fill="#fff"/><circle cx="5" cy="-15.500" r="1.700" fill="#fff"/></g>`;

function roadLine(T, e, c, cls, extra) { const a = T.verts[T.edges[e].a], b = T.verts[T.edges[e].b], k = 0.2, x1 = a.x + (b.x - a.x) * k, y1 = a.y + (b.y - a.y) * k, x2 = b.x + (a.x - b.x) * k, y2 = b.y + (a.y - b.y) * k;
  const L = `x1="${x1 * U}" y1="${y1 * U}" x2="${x2 * U}" y2="${y2 * U}"`; return `<g class="${cls || ''}" ${extra || ''}><line ${L} stroke="#fff" stroke-width="19" stroke-linecap="round"/><line ${L} stroke="${c}" stroke-width="11.500" stroke-linecap="round"/></g>`; }
const at = (o, inner, cls, extra) => `<g transform="translate(${pt(o.x, o.y).replace(',', ' ')})" ${extra || ''}><g class="${cls || ''}">${inner}</g></g>`;

let landCache = { key: null, svg: '' };
function land(s) {
  const T = X.topo(s), key = JSON.stringify([s.shape, s.hex, s.ports]); if (landCache.key === key) return landCache.svg;
  const all = T.hexes.map(h => `<polygon points="${hexPts(h, 1)}"/>`).join('');
  let o = `<g stroke-linejoin="round" class="depth"><g fill="#CFE2E6" stroke="#CFE2E6" stroke-width="250">${all}</g><g fill="#C1D9DF" stroke="#C1D9DF" stroke-width="160">${all}</g><g fill="#B1CFD7" stroke="#B1CFD7" stroke-width="84">${all}</g><g fill="#F1E3BD" stroke="#F1E3BD" stroke-width="26">${all}</g></g>`;
  s.ports.forEach(p => { const E = T.edges[p.e], h = T.hexes[E.h[0]], dx = E.x - h.x, dy = E.y - h.y, L = Math.hypot(dx, dy), x = E.x + dx / L * 0.62, y = E.y + dy / L * 0.62;
    const pier = v => { const V = T.verts[v]; return `<line x1="${V.x * U}" y1="${V.y * U}" x2="${(V.x * .35 + x * .65) * U}" y2="${(V.y * .35 + y * .65) * U}" stroke="#8A6B4A" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 11"/>`; };
    o += pier(E.a) + pier(E.b) + `<g transform="translate(${x * U} ${y * U})"><title>${p.t < 0 ? 'Harbor: trade 3 of a kind for 1 of anything' : 'Harbor: trade 2 ' + X.RES[p.t] + ' for 1 of anything'}</title><rect x="-27" y="-29" width="54" height="58" rx="15" fill="#fff" stroke="#7FA9B4" stroke-width="2.500"/><svg x="-14" y="-26" width="28" height="28" viewBox="0 0 24 24">${ICON[p.t < 0 ? 'any' : X.RES[p.t]]}</svg><text y="21" class="port">${p.t < 0 ? '3:1' : '2:1'}</text></g>`; });
  T.hexes.forEach((h, i) => { const t = s.hex[i].t; o += `<polygon points="${hexPts(h, 0.965)}" fill="${t < 0 ? WASTE : LAND[t]}"/><g transform="translate(${h.x * U} ${h.y * U}) scale(.92)">${scene(t)}</g>`; });
  landCache = { key, svg: o }; return o;
}

const frame = (T, mx, my) => { const w = Math.max(...T.verts.map(v => v.x)) + mx, h = Math.max(...T.verts.map(v => v.y)) + my; return [-w, -h, 2 * w, 2 * h].map(x => Math.round(x * U)).join(' '); };
/* the outline of a map, for choosing one */
const mini = shape => { const T = X.topo({ shape }); return `<svg class="mini" viewBox="${frame(T, .15, .15)}" aria-hidden="true">${T.hexes.map((h, i) => `<polygon points="${hexPts(h, .93)}" fill="${LAND[i * 7 % 5]}"/>`).join('')}</svg>`; };

/* opts: spots {v:[],e:[],h:[]}, marks [{v|e|h|path|to, kind:'best'|'you'|'pin'}], rolled, fresh {v,e}, uid */
function draw(s, opts) {
  opts = opts || {}; const T = X.topo(s), col = opts.colors || PCOL, f = opts.fresh || {}; let o = land(s);
  T.hexes.forEach((h, i) => { const H = s.hex[i]; if (H.n) o += at(h, marker(H.n), 'mk' + (opts.rolled === H.n && s.robber !== i ? ' hit' : '') + (s.robber === i ? ' dim' : '')); });
  const marks = opts.marks || [];
  marks.forEach(m => { if (m.h != null) o += `<polygon points="${hexPts(T.hexes[m.h], 0.9)}" class="mh ${m.kind}"/>`; });
  for (let e = 0; e < s.eo.length; e++) if (s.eo[e] >= 0) o += roadLine(T, e, col[s.eo[e]], f.e === e ? 'pop' : '');
  marks.forEach(m => { const es = (m.path || []).concat(m.e != null ? [m.e] : []); new Set(es).forEach(e => { const a = T.verts[T.edges[e].a], b = T.verts[T.edges[e].b]; o += `<line x1="${a.x * U}" y1="${a.y * U}" x2="${b.x * U}" y2="${b.y * U}" class="me ${m.kind}"/>`; }); });
  for (let v = 0; v < s.vo.length; v++) if (s.vo[v] >= 0) o += at(T.verts[v], s.vc[v] === 2 ? city(col[s.vo[v]]) : house(col[s.vo[v]]), f.v === v ? 'pop' : '');
  if (s.robber >= 0) { const h = T.hexes[s.robber]; o += `<g class="banditAt" style="transform:translate(${h.x * U + (s.hex[s.robber].n ? 44 : 0)}px,${h.y * U - 4}px)">${bandit}</g>`; }
  marks.forEach(m => { const v = m.v != null ? m.v : m.to; if (v != null && v >= 0) o += at(T.verts[v], m.kind === 'best' ? '<circle r="33" class="ring best"/><path class="star" d="M0-13l3.800 8.200 9 1-6.700 6 1.900 8.800L0 6.600-8 11l1.900-8.800-6.700-6 9-1z" transform="translate(27 -27)"/>' : m.kind === 'pin' ? '<path class="pin" d="M0 0c-4-14-17-20-17-34a17 17 0 0 1 34 0C17-20 4-14 0 0z"/><circle cy="-34" r="6.500" fill="#fff"/>' : '<circle r="33" class="ring you"/>'); });
  const sp = opts.spots || {};
  (sp.h || []).forEach(h => { o += `<polygon points="${hexPts(T.hexes[h], 0.93)}" class="sh" data-h="${h}"/>`; });
  (sp.e || []).forEach(e => { const a = T.verts[T.edges[e].a], b = T.verts[T.edges[e].b], k = .22, L = `x1="${(a.x + (b.x - a.x) * k) * U}" y1="${(a.y + (b.y - a.y) * k) * U}" x2="${(b.x + (a.x - b.x) * k) * U}" y2="${(b.y + (a.y - b.y) * k) * U}"`; o += `<g class="se" data-e="${e}"><line ${L} class="hitl"/><line ${L} class="vis"/></g>`; });
  (sp.v || []).forEach(v => { o += `<g class="sv" data-v="${v}" transform="translate(${pt(T.verts[v].x, T.verts[v].y).replace(',', ' ')})"><circle r="27" class="hitc"/><circle r="15" class="vis"/></g>`; });
  return `<svg class="board" viewBox="${frame(T, 1.27, 1.1)}" role="img" aria-label="Island map">${o}</svg>`;
}
root.Board = { tint, draw, mini, icon, ICON, PCOL, LAND, DARK };
})(typeof globalThis !== 'undefined' ? globalThis : this);
