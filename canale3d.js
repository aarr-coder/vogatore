/* Paesaggi in 3D visti dalla barca, con momento della giornata e stagione a scelta. Tutto è disegnato dal codice: nessuna immagine o modello da scaricare.
   Uso: const c = creaCanale(elemento, { paesaggio, momento, stagione }); a ogni fotogramma c.passo(secondi, colpiAlMinuto); alla fine c.chiudi().
   La barca resta ferma all'origine e guarda verso -z: è il fiume, a pezzi lunghi L metri, che le scorre incontro. */
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const L = 48, MEZZO = 5, ATTIVI = 7;

/* Colori della luce in valori lineari: f aria fredda, c aria verso il sole, z cielo in alto */
export const MOMENTI = {
  mattino: { nome: 'Mattino', sole: [-.62, .42, -.66], f: [.62, .72, .76], c: [1, .83, .6], z: [.17, .4, .68], luce: '#ffe0b0', forza: 3.1, su: '#e4eef5', giu: '#97935f', amb: 2.3, nebbia: .0072, bassa: .42, nubi: [.93, .9, .88], bagliore: [1, .76, .46], acqua: 1, notte: 0 },
  giorno: { nome: 'Giorno', sole: [-.5, .78, -.38], f: [.6, .76, .87], c: [.8, .87, .88], z: [.07, .27, .64], luce: '#fff3da', forza: 3.5, su: '#dcebfa', giu: '#a3a070', amb: 2.3, nebbia: .0044, bassa: .08, nubi: [1, 1, 1], bagliore: [1, .95, .82], acqua: 1, notte: 0 },
  tramonto: { nome: 'Tramonto', sole: [-.42, .17, -.88], f: [.5, .4, .5], c: [1, .47, .17], z: [.1, .15, .38], luce: '#ff9c57', forza: 3.6, su: '#c3b2d6', giu: '#8d6b55', amb: 1.75, nebbia: .0058, bassa: .28, nubi: [.85, .48, .42], bagliore: [1, .5, .2], acqua: .7, notte: .55 },
  notte: { nome: 'Notte', sole: [.34, .4, -.85], f: [.035, .06, .12], c: [.11, .16, .26], z: [.006, .013, .045], luce: '#a8c4f5', forza: 1.25, su: '#7c9ad6', giu: '#2c3644', amb: .62, nebbia: .006, bassa: .3, nubi: [.06, .08, .13], bagliore: [.62, .74, 1], acqua: .12, notte: 1 }
};
export const STAGIONI = { primavera: 'Primavera', estate: 'Estate', autunno: 'Autunno', inverno: 'Inverno' };
let SOLE = new T.Vector3(), STAG = 'estate';

/* ---------- Numeri casuali ripetibili ---------- */
function caso(seme) {
  let a = seme >>> 0;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.tra = (x, y) => x + (y - x) * r(); r.uno = v => v[Math.floor(r() * v.length)]; return r;
}

/* ---------- Mucchio di triangoli: ogni pezzo di canale diventa un solo oggetto da disegnare ----------
   tipo: 0 liscio, 1 pietra o mattoni, 2 terreno, 3 foglie (si muovono al vento), 4 finestre (di sera si accendono).
   asciutto: non prende la neve. f, due valori in più per vertice: per le foglie il punto del ritaglio (255, 255 = pieno), per le ombre a terra di quanto sono spostate dal tronco */
const PUNTO = new T.Vector3();
class Mucchio {
  constructor(r) { this.r = r; this.p = []; this.n = []; this.c = []; this.t = []; this.f = []; this.asciutto = false; }
  tri(a, b, c, col, tipo = 0, na, nb, nc, f) {
    if (!na) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; na = nb = nc = [x / l, y / l, z / l];
    }
    nb ||= na; nc ||= na; this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    f ? this.f.push(...f) : this.f.push(255, 255, 255, 255, 255, 255);
    const u = Array.isArray(col), x = u ? col[0] : col, y = u ? col[1] : col, z = u ? col[2] : col; this.c.push(x.r, x.g, x.b, y.r, y.g, y.b, z.r, z.g, z.b); this.t.push(tipo, tipo, tipo);
  }
  quad(a, b, c, d, col, tipo) { this.tri(a, b, c, col, tipo); this.tri(a, c, d, col, tipo); }
  forma(geo, m, col, tipo = 0, ombra = 1, varia = .05) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, v = [];
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < P.count; i++) { const q = PUNTO.fromBufferAttribute(P, i).applyMatrix4(m); v.push([q.x, q.y, q.z]); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    for (let i = 0; i < v.length; i += 3) {
      const j = 1 + (this.r() - .5) * 2 * varia;
      this.tri(v[i], v[i + 1], v[i + 2], [0, 1, 2].map(k => col.clone().multiplyScalar(j * (ombra + (1 - ombra) * (v[i + k][1] - y0) / (y1 - y0 || 1)))), tipo);
    }
  }
  scatola(x, y, z, a, h, p, col, tipo = 0, giro = 0, ombra = .85) { this.forma(new T.BoxGeometry(a, h, p), new T.Matrix4().makeRotationY(giro).setPosition(x, y + h / 2, z), col, tipo, ombra); }
  oggetto(mat) {
    const g = new T.BufferGeometry(), n = this.t.length, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), A = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { N[i * 4 + k] = this.n[i * 3 + k] * 127; C[i * 4 + k] = Math.min(255, Math.sqrt(Math.max(0, this.c[i * 3 + k])) * 255); }
      C[i * 4 + 3] = 255; A[i * 4] = this.t[i]; A[i * 4 + 1] = this.asciutto ? 1 : 0; A[i * 4 + 2] = this.f[i * 2]; A[i * 4 + 3] = this.f[i * 2 + 1];
    }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true));
    g.setAttribute('tinta', new T.BufferAttribute(C, 4, true)); g.setAttribute('tipo', new T.BufferAttribute(A, 4));
    const o = new T.Mesh(g, mat); o.frustumCulled = false; return o;
  }
}
const tinta = h => new T.Color(h);
const LEGNO = tinta('#5d4632'), tinte = v => v.map(tinta);
const ESTATE = { VERDI: ['#749c43', '#86ab4c', '#658f3d', '#93b552', '#6f9546'], SCURI: ['#638c45', '#719749', '#588040'], ORO: ['#bdb04e', '#cc9f45', '#a8a346'], SALICE: ['#8fae55', '#7fa04b', '#9dba62'], ERBA: ['#749c43', '#86ab4c', '#658f3d', '#93b552', '#6f9546'], CAMPI: ['#bdb04e', '#cc9f45', '#a8a346'], SIEPE: ['#638c45', '#719749', '#588040'], FIORI: ['#f2d24a', '#f4efe2', '#c65f8c'] };
const TAVOLE = {
  estate: ESTATE,
  primavera: { ...ESTATE, VERDI: ['#9cc552', '#aed15e', '#8bb84a', '#bada6c', '#94bf55'], SCURI: ['#7fae4c', '#8dba54', '#729f45'], ORO: ['#f3b9cc', '#f8d3de', '#f6e6ea', '#eb9fba'], SALICE: ['#b5d06a', '#a5c55c', '#c4da7c'], ERBA: ['#86b548', '#97c354', '#77a740', '#a5cc5e', '#80ae4b'], CAMPI: ['#e3cf45', '#d9c53c', '#9cc552'], SIEPE: ['#7fae4c', '#8dba54', '#f4efe2'], FIORI: ['#f7d93f', '#ffffff', '#b77fd6', '#f3e25a'] },
  autunno: { ...ESTATE, VERDI: ['#d98a2f', '#c9702a', '#e0a53a', '#b85a28', '#cf9a3c'], SCURI: ['#a84a26', '#bf6a2c', '#98872f'], ORO: ['#e8b83c', '#f0c850', '#dba232'], SALICE: ['#cdb04a', '#bda043', '#dcc15c'], ERBA: ['#8c9445', '#9c9c4a', '#7e8a3f', '#a8a052', '#87904a'], CAMPI: ['#9a7a4c', '#a88a52', '#8c7a48'], SIEPE: ['#7a7f3a', '#8f7436', '#6c7437'], FIORI: ['#c9702a', '#d98a2f', '#b85a28'] },
  inverno: { ...ESTATE, VERDI: ['#6b6a52', '#777257', '#5f604b'], SCURI: ['#5d654a', '#6a6d51', '#535c45'], ORO: ['#7a6a4c', '#8a7855', '#6b5f46'], SALICE: ['#b59a58', '#a38a4e', '#c2a866'], ERBA: ['#8f9470', '#9a9b78', '#858a68', '#a3a180', '#8c8f6e'], CAMPI: ['#9a8a68', '#a3936e', '#8d8263'], SIEPE: ['#5d654a', '#6a6d51', '#6e5a42'], FIORI: ['#9a8a68', '#a3936e'] }
};
let VERDI, SCURI, ORO, SALICE, ERBA, CAMPI, SIEPE, FIORI, OMBRA;
function scegliStagione(st) {
  STAG = st; const t = TAVOLE[st]; [VERDI, SCURI, ORO, SALICE, ERBA, CAMPI, SIEPE, FIORI] = ['VERDI', 'SCURI', 'ORO', 'SALICE', 'ERBA', 'CAMPI', 'SIEPE', 'FIORI'].map(k => tinte(t[k]));
  OMBRA = tinta({ estate: '#4f7533', primavera: '#5c8a38', autunno: '#666c33', inverno: '#7d8472' }[st]);
}

/* ---------- Piante ---------- */
/* Il centro è un volume scuro; intorno, triangoli su cui è ritagliato un mazzetto di foglie. Quelli rivolti dalla parte opposta a noi non si vedono mai: si saltano */
const GIRI = [0, 2.094, 4.189], VERSI = [[0, 0, 255, 0, 0, 255], [255, 0, 0, 255, 0, 0], [0, 255, 0, 0, 255, 0]], FITTI = VERSI.map(v => v.map(q => q ? 254 : 1)); /* fitti: foglie più piccole, per gli alberi lontani */
function chioma(m, x, y, z, rx, ry, rz, n, lato, colori, giu = 0, lontana = false) {
  const r = m.r, fini = n >= 60 || lontana, k0 = lontana ? .58 : fini ? .68 : .86, nucleo = colori[0].clone().multiplyScalar(fini ? .36 : .5);
  m.forma(new T.IcosahedronGeometry(1, n < 60 ? 0 : 1), new T.Matrix4().makeRotationY(r() * 6).premultiply(new T.Matrix4().makeScale(rx * k0, ry * k0, rz * k0)).setPosition(x, y, z), nucleo, 3, .7);
  for (let i = 0; i < n; i++) {
    const u = r.tra(-.8, 1), a = r() * 6.283, s = Math.sqrt(1 - u * u), d = new T.Vector3(s * Math.cos(a), u, s * Math.sin(a)), q = fini ? r.tra(.74, 1.1) : r.tra(.86, 1.1); if (fini && d.z < -.5) continue;
    const c = new T.Vector3(x + d.x * rx * q, y + d.y * ry * q, z + d.z * rz * q);
    const verso = d.clone().add(new T.Vector3(r.tra(-.5, .5), r.tra(-.3, .6), r.tra(-.5, .5))).normalize();
    const e = new T.Vector3(r() - .5, r() - .5, r() - .5).cross(verso).normalize(), f = verso.clone().cross(e), g = lato * r.tra(.65, 1.25) * (fini ? 1.5 : 1);
    const v = GIRI.map(k => { const p = Math.cos(k + a) * g * .62, w = Math.sin(k + a) * g * .62; return [c.x + e.x * p + f.x * w, c.y + e.y * p + f.y * w, c.z + e.z * p + f.z * w]; });
    if (giu) v[2] = [c.x, c.y - giu * r.tra(.5, 1.2), c.z];
    /* Le foglie più interne e più basse stanno in ombra */
    const col = r.uno(colori).clone().multiplyScalar((.5 + .62 * (u * .5 + .5)) * (fini ? .45 + .55 * (q - .74) / .3 : 1) * r.tra(.85, 1.15)), N = p => { const i = (p[0] - x) / rx, j = (p[1] - y) / ry + .25, k = (p[2] - z) / rz, l = Math.sqrt(i * i + j * j + k * k) || 1; return [i / l, j / l, k / l]; };
    const [O, P, Q] = v, ax = P[0] - O[0], ay = P[1] - O[1], az = P[2] - O[2], bx = Q[0] - O[0], by = Q[1] - O[1], bz = Q[2] - O[2], fuori = (ay * bz - az * by) * d.x + (az * bx - ax * bz) * d.y + (ax * by - ay * bx) * d.z > 0, A = O, B = fuori ? P : Q, D = fuori ? Q : P;
    m.tri(A, B, D, col, 3, N(A), N(B), N(D), fini ? (lontana ? FITTI : VERSI)[i % 3] : undefined);
  }
}
/* Ombra a terra, sfumata verso il bordo. Doppia faccia: nei tratti specchiati si ribalta, per restare dalla parte opposta al sole.
   m.riva(lato, z): dove finisce il terreno. L'ombra è piatta, oltre la riva sembrerebbe un prato sull'acqua: si ferma lì */
function ombraTerra(m, x, y, z, r1, col, vicino) {
  const l = x < 0 ? -1 : 1, sulla = (px, pz) => m.riva ? l * Math.max(l * px, Math.min(l * x - .3, l * m.riva(l, pz))) : px;
  const q = Math.atan2(SOLE.x, SOLE.z) + Math.PI, lx = Math.sin(q), lz = Math.cos(q), n = 10, cx = x + lx * r1 * 1.3, cz = z + lz * r1 * 1.3, pt = i => { const a = i / n * 6.283, w0 = 1 + .14 * Math.sin(i * 2.6 + x), u = Math.cos(a) * r1 * 2.1 * w0, w = Math.sin(a) * r1 * .95 * w0; return [cx + lx * u - lz * w, y, cz + lz * u + lx * w].map((v, j, p) => j ? v : sulla(v, p[2])); };
  const F = v => v.flatMap(p => [Math.max(0, Math.min(255, Math.round((p[0] - x) * 8 + 128))), 1]), bordo = vicino ? col.clone().lerp(ERBA[1], .75) : col, C = [sulla(cx, cz), y, cz];
  for (let i = 0; i < n; i++) { const a = pt(i % n), b = pt((i + 1) % n); m.tri(C, b, a, [col, bordo, bordo], 2, [0, 1, 0], 0, 0, F([C, b, a])); m.tri(C, a, b, [col, bordo, bordo], 2, [0, 1, 0], 0, 0, F([C, a, b])); }
}
function ramo(m, p, d, lungo, r0, giri, stretto = 1) {
  const q = p.clone().addScaledVector(d, lungo), e = new T.Vector3(.3, .2, 1).cross(d).normalize(), f = d.clone().cross(e), r1 = r0 * .62, c = LEGNO.clone().multiplyScalar(m.r.tra(.85, 1.2));
  const an = (o, rr) => [0, 2.094, 4.189].map(a => o.clone().addScaledVector(e, Math.cos(a) * rr).addScaledVector(f, Math.sin(a) * rr).toArray()), A = an(p, r0), B = an(q, r1);
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; m.quad(A[i], A[j], B[j], B[i], c, 0); }
  if (giri) for (let i = 0; i < 3; i++) { const a = i * 2.094 + m.r() * 1.6, v = d.clone().multiplyScalar(1.05).addScaledVector(e, Math.cos(a) * .72 * stretto).addScaledVector(f, Math.sin(a) * .72 * stretto); v.y += .12; ramo(m, p.clone().lerp(q, m.r.tra(.72, 1)), v.normalize(), lungo * m.r.tra(.6, .8), r1, giri - 1, stretto); }
}
/* Tronco o ramo dritto da a a b */
function legno(m, a, b, r0, r1, col = LEGNO, lati = 6) {
  const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), h = d.length(); m.forma(new T.CylinderGeometry(r1, r0, h, lati, 1, true), new T.Matrix4().compose(A.addScaledVector(d, .5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)), col, 0, .65);
}
/* Cinque portamenti diversi, ognuno con misure e tinta proprie: due alberi uguali non capitano mai.
   Ogni chioma è un insieme di masse [spostamento x, altezza, spostamento z, raggio, schiacciamento, foglie] */
const PORTAMENTI = ['tondo', 'tondo', 'largo', 'largo', 'alto', 'alto', 'betulla', 'doppio'];
function albero(m, x, y, z, h, colori, vicino = true) {
  const r = m.r;
  if (STAG === 'inverno') { ombraTerra(m, x, y + .05, z, h * .2, OMBRA, vicino); ramo(m, new T.Vector3(x, y - .1, z), new T.Vector3(r.tra(-.1, .1), 1, r.tra(-.1, .1)).normalize(), h * r.tra(.26, .37), h * r.tra(.026, .038), vicino ? 5 : 3, r.tra(.7, 1.25)); return; }
  const come = r.uno(PORTAMENTI), k = h / 7 * (come === 'largo' ? 1.12 : 1), n = vicino ? 1 : .2, bet = come === 'betulla', giro = r() * 6.283, piega = [r.tra(-.09, .09) * h, r.tra(-.09, .09) * h];
  const t = [r.tra(.84, 1.14), r.tra(.9, 1.08), r.tra(.78, 1.12)], tinte_ = colori.map(c => { const q = c.clone(); q.r *= t[0] * (bet ? 1.1 : 1); q.g *= t[1] * (bet ? 1.08 : 1); q.b *= t[2]; return q; }), corteccia = bet ? tinta('#d9d4c6') : LEGNO.clone().multiplyScalar(r.tra(.8, 1.25));
  const V = [], g = (q, d, alto, raggio, piatto, f) => V.push([Math.cos(giro + q) * d * k, h * alto, Math.sin(giro + q) * d * k, raggio * k, piatto, f]);
  if (come === 'tondo') { g(0, r.tra(0, .4), r.tra(.6, .66), 1.9, .86, 300); for (let i = 0, c = 3 + (r() < .5); i < c; i++) g(i * 6.283 / c + r(), r.tra(1.1, 1.7), r.tra(.44, .68), r.tra(.95, 1.4), .84, 150); g(r() * 6, .5, r.tra(.8, .88), r.tra(1, 1.35), .9, 150); }
  else if (come === 'largo') { g(0, .3, .6, 1.7, .75, 220); for (let i = 0; i < 6; i++) g(i * 1.047 + r.tra(-.3, .3), r.tra(1.5, 2.5), r.tra(.43, .66), r.tra(.9, 1.4), .68, 125); g(1, .7, .79, 1.25, .72, 110); }
  else if (come === 'alto') for (let i = 0, c = 5; i < c; i++) g(i * 2.4 + r(), r.tra(.2, .75), .34 + i * .145 + r.tra(-.03, .03), [1.15, 1.4, 1.3, 1.05, .7][i] * r.tra(.9, 1.15), 1.08, [190, 230, 210, 170, 110][i]);
  else if (bet) for (let i = 0; i < 8; i++) g(i * 2.4, r.tra(.4, 1.15) * (1.15 - i * .09), .36 + i * .085, r.tra(.6, .9) * (1.15 - i * .05), .95, 95);
  else { for (const [q, a, b] of [[0, 1.2, .62], [3.1, 1.3, .52]]) { g(q, a, b, 1.35, .95, 220); g(q + .8, a + .5, b - .12, 1, .85, 120); g(q - .5, a * .8, b + .19, .95, .95, 120); } }
  const cima = [x + piega[0] * .6, y + h * (bet ? .85 : .55), z + piega[1] * .6], r0 = (bet ? .1 : come === 'largo' ? .29 : .23) * k, forca = [x + piega[0] * .3, y + h * .26, z + piega[1] * .3];
  if (come !== 'doppio') { legno(m, [x, y - .15, z], forca, r0 * 1.25, r0 * .85, corteccia); legno(m, forca, cima, r0 * .85, r0 * .35, corteccia); if (bet && vicino) for (let i = 0; i < 6; i++) m.scatola(x + r.tra(-.03, .03), y + h * r.tra(.03, .3), z + r0 * .95, r0 * 1.1, .05, .06, tinta('#3a3630')); }
  /* I rami vanno verso le masse di foglie e si vedono da sotto */
  if (vicino && !bet) V.slice(0, 6).forEach((v, i) => { if (i || come === 'doppio') legno(m, come === 'doppio' ? [x, y - .1, z] : forca, [x + v[0] * .85, y + v[1], z + v[2] * .85], r0 * (come === 'doppio' ? .8 : .5), r0 * .15, corteccia, 4); });
  if (Math.abs(x) > 7) ombraTerra(m, x, y + .05, z, (come === 'largo' ? 2.4 : come === 'alto' || bet ? 1.4 : 1.9) * k, OMBRA, vicino);
  const alza = piega.map(p => p * 1.1); for (const [a, b, c, rr, sch, f] of V) { const q = b / h; chioma(m, x + a + alza[0] * q, y + b, z + c + alza[1] * q, rr, rr * sch, rr * r.tra(.9, 1.1), vicino ? f : Math.max(16, f * n), (vicino ? .5 : 1.05) * k * (bet ? .85 : 1), tinte_, bet ? .55 * k : 0, !vicino); }
}
/* Posizioni lungo la riva a gruppi, con radure in mezzo, invece che a passo regolare: [z, scarto di distanza, scala] */
function gruppi(r, n) {
  const v = []; while (v.length < n) { const c = -r.tra(3, L - 3), q = Math.min(n - v.length, 1 + Math.floor(r() * 3.6)); for (let i = 0; i < q; i++) v.push([Math.max(-L + 1.5, Math.min(-1.5, c + (i ? r.tra(-5, 5) : 0))), i ? r.tra(-1, 5) : 0, i ? r.tra(.55, 1) : r.tra(.95, 1.25)]); } return v;
}
function pioppo(m, x, y, z, h, colori) {
  if (STAG === 'inverno') { ramo(m, new T.Vector3(x, y - .1, z), new T.Vector3(0, 1, 0), h * .36, h * .018, 4, .38); return; }
  m.scatola(x, y, z, .28, h * .3, .28, LEGNO); ombraTerra(m, x, y + .05, z, h * .11, OMBRA);
  for (let i = 0; i < 4; i++) chioma(m, x, y + h * (.28 + i * .18), z, h * (.105 - i * .017), h * .16, h * (.105 - i * .017), 130, h * .056, colori);
}
function salice(m, x, y, z, h) {
  const r = m.r, spoglio = STAG === 'inverno'; if (spoglio) ramo(m, new T.Vector3(x, y + h * .4, z), new T.Vector3(0, 1, 0), h * .16, .22, 3, 1.5);
  m.forma(new T.CylinderGeometry(.2, .42, h * .6, 7, 1, true), new T.Matrix4().makeRotationZ(.12 * Math.sign(x)).setPosition(x, y + h * .28, z), LEGNO, 0, .6);
  if (!spoglio) chioma(m, x, y + h * .72, z, h * .4, h * .24, h * .4, 360, .5, SALICE);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283, d = h * r.tra(.3, .47), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, alto = y + h * r.tra(.6, .84), basso = Math.max(.25, alto - h * r.tra(.35, .62)), w = r.tra(.12, .26);
    const c = r.uno(SALICE).clone().multiplyScalar(r.tra(.7, 1.1)), c2 = c.clone().multiplyScalar(.7), t = [-Math.sin(a) * w, Math.cos(a) * w], nn = [Math.cos(a), .4, Math.sin(a)];
    const A = [px + t[0], alto, pz + t[1]], B = [px - t[0], alto, pz - t[1]], D = [px * 1 + Math.cos(a) * .15, basso, pz + Math.sin(a) * .15];
    m.tri(A, B, D, [c, c, c2], 3, nn, nn, nn); m.tri(B, A, D, [c, c, c2], 3, nn, nn, nn);
  }
}
function siepe(m, x, y, z0, z1, h) {
  for (let z = z0; z > z1; z -= 1.7) chioma(m, x + m.r.tra(-.12, .12), y + h * .45, z, .75, h * m.r.tra(.5, .62), 1.15, 90, .52, SIEPE);
}
/* Un ciuffo di fili sottili. Guardano verso di noi: la barca va sempre nella stessa direzione e il retro non si vede mai */
function filo(m, x, yy, z, h, colori) {
  const r = m.r, base = r.uno(colori).clone().multiplyScalar(r.tra(.75, 1.2)), n = 4;
  for (let i = 0; i < n; i++) {
    const a = r.tra(-.7, .7), w = h * r.tra(.035, .06), k = h * r.tra(.55, 1.35), px = x + r.tra(-.22, .22), pz = z + r.tra(-.15, .15), c = base.clone().multiplyScalar(r.tra(.85, 1.2)), b = c.clone().multiplyScalar(.5), nn = [0, 1, 0], cs = Math.cos(a) * w, sn = Math.sin(a) * w;
    m.tri([px - cs, yy - .03, pz + sn], [px + cs, yy - .03, pz - sn], [px + r.tra(-.4, .4) * h, yy + k, pz + r.tra(-.1, .3) * h], [b, b, c], 3, nn, nn, nn);
  }
}
/* Fiore: stelo e corolla */
function fiore(m, x, yy, z, h, colori) {
  const r = m.r, k = h * r.tra(.7, 1.3), w = .05 * r.tra(.8, 1.5), c = r.uno(colori), n = [0, 1, 0], v = tinta('#6f8f45'), px = x + r.tra(-.1, .1);
  m.tri([x - .012, yy, z], [x + .012, yy, z], [px, yy + k, z], v, 3, n, n, n); for (const g of [0, 1.05]) { const P = a => [px + Math.cos(a + g) * w, yy + k + Math.sin(a + g) * w, z + .01 + g * .01]; m.tri(P(0), P(2.09), P(4.19), c, 3, n, n, n); }
}
function canne(m, z, x) {
  const r = m.r;
  for (let i = 0; i < 26; i++) {
    const px = x + r.tra(-.5, .5), pz = z + r.tra(-1.4, 1.4), h = r.tra(.9, 1.9), a = r() * 3.14, w = .035, dx = Math.cos(a) * w, dz = Math.sin(a) * w, c = r.uno([...ERBA, tinta('#bdb04e')]), b = c.clone().multiplyScalar(.5), nn = [-.4, .8, .3], D = [px + r.tra(-.3, .3), h, pz + r.tra(-.3, .3)];
    m.tri([px - dx, -.05, pz - dz], [px + dx, -.05, pz + dz], D, [b, b, c], 3, nn, nn, nn); m.tri([px + dx, -.05, pz + dz], [px - dx, -.05, pz - dz], D, [b, b, c], 3, nn, nn, nn);
    if (i % 5 === 0) m.scatola(D[0], h - .1, D[2], .07, .28, .07, tinta('#5a3d26'));
  }
}

/* ---------- Costruzioni, barche, animali ---------- */
function ponte(m, z) {
  const r = m.r, mattone = tinta('#a8765a'), pietra = tinta('#c9bda2'), a = 7.3, y0 = .5, h = 3.6, prof = 4.6, s = new T.Shape();
  const cima = x => .9 + 4.5 * Math.exp(-(x * x) / 190);
  s.moveTo(-24, -.4); s.lineTo(-a, -.4); s.lineTo(-a, y0);
  for (let i = 1; i <= 20; i++) { const q = Math.PI * (1 - i / 20); s.lineTo(Math.cos(q) * a, y0 + Math.sin(q) * h); }
  s.lineTo(a, -.4); s.lineTo(24, -.4); for (let i = 0; i <= 24; i++) { const x = 24 - i * 2; s.lineTo(x, cima(x)); }
  const est = (forma, d, zz, col, tipo) => m.forma(new T.ExtrudeGeometry(forma, { depth: d, bevelEnabled: false, curveSegments: 20 }), new T.Matrix4().setPosition(0, 0, zz), col, tipo, .8, .03);
  est(s, prof, z - prof / 2, mattone, 1);
  /* Arco in pietra e parapetti, un po' sporgenti */
  const anello = new T.Shape(); for (let i = 0; i <= 20; i++) { const q = Math.PI * (1 - i / 20); anello[i ? 'lineTo' : 'moveTo'](Math.cos(q) * (a + .45), y0 + Math.sin(q) * (h + .45)); }
  for (let i = 20; i >= 0; i--) { const q = Math.PI * (1 - i / 20); anello.lineTo(Math.cos(q) * (a - .06), y0 + Math.sin(q) * (h - .06)); }
  est(anello, prof + .3, z - prof / 2 - .15, pietra, 1);
  const bordo = new T.Shape(); for (let i = 0; i <= 24; i++) { const x = 24 - i * 2; bordo[i ? 'lineTo' : 'moveTo'](x, cima(x) + .22); } for (let i = 24; i >= 0; i--) { const x = 24 - i * 2; bordo.lineTo(x, cima(x) - .03); }
  est(bordo, .5, z - prof / 2 - .1, pietra, 1); est(bordo, .5, z + prof / 2 - .4, pietra, 1);
  /* Edera */
  for (const q of [-1, 1]) for (let i = 0; i < 5; i++) chioma(m, q * r.tra(8.6, 12), r.tra(.8, 3), z + prof / 2 + .05, r.tra(.6, 1.2), r.tra(.5, 1.1), .16, 40, .34, SIEPE);
}
function chiatta(m, x, z, colore, lunga = 13) {
  const r = m.r, w = 1.02, scafo = tinta('#23282b'), c = tinta(colore), crema = tinta('#efe3c4'), rosso = tinta('#b5402f'), f = z + lunga / 2, p = z - lunga / 2;
  const pianta = new T.Shape(); pianta.moveTo(-w, -f); pianta.lineTo(w, -f); pianta.lineTo(w, -(p + 2.2)); pianta.quadraticCurveTo(w * .8, -(p + .6), 0, -p); pianta.quadraticCurveTo(-w * .8, -(p + .6), -w, -(p + 2.2)); pianta.closePath();
  const su = new T.Matrix4().makeRotationX(-Math.PI / 2), est = (h, y, col, k = 1) => m.forma(new T.ExtrudeGeometry(pianta, { depth: h, bevelEnabled: false }), new T.Matrix4().makeTranslation(x, y, 0).multiply(new T.Matrix4().makeTranslation(0, 0, z * (1 - k))).multiply(new T.Matrix4().makeScale(k, 1, k)).multiply(su), col, 0, .7);
  est(.62, -.08, scafo); est(.09, .54, rosso);
  const lc = lunga - 5, zc = z + .5;
  m.scatola(x, .6, zc, 1.72, .98, lc, c, 0, 0, .8); m.scatola(x, 1.58, zc, 1.82, .07, lc + .16, tinta('#d6cfb8'));
  for (const l of [-1, 1]) {
    m.scatola(x + l * .865, .72, zc, .02, .07, lc - .3, crema); m.scatola(x + l * .865, 1.42, zc, .02, .05, lc - .3, crema);
    for (let i = 0; i < 5; i++) { const zz = zc - lc / 2 + .9 + i * (lc - 1.8) / 4; m.scatola(x + l * .865, .93, zz, .025, .4, .72, crema); m.scatola(x + l * .872, .97, zz, .03, .32, .62, tinta('#28414c'), 4); }
  }
  m.scatola(x, .85, zc + lc / 2 + .01, .62, .7, .03, rosso); m.scatola(x + .1, 1.62, zc + lc * .3, .17, .55, .17, scafo); m.scatola(x + .1, 2.02, zc + lc * .3, .2, .06, .2, tinta('#d9a93a'));
  for (let i = 0; i < 4; i++) { const zz = zc - lc * .35 + i * lc * .17; m.scatola(x - .35, 1.65, zz, .24, .2, .5, i % 2 ? rosso : tinta('#2f6a52')); chioma(m, x - .35, 1.95, zz, .2, .17, .3, 22, .16, [tinta('#5f8a3a'), tinta('#d9577a'), tinta('#f0c33c')]); }
  m.scatola(x, 1.66, zc - lc * .1, .1, .05, lc * .6, LEGNO);
}
function casa(m, x, y, z, giro, muro, tetto) {
  const M = new T.Matrix4().makeRotationY(giro).setPosition(x, y, z), metti = (g, px, py, pz, c, t = 0) => m.forma(g, M.clone().multiply(new T.Matrix4().makeTranslation(px, py, pz)), tinta(c), t, .85), S = (a, b, c) => new T.BoxGeometry(a, b, c);
  metti(S(7, 3.4, 4.6), 0, 1.7, 0, muro, 1);
  const t = new T.Shape(); t.moveTo(-2.75, 0); t.lineTo(2.75, 0); t.lineTo(0, 2.3); t.closePath();
  m.forma(new T.ExtrudeGeometry(t, { depth: 7.6, bevelEnabled: false }), M.clone().multiply(new T.Matrix4().makeTranslation(-3.8, 3.35, 0)).multiply(new T.Matrix4().makeRotationY(Math.PI / 2)), tinta(tetto), 1, .8);
  metti(S(.8, 2, .8), 2.6, 5.4, 0, '#9a6a50', 1); metti(S(.3, .4, .3), 2.6, 6.6, 0, '#b0603f');
  for (const l of [-1, 1]) { for (const px of [-2.2, 0, 2.2]) { metti(S(1, 1, .06), px, 2.5, l * 2.31, '#f1ead8'); metti(S(.8, .8, .08), px, 2.5, l * 2.33, '#3a5563', 4); if (px) { metti(S(1, 1, .06), px, .95, l * 2.31, '#f1ead8'); metti(S(.8, .8, .08), px, .95, l * 2.33, '#3a5563', 4); } } metti(S(1, 2, .08), 0, 1, l * 2.32, '#2f5d73'); }
  chioma(m, x + r2(m) * 3, y + .4, z + 3, 1.1, .6, .7, 60, .35, [tinta('#5f8a3a'), tinta('#e07a9a'), tinta('#f3e6c0')]);
}
const r2 = m => m.r() * 2 - 1;
function chiesa(m, x, y, z) {
  const p = tinta('#c3b699');
  m.scatola(x, y, z, 5, 13, 5, p, 1); m.scatola(x, y + 13, z, 5.5, .6, 5.5, p, 1); m.scatola(x + 9, y, z, 14, 6, 7, p, 1);
  m.forma(new T.ConeGeometry(3.2, 11, 4), new T.Matrix4().makeRotationY(Math.PI / 4).setPosition(x, y + 19, z), tinta('#7b8288'), 0, .8);
  m.forma(new T.ConeGeometry(5.4, 4, 4), new T.Matrix4().makeRotationY(Math.PI / 4).multiply(new T.Matrix4().makeScale(1, 1, 1)).setPosition(x + 9, y + 8, z), tinta('#7a5648'), 0, .8);
}
function pecora(m, x, y, z) {
  const g = m.r() * 6.28, c = tinta('#ece5d6'), s = tinta('#3b352f');
  chioma(m, x, y + .72, z, .5, .38, .5, 40, .22, [c]); m.forma(new T.IcosahedronGeometry(.2, 0), new T.Matrix4().setPosition(x + Math.cos(g) * .6, y + .8, z + Math.sin(g) * .6), s);
  for (const [a, b] of [[-.25, -.2], [.25, -.2], [-.25, .2], [.25, .2]]) m.scatola(x + a, y, z + b, .08, .4, .08, s);
}
function anatra(m, x, z, capo) {
  const s = (a, b, c, px, py, pz, col) => m.forma(new T.IcosahedronGeometry(1, 1), new T.Matrix4().makeScale(a, b, c).setPosition(x + px, py, z + pz), tinta(col), 0, .75);
  s(.15, .11, .26, 0, .07, 0, '#8d7a62'); s(.1, .07, .16, 0, .13, .1, '#c9bda5'); s(.075, .085, .085, 0, .27, -.22, capo); m.scatola(x, .23, z - .33, .05, .03, .1, tinta('#d99a2b')); m.scatola(x, .14, z - .2, .07, .1, .07, tinta('#f0ead8'));
}

/* Foglie cadute, sui prati, sul sentiero e a galla */
function cadute(m, X, alt) {
  const r = m.r; for (let i = 0; i < 420; i++) {
    const acqua = i % 6 === 0, x = acqua ? r.tra(-4.9, 4.9) : r() < .5 ? r.tra(-8.8, -5.4) : r.tra(6.2, 13), z = -r() * L, y = acqua ? .02 : x < 0 ? .46 : .56, a = r() * 6.28, w = r.tra(.05, .12), l = Math.sign(x), d = r.tra(1.4, 9), px = X && !acqua ? X(l, d, z) : x, py = X && !acqua ? alt(l, d, z) + .05 : y, P = k => [px + Math.cos(a + k) * w, py, z - Math.sin(a + k) * w], n = [0, 1, 0];
    m.tri(P(0), P(2), P(4.2), r.uno(VERDI), 0, n, n, n);
  }
}

/* ---------- Fiume nella campagna inglese ---------- */
function ponteArchi(m, z, col, bordoCol) {
  const y0 = .2, prof = 4.4, archi = [[-11.4, 4.2, 2.6], [0, 5.3, 3.5], [11.4, 4.2, 2.6]], cima = x => 1.7 + 3.7 * Math.exp(-(x * x) / 430), s = new T.Shape(), giro = (cx, a, h, su, f) => { for (let i = 0; i <= 16; i++) { const q = Math.PI * (su ? i / 16 : 1 - i / 16); f(cx + Math.cos(q) * a, y0 + Math.sin(q) * h, i); } };
  const est = (forma, d, zz, c) => m.forma(new T.ExtrudeGeometry(forma, { depth: d, bevelEnabled: false }), new T.Matrix4().setPosition(0, 0, zz), c, 1, .8, .03);
  s.moveTo(-34, -.5); for (const [cx, a, h] of archi) { s.lineTo(cx - a, -.5); giro(cx, a, h, false, (x, y) => s.lineTo(x, y)); s.lineTo(cx + a, -.5); } s.lineTo(34, -.5);
  for (let i = 0; i <= 34; i++) s.lineTo(34 - i * 2, cima(34 - i * 2)); est(s, prof, z - prof / 2, col);
  for (const [cx, a, h] of archi) { const g = new T.Shape(); giro(cx, a + .4, h + .4, false, (x, y, i) => g[i ? 'lineTo' : 'moveTo'](x, y)); giro(cx, a, h, true, (x, y) => g.lineTo(x, y)); est(g, prof + .24, z - prof / 2 - .12, bordoCol); }
  const b = new T.Shape(); for (let i = 0; i <= 34; i++) b[i ? 'lineTo' : 'moveTo'](34 - i * 2, cima(34 - i * 2) + .2); for (let i = 34; i >= 0; i--) b.lineTo(34 - i * 2, cima(34 - i * 2) - .04);
  est(b, .5, z - prof / 2 - .1, bordoCol); est(b, .5, z + prof / 2 - .4, bordoCol);
  /* Rostri dei piloni, verso di noi */
  for (const x of [-6.25, 6.25]) m.forma(new T.CylinderGeometry(.95, 1.15, 2.3, 3), new T.Matrix4().makeRotationY(Math.PI).setPosition(x, .7, z + prof / 2 + .3), bordoCol, 1, .7);
}
function passerella(m, z) {
  const c = tinta('#8a6c4a'), y = x => 2.7 + .9 * (1 - (x / 13) * (x / 13));
  for (let i = -13; i < 13; i++) { const x = i + .5; m.scatola(x, y(x), z, 1.02, .1, 1.7, c); for (const l of [-.8, .8]) { m.scatola(x, y(x) + 1, z + l, 1.05, .09, .08, c); if (i % 2 === 0) m.scatola(x, y(x), z + l, .09, 1.05, .09, c); m.scatola(x, y(x) - .22, z + l, 1.05, .24, .14, LEGNO); } }
  for (const x of [-7.4, 7.4]) for (const l of [-.7, .7]) m.scatola(x, -.5, z + l, .22, 3.6, .22, LEGNO);
  for (const q of [-1, 1]) for (let i = 0; i < 8; i++) { const x = q * (13.4 + i * .8), h = 2.55 - i * .27; m.scatola(x, h, z, .82, .1, 1.7, c); for (const l of [-.8, .8]) { m.scatola(x, h - .22, z + l, .82, .24, .14, LEGNO); m.scatola(x, h + .95, z + l, .84, .09, .08, c); m.scatola(x, h, z + l, .09, 1, .09, c); if (i % 3 === 0) m.scatola(x, 0, z + l, .2, h, .2, LEGNO); } }
}
function mucca(m, x, y, z, mantelli) {
  const r = m.r, g = r() * 6.28, base = tinta(r.uno(mantelli || ['#f1ebdf', '#7a4a2c', '#2e2a28', '#8c5a36'])), M = new T.Matrix4().makeRotationY(g).setPosition(x, y, z), E = (a, b, c, px, py, pz, col) => m.forma(new T.IcosahedronGeometry(1, 1), M.clone().multiply(new T.Matrix4().makeScale(a, b, c).setPosition(px, py, pz)), col, 0, .7);
  E(.42, .42, .95, 0, 1.05, 0, base); E(.36, .34, .4, 0, 1.12, .62, base); E(.2, .2, .34, 0, r() < .6 ? .45 : 1.35, 1.2, base); if (!mantelli) E(.44, .3, .34, .02, 1.12, -.25, tinta('#f1ebdf'));
  for (const a of [-.25, .25]) for (const b of [-.6, .6]) m.forma(new T.BoxGeometry(.13, .75, .13), M.clone().multiply(new T.Matrix4().makeTranslation(a, .37, b)), base, 0, .7);
}
function cigno(m, x, z, k = 1) {
  const b = tinta(k < 1 ? '#a89f92' : '#f7f4ec'), E = (a, c, d, px, py, pz, col = b) => m.forma(new T.IcosahedronGeometry(1, 1), new T.Matrix4().makeScale(a * k, c * k, d * k).setPosition(x + px * k, py * k, z + pz * k), col, 0, .8);
  E(.25, .2, .48, 0, .13, 0); E(.2, .16, .3, 0, .27, .16); for (let i = 0; i < 6; i++) { const t = i / 5; E(.065, .11, .065, 0, .28 + t * .5, -.38 - Math.sin(t * 3) * .1); } E(.075, .07, .13, 0, .83, -.42); E(.03, .025, .08, 0, .81, -.57, tinta('#e08a2c'));
}
function ninfee(m, x, z) {
  const r = m.r; if (STAG === 'inverno') return;
  for (let i = 0; i < 16; i++) { const a = x + r.tra(-1, 1), b = z + r.tra(-2.4, 2.4), q = r.tra(.14, .3), c = r.uno(ERBA).clone().multiplyScalar(r.tra(.6, .9)), g = r() * 6, P = k => [a + Math.cos(g + k * .95) * q, .02, b - Math.sin(g + k * .95) * q], n = [0, 1, 0];
    for (let k = 0; k < 6; k++) m.tri([a, .025, b], P(k), P(k + 1), c, 0, n, n, n); if (i % 4 === 0 && STAG !== 'autunno') chioma(m, a, .08, b, .09, .07, .09, 10, .1, [tinta('#fbf3f0'), tinta('#f2b8cc')]); }
}
function airone(m, x, y, z) {
  const c = tinta('#9aa7b0'), E = (a, b, d, px, py, pz, q = c) => m.forma(new T.IcosahedronGeometry(1, 1), new T.Matrix4().makeScale(a, b, d).setPosition(x + px, y + py, z + pz), q, 0, .8);
  for (const l of [-.06, .06]) m.scatola(x + l, y - .3, z, .03, .95, .03, tinta('#6b5f3e'));
  E(.15, .17, .34, 0, .82, 0); for (let i = 0; i < 5; i++) E(.045, .1, .045, 0, 1 + i * .11, -.26 - Math.sin(i * .9) * .06, tinta('#d9dde0')); E(.055, .055, .11, 0, 1.52, -.3, tinta('#e6e9ea')); E(.018, .018, .15, 0, 1.51, -.5, tinta('#d99a2b'));
}
function tronco(m, x, y, z, l) {
  const g = new T.CylinderGeometry(.16, .3, 6.5, 7), M = new T.Matrix4().makeRotationY(m.r.tra(-.5, .5)).multiply(new T.Matrix4().makeRotationZ(l * 1.38)).setPosition(x - l * 1.6, y + .25, z); m.forma(g, M, LEGNO, 0, .7);
  for (let i = 0; i < 3; i++) ramo(m, new T.Vector3(x - l * (2.4 + i * .8), y + .2, z), new T.Vector3(-l * .4, .8, m.r.tra(-.6, .6)).normalize(), .8, .06, 2);
}
function lampione(m, x, y, z) { const f = tinta('#23282b'); m.scatola(x, y, z, .1, 2.7, .1, f); m.scatola(x, y + 2.7, z, .3, .06, .3, f); m.scatola(x, y + 2.76, z, .24, .34, .24, tinta('#d8d2b8'), 4); m.scatola(x, y + 3.1, z, .34, .1, .34, f); }
const DISTF = [0, .5, 1.1, 2, 3.6, 5.6, 9, 15, 24, 38, 58, 84, 118, 165];
function pezzoCampagna(i, mat) {
  const r = caso(5000 + i * 91), m = new Mucchio(r), pietra = tinta('#cdb687'), chiara = tinta('#dccba4'), ponte = i === 0 || i === 6, selva = [2, 7, 12, 13, 14, 15].includes(i), borgo = [4, 5, 8, 11, 16, 17].includes(i), zp = -L / 2;
  const onda = z => .5 - .5 * Math.cos(-z / L * 6.283), am = ponte ? [0, 0] : [r.tra(-.2, 4.2), r.tra(-.2, 4.2)], f = [r.tra(0, 6), r.tra(0, 6)], colle = [r.tra(-3, 9), r.tra(-3, 9)], idx = l => l < 0 ? 0 : 1;
  const largo = (l, z) => 7 + onda(z) * (am[idx(l)] + (ponte ? 0 : 1.15 * Math.sin(z * .33 + f[idx(l)]) + .45 * Math.sin(z * .81 + f[1 - idx(l)]))), X = (l, d, z) => l * (largo(l, z) + d); m.riva = (l, z) => X(l, 3, z);
  const PR = [[0, -.4], [.5, -.08], [1.1, .16], [2, .42], [3.6, .6], [5.6, .7]];
  const alt = (l, d, z) => {
    if (d < 5.6) { for (let k = 1; k < PR.length; k++) if (d <= PR[k][0]) { const [a, b] = PR[k - 1], [c, e] = PR[k]; return b + (e - b) * (d - a) / (c - a); } }
    const t = Math.min(1, (d - 5.6) / 40), q = (d - 5.6) / 160; return .7 + 30 * Math.pow(q, 1.45) + onda(z) * t * (colle[idx(l)] * Math.min(1, q * 1.6) + 1.3 * Math.sin(d * .06 + f[idx(l)]));
  };
  const N = 20, campi = Array.from({ length: 24 }, () => r.uno([...ERBA, ...ERBA, ...CAMPI]));
  for (const l of [-1, 1]) for (let k = 0; k < DISTF.length - 1; k++) for (let j = 0; j < N; j++) {
    const z0 = -j * L / N, z1 = z0 - L / N, d0 = DISTF[k], d1 = DISTF[k + 1], V = (d, z, e) => { const mosso = d > .4 && d < 4 && !e ? Math.sin(z * 2.3 + d * 5 + i) * .22 : 0; return [X(l, d + mosso, z), alt(l, d, z), z]; };
    const a = V(d0, z0, !j), b = V(d1, z0, !j), c = V(d1, z1, j === N - 1), e = V(d0, z1, j === N - 1), col = k < 2 ? tinta('#75694a') : k === 2 ? tinta('#8a8053').lerp(ERBA[2], .7) : k < 7 ? ERBA[1] : campi[(k - 7) * 2 + (j >= N / 2 ? 1 : 0) + (l > 0 ? 12 : 0)];
    l < 0 ? m.quad(a, e, c, b, col, 2) : m.quad(a, b, c, e, col, 2);
  }
  const su = (l, d, z) => [X(l, d, z), alt(l, d, z), z], libero = z => !ponte || Math.abs(z - zp) > 5.5, dado = () => r() < .5 ? -1 : 1;
  /* Siepi basse tra i campi, sulle colline */
  const ciuffo = (l, d, z) => { if (r() < .16) return; d += r.tra(-.7, .7); z = Math.max(-L, z + r.tra(-1, 1)); const [x, y] = su(l, d, z), h = r() < .12 ? r.tra(2, 3.2) : r.tra(.7, 1.6), c = SIEPE.slice(0, 2).map(q => q.clone().multiplyScalar(r.tra(.7, 1.1))); chioma(m, x, y + h * .4, z, r.tra(1.3, 2.5), h, r.tra(1.2, 1.9), 20, .95, c, 0, true); };
  if (!selva) for (const l of [-1, 1]) { for (const d of [24, 38, 58, 84]) for (let z = -1.5; z > -L; z -= 3.4) ciuffo(l, d, z); for (let d = 26; d < 116; d += 3.6) ciuffo(l, d, -L / 2); }
  /* Erba alta, fiori, canne, ninfee */
  const inv = STAG === 'inverno', pri = STAG === 'primavera';
  for (let k = 0; k < (inv ? 260 : selva ? 1700 : borgo ? 700 : 1000); k++) { const l = dado(), z = -r() * L, d = r.tra(1.3, 7.5); filo(m, ...su(l, d, z), (d < 3 ? .55 : .38) * (selva ? 1.75 : borgo ? .75 : 1), ERBA); }
  for (let k = 0; k < (inv ? 0 : pri ? 330 : 130); k++) fiore(m, ...su(dado(), r.tra(1.8, 11), -r() * L), .42, FIORI);
  for (let k = 0; k < (i === 10 || i === 12 ? 18 : selva ? 11 : borgo ? 3 : 7); k++) { const z = -r.tra(2, L - 2), l = dado(); if (libero(z)) canne(m, z, X(l, .55, z)); }
  if (i === 1 || i === 10 || selva) for (let k = 0; k < 3; k++) { const z = -r.tra(5, L - 5), l = dado(); ninfee(m, X(l, -1.5, z), z); }
  if (STAG === 'autunno') cadute(m, X, alt);
  /* Cespugli che scendono fino all'acqua */
  for (let k = 0; k < (selva ? 20 : borgo ? 3 : 9); k++) { const l = dado(), z = -r.tra(1.5, L - 1.5), p = su(l, selva && k > 9 ? r.tra(2, 9) : r.tra(.7, 1.8), z), h = r.tra(.5, selva ? 1.5 : 1.15); if (libero(z)) chioma(m, p[0], p[1] + h * .55, z, h * 1.25, h, h * 1.5, inv ? 80 : 120, .3 + h * .22, r.uno([SIEPE, SIEPE, VERDI])); }
  /* Alberi lungo la riva e oltre */
  const vuoto = { 4: -1, 5: -1, 8: 1, 11: 1, 17: -1 }[i], fitto = i === 7 || i === 13 ? 6 : selva ? 5 : i === 16 ? 0 : borgo ? 2 : 3;
  if ([2, 3, 8, 10, 12, 15].includes(i)) { const l = i === 8 ? -1 : i === 2 ? 1 : dado(), z = -L * .36, p = su(l, 2.6, z); salice(m, p[0], p[1], z, r.tra(7.5, 9)); }
  for (const l of [-1, 1]) for (const [z, dd, q] of gruppi(r, fitto + (selva ? 2 : 0))) { const d = Math.max(2.6, (selva ? r.tra(2.6, 6.5) : r.tra(3.4, 10)) + dd); if (libero(z) && vuoto !== l) albero(m, ...su(l, d, z), r.tra(6, 10) * q, r.uno([VERDI, VERDI, SCURI, SCURI, ORO])); }
  for (let k = 0; k < (selva ? 30 : 12); k++) { const l = dado(), d = r.tra(selva ? 13 : 20, selva ? 75 : 120), z = -r() * L, p = su(l, d, z); albero(m, p[0], p[1] - .4, z, r.tra(7, 11), r.uno([VERDI, SCURI, SCURI]), false); }
  /* Quello che rende diverso ogni tratto */
  if (i === 0) ponteArchi(m, zp, pietra, chiara);
  if (i === 6) passerella(m, zp);
  if (i === 1 || i === 10) for (let k = 0; k < 7; k++) { const l = i === 1 ? -1 : 1; mucca(m, ...su(l, r.tra(5, 22), -r.tra(4, L - 4))); }
  if (i === 1) mucca(m, ...su(-1, 1.6, -L * .55));
  if (i === 9 || i === 3) { for (let k = 0; k < 9; k++) pecora(m, ...su(1, r.tra(9, 34), -r.tra(4, L - 4)));
    for (const l of [-1, 1]) for (let j = 0; j < 12; j++) { const z0 = -j * L / 12, z1 = z0 - L / 12, a = su(l, 7.6, z0), b = su(l, 7.6, z1), t = .28, Q = (p, dx, h) => [p[0] + dx, p[1] + h, p[2]], c = tinta('#a59c86'); for (const q of [-t, t]) q > 0 ? m.quad(Q(a, q, -.1), Q(b, q, -.1), Q(b, q, .95), Q(a, q, .95), c, 1) : m.quad(Q(b, q, -.1), Q(a, q, -.1), Q(a, q, .95), Q(b, q, .95), c, 1); m.quad(Q(a, -t, .95), Q(a, t, .95), Q(b, t, .95), Q(b, -t, .95), chiara, 1); } }
  const abita = (l, d, z, g, muro, tetto) => { const p = su(l, d, z); casa(m, p[0], p[1] - .15, z, g, muro, tetto); };
  if (i === 4) { abita(-1, 13, -9, .3, '#d6bf90', '#8a8272'); abita(-1, 15, -22, -.2, '#cdb687', '#7f7768'); abita(-1, 25, -37, .5, '#dccba4', '#8a8272'); const p = su(-1, 40, -20); chiesa(m, p[0], p[1] - .3, -20); }
  if (i === 5) { abita(-1, 5.6, -20, 1.57, '#c98f6c', '#6d5a4c'); const p = su(-1, .6, -20), c = tinta('#5d4632');
    for (const q of [-.45, .45]) m.forma(new T.TorusGeometry(2, .1, 5, 22), new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(p[0] + q, 1.35, -20), c, 0, .7);
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; m.forma(new T.BoxGeometry(1, .06, .5), new T.Matrix4().makeRotationX(-a).setPosition(p[0], 1.35 + Math.sin(a) * 1.85, -20 + Math.cos(a) * 1.85), c, 0, .8); if (k % 2) m.forma(new T.BoxGeometry(.08, .08, 1.9), new T.Matrix4().makeRotationX(-a).setPosition(p[0], 1.35 + Math.sin(a) * .95, -20 + Math.cos(a) * .95), c, 0, .8); }
    m.scatola(p[0], 1.27, -20, 1.8, .16, .16, c); }
  if (i === 8) { abita(1, 11, -17, -.3, '#efe6d0', '#b0935c'); const z = -25, x = X(1, -1.6, z); m.scatola(x + 1.2, .32, z, 4.6, .1, 1.5, tinta('#8a6c4a')); for (const a of [-.9, 1, 3]) for (const b of [-.65, .65]) m.scatola(x + a, -.5, z + b, .14, 1.15, .14, LEGNO);
    const s = new T.Shape(); s.moveTo(-.55, -1.9); s.lineTo(.55, -1.9); s.lineTo(.6, 1.1); s.lineTo(0, 2.2); s.lineTo(-.6, 1.1); s.closePath(); const g = c => new T.ExtrudeGeometry(s, { depth: c, bevelEnabled: false }); m.forma(g(.36), new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x - .2, -.06, z + 3.2), tinta('#2f6a52'), 0, .7); m.forma(g(.02), new T.Matrix4().makeScale(.84, 1, .86).multiply(new T.Matrix4().makeRotationX(-Math.PI / 2)).setPosition(x - .2, .3, z + 3.2), tinta('#b98a56'), 0); }
  if (selva) { if (i === 2 || i === 13) airone(m, ...su(1, .75, -L * .6)); if (i === 12) airone(m, ...su(-1, .7, -L * .4)); if (i === 7 || i === 14 || i === 15) { const l = i === 14 ? -1 : 1, p = su(l, .9, -L * .7); tronco(m, ...p, l); } }
  /* Villaggio sulle due rive, e villaggio con la chiesa vicina */
  const muri = ['#d6bf90', '#cdb687', '#dccba4', '#efe6d0', '#c98f6c'], tetti = ['#8a8272', '#7f7768', '#b0935c', '#7a5648'];
  if (i === 16) { [[-1, 8, -7], [-1, 8.6, -17.5], [-1, 7.8, -28], [-1, 9, -39.5], [1, 9, -10], [1, 8.2, -22], [1, 9.4, -36]].forEach(([l, d, z], k) => abita(l, d, z, 1.57 + r.tra(-.12, .12), muri[k % 5], tetti[k % 4])); [[-1, 21, -14], [-1, 24, -33], [1, 23, -17], [1, 25, -34]].forEach(([l, d, z], k) => abita(l, d, z, r.tra(0, 3), muri[(k + 2) % 5], tetti[(k + 1) % 4])); }
  if (i === 17) { const p = su(-1, 15, -30); chiesa(m, p[0] - 4, p[1] - .3, -30); abita(-1, 8.5, -8, 1.5, muri[1], tetti[0]); abita(1, 9, -14, 1.62, muri[3], tetti[2]); abita(1, 9, -29, 1.5, muri[0], tetti[1]); abita(1, 22, -21, .4, muri[4], tetti[3]); }
  if (borgo || i === 0) for (const l of i === 16 || i === 17 ? [-1, 1] : [{ 4: -1, 5: -1, 8: 1, 11: 1 }[i] || 1]) for (const z of [-6, -22, -40]) lampione(m, ...su(l, 3.4, z));
  if (i === 11) { abita(1, 12, -13, .2, '#efe6d0', '#b0935c'); abita(1, 14, -33, -.35, '#d6bf90', '#b0935c'); }
  return m.oggetto(mat);
}

/* ---------- Tratto di canale nella campagna inglese (pezzi da 18 a 24) ----------
   Il fiume si stringe da 7 a 5 metri per lato: q vale 0 sul fiume e 1 sul canale. Il primo pezzo ha la chiusa, l'ultimo torna al fiume. */
const DISTC = [0, 0, .32, .5, 1.1, 2, 2.6, 3.6, 3.8, 5.6, 9, 15, 24, 38, 58, 84, 118, 165], MATTONE = ['#a8664c', '#b5745a', '#96594a'];
function chiusa(m, z) {
  const nero = tinta('#23282b'), bianco = tinta('#f1eee4'), legno = tinta('#5b4a38'), pietra = tinta('#b9b09c');
  for (const l of [-1, 1]) {
    m.scatola(l * 5.35, -.5, z, 1, 1.12, 15, pietra, 1); for (const q of [-7.2, 7.2]) m.scatola(l * 5.35, .62, z + q, 1.05, .16, .7, tinta('#d6cfbd'));
    /* Porte aperte contro il muro, con la lunga trave che si spinge a mano */
    m.scatola(l * 4.72, -.4, z + 1.8, .2, 1.75, 4.6, legno); for (const y of [.2, .75, 1.2]) m.scatola(l * 4.6, y, z + 1.8, .06, .12, 4.6, nero);
    m.scatola(l * 5.1, 1.3, z - 2.4, .34, .34, 6, nero); m.scatola(l * 5.1, 1.29, z - 5.9, .36, .36, 1.1, bianco); m.scatola(l * 4.9, -.4, z - .6, .4, 2.1, .4, legno);
    for (const q of [-6, 5]) { m.scatola(l * 5.7, .6, z + q, .22, .5, .22, nero); m.scatola(l * 5.7, 1.08, z + q, .26, .1, .26, bianco); }
  }
  for (const q of [-.9, .9]) m.scatola(-4.62, .62, z + q + 2, .05, .05, .05, bianco);
}
/* Edificio di mattoni: la facciata con le finestre guarda l'acqua. l è la riva */
function magazzino(m, l, x, y, z, prof, alto, lungo, col, montacarichi) {
  const c = tinta(col), chiaro = tinta('#d9ccb0'), scuro = tinta('#3a5563'), verde = tinta('#2f5d4a'), fx = x - l * prof / 2, piani = Math.round(alto / 3), n = Math.max(2, Math.round(lungo / 2.6));
  m.scatola(x, y - .4, z, prof, alto + .4, lungo, c, 1); m.scatola(x, y + alto, z, prof + .3, .22, lungo + .3, chiaro);
  const t = new T.Shape(); t.moveTo(-prof / 2 - .25, 0); t.lineTo(prof / 2 + .25, 0); t.lineTo(0, prof * .36); t.closePath(); m.forma(new T.ExtrudeGeometry(t, { depth: lungo + .4, bevelEnabled: false }), new T.Matrix4().setPosition(x, y + alto + .2, z - lungo / 2 - .2), tinta('#5f6468'), 1, .8);
  for (let p = 0; p < piani; p++) for (let k = 0; k < n; k++) {
    const zz = z - lungo / 2 + (k + .5) * lungo / n, yy = y + .8 + p * 3, centro = montacarichi && k === n >> 1;
    if (centro) { m.scatola(fx - l * .03, yy - .6, zz, .08, 2.2, 1.3, verde); continue; }
    m.scatola(fx - l * .02, yy - .14, zz, .1, .14, 1.35, chiaro); m.scatola(fx - l * .02, yy + 1.45, zz, .1, .22, 1.35, chiaro); m.scatola(fx - l * .03, yy, zz, .08, 1.45, 1.05, scuro, 4); m.scatola(fx - l * .06, yy, zz, .06, 1.45, .07, chiaro);
  }
  if (montacarichi) { const zz = z - lungo / 2 + ((n >> 1) + .5) * lungo / n; m.scatola(fx - l * .7, y + alto - .5, zz, 1.7, .16, .16, LEGNO); m.scatola(fx - l * 1.35, y + 1.9, zz, .04, alto - 2.4, .04, tinta('#3a3630')); m.scatola(fx - l * 1.35, y + 1.3, zz, .6, .6, .6, tinta('#a8854f')); }
}
function pezzoCanale(i, mat) {
  const r = caso(7000 + i * 77), m = new Mucchio(r), entra = i === 18, esce = i === 24, passa = entra || esce, inv = STAG === 'inverno', pri = STAG === 'primavera', f = [r.tra(0, 6), r.tra(0, 6)];
  const q = z => { if (!passa) return 1; const t = -z / L, k = Math.min(1, Math.max(0, ((entra ? t : 1 - t) - .1) / .32)); return k * k * (3 - 2 * k); };
  const PR = [[0, -.4], [.5, -.08], [1.1, .16], [2, .42], [3.6, .6], [5.6, .7]];
  const fiume = d => { for (let k = 1; k < PR.length; k++) if (d <= PR[k][0]) { const [a, b] = PR[k - 1], [c, e] = PR[k]; return b + (e - b) * (d - a) / (c - a); } return .7 + 30 * Math.pow((d - 5.6) / 160, 1.45); };
  const canale = (l, d, z) => { const b = l < 0 ? (d < 3.8 ? .42 : .5) : d < .5 ? .1 : d < 1.1 ? .34 : .5; return d < 5.6 ? b : b + Math.pow(d / 160, 1.7) * 17 + (.5 - .5 * Math.cos(-z / L * 6.283)) * Math.min(1, (d - 5.6) / 30) * (1.6 * Math.sin(d * .07 + f[l < 0 ? 0 : 1]) + d * .012); };
  const X = (l, d, z) => l * (7 - 2 * q(z) + d), alt = (l, d, z) => { const k = q(z); return k * canale(l, d, z) + (1 - k) * fiume(d); }, su = (l, d, z) => [X(l, d, z), alt(l, d, z), z];
  const N = passa ? 18 : 8, campi = Array.from({ length: 40 }, () => r.uno([...ERBA, ...ERBA, ...CAMPI]));
  for (const l of [-1, 1]) for (let k = 0; k < DISTC.length - 1; k++) for (let j = 0; j < N; j++) {
    const z0 = -j * L / N, z1 = z0 - L / N, d0 = DISTC[k], d1 = DISTC[k + 1], w = q((z0 + z1) / 2), P = (d, z, giu) => [X(l, d, z), giu ? -.5 : alt(l, d, z), z], a = P(d0, z0, !k), b = P(d1, z0), c = P(d1, z1), e = P(d0, z1, !k);
    const muro = d1 <= .5, riva = d0 < 1.1 ? tinta('#75694a') : d0 < 2 ? tinta('#8a8053').lerp(ERBA[2], .7) : ERBA[1], argine = l < 0 && muro ? tinta(k ? '#b5aa92' : '#8f7f6a') : l < 0 && d0 >= 1.1 && d0 < 2.6 ? tinta('#bfa67c') : muro ? tinta('#6b5a3c') : ERBA[1];
    const col = d0 >= 9 ? campi[(k - 10) * 2 + (j >= N / 2 ? 1 : 0) + (l > 0 ? 16 : 0)] : riva.clone().lerp(argine, w), tipo = l < 0 && muro && w > .5 ? 1 : 2;
    l < 0 ? m.quad(a, e, c, b, col, tipo) : m.quad(a, b, c, e, col, tipo);
  }
  const ponteQui = i === 21, zp = -L / 2, libero = z => !ponteQui || Math.abs(z - zp) > 5, case_ = i === 20 || i === 23, porto = i === 20 ? 1 : 0;
  /* Erba, fiori, canne, foglie. Sul sentiero non cresce niente */
  for (let k = 0; k < (inv ? 200 : 620); k++) { const l = r() < .5 ? -1 : 1, z = -r() * L, d = l > 0 ? r.tra(.5, 5) : r() < .4 ? r.tra(.4, 1) : r.tra(2.7, 3.9); if (!(l > 0 && porto)) filo(m, ...su(l, d, z), .38, ERBA); }
  for (let k = 0; k < (inv ? 0 : pri ? 200 : 80); k++) { const l = r() < .6 ? 1 : -1; if (!(l > 0 && porto)) fiore(m, ...su(l, l > 0 ? r.tra(.6, 5) : r.tra(2.8, 3.9), -r() * L), .38, FIORI); }
  if (!porto) for (let k = 0; k < (passa ? 4 : 6); k++) { const z = -r.tra(passa ? 30 : 1, L - 1); if (libero(z) && !passa) canne(m, z, X(1, .3, z)); }
  if (STAG === 'autunno') cadute(m, X, alt);
  /* Siepe o staccionata oltre il sentiero */
  if (ponteQui) { siepe(m, -9.4, .45, -1, zp + 6, 1.5); siepe(m, -9.4, .45, zp - 6, -L + 1, 1.5); }
  else if (entra) siepe(m, -9.4, .45, -40, -L + .8, 1.4); else if (esce) siepe(m, -9.4, .45, -.8, -9, 1.4);
  else if (i === 19) siepe(m, -9.4, .45, -.8, -L + .8, 1.6);
  else if (i === 22) for (let z = -1.5; z > -L; z -= 3) { m.scatola(-9.3, .4, z, .13, 1.25, .13, LEGNO); for (const h of [.75, 1.15]) m.scatola(-9.3, h, z - 1.5, .05, .1, 3, tinta('#7a624a')); }
  /* Alberi */
  if (!case_) for (let k = 0; k < 4; k++) { const z = -(k + r.tra(.25, .75)) * L / 4; if (libero(z) && !(entra && k === 2)) albero(m, ...su(1, r.tra(5, 9), z), r.tra(6, 9.5), r.uno([VERDI, VERDI, SCURI, ORO])); }
  if (i === 19 || i === 22) for (let k = 0; k < 2; k++) { const z = -(k + r.tra(.2, .8)) * L / 2; albero(m, ...su(-1, r.tra(7, 12), z), r.tra(6, 9), r.uno([VERDI, SCURI])); }
  if (i === 22) { salice(m, 8.4, .5, -L * .36, 8); for (let k = 0; k < 6; k++) pioppo(m, -24, alt(-1, 19, -4 - k * 7.5), -4 - k * 7.5, r.tra(11, 14), VERDI); }
  for (let k = 0; k < 12; k++) { const l = r() < .5 ? -1 : 1, d = r.tra(28, 110), z = -r() * L, p = su(l, d, z); albero(m, p[0], p[1] - .4, z, r.tra(7, 11), r.uno([VERDI, SCURI, SCURI]), false); }
  /* Quello che rende diverso ogni tratto */
  const barche = { 19: [[-1, -14, '#2f5d8a'], [-1, -31, '#8f2f35']], 20: [[1, -11, '#d08a2c'], [1, -38, '#2f6a52']], 22: [[-1, -28, '#3b4f8f']], 23: [[1, -12, '#8f2f35'], [1, -29, '#2f5d8a']] }[i] || [];
  for (const [l, z, c] of barche) { chiatta(m, l * 3.85, z, c, r.tra(11, 13.5)); for (const w of [-4, 4]) { m.scatola(l * 5.35, .3, z + w, .1, .4, .1, tinta('#3a3630')); m.scatola(l * 5, .62, z + w, .7, .035, .035, tinta('#d9cfb4')); } }
  const paperi = { 19: 4, 21: 3.9, 22: 4 }[i]; if (paperi) [[0, 0, '#1f5a45'], [.5, .8, '#7a6248'], [-.4, 1.3, '#7a6248']].forEach(([a, b, c]) => anatra(m, paperi + a, -37 + b, c));
  if (entra) { chiusa(m, -31); casa(m, -13.2, .5, -28, 1.57, '#e9e1cd', '#5f6468'); lampione(m, -8.2, .42, -22); }
  if (ponteQui) ponte(m, zp);
  if (i === 20) {
    /* Il vecchio porto: banchina di pietra, magazzini e gru */
    m.scatola(7.9, -.5, zp, 5.8, 1.08, 47.6, tinta('#aaa190'), 1); magazzino(m, 1, 12.6, .55, -11, 7, 9, 15, MATTONE[0], true); magazzino(m, 1, 12.4, .55, -36.5, 6.6, 6, 18, MATTONE[1], true);
    const fe = tinta('#2c4a5e'), z = -23.6; m.scatola(6.7, .55, z, 1.1, .5, 1.1, tinta('#8d8575')); m.scatola(6.7, 1, z, .3, 3.6, .3, fe); m.forma(new T.BoxGeometry(.2, 4.6, .2), new T.Matrix4().makeRotationZ(.95).setPosition(5.1, 4.9, z), fe, 0, .8); m.scatola(3.4, 3.4, z, .04, 2.6, .04, fe); m.scatola(3.4, 3.1, z, .3, .3, .3, fe);
    for (const [x, zz, k] of [[8, -20.5, 0], [8.7, -21.4, 1], [7.6, -26.4, 1], [8.6, -26.8, 0], [8.1, -3, 1]]) k ? m.scatola(x, .56, zz, .9, .8, .9, tinta('#a8854f')) : m.forma(new T.CylinderGeometry(.38, .38, 1, 9), new T.Matrix4().setPosition(x, 1.06, zz), tinta('#7a4f30'), 0, .75);
    casa(m, -14.5, .5, -13, 1.5, '#b98468', '#5f6468'); casa(m, -14, .5, -34, 1.62, '#e6dcc6', '#8a5a46');
  }
  if (i === 23) {
    /* Case di mattoni in fila sul sentiero, locanda e ciminiera */
    for (let k = 0; k < 5; k++) { const z = -5 - k * 7.7; magazzino(m, -1, -12.4, .5, z, 5.4, 5.6 + (k % 2) * .5, 7.5, MATTONE[k % 3], false); m.scatola(-9.62, .5, z + 2.4, .1, 2.1, .95, tinta(['#2f5d73', '#8f2f35', '#2f5d4a', '#c99a3c', '#3b4f8f'][k])); m.scatola(-12.4, 7.6, z + 3.2, .8, 1.5, .6, tinta('#8a5540'), 1); if (!inv) chioma(m, -9.2, .85, z, .35, .35, 1, 26, .22, tinte(['#d9577a', '#5f8a3a', '#f0c33c'])); }
    m.forma(new T.CylinderGeometry(1, 1.7, 23, 10), new T.Matrix4().setPosition(24, 12, -30), tinta(MATTONE[2]), 1, .7); m.forma(new T.CylinderGeometry(1.25, 1.05, 1, 10), new T.Matrix4().setPosition(24, 23.6, -30), tinta('#cdbfa2'), 0, .8); magazzino(m, 1, 18, alt(1, 13, -20), -20, 8, 6, 20, MATTONE[2], false);
    casa(m, 13, .5, -39, -1.57, '#efe6d0', '#7a5648'); for (const z of [-34.5, -37.5]) { m.scatola(8.2, 1.05, z, .8, .08, 1.7, LEGNO); m.scatola(8.2, .5, z, .12, .55, 1.3, LEGNO); for (const x of [7.4, 9]) m.scatola(x, .78, z, .3, .07, 1.7, LEGNO); }
  }
  if (i === 22) for (let k = 0; k < 7; k++) pecora(m, ...su(-1, r.tra(8, 26), -r.tra(3, L - 3)));
  if (i === 19 || i === 22) { m.scatola(-8.1, .42, -21, .5, .42, 1.9, LEGNO); m.scatola(-8.35, .8, -21, .08, .5, 1.9, LEGNO); }
  if (case_) for (const z of [-7, -24, -42]) lampione(m, -8.4, .42, z);
  if (esce) { casa(m, 17, alt(1, 11, -14), -14, -.4, '#c99a78', '#6d5048'); m.scatola(-8, .3, -16, .35, .9, .25, tinta('#e9e4d6')); }
  return m.oggetto(mat);
}

/* ---------- Letto del fiume, uguale per i paesaggi nuovi ----------
   o: { dritto, larghezza [min, max] in più, ripido, colle [min, max], colore(k, j, lato) }. d è la distanza dall'acqua, l la riva (-1 sinistra, 1 destra) */
function letto(m, r, o) {
  const onda = z => .5 - .5 * Math.cos(-z / L * 6.283), am = [0, 1].map(() => o.dritto ? 0 : r.tra(...o.larghezza)), f = [r.tra(0, 6), r.tra(0, 6)], colle = [r.tra(...o.colle), r.tra(...o.colle)], q = l => l < 0 ? 0 : 1;
  const X = (l, d, z) => l * (7 + onda(z) * (am[q(l)] + (o.dritto ? 0 : 1.15 * Math.sin(z * .33 + f[q(l)]) + .45 * Math.sin(z * .81 + f[1 - q(l)]))) + d), PR = [[0, -.4], [.5, -.08], [1.1, .16], [2, .42], [3.6, .6], [5.6, .7]];
  m.riva = (l, z) => X(l, 3, z);
  const alt = (l, d, z) => {
    if (d < 5.6) for (let k = 1; k < PR.length; k++) if (d <= PR[k][0]) { const [a, b] = PR[k - 1], [c, e] = PR[k]; return b + (e - b) * (d - a) / (c - a); }
    const t = Math.min(1, (d - 5.6) / 40), u = (d - 5.6) / 160; return .7 + o.ripido * Math.pow(Math.max(0, u), 1.35) + onda(z) * t * (colle[q(l)] * Math.min(1, u * 1.6) + 1.5 * Math.sin(d * .06 + f[q(l)]));
  };
  const N = 20; for (const l of [-1, 1]) for (let k = 0; k < DISTF.length - 1; k++) for (let j = 0; j < N; j++) {
    const z0 = -j * L / N, z1 = z0 - L / N, d0 = DISTF[k], d1 = DISTF[k + 1], V = (d, z, e) => [X(l, d + (d > .4 && d < 4 && !e ? Math.sin(z * 2.3 + d * 5 + f[0]) * .22 : 0), z), alt(l, d, z), z];
    const a = V(d0, z0, !j), b = V(d1, z0, !j), c = V(d1, z1, j === N - 1), e = V(d0, z1, j === N - 1), col = o.colore(k, j / N, l); l < 0 ? m.quad(a, e, c, b, col, 2) : m.quad(a, b, c, e, col, 2);
  }
  return { X, alt, su: (l, d, z) => [X(l, d, z), alt(l, d, z), z] };
}

/* ---------- Fiume nella Spagna verde ---------- */
const TEGOLA = ['#b5583a', '#a84f36', '#c0664a'];
function masso(m, x, y, z, s, col = '#aeaa9d') {
  const r = m.r, g = new T.IcosahedronGeometry(1, 1), P = g.attributes.position, h = {};
  for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(2)).join(); h[k] ||= r.tra(.78, 1.16); P.setXYZ(i, P.getX(i) * h[k], P.getY(i) * h[k], P.getZ(i) * h[k]); }
  m.forma(g, new T.Matrix4().makeRotationY(r() * 6).multiply(new T.Matrix4().makeScale(s * r.tra(.9, 1.4), s * r.tra(.6, .85), s)).setPosition(x, y, z), tinta(col), 0, .6, .1);
}
function eucalipto(m, x, y, z, h, vicino = true) {
  const r = m.r, col = tinte(['#7d9a72', '#8ba67c', '#6c8b66', '#97ae80']), n = vicino ? 1 : .2, k = h / 12, cx = r.tra(-.06, .06), M = new T.Matrix4().makeRotationZ(cx).setPosition(x, y + h * .42, z);
  m.forma(new T.CylinderGeometry(.09 * k, .24 * k, h * .9, 6, 1, true), M, tinta('#cbbda4'), 0, .75, .12); ombraTerra(m, x, y + .05, z, 1.1 * k, OMBRA);
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + r(), q = i / 4; chioma(m, x - cx * h * .4 + Math.cos(a) * 1.2 * k * (1 - q * .7), y + h * (.55 + q * .4), z + Math.sin(a) * 1.2 * k * (1 - q * .7), 1.15 * k, .95 * k, 1.15 * k, 120 * n, .42 * k / Math.sqrt(n), col, .25 * k, !vicino); }
}
function felce(m, x, y, z, s) {
  const r = m.r, c = r.uno(STAG === 'inverno' || STAG === 'autunno' ? tinte(['#a0703a', '#8a6a3c']) : VERDI), n = [0, 1, 0];
  for (let i = 0; i < 11; i++) { const a = i * .57 + r() * .4, dx = Math.cos(a), dz = Math.sin(a), w = .055 * s, P = (t, q, h) => [x + dx * t * s - dz * q, y + h * s, z + dz * t * s + dx * q], A = P(.34, -w, .52), B = P(.34, w, .52), D = P(.85, 0, .4), O = P(0, 0, 0); m.tri(O, B, A, c, 3, n, n, n); m.tri(O, A, B, c, 3, n, n, n); m.tri(A, B, D, c, 3, n, n, n); m.tri(B, A, D, c, 3, n, n, n); }
}
function ponteMedievale(m, z) {
  const col = tinta('#b3a68b'), chiaro = tinta('#cabd9f'), prof = 3.6, y0 = .1, archi = [[-13.6, 2.6, 2.5], [0, 6.9, 5.7], [13.6, 2.6, 2.5]], cima = x => 1.3 + 6.1 * Math.pow(Math.max(0, 1 - Math.abs(x) / 27), 1.15);
  const arco = (g, cx, a, h, su, primo) => { for (let i = 0; i <= 22; i++) { const u = -Math.cos(Math.PI * i / 22) * (su ? -1 : 1); g[primo && !i ? 'moveTo' : 'lineTo'](cx + u * a, y0 + h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1.4)), .6)); } };
  const est = (g, d, zz, c) => m.forma(new T.ExtrudeGeometry(g, { depth: d, bevelEnabled: false }), new T.Matrix4().setPosition(0, 0, zz), c, 1, .75, .05), s = new T.Shape(), n = 40;
  s.moveTo(-28, -.5); for (const [cx, a, h] of archi) { s.lineTo(cx - a, -.5); arco(s, cx, a, h, false); s.lineTo(cx + a, -.5); } s.lineTo(28, -.5); for (let i = 0; i <= n; i++) { const x = 28 - i * 56 / n; s.lineTo(x, cima(x)); } est(s, prof, z - prof / 2, col);
  for (const [cx, a, h] of archi) { const g = new T.Shape(); arco(g, cx, a + .42, h + .42, false, true); arco(g, cx, a, h, true); est(g, prof + .2, z - prof / 2 - .1, chiaro); }
  for (const q of [-prof / 2 - .08, prof / 2 - .34]) { const b = new T.Shape(); for (let i = 0; i <= n; i++) { const x = 28 - i * 56 / n; b[i ? 'lineTo' : 'moveTo'](x, cima(x) + .75); } for (let i = n; i >= 0; i--) { const x = 28 - i * 56 / n; b.lineTo(x, cima(x) - .05); } est(b, .42, z + q, col); }
  /* La croce appesa sotto l'arco grande */
  const oro = tinta('#c99a3c'), y = 3.75; m.scatola(0, y + 1.25, z, .035, .85, .035, tinta('#3a3630')); m.scatola(0, y, z, .17, 1.35, .12, oro); m.scatola(0, y + .72, z, .95, .17, .12, oro); for (const q of [-.34, .34]) { m.scatola(q, y + .38, z, .02, .34, .02, oro); m.scatola(q, y + .26, z, .13, .13, .05, oro); }
  if (STAG !== 'inverno') for (const q of [-1, 1]) for (let i = 0; i < 7; i++) chioma(m, q * m.r.tra(7.4, 11), m.r.tra(.8, 4.4), z + prof / 2 + .04, m.r.tra(.5, 1.1), m.r.tra(.5, 1.2), .16, 38, .32, SIEPE.slice(0, 2));
}
/* Pezzo girato: metti(geometria, x, y, z, colore, tipo) nel sistema della costruzione, con il davanti verso +z */
const attrezzi = (m, x, y, z, giro) => { const M = new T.Matrix4().makeRotationY(giro).setPosition(x, y, z), g = (geo, px, py, pz, c, t = 0, R) => m.forma(geo, M.clone().multiply(new T.Matrix4().makeTranslation(px, py, pz)).multiply(R || new T.Matrix4()), typeof c === 'string' ? tinta(c) : c, t, .85); return { g, s: (px, py, pz, a, h, p, c, t) => g(new T.BoxGeometry(a, h, p), px, py + h / 2, pz, c, t) }; };
/* Tetto a quattro falde, con la gronda */
function falde(q, y, a, p, h, col) { q.g(new T.CylinderGeometry(.18, Math.SQRT1_2, 1, 4, 1), 0, y + h / 2, 0, col, 1, new T.Matrix4().makeScale(a, h, p).multiply(new T.Matrix4().makeRotationY(Math.PI / 4))); q.s(0, y - .08, 0, a, .1, p, LEGNO); }
function horreo(m, x, y, z, giro) {
  const q = attrezzi(m, x, y, z, giro), pietra = '#b9b09a', scuro = '#6b4a30', chiaro = '#8a6340';
  for (const a of [-1.9, 1.9]) for (const b of [-1.9, 1.9]) { q.g(new T.CylinderGeometry(.2, .42, 1.9, 4), a, .95, b, pietra, 0, new T.Matrix4().makeRotationY(Math.PI / 4)); q.s(a, 1.9, b, .95, .16, .95, pietra); }
  q.s(0, 2.06, 0, 5.4, .24, 5.4, scuro); q.s(0, 2.3, 0, 4.2, 2.1, 4.2, chiaro);
  for (let i = -5; i <= 5; i++) for (const l of [-1, 1]) { q.s(i * .38, 2.3, l * 2.11, .05, 2.1, .03, scuro); q.s(l * 2.11, 2.3, i * .38, .03, 2.1, .05, scuro); }
  q.s(0, 2.3, 2.13, .85, 1.7, .04, '#4a3322');
  for (const l of [-1, 1]) { for (const h of [2.75, 3.15]) { q.s(0, h, l * 2.62, 5.3, .07, .07, scuro); q.s(l * 2.62, h, 0, .07, .07, 5.3, scuro); } for (let i = -6; i <= 6; i++) { q.s(i * .43, 2.3, l * 2.62, .05, .9, .05, scuro); q.s(l * 2.62, 2.3, i * .43, .05, .9, .05, scuro); } for (const b of [-1, 1]) q.s(l * 2.62, 2.3, b * 2.62, .13, 2.15, .13, scuro); }
  /* Pannocchie appese ad asciugare */
  if (STAG !== 'primavera') for (let i = -4; i <= 4; i++) if (i) q.s(i * .5, 3.35, 2.45, .16, .95, .12, '#d9a62e');
  falde(q, 4.5, 6.6, 6.6, 1.9, m.r.uno(TEGOLA)); for (let i = 0; i < 4; i++) q.s(-.9, 0, 3.3 + i * .38, 1.3, 1.75 - i * .42, .4, pietra, 1);
}
function casona(m, x, y, z, giro, muro, balcone = true) {
  const q = attrezzi(m, x, y, z, giro), r = m.r, pietra = '#b7a98c', leg = r.uno(['#6b4a30', '#3f6a4a', '#7a3f2c', '#3a5f78']);
  q.s(0, -.4, 0, 8, 2.9, 5.8, r() < .5 ? pietra : muro, 1); q.s(0, 2.5, 0, 7.96, 2.7, 5.76, muro);
  for (const a of [-1, 1]) for (const b of [-1, 1]) q.s(a * 3.85, 0, b * 2.75, .5, 5.2, .5, pietra, 1);
  falde(q, 5.25, 9.4, 7.2, 2, r.uno(TEGOLA)); q.s(2.4, 6.1, -.8, .7, 1.7, .7, muro); q.s(2.4, 7.8, -.8, .9, .12, .9, TEGOLA[1]);
  const fin = (px, py, l) => { q.s(px, py, l * 2.9, 1.15, 1.35, .05, pietra); q.s(px, py + .12, l * 2.93, .85, 1.1, .06, '#3a5563', 4); for (const s of [-.72, .72]) q.s(px + s, py + .08, l * 2.95, .4, 1.18, .05, leg); };
  for (const l of [-1, 1]) for (const px of [-2.4, 0, 2.4]) { fin(px, 3.2, l); if (px) fin(px, .9, l); } q.s(0, 0, 2.92, 1.2, 2.2, .08, leg);
  if (balcone) {
    q.s(0, 2.62, 3.5, 7.4, .14, 1.25, LEGNO); q.s(0, 3.5, 4.06, 7.4, .08, .08, leg); for (let i = -12; i <= 12; i++) q.s(i * .3, 2.7, 4.06, .05, .85, .05, leg); for (const a of [-3.6, -1.2, 1.2, 3.6]) q.s(a, 2.7, 4.06, .13, 2.6, .13, leg);
    if (STAG !== 'inverno') for (let i = -5; i <= 5; i++) { const p = new T.Vector3(i * .62, 3.62, 4.12).applyMatrix4(new T.Matrix4().makeRotationY(giro)); chioma(m, x + p.x, y + p.y, z + p.z, .34, .24, .34, 16, .17, tinte(['#d8412f', '#5f8a3a', '#e86a7a'])); }
  }
}
function espadana(m, x, y, z, giro) {
  const q = attrezzi(m, x, y, z, giro), pietra = '#c2b596', s = new T.Shape(); s.moveTo(-2.9, 0); s.lineTo(2.9, 0); s.lineTo(2.9, 5.6); s.lineTo(1.9, 6.2); s.lineTo(1.9, 8.6); s.lineTo(0, 10); s.lineTo(-1.9, 8.6); s.lineTo(-1.9, 6.2); s.lineTo(-2.9, 5.6); s.closePath();
  for (const a of [-.9, .9]) { const h = new T.Path(); h.moveTo(a - .5, 6.5); h.lineTo(a - .5, 7.7); h.absarc(a, 7.7, .5, Math.PI, 0, true); h.lineTo(a + .5, 6.5); h.closePath(); s.holes.push(h); }
  q.g(new T.ExtrudeGeometry(s, { depth: .8, bevelEnabled: false }), 0, 0, 0, pietra, 1); for (const a of [-.9, .9]) q.g(new T.CylinderGeometry(.14, .34, .6, 8), a, 7.45, .4, '#8a6a2c');
  q.s(0, 10, .4, .12, 1, .12, pietra); q.s(0, 10.5, .4, .6, .12, .12, pietra); q.s(0, 0, -5, 5.4, 4.6, 10, '#e9e1cd'); q.s(0, 0, -5, 5.6, .9, 10.2, pietra, 1);
  const t = new T.Shape(); t.moveTo(-3.2, 0); t.lineTo(3.2, 0); t.lineTo(0, 1.7); t.closePath(); q.g(new T.ExtrudeGeometry(t, { depth: 10.4, bevelEnabled: false }), 0, 4.6, -10.4, TEGOLA[0], 1);
  q.s(0, 0, .82, 1.5, 2.6, .06, '#5a3d26'); for (const b of [-2.5, -7.5]) for (const l of [-1, 1]) q.s(l * 2.72, 2, b, .06, 1.6, .7, '#3a5563', 4);
}
function covone(m, x, y, z) { m.forma(new T.CylinderGeometry(.35, 1.5, 2.6, 10), new T.Matrix4().setPosition(x, y + 1.3, z), tinta('#b79a55'), 0, .65, .14); m.forma(new T.ConeGeometry(.5, .9, 8), new T.Matrix4().setPosition(x, y + 2.9, z), tinta('#a88b4a'), 0, .7); m.scatola(x, y, z, .09, 3.9, .09, LEGNO); }
function steccato(m, su, l, d) { const c = tinta('#7d6448'); for (let j = 0; j < 16; j++) { const z0 = -j * L / 16, z1 = z0 - L / 16, a = su(l, d, z0), b = su(l, d, z1); m.scatola(a[0], a[1] - .1, z0, .13, 1.25, .13, c); for (const h of [.5, .95]) for (const w of [0, 1]) { const P = (p, y) => [p[0] + (w ? .04 : -.04), p[1] + h + y, p[2]]; w ? m.quad(P(a, 0), P(b, 0), P(b, .1), P(a, .1), c) : m.quad(P(b, 0), P(a, 0), P(a, .1), P(b, .1), c); } } }
function cascata(m, su, l, z) {
  const r = m.r, x0 = su(l, .2, z)[0];
  for (let i = 0; i < 26; i++) { const t = r(), h = 6.2 * r.tra(.15, 1), zz = z + r.tra(-5.5, 5.5), dd = 3.2 + h * .35 + Math.abs(zz - z) * .25; if (Math.abs(zz - z) < 1.5 && h > 1) continue; masso(m, x0 + l * (dd + t), h * .5, zz, r.tra(1.1, 1.9), r.uno(['#9c998d', '#aeaa9d', '#8d8c80'])); }
  for (let k = 0; k < 3; k++) masso(m, x0 + l * (4.9 - k * .9), 4.1 - k * 1.7, z, 2 - k * .15, '#8d8c80');
  for (let i = 0; i < 90; i++) { const k = i % 3, a = z + r.tra(-1.15, 1.15), w = r.tra(.05, .16), y1 = 5.6 - k * 1.75 + r.tra(-.2, .2), y0 = y1 - r.tra(1.5, 2.3), x1 = x0 + l * (3.5 - k * .9), xx = x1 - l * .55, c = tinta('#eaf3f6').multiplyScalar(r.tra(.8, 1.05)), n = [-l * .6, .6, .5], A = [x1, y1, a - w], B = [x1, y1, a + w], D = [xx, Math.max(-.05, y0), a + r.tra(-.1, .1)]; m.tri(A, B, D, c, 3, n, n, n); m.tri(B, A, D, c, 3, n, n, n); }
  for (let i = 0; i < 24; i++) { const a = r() * 6.28, q = r() * 1.7; m.forma(new T.IcosahedronGeometry(r.tra(.06, .16), 0), new T.Matrix4().setPosition(x0 + l * .9 + Math.cos(a) * q * .7, .03, z + Math.sin(a) * q), tinta('#f3f8fa'), 0); }
}
function pezzoSpagna(i, mat) {
  const r = caso(9000 + i * 83), m = new Mucchio(r), ponte = i === 0 || i === 6, selva = [2, 7, 12, 13, 14, 15].includes(i), borgo = [4, 5, 8, 11, 16, 17].includes(i), zp = -L / 2, inv = STAG === 'inverno', pri = STAG === 'primavera', caldo = !inv && STAG !== 'autunno';
  const verde = ERBA.map(c => c.clone().lerp(tinta(inv ? '#6f8a5a' : STAG === 'autunno' ? '#6f9444' : '#4f9440'), inv ? .35 : .42)), prati = Array.from({ length: 24 }, () => r.uno(verde).clone().multiplyScalar(r.tra(.85, 1.12)));
  const { X, alt, su } = letto(m, r, { dritto: ponte, larghezza: [-.4, 3], ripido: 58, colle: [0, 16], colore: (k, j, l) => k < 2 ? tinta('#8d8570') : k === 2 ? tinta('#8f8a6a').lerp(verde[2], .6) : k < 7 ? verde[1] : prati[(k - 7) * 2 + (j >= .5 ? 1 : 0) + (l > 0 ? 12 : 0)] });
  const libero = z => !ponte || Math.abs(z - zp) > 5, dado = () => r() < .5 ? -1 : 1, sec = tinte(['#6a8f4a', '#5c8242', '#789a52']), BOSCO = caldo ? [...VERDI.map(c => c.clone().lerp(tinta('#3f7a35'), .35))] : VERDI;
  /* Riva di sassi e massi, anche nell'acqua bassa */
  for (let k = 0; k < (selva ? 34 : borgo ? 10 : 20); k++) { const l = dado(), z = -r.tra(1, L - 1), d = r.tra(-.7, 1.5), s = r.tra(.2, selva ? .95 : .6); if (libero(z)) masso(m, X(l, d, z), Math.max(-.05, alt(l, Math.max(0, d), z)) + s * .12, z, s, r.uno(['#aeaa9d', '#bdb8a8', '#96948a'])); }
  for (let k = 0; k < (inv ? 260 : selva ? 1100 : borgo ? 650 : 950); k++) { const l = dado(), d = r.tra(1.5, 7.5); filo(m, ...su(l, d, -r() * L), selva ? .6 : .36, verde); }
  for (let k = 0; k < (inv ? 0 : pri ? 300 : 120); k++) fiore(m, ...su(dado(), r.tra(2, 11), -r() * L), .4, FIORI);
  for (let k = 0; k < (selva ? 60 : borgo ? 6 : 18); k++) { const z = -r() * L; if (libero(z)) felce(m, ...su(dado(), r.tra(1.4, 8), z), r.tra(.7, 1.3)); }
  if (STAG === 'autunno') cadute(m, X, alt);
  /* Cespugli e ginestre gialle */
  for (let k = 0; k < (selva ? 11 : borgo ? 2 : 7); k++) { const l = dado(), z = -r.tra(1.5, L - 1.5), p = su(l, r.tra(1.2, 9), z), h = r.tra(.5, 1.2), gin = k % 3 === 0 && caldo; if (libero(z)) chioma(m, p[0], p[1] + h * .55, z, h * 1.25, h, h * 1.4, inv ? 80 : 115, .3 + h * .22, gin ? tinte(['#e8c52e', '#7f9a3a', '#f0d84a']) : SIEPE.slice(0, 2)); }
  /* Boschi: querce, castagni ed eucalipti */
  const vuoto = { 4: -1, 5: 1, 8: 1, 11: -1, 13: 1 }[i], fitto = selva ? 6 : i === 16 || i === 17 ? 0 : borgo ? 2 : 3;
  for (const l of [-1, 1]) for (const [k, [z, dd, g]] of gruppi(r, fitto + (selva ? 1 : 0)).entries()) { if (!libero(z) || vuoto === l) continue; const euc = i === 7 || i === 15 ? r() < .75 : k % 4 === 3; euc ? eucalipto(m, ...su(l, r.tra(3, 8), z), r.tra(11, 16) * g) : albero(m, ...su(l, Math.max(2.6, (selva ? r.tra(2.6, 6.5) : r.tra(3.6, 10)) + dd), z), r.tra(6, 9.5) * g, r.uno([BOSCO, BOSCO, SCURI])); }
  for (let k = 0; k < (selva ? 42 : 26); k++) { const l = dado(), z = -r() * L, d = selva ? r.tra(12, 80) : r.tra(34, 115), p = su(l, d, z); k % 3 ? albero(m, p[0], p[1] - .4, z, r.tra(7, 11), r.uno([BOSCO, SCURI, sec]), false) : eucalipto(m, p[0], p[1] - .4, z, r.tra(10, 15), false); }
  if (i === 13) cascata(m, su, 1, -L * .55);
  if (i === 2 || i === 14) airone(m, ...su(-1, .8, -L * .5)); if (i === 12) tronco(m, ...su(1, .9, -L * .6), 1);
  /* Pascoli */
  if (i === 0) ponteMedievale(m, zp); if (i === 6) passerella(m, zp);
  const vacche = (l, n) => { for (let k = 0; k < n; k++) mucca(m, ...su(l, r.tra(6, 24), -r.tra(4, L - 4)), ['#a8703c', '#8f5a30', '#b98248']); };
  if (i === 1) { vacche(-1, 7); steccato(m, su, -1, 4.4); const p = su(1, 13, -26); horreo(m, ...p, -1.35); }
  if (i === 3) { for (const [l, d, z] of [[-1, 9, -10], [-1, 13, -19], [-1, 8, -31], [1, 15, -24]]) covone(m, ...su(l, d, z)); vacche(1, 5); steccato(m, su, 1, 4.6); }
  if (i === 9) { vacche(1, 8); steccato(m, su, 1, 4.4); casona(m, ...su(-1, 17, -28), 1.3, '#ece2cb', false); }
  if (i === 10) for (let a = 0; a < 3; a++) for (let b = 0; b < 6; b++) { const p = su(1, 6 + a * 5.5, -5 - b * 7.6); albero(m, p[0], p[1], p[2], 3.6, BOSCO, false); if (!inv && !pri) for (let k = 0; k < 14; k++) { const q = r() * 6.28; m.forma(new T.IcosahedronGeometry(.1, 0), new T.Matrix4().setPosition(p[0] + Math.cos(q) * 1.15, p[1] + r.tra(1.6, 3), p[2] + Math.sin(q) * 1.15), tinta('#c8382c'), 0); } }
  /* Villaggi: il davanti delle case guarda il fiume */
  const muri = ['#f1eadb', '#e8d9b4', '#f3ece0', '#dcb98a', '#e9e1cd'], verso = l => l < 0 ? 1.57 : -1.57, abita = (l, d, z, k, g = 0, b = true) => { const p = su(l, d, z); casona(m, p[0], p[1] - .1, z, verso(l) + g, muri[k % 5], b); }, grano = (l, d, z, g = 0) => { const p = su(l, d, z); horreo(m, p[0], p[1] - .05, z, verso(l) + g); };
  const ortensie = (l, d, z) => { if (caldo) for (let k = 0; k < 4; k++) { const p = su(l, d, z + k * .9); chioma(m, p[0], p[1] + .45, p[2], .6, .5, .6, 40, .22, r.uno([tinte(['#6f86d8', '#8aa0e6', '#5f8a3a']), tinte(['#d77fb0', '#e39cc4', '#5f8a3a'])])); } };
  if (i === 4) { abita(-1, 11, -10, 0, .1); grano(-1, 10, -23, .1); abita(-1, 13, -37, 3, -.15); ortensie(-1, 4, -14); }
  if (i === 5) { const p = su(1, 9, -26); espadana(m, p[0], p[1] - .1, -26, verso(1) + .25); abita(1, 11, -9, 1); for (const z of [-17, -38]) albero(m, ...su(1, 5, z), 7, BOSCO); }
  if (i === 8) { abita(1, 10, -11, 2, -.1); abita(1, 12, -24, 1, .12); grano(1, 9, -37); ortensie(1, 4, -20); }
  if (i === 11) { grano(-1, 8.5, -11, -.1); abita(-1, 11, -25, 4); grano(-1, 9, -39, .2); }
  if (i === 16) { [[-1, 9, -8, 0], [-1, 10, -20, 1], [-1, 9, -44, 3], [1, 10, -7, 2], [1, 9, -31, 1], [1, 10, -43, 4]].forEach(([l, d, z, k]) => abita(l, d, z, k, r.tra(-.1, .1))); grano(-1, 8.5, -32); grano(1, 8.5, -19); [[-1, 24, -14, 2], [-1, 27, -34, 4], [1, 25, -13, 3], [1, 26, -37, 0]].forEach(([l, d, z, k]) => abita(l, d, z, k, r.tra(-.5, .5), false)); ortensie(-1, 4, -14); ortensie(1, 4, -38); }
  if (i === 17) { const p = su(-1, 10, -29); espadana(m, p[0], p[1] - .1, -29, verso(-1) - .2); abita(-1, 10, -9, 1); abita(1, 9, -12, 0); abita(1, 10, -25, 3); grano(1, 9, -38, .1); abita(1, 25, -20, 2, .4, false); ortensie(1, 4, -18); }
  if (borgo) for (const l of i >= 16 ? [-1, 1] : [{ 4: -1, 5: 1, 8: 1, 11: -1 }[i]]) for (const z of [-5, -21, -39]) lampione(m, ...su(l, 3.3, z));
  return m.oggetto(mat);
}

/* ---------- Paesaggi ----------
   curve: [ampiezza, frequenza, sfasamento]; riva: dove l'acqua si scurisce contro il muretto; colline: [distanza, altezza, visibilità, colore, forma, roccia: cime aguzze con la neve in alto] */
export const PAESAGGI = {
  campagna: { nome: 'Campagna inglese', pezzo: (i, mat) => (i < 18 ? pezzoCampagna : pezzoCanale)(i, mat), mezzo: 11.5, riva: [90, 80], fondo: [4, 10], curve: [[.0019, .0083, 0], [.0012, .0191, 1]], numero: 25, canale: 18, zone: [[[2, 3, 6, 7, 10, 12, 13, 14, 15], 6, 9], [[1, 9, 10, 3], 1, 2], [[0], 1, 1], [[4, 5, 8, 11, 16, 17], 4, 5], [[1, 9, 10], 1, 2], [[18], 1, 1], [[19, 20, 21, 22, 23], 4, 5], [[24], 1, 1]], animali: 'cigni', lati: 1.7, colline: [[430, 92, .2, '#7f9f97', 2], [350, 66, .34, '#7b9a68', 5], [290, 48, .5, '#74964f', 11]] },
  spagna: { nome: 'Spagna verde', pezzo: pezzoSpagna, mezzo: 11.5, riva: [90, 80], fondo: [4, 10], curve: [[.0021, .0089, 0], [.0014, .0203, 1]], numero: 18, zone: [[[2, 3, 7, 12, 13, 14, 15], 6, 7], [[1, 3, 9, 10], 1, 3], [[0], 1, 1], [[4, 5, 8, 11, 16, 17], 4, 5], [[1, 6, 9, 10], 1, 2]], animali: 'anatre', lati: 1.6, colline: [[470, 160, .55, '#9fa4ab', 3, 1], [400, 104, .5, '#8a958c', 7, 1], [340, 84, .42, '#5f8a55', 5], [285, 58, .6, '#4f8a45', 12]] }
};

/* ---------- Colori, foschia e curva, uguali per tutti i materiali ---------- */
const COMUNE = `
uniform vec3 uSole,uAriaF,uAriaC; uniform vec2 uNebbia; varying vec3 vMondo;
vec3 aria(vec3 dir){ float s=max(dot(dir,uSole),0.); return mix(uAriaF,uAriaC,.25+.75*pow(s,3.)); }
vec3 foschia(vec3 col){ vec3 v=vMondo-vec3(0.,cameraPosition.y,0.); float d=length(v); float f=1.-exp(-pow(d*uNebbia.x,1.7));
  f+=(1.-f)*uNebbia.y*exp(-max(vMondo.y,0.)*.45)*smoothstep(14.,100.,d); return mix(col,aria(v/d),f); }`;
const CURVA = `uniform float uCurva; varying vec3 vMondo; vec4 curva(vec4 w){ w.x+=uCurva*w.z*w.z*step(w.z,0.); return w; }`;

function rumore() {
  const n = 128, d = new Uint8Array(n * n * 4), r = caso(5), strato = k => { const g = Array.from({ length: k * k }, () => r()); return (x, y) => { const a = x * k, b = y * k, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, s = t => t * t * (3 - 2 * t), q = (p, o) => g[(o % k) * k + p % k]; return (q(i, j) * (1 - s(u)) + q(i + 1, j) * s(u)) * (1 - s(v)) + (q(i, j + 1) * (1 - s(u)) + q(i + 1, j + 1) * s(u)) * s(v); }; };
  for (let c = 0; c < 3; c++) { const a = strato(8), b = strato(16), e = strato(32); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[(y * n + x) * 4 + c] = 255 * (a(x / n, y / n) * .5 + b(x / n, y / n) * .3 + e(x / n, y / n) * .2); }
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/* Il mazzetto di foglie ritagliato sui triangoli delle chiome. Rosso = dove c'è la foglia, verde = quanto è chiara */
function mazzetto() {
  const n = 256, c = document.createElement('canvas'), r = caso(31); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  /* Il triangolo vero ha i lati uguali, sulla tela è mezzo quadrato: si disegna già deformato */
  g.setTransform(n, 0, -n * .5774, n * 1.1547, 0, 0);
  for (let i = 0; i < 100; i++) {
    if (i === 46) { g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.moveTo(n, 0); g.lineTo(n, n); g.lineTo(0, n); g.clip(); g.setTransform(-n, 0, n * .5774, -n * 1.1547, n, n); }
    let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const k = i < 46 ? .8 : 1, a = .5 + ((u + v * .5) - .5) * k, b = .2887 + (v * .866 - .2887) * k, l = r.tra(.075, .12), chiaro = Math.floor(r.tra(70, 255));
    g.save(); g.translate(a, b); g.rotate(r() * 6.283); g.fillStyle = `rgb(255,${chiaro},0)`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * .1, -l * .75, l, 0); g.quadraticCurveTo(-l * .1, l * .75, -l, 0); g.fill();
    g.strokeStyle = `rgb(255,${chiaro * .6 | 0},0)`; g.lineWidth = l * .09; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l * .7, 0); g.stroke(); g.restore();
  }
  const t = new T.CanvasTexture(c); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
}

export function creaCanale(el, { paesaggio = 'canale', momento = 'mattino', stagione = 'estate', ombra = false } = {}) {
  const PA = PAESAGGI[paesaggio] || PAESAGGI.campagna;
  const M = MOMENTI[momento] || MOMENTI.mattino, neve = stagione === 'inverno'; SOLE = new T.Vector3(...M.sole).normalize(); scegliStagione(TAVOLE[stagione] ? stagione : 'estate');
  const R = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), tela = R.domElement;
  tela.style.cssText = 'display:block;width:100%;height:100%'; tela.setAttribute('role', 'img'); tela.setAttribute('aria-label', PA.nome + ', vista dalla barca, ' + M.nome.toLowerCase() + ', ' + STAG); el.replaceChildren(tela);
  const scena = new T.Scene(), occhio = new T.PerspectiveCamera(58, 1, .1, 900), sotto = new T.PerspectiveCamera(), rum = rumore(), foglie = mazzetto();
  occhio.rotation.order = sotto.rotation.order = 'YXZ';
  const U = { uSole: { value: SOLE }, uCurva: { value: 0 }, uT: { value: 0 }, uS: { value: 0 }, uS2: { value: 0 }, uVel: { value: 0 }, uFoglie: { value: foglie }, uRum: { value: rum }, uRes: { value: new T.Vector2() }, uRif: { value: null },
    uAriaF: { value: new T.Vector3(...M.f) }, uAriaC: { value: new T.Vector3(...M.c) }, uZen: { value: new T.Vector3(...M.z) }, uNubi: { value: new T.Vector3(...M.nubi) }, uBag: { value: new T.Vector3(...M.bagliore) }, uNebbia: { value: new T.Vector2(M.nebbia * (neve ? 1.25 : 1), M.bassa) }, uAcqua: { value: M.acqua }, uRiva: { value: new T.Vector4(...PA.riva, ...PA.fondo) }, uNotte: { value: M.notte }, uNeve: { value: neve ? 1 : 0 } };
  scena.add(new T.HemisphereLight(M.su, M.giu, M.amb)); const luce = new T.DirectionalLight(M.luce, M.forza); luce.position.copy(SOLE); scena.add(luce);

  /* Un solo materiale per tutto quello che è solido */
  const mat = new T.MeshLambertMaterial({ alphaToCoverage: true });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + CURVA + 'attribute vec4 tinta; attribute vec4 tipo; uniform float uT; varying vec3 vTinta; varying vec2 vFoglia; varying vec3 vLoc; varying float vTipo; varying float vNeve; uniform float uNeve;')
      .replace('#include <project_vertex>', `vec3 pl=transformed; if(tipo.x>1.5&&tipo.x<2.5&&tipo.w<1.5&&modelMatrix[0][0]<0.) pl.x-=(tipo.z-128.)*.25; vFoglia=tipo.z+tipo.w>509.?vec2(9.):(tipo.z>253.5&&tipo.z<254.5||tipo.z>.5&&tipo.z<1.5)?step(128.,tipo.zw)*2.:tipo.zw/255.;
        vec4 w=modelMatrix*vec4(pl,1.); vTinta=tinta.rgb*tinta.rgb; vLoc=position; vTipo=tipo.x; vNeve=uNeve*(1.-tipo.y)*smoothstep(.35,.8,normal.y);
        if(tipo.x>2.5&&tipo.x<3.5){ float q=clamp(position.y*.12,0.,1.); w.x+=sin(uT*1.4+position.z*.7+position.y)*.09*q; w.z+=cos(uT*1.1+position.x*.9)*.06*q; }
        w=curva(w); vMondo=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMUNE + 'uniform sampler2D uRum; varying vec3 vTinta; varying vec3 vLoc; varying float vTipo; varying float vNeve; uniform float uNotte,uT,uS2; uniform vec3 uBag; uniform sampler2D uFoglie; varying vec2 vFoglia;')
      .replace('#include <color_fragment>', `diffuseColor.rgb*=vTinta;
        if(vTipo>.5&&vTipo<1.5){ vec2 b=vec2(vLoc.x+vLoc.z,vLoc.y)/vec2(.56,.2); float ri=floor(b.y); b.x+=.5*mod(ri,2.); vec2 q=abs(fract(b)-.5); float vic=1.-smoothstep(12.,45.,length(vMondo));
          float giunto=max(smoothstep(.44,.49,q.x),smoothstep(.38,.47,q.y)); float cas=fract(sin(dot(vec2(floor(b.x),ri),vec2(12.99,78.23)))*43758.5);
          diffuseColor.rgb*=mix(1.,mix(.78+.4*cas,.62,giunto),vic); diffuseColor.rgb*=.8+.4*texture2D(uRum,vec2(vLoc.x+vLoc.z,vLoc.y)*.09).r; }
        else if(vTipo>1.5&&vTipo<2.5){ float g=texture2D(uRum,vLoc.xz*.31).r*.6+texture2D(uRum,vLoc.xz*.05).g*.6; diffuseColor.rgb*=.5+.85*g; }
        else if(vTipo<.5) diffuseColor.rgb*=.86+.28*texture2D(uRum,vec2(vLoc.x*3.+vLoc.y,vLoc.z*.22+vLoc.y*.3)).b;
        else if(vTipo<3.5){ if(vFoglia.x+vFoglia.y<5.){ vec2 k=texture2D(uFoglie,vFoglia).rg; float a=clamp((k.r-.45)/max(fwidth(k.r),.001)+.5,0.,1.); if(a<.3) discard; diffuseColor.a=a; diffuseColor.rgb*=.62+.75*k.g; }
          else diffuseColor.rgb*=.7+.6*texture2D(uRum,vLoc.xy*.23+vLoc.z*.17).r; }
        if(vNeve>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),clamp(vNeve*(.55+.9*texture2D(uRum,vLoc.xz*.21).g),0.,.97));`)
      .replace('#include <tonemapping_fragment>', `if(vTipo>2.5&&vTipo<3.5) gl_FragColor.rgb+=diffuseColor.rgb*uBag*pow(max(dot(normalize(vMondo-cameraPosition),uSole),0.),4.)*.7*(1.-uNotte*.6);
        if(vTipo>3.5) gl_FragColor.rgb+=vec3(1.,.56,.2)*uNotte*1.15;
        gl_FragColor.rgb*=1.-.42*(1.-uNotte)*smoothstep(.47,.62,texture2D(uRum,vec2(vMondo.x,vMondo.z-uS2)/256.+vec2(uT*.0012,0.)).b)*smoothstep(2.,14.,length(vMondo.xz));
        gl_FragColor.rgb=foschia(gl_FragColor.rgb);`);
  };

  /* Cielo e colline lontane */
  const lontano = new T.Group(); scena.add(lontano);
  const cielo = new T.Mesh(new T.SphereGeometry(700, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vMondo; void main(){ vMondo=position; gl_Position=projectionMatrix*viewMatrix*vec4((modelMatrix*vec4(position,1.)).xyz,1.); }',
    fragmentShader: COMUNE + `uniform sampler2D uRum; uniform float uT,uNotte; uniform vec3 uZen,uNubi,uBag; void main(){ vec3 d=normalize(vMondo); float h=max(d.y,0.); vec3 c=mix(aria(d),uZen,smoothstep(0.,.62,h));
      vec2 p=d.xz/(h+.16); float n=texture2D(uRum,p*.045+uT*.0004).r*.65+texture2D(uRum,p*.13+uT*.0007).g*.35; c=mix(c,mix(uNubi,uAriaC,pow(max(dot(d,uSole),0.),2.)),smoothstep(.5,.72,n)*smoothstep(.03,.25,h)*.8);
      float s=max(dot(d,uSole),0.); c+=uBag*(pow(s,18.)*mix(.25,.1,step(.9,uNotte))+pow(s,900.)*mix(2.5,.35,step(.9,uNotte)));
      if(uNotte>.9){ c+=vec3(.95,.97,1.)*smoothstep(.99955,.9997,s); vec3 g=d*90.; vec3 k=floor(g); float a=fract(sin(dot(k,vec3(12.99,78.23,37.72)))*43758.5); c+=vec3(.8,.88,1.)*step(.985,a)*smoothstep(.38,.1,length(fract(g)-.5))*smoothstep(.06,.4,h)*(1.-smoothstep(.45,.6,n)); } gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` }));
  cielo.renderOrder = 3; /* per ultimi, così si calcolano solo dove si vedono */ lontano.add(cielo);
  PA.colline.forEach(([dist, alto, vel, col, f, roccia]) => {
    const p = [], n = roccia ? 420 : 160, c = tinta(roccia ? col : neve ? '#c9d3dc' : STAG === 'autunno' ? '#9a7f4e' : col).multiplyScalar({ notte: .1, tramonto: .6 }[momento] || 1), punta = x => Math.acos(Math.cos(x)) / Math.PI, h = a => roccia ? alto * (.34 + .3 * punta(a * 9 + f) + .22 * punta(a * 20 + f * 2) + .13 * punta(a * 47 + f) + .05 * punta(a * 101)) : alto * (.55 + .3 * Math.sin(a * 5 + f) + .2 * Math.sin(a * 11 + f * 2) + .06 * Math.sin(a * 37 + f)), P = (a, y) => [Math.sin(a) * dist, y, -Math.cos(a) * dist];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; p.push(...P(a, -4), ...P(b, -4), ...P(b, h(b)), ...P(a, -4), ...P(b, h(b)), ...P(a, h(a))); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    const o = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...U, uCol: { value: c }, uV: { value: vel }, uCima: { value: roccia ? new T.Vector2(alto * (neve ? .25 : .7), alto * (neve ? .5 : .92)) : new T.Vector2(1e4, 1e5) }, uBianco: { value: { notte: .05, tramonto: .75 }[momento] || 1 } }, vertexShader: 'varying vec3 vMondo; void main(){ vMondo=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vMondo,1.); }',
      fragmentShader: COMUNE + 'uniform vec3 uCol; uniform float uV,uBianco; uniform vec2 uCima; void main(){ vec3 a=aria(normalize(vMondo)); vec3 k=mix(uCol,vec3(.93,.95,1.)*uBianco,smoothstep(uCima.x,uCima.y,vMondo.y)); gl_FragColor=vec4(mix(a,k,uV*smoothstep(-6.,40.,vMondo.y)),1.);\n#include <colorspace_fragment>\n}' }));
    o.frustumCulled = false; o.renderOrder = 2; lontano.add(o);
  });

  /* Pezzi di canale, riusati in ordine casuale */
  const pezzi = Array.from({ length: PA.numero || 12 }, (_, i) => { const o = PA.pezzo(i, mat); o.userData.i = i; scena.add(o); return o; });
  const scelta = caso(Date.now() & 0xffff); let fila = [], daPonte = 0, zona = -1, resta = 0;
  /* Con le zone si passa da tratti selvaggi a villaggi: [pezzi ammessi, quanti almeno, quanti al massimo] */
  const prossimo = () => {
    if (PA.zone) for (let giri = 0; giri < 10; giri++) {
      if (resta <= 0) { zona = (zona + 1) % PA.zone.length; const [, a, b] = PA.zone[zona]; resta = a + Math.floor(scelta() * (b - a + 1)); }
      const buoni = PA.zone[zona][0].filter(k => !fila.includes(pezzi[k])); if (buoni.length) { resta--; return pezzi[scelta.uno(buoni)]; } resta = 0;
    }
    const liberi = pezzi.filter(o => !fila.includes(o)), ponti = liberi.filter(o => o.userData.i % 6 === 0), altri = liberi.filter(o => o.userData.i % 6);
    daPonte++; if (ponti.length && daPonte > 3) { daPonte = 0; return scelta.uno(ponti); } return scelta.uno(altri);
  };

  /* Ogni tratto può presentarsi anche specchiato: il doppio della varietà senza disegnare nulla in più. Il canale no: il sentiero deve restare dalla stessa parte */
  const gira = o => { o.scale.x = !(PA.canale && o.userData.i >= PA.canale) && scelta() < .5 ? -1 : 1; return o; };

  /* Acqua: riflette davvero la scena, disegnata una seconda volta a bassa risoluzione */
  const specchio = new T.WebGLRenderTarget(256, 256, { type: T.HalfFloatType }); U.uRif.value = specchio.texture;
  const ga = new T.PlaneGeometry(PA.mezzo * 2, 340, 1, 90); ga.rotateX(-Math.PI / 2); ga.translate(0, 0, -150);
  const acqua = new T.Mesh(ga, new T.ShaderMaterial({ uniforms: U, vertexShader: CURVA + 'varying vec3 vPiano; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPiano=w.xyz; w=curva(w); vMondo=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: COMUNE + `uniform sampler2D uRum,uRif; uniform vec2 uRes; uniform float uT,uS,uAcqua,uVel; uniform vec4 uRiva; uniform vec3 uBag; varying vec3 vPiano; void main(){
      vec2 p=vec2(vPiano.x,vPiano.z-uS); vec2 n=texture2D(uRum,p*vec2(.125,.0625)+vec2(uT*.012,uT*.02)).rg+texture2D(uRum,p*vec2(.5,.25)-vec2(uT*.03,uT*.017)).gb-1.;
      /* Increspature fini da vicino e scia a V della nostra prua */
      vec3 v=cameraPosition-vMondo; float d=length(v); v/=d; n+=(texture2D(uRum,p*vec2(1.7,.9)+vec2(uT*.05,-uT*.06)).rg-.5)*.9*exp(-d*.09);
      float sc=abs(vPiano.x)-.12-(vPiano.z+3.3)*.42; n.x+=sign(vPiano.x)*uVel*step(-3.3,vPiano.z)*(.55*exp(-sc*sc*26.)-.35*exp(-(sc+.34)*(sc+.34)*30.));
      vec2 uv=gl_FragCoord.xy/uRes; uv.y=1.-uv.y; uv+=n*vec2(.035,.075)*(.35+.65*exp(-d*.03));
      vec3 rif=texture2D(uRif,clamp(uv,.002,.998)).rgb; float fr=.2+.8*pow(1.-clamp(v.y+n.x*.16+n.y*.1,0.,1.),3.);
      vec3 fondo=mix(vec3(.035,.06,.035),vec3(.07,.075,.035),smoothstep(uRiva.z,uRiva.w,abs(vPiano.x)))*uAcqua; vec3 c=mix(fondo,rif,fr); c*=.45+.55*(1.-smoothstep(uRiva.y,uRiva.x,abs(vPiano.x)));
      vec3 nn=normalize(vec3(n.x*.5,1.,n.y*.5)); c+=uBag*pow(max(dot(reflect(-v,nn),uSole),0.),140.)*.9;
      gl_FragColor=vec4(foschia(c),1.);
      #include <colorspace_fragment>
    }` }));
  acqua.frustumCulled = false; acqua.renderOrder = 1; scena.add(acqua);

  /* La nostra barca e i remi */
  const barca = new T.Group(); scena.add(barca);
  const scafo = (dove, mt) => { const m = new Mucchio(caso(3)); m.asciutto = true; const mog = tinta('#8a4a26'), chiaro = tinta('#c58a4e'), n = 14, w = t => .5 * Math.pow(1 - t, .62), z = t => .9 - t * 4.3, y = t => .36 + t * t * .16;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n;
      for (let k = 0; k < 6; k++) { const u = k / 3 - 1, v = (k + 1) / 3 - 1, q = (t, s) => [w(t) * s, y(t) + .07 * (1 - s * s), z(t)]; const c = (k % 2 ? mog : chiaro.clone().lerp(mog, .45)); if (a > .28) { m.quad(q(a, u), q(a, v), q(b, v), q(b, u), c); } }
      for (const s of [-1, 1]) { const A = [w(a) * s, y(a), z(a)], B = [w(b) * s, y(b), z(b)], C = [w(b) * s * .7, -.05, z(b)], D = [w(a) * s * .7, -.05, z(a)]; s > 0 ? m.quad(A, D, C, B, mog) : m.quad(A, B, C, D, mog);
        const o = .045, E = [A[0] + s * o, A[1] + .05, A[2]], F = [B[0] + s * o, B[1] + .05, B[2]], G = [B[0] - s * o * .6, B[1] + .05, B[2]], H = [A[0] - s * o * .6, A[1] + .05, A[2]]; s > 0 ? m.quad(H, E, F, G, chiaro) : m.quad(E, H, G, F, chiaro);
        if (a <= .28) { const I = [w(a) * s * .8, .02, z(a)], J = [w(b) * s * .8, .02, z(b)]; s > 0 ? m.quad(H, G, J, I, mog.clone().multiplyScalar(.6)) : m.quad(H, I, J, G, mog.clone().multiplyScalar(.6)); } }
    }
    m.scatola(0, .5, -2.95, .03, .16, .03, tinta('#e0b04a')); dove.add(m.oggetto(mt)); };
  scafo(barca, mat);
  const REMI = -1.4; /* dove stanno gli scalmi: più è negativo, più sono verso prua */
  const faiRemi = (dove, mt, dentro = .3) => [-1, 1].map(s => { const m = new Mucchio(caso(4)); m.asciutto = true; const leg = tinta('#d9b27a'), G = new T.CylinderGeometry(.022, .026, 2.2 + dentro, 6); m.forma(G, new T.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * (2.2 - dentro) / 2, 0, 0), leg); m.scatola(s * 2.35, -.085, 0, .62, .17, .025, tinta('#f3efe4')); m.scatola(s * 2.5, -.086, 0, .12, .172, .028, tinta('#b5402f')); const o = m.oggetto(mt); o.position.set(s * .42, .5, REMI); o.rotation.order = 'YZX'; dove.add(o); return o; });
  const asta = (q, a, b, r1, r2, c, lati = 7) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), h = d.length(); q.forma(new T.CylinderGeometry(r2, r1, h, lati), new T.Matrix4().compose(A.add(B).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)), c); };
  const SCALMO = .5, ALTI = .575, remi = faiRemi(barca, mat, .29); remi.forEach((o, i) => { o.position.set((i ? 1 : -1) * SCALMO, ALTI, REMI); });
  /* Chi rema, visto dai suoi occhi, come in un kayak a due remi: mani chiuse sulle impugnature, avambracci, gomiti e braccia che escono dallo schermo. Le gambe non si vedono: sono sotto la tela del pozzetto.
     PRESA: quanto le mani stanno all'interno dello scalmo */
  const PRESA = .22, pelle = tinta('#e3b08c'), blu = tinta('#2d68ad'), bianco = tinta('#f3efe4'), palla = (q, x, y, z, a, h, p, c, giro = 0) => q.forma(new T.SphereGeometry(1, 12, 8), new T.Matrix4().makeRotationX(giro).multiply(new T.Matrix4().makeScale(a, h, p)).setPosition(x, y, z), c, 0, 1, .02);
  const mie = [-1, 1].map(l => {
    const base = new T.Matrix4(), m = new Mucchio(caso(8)), q = new Mucchio(caso(9)), k = new Mucchio(caso(10)), gira = new T.Matrix4().makeRotationY(Math.PI / 2); m.asciutto = q.asciutto = k.asciutto = true;
    for (let i = 0; i < 4; i++) m.forma(new T.TorusGeometry(.04 - .002 * Math.abs(i - 1.5), .0175, 6, 10), base.clone().setPosition((i - 1.5) * .031, 0, 0).multiply(gira), pelle, 0, i % 2 ? 1 : .9, .02);
    palla(m, 0, .036, .05, .066, .034, .07, pelle);
    m.forma(new T.CylinderGeometry(.015, .018, .085, 6), base.clone().makeRotationZ(Math.PI / 2 - l * .35).setPosition(-l * .05, -.012, .045), pelle, 0, .92, .02);
    /* Avambraccio lungo 1, si allunga fino al gomito; il braccio parte dal gomito */
    asta(q, [0, 0, 0], [0, .3, 0], .034, .046, pelle, 10); asta(q, [0, .25, 0], [0, .3, 0], .055, .057, bianco, 12); asta(q, [0, .29, 0], [0, 1, 0], .054, .07, blu, 14);
    palla(k, 0, 0, 0, .071, .071, .071, blu); asta(k, [0, 0, 0], [0, 1, 0], .07, .092, blu, 14);
    const pugno = m.oggetto(mat), avam = q.oggetto(mat), braccio = k.oggetto(mat); pugno.rotation.order = 'YZX'; barca.add(pugno, avam, braccio); return { l, pugno, avam, braccio }; });
  { const m = new Mucchio(caso(12)), ferro = tinta('#8d979c'); m.asciutto = true;
    for (const l of [-1, 1]) {
      asta(m, [l * .3, .4, REMI - .12], [l * SCALMO, ALTI - .03, REMI], .012, .012, ferro, 6); asta(m, [l * .3, .4, REMI + .14], [l * SCALMO, ALTI - .03, REMI], .012, .012, ferro, 6); asta(m, [l * SCALMO, ALTI - .05, REMI], [l * SCALMO, ALTI + .05, REMI], .02, .02, ferro, 8);
    }
    /* Pozzetto ovale chiuso dal paraspruzzi: tela tesa sul bordo, un po' rialzata sopra le gambe, con la maniglia davanti per sganciarla */
    const tela = tinta('#2b3b55'), bordo = tinta('#15191d'), giallo = tinta('#ffd91f'), N = 32, coperta = z => { const t = (.9 - z) / 4.3; return .43 + t * t * .16; };
    const P = (k, i) => { const a = i / N * Math.PI * 2, x = Math.cos(a) * .32 * k, z = -.55 - Math.sin(a) * 1.17 * k; return [x, coperta(z) + .035 + .075 * (1 - k * k) + .035 * (1 - k ** 4) * Math.exp(-((Math.abs(x) - .11) ** 2) / .004), z]; };
    for (let i = 0; i < N; i++) { for (let k = 0; k < 7; k++) m.quad(P(k / 7, i), P((k + 1) / 7, i), P((k + 1) / 7, i + 1), P(k / 7, i + 1), tela); asta(m, P(1, i), P(1, i + 1), .024, .024, bordo, 7); asta(m, P(.93, i), P(.93, i + 1), .008, .008, giallo, 5); }
    { const y = coperta(-1.72) + .05; for (const l of [-1, 1]) asta(m, [l * .045, y + .01, -1.66], [l * .035, y + .055, -1.8], .011, .011, giallo, 6); asta(m, [-.04, y + .055, -1.8], [.04, y + .055, -1.8], .013, .013, giallo, 6); }
    barca.add(m.oggetto(mat)); }
  /* La barca ombra: un allenamento passato. È un kayak come il nostro, con il paraspruzzi, ma ha uno scafo suo: la nostra è disegnata solo per chi ci sta dentro.
     È piena e azzurra, non trasparente: così si legge bene da ogni lato. Chi rema guarda avanti, come noi */
  let om = null;
  if (ombra) {
    const mt = new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: '#5f8fe0', emissiveIntensity: M.notte > .5 ? .3 : .22 }); mt.onBeforeCompile = mat.onBeforeCompile;
    const g = new T.Group(), blu = tinta('#6fa8ff'), scuro = tinta('#3d6fc4'), chiaro = tinta('#eef5ff'), corpo = tinta('#dbe8ff'), m = new Mucchio(caso(3)), n = 18, LU = 4.8;
    const w = t => .36 * Math.pow(Math.sin(Math.PI * Math.min(.995, Math.max(.005, t))), .62), z = t => LU * (.5 - t), y = t => .34 + .2 * Math.pow(Math.abs(2 * t - 1), 2.4), colmo = t => y(t) + .1; m.asciutto = true;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n;
      for (const l of [-1, 1]) { const P = (t, k, h) => [w(t) * l * k, h, z(t)];
        m.quad(P(a, 1, y(a)), P(a, .82, .08), P(b, .82, .08), P(b, 1, y(b)), blu); m.quad(P(a, .82, .08), P(a, .1, -.12), P(b, .1, -.12), P(b, .82, .08), scuro);
        m.quad(P(a, 1.1, y(a) + .035), P(a, .86, y(a) + .035), P(b, .86, y(b) + .035), P(b, 1.1, y(b) + .035), chiaro); m.quad(P(a, 1.1, y(a) + .035), P(a, 1, y(a) - .03), P(b, 1, y(b) - .03), P(b, 1.1, y(b) + .035), chiaro);
        m.quad(P(a, .88, y(a) + .03), [0, colmo(a), z(a)], [0, colmo(b), z(b)], P(b, .88, y(b) + .03), blu); } }
    /* Pozzetto ovale chiuso dal paraspruzzi, con il bordo giallo */
    { const N = 20, P = (k, i) => { const q = i / N * Math.PI * 2, x = Math.cos(q) * .27 * k, zz = .3 - Math.sin(q) * .72 * k, t = .5 - zz / LU; return [x, colmo(t) - .07 * Math.abs(x) / w(t) + .03 + .06 * (1 - k * k), zz]; };
      for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) m.quad(P(k / 3, i), P((k + 1) / 3, i), P((k + 1) / 3, i + 1), P(k / 3, i + 1), tinta('#2b3b55')); asta(m, P(1, i), P(1, i + 1), .022, .022, tinta('#ffd91f'), 5); } }
    /* Una bandierina a poppa, per ritrovarla da lontano */
    m.scatola(0, .5, 2.2, .03, 1.2, .03, chiaro); m.tri([0, 1.7, 2.2], [0, 1.3, 2.2], [.62, 1.5, 2.2], tinta('#ffd91f'));
    g.add(m.oggetto(mt));
    /* Busto e testa si inclinano, le braccia seguono le impugnature dei remi */
    const busto = new T.Group(), bm = new Mucchio(caso(6)), base = new T.Matrix4(); bm.asciutto = true; bm.forma(new T.CylinderGeometry(.19, .14, .52, 9), base.clone().makeScale(1, 1, .68).setPosition(0, .28, 0), corpo); bm.forma(new T.SphereGeometry(.19, 9, 5), base.clone().makeScale(1, .45, .68).setPosition(0, .54, 0), corpo);
    bm.forma(new T.CylinderGeometry(.05, .06, .12, 7), base.clone().setPosition(0, .65, 0), chiaro); bm.forma(new T.IcosahedronGeometry(.125, 1), base.clone().makeScale(.9, 1.1, 1).setPosition(0, .8, 0), chiaro); bm.forma(new T.SphereGeometry(.13, 9, 4, 0, 6.3, 0, 1.45), base.clone().setPosition(0, .83, 0), tinta('#ffd91f'));
    busto.add(bm.oggetto(mt)); g.add(busto);
    const braccia = [-1, 1].map(l => { const q = new Mucchio(caso(7)); q.asciutto = true; q.forma(new T.CylinderGeometry(.035, .05, 1, 6), new T.Matrix4().setPosition(0, .5, 0), corpo); const o = q.oggetto(mt); o.userData.l = l; g.add(o); return o; });
    const remi = faiRemi(g, mt); remi.forEach(o => { o.position.z = -.12; o.position.y = .56; }); scena.add(g); om = { g, busto, braccia, remi, giro: .1, z: -4.6 };
  }
  const cerchi = Array.from({ length: 10 }, () => { const o = new T.Mesh(new T.RingGeometry(.82, 1, 28), new T.MeshBasicMaterial({ color: { notte: '#5f7396', tramonto: '#f0b48c' }[momento] || '#f5f1e4', transparent: true, opacity: 0, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.y = .012; o.visible = false; o.userData.eta = 9; scena.add(o); return o; }); let nc = 0;
  /* Gocce sollevate dalle pale quando entrano ed escono dall'acqua */
  const NG = 36, gp = new Float32Array(NG * 3).fill(-9), gv = new Float32Array(NG * 3), gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(gp, 3)); let ng = 0;
  const gocce = new T.Points(gg, new T.PointsMaterial({ color: { notte: '#7f93b8', tramonto: '#ffd2a8' }[momento] || '#f4fbff', size: .035, transparent: true, opacity: .8, depthWrite: false })); gocce.frustumCulled = false; scena.add(gocce);
  const spruzza = (x, z, quante, forza) => { for (let i = 0; i < quante; i++) { const k = ng++ % NG * 3; gp[k] = x + (Math.random() - .5) * .5; gp[k + 1] = .02; gp[k + 2] = z + (Math.random() - .5) * .15; gv[k] = (Math.random() - .5) * .8; gv[k + 1] = forza * (.4 + Math.random()); gv[k + 2] = (Math.random() - .3) * .9; } };
  /* Anatre che nuotano piano e si spostano al nostro arrivo */
  const anatre = [0, 1].map(k => { const m = new Mucchio(caso(20 + k)); m.asciutto = true; if (PA.animali === 'cigni') { cigno(m, 0, 0); if (k) { cigno(m, .9, .8); for (const q of [[.2, 1.4], [-.3, 1.9], [.5, 2.1]]) cigno(m, ...q, .45); } } else [[0, 0, '#1f5a45'], [.55, .7, '#7a6248'], [-.4, 1.1, '#7a6248']].forEach(q => anatra(m, ...q)); const o = m.oggetto(mat); o.position.set(k || ombra ? 2.2 : -2.1, 0, -40 - k * 75); scena.add(o); return o; });

  /* Neve, petali o foglie portati dal vento */
  const volo = { inverno: [420, '#ffffff', .09, 1.1], primavera: [70, '#f8d3de', .08, .5], autunno: [60, '#d98a2f', .12, .8] }[STAG]; let fiocchi = null;
  if (volo) {
    const p = new Float32Array(volo[0] * 3), rr = caso(9); for (let i = 0; i < volo[0]; i++) { p[i * 3] = rr.tra(-16, 16); p[i * 3 + 1] = rr.tra(0, 10); p[i * 3 + 2] = rr.tra(-34, 0); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    fiocchi = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uPasso: { value: 0 }, uCol: { value: tinta(volo[1]).multiplyScalar({ notte: .3, tramonto: .75 }[momento] || 1) }, uG: { value: volo[2] }, uV: { value: volo[3] } },
      vertexShader: 'uniform float uT,uPasso,uG,uV,uAlt; void main(){ vec3 p=position; p.y=mod(p.y-uT*uV,10.); p.z=mod(p.z+uPasso,34.)-34.; p.x+=sin(uT*.9+position.y*3.+position.z)*.5; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=uG*uAlt/max(1.,-v.z); }',
      fragmentShader: 'uniform vec3 uCol; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(uCol,.85*smoothstep(.5,.25,d));\n#include <colorspace_fragment>\n}' }));
    fiocchi.material.uniforms.uAlt = U.uAlt = { value: 400 }; fiocchi.frustumCulled = false; fiocchi.renderOrder = 5; scena.add(fiocchi);
  }

  /* ---------- Movimento ---------- */
  let s = 0, vel = 0, giro = .2, tempo = 0, dentro = false, W = 0, H = 0, scala = Math.min(devicePixelRatio || 1, 1.75), media = 16, conta = 0, fermo = 0, pari = false;
  function misura() {
    W = el.clientWidth || 1; H = el.clientHeight || 1; R.setPixelRatio(scala); R.setSize(W, H, false); occhio.aspect = W / H; occhio.fov = W < H ? 72 : 56; occhio.updateProjectionMatrix();
    U.uRes.value.set(tela.width, tela.height); if (U.uAlt) U.uAlt.value = tela.height; specchio.setSize(Math.max(64, tela.width >> 1), Math.max(64, tela.height >> 1)); pari = false;
  }
  /* I riflessi si aggiornano un fotogramma sì e uno no: con le increspature non si nota e il telefono lavora meno */
  function disegna() {
    pari = !pari; if (!pari) { R.render(scena, occhio); return; }
    sotto.position.set(occhio.position.x, -occhio.position.y, occhio.position.z); sotto.rotation.set(-occhio.rotation.x, occhio.rotation.y, -occhio.rotation.z, 'YXZ'); sotto.projectionMatrix.copy(occhio.projectionMatrix); sotto.projectionMatrixInverse.copy(occhio.projectionMatrixInverse);
    acqua.visible = barca.visible = gocce.visible = false; if (fiocchi) fiocchi.visible = false; const lunghi = fila.slice(5).filter(o => o.visible); lunghi.forEach(o => { o.visible = false; }); const vv = cerchi.map(o => o.visible); cerchi.forEach(o => { o.visible = false; });
    R.setRenderTarget(specchio); R.render(scena, sotto); R.setRenderTarget(null); acqua.visible = barca.visible = gocce.visible = true; if (fiocchi) fiocchi.visible = true; lunghi.forEach(o => { o.visible = true; }); cerchi.forEach((o, i) => { o.visible = vv[i]; }); R.render(scena, occhio);
  }
  /* Nel canale stretto i cigni non ci stanno: si vedono solo sul fiume */
  const nelCanale = z => { const o = PA.canale && fila[Math.floor((L + testa - z) / L)]; return !!o && o.userData.i >= PA.canale; };
  /* Il primo tratto è alle nostre spalle: dopo pochi metri non si vede più */
  const posa = () => { fila.forEach((o, i) => { o.position.z = L + testa - i * L; }); fila[0].visible = testa < 5; };
  let testa = 0;
  for (let i = 0; i < ATTIVI; i++) fila.push(gira(prossimo()));
  /* Il primo disegno mostra tutto, così ogni pezzo è già pronto nella scheda grafica e non ci sono scatti dopo */
  misura(); posa(); occhio.position.set(0, 1.42, .55); disegna(); pezzi.forEach(o => { o.visible = fila.includes(o); });

  /* fantasma: { d: vogate di vantaggio dell'ombra, colpi: il suo ritmo } */
  const mano = new T.Vector3(), spalla = new T.Vector3(), gomito = new T.Vector3(), su2 = new T.Vector3(), su1 = new T.Vector3(0, 1, 0);
  function passo(dt, colpi, fantasma) {
    dt = Math.min(.1, Math.max(0, dt)); tempo += dt;
    if (el.clientWidth !== W || el.clientHeight !== H) misura();
    if (dt > 0 && dt < .1) { media += (dt * 1000 - media) * .03; conta += dt; }
    /* Se il telefono fatica, si abbassa un po' la nitidezza invece di andare a scatti */
    if (conta > 2.5 && fermo < 7) { conta = 0; if (media > 21 && scala > .7) { scala = Math.max(.7, scala * .85); fermo++; misura(); media = 16; } }
    const passata = giro; if (colpi > 2) giro += dt * colpi / 60; const q = giro % 1, spinge = q < .4;
    vel += (colpi / 22 * 3.1 * (colpi > 2 ? (spinge ? 1.22 : .86) : 0) - vel) * Math.min(1, dt * (colpi > 2 ? 2.2 : .5));
    const ds = Math.max(0, vel) * dt; s += ds; testa += ds;
    if (testa > L) { testa -= L; const via = fila.shift(); via.visible = false; const n = gira(prossimo()); n.visible = true; fila.push(n); }
    posa();
    U.uT.value = tempo % 3600; if (fiocchi) fiocchi.material.uniforms.uPasso.value = s % 34; U.uS.value = s % 64; U.uS2.value = s % 256; U.uVel.value = Math.min(1, vel / 3); U.uCurva.value = PA.curve.reduce((a, [k, w, f]) => a + k * Math.sin(s * w + f), 0);
    lontano.rotation.y = PA.curve.reduce((a, [k, w, f]) => a + 2 * k / w * Math.cos(s * w + f), 0);
    /* Remi: in acqua si spinge, fuori si torna avanti */
    const mor = t => t * t * (3 - 2 * t), voga = (rr, q, giu = 0) => { const spinge = q < .4, a = spinge ? .62 - 1.2 * mor(q / .4) : -.58 + 1.2 * mor((q - .4) / .6), su = spinge ? -.21 : -.21 + .3 * Math.sin((q - .4) / .6 * Math.PI);
      rr.forEach((o, i) => { const l = i ? 1 : -1; o.rotation.set(spinge ? 0 : 1.2 * Math.sin((q - .4) / .6 * Math.PI), l * a, l * (su - giu)); }); };
    voga(remi, q, .03);
    const tende = (o, da, a, lungo) => { o.position.copy(da); su2.copy(a).sub(da); o.scale.set(1, lungo || su2.length(), 1); o.quaternion.setFromUnitVectors(su1, su2.normalize()); };
    mie.forEach(({ l, pugno, avam, braccio }, i) => { const o = remi[i], tira = Math.sin(o.rotation.y * l); pugno.position.set(-l * PRESA, 0, 0).applyEuler(o.rotation).add(o.position); pugno.rotation.set(o.rotation.x * .25, o.rotation.y * .6 + l * .3, o.rotation.z);
      mano.set(0, .035, .085).applyEuler(pugno.rotation).add(pugno.position); gomito.set(l * (.5 + .07 * tira), .66 + .03 * tira, -.79 + .2 * tira); tende(avam, mano, gomito); spalla.set(l * .36, .92, .5); tende(braccio, gomito, spalla); });
    if (om && fantasma) {
      /* Distanze accorciate, così l'ombra resta in vista: alla pari ci sta di fianco, appena più avanti per vederla tutta, poi si allontana sempre meno */
      const f = Math.max(-1e3, Math.min(1e3, fantasma.d)), meta = -4.6 - Math.sign(f) * 40 * (1 - Math.exp(-Math.abs(f) * 4 / 40)); om.z += (meta - om.z) * Math.min(1, dt * 1.6);
      if (fantasma.colpi > 2) om.giro += dt * fantasma.colpi / 60; const p = om.giro % 1; voga(om.remi, p);
      const av = p < .4 ? 1 - mor(p / .4) : mor((p - .4) / .6); om.busto.rotation.x = -.2 + .34 * av; om.busto.position.set(0, .3, .42);
      om.braccia.forEach((o, i) => { const l = o.userData.l; mano.set(-l * .3, 0, 0).applyEuler(om.remi[i].rotation).add(om.remi[i].position); spalla.set(l * .17, .52, 0).applyEuler(om.busto.rotation).add(om.busto.position); o.position.copy(spalla); mano.sub(spalla); o.scale.set(1, mano.length(), 1); o.quaternion.setFromUnitVectors(su1, mano.normalize()); });
      om.g.position.set(-1.6 - .9 * Math.exp(-(om.z * om.z) / 110), Math.sin(tempo * 1.1 + 2) * .012, om.z); om.g.visible = om.z < 5;
    }
    if (spinge && !dentro || !spinge && dentro) for (const l of [-1, 1]) { const o = cerchi[nc++ % cerchi.length], an = spinge ? .62 : -.58; o.position.set(l * (SCALMO + Math.cos(an) * 2.35), .012, REMI - Math.sin(an) * 2.35); o.userData.eta = 0; if (colpi > 2) spruzza(o.position.x, o.position.z, spinge ? 8 : 4, spinge ? 1.5 : .9); }
    for (let i = 0; i < NG * 3; i += 3) if (gp[i + 1] > -1) { gv[i + 1] -= 6 * dt; gp[i] += gv[i] * dt; gp[i + 1] += gv[i + 1] * dt; gp[i + 2] += gv[i + 2] * dt + ds; if (gp[i + 1] < 0) gp[i + 1] = -9; } gg.attributes.position.needsUpdate = true;
    dentro = spinge;
    cerchi.forEach(o => { const e = o.userData.eta += dt * .55; o.visible = e < 1 && colpi > 2; if (o.visible) { o.position.z += ds; o.scale.setScalar(.14 + e * .75); o.material.opacity = .38 * (1 - e); } });
    anatre.forEach((o, i) => { o.position.z += ds - dt * .35; const l = i || om ? 1 : -1; if (o.position.z > -22) o.position.x += (l * 3.3 * PA.lati - o.position.x) * dt * .35; o.position.y = Math.sin(tempo * 2.1 + i) * .012; if (o.position.z > 6) { o.position.z = -150 - scelta() * 120; o.position.x = l * 2; o.userData.via = nelCanale(o.position.z) || nelCanale(o.position.z - 30); } o.visible = !o.userData.via && !nelCanale(o.position.z); });
    /* Dondolio leggero */
    const onda = Math.sin(giro * 6.283) * Math.min(1, vel / 2); barca.position.y = Math.sin(tempo * 1.3) * .012 + onda * .012; barca.rotation.x = onda * .008; barca.rotation.z = Math.sin(tempo * .9) * .012;
    occhio.position.set(Math.sin(tempo * .7) * .02, 1.42 + barca.position.y, .55 + onda * .07); occhio.rotation.set((W > H ? -.09 : -.075) + onda * .003, -U.uCurva.value * 45, barca.rotation.z * .45);
    disegna();
  }
  return {
    passo, remo: () => giro % 1, info: () => ({ fps: Math.round(1000 / media), nitidezza: Math.round(scala / Math.min(devicePixelRatio || 1, 1.75) * 100), triangoli: R.info.render.triangles, oggetti: R.info.memory.geometries, metri: s }),
    chiudi() { scena.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); specchio.dispose(); rum.dispose(); foglie.dispose(); R.dispose(); R.forceContextLoss(); tela.remove(); }
  };
}
