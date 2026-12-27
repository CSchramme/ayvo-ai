'use strict';
/* Kleines neuronales Netz, komplett selbst gebaut (keine fremde KI-Bibliothek):
   Merkmale -> Mittelwert ihrer Vektoren (verborgene Schicht) -> Softmax über die Themen.
   Gelernt wird mit Gradientenabstieg (SGD). */
const { merkmale } = require('./text');

class Netz {
  constructor(klassen, eimer, breite) {
    this.klassen = klassen; this.eimer = eimer; this.breite = breite;
    this.E = new Float32Array(eimer * breite); this.A = new Float32Array(klassen.length * breite); this.b = new Float32Array(klassen.length);
    this.h = new Float32Array(breite); this.p = new Float32Array(klassen.length);
  }
  get parameter() { return this.E.length + this.A.length + this.b.length; }
  start(zufall) { for (let i = 0; i < this.E.length; i++) this.E[i] = (zufall() - 0.5) / this.breite; }
  vor(f) {
    const { E, A, b, h, p, breite: D } = this, C = p.length;
    h.fill(0);
    for (const x of f) { const o = x * D; for (let d = 0; d < D; d++) h[d] += E[o + d]; }
    const n = f.length || 1; for (let d = 0; d < D; d++) h[d] /= n;
    let max = -1e9;
    for (let c = 0; c < C; c++) { let s = b[c]; const o = c * D; for (let d = 0; d < D; d++) s += A[o + d] * h[d]; p[c] = s; if (s > max) max = s; }
    let z = 0; for (let c = 0; c < C; c++) z += p[c] = Math.exp(p[c] - max);
    for (let c = 0; c < C; c++) p[c] /= z;
    return p;
  }
  /* Ein Lernschritt: Fehler berechnen und alle beteiligten Gewichte ein Stück verbessern */
  lerne(f, ziel, rate) {
    if (!f.length) return 0;
    const { E, A, b, h, breite: D } = this, p = this.vor(f), C = p.length, g = new Float32Array(D);
    const verlust = -Math.log(Math.max(p[ziel], 1e-9));
    for (let c = 0; c < C; c++) {
      const e = p[c] - (c === ziel ? 1 : 0), o = c * D;
      if (Math.abs(e) < 1e-5) continue;
      for (let d = 0; d < D; d++) { g[d] += e * A[o + d]; A[o + d] -= rate * e * h[d]; }
      b[c] -= rate * e;
    }
    const r = rate / f.length;
    for (const x of f) { const o = x * D; for (let d = 0; d < D; d++) E[o + d] -= r * g[d]; }
    return verlust;
  }
  thema(text) {
    const p = this.vor(merkmale(text, this.eimer)); let k = 0;
    for (let c = 1; c < p.length; c++) if (p[c] > p[k]) k = c;
    return { typ: this.klassen[k], sicher: p[k], p };
  }
  packen() { return Buffer.concat([this.E, this.A, this.b].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))); }
  static laden(meta, buf) {
    const n = new Netz(meta.klassen, meta.eimer, meta.breite), alle = new Float32Array(new Uint8Array(buf).buffer);
    let o = 0; for (const k of ['E', 'A', 'b']) { n[k].set(alle.subarray(o, o + n[k].length)); o += n[k].length; }
    return n;
  }
}
/* Zufall mit festem Startwert: gleiches Training ergibt immer dasselbe Netz */
function zufall(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
module.exports = { Netz, zufall };
