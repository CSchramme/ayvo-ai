'use strict';
/* Das Gehirn: sucht zu einer Frage die passende gelernte Antwort.
   Netz (worum geht es?) + Suchindex (welche Antwort passt?) + Rechner (was kann man ausrechnen?) */
const fs = require('fs'), path = require('path');
const { norm, woerter, merkmale, hash, FUELL, HALB, SCHLUESSEL } = require('./text');
const { Netz, zufall } = require('./netz');
const { mathe, einheiten, datum, befehl } = require('./rechnen');
const DIR = path.join(__dirname, '..', 'modell');
const GRENZE = 0.6, MAX_FEIN = 3000;
const BEREICHE = ['ayvo', 'smarthome', 'alltag', 'schreiben', 'lernen', 'kochen', 'gesundheit', 'technik', 'programmieren', 'geld', 'smalltalk'];

let S = null;
function laden() {
  if (S) return S;
  const roh = n => fs.readFileSync(path.join(DIR, n)), als = (T, n) => new T(new Uint8Array(roh(n)).buffer);
  const meta = JSON.parse(roh('meta.json')), vokabel = roh('vokabel.txt').toString().split('\n'), basis = roh('netz.bin');
  S = { meta, basis, netz: Netz.laden(meta, basis), vokabel, nr: new Map(vokabel.map((w, i) => [w, i])), start: als(Uint32Array, 'start.bin'), posten: als(Uint32Array, 'posten.bin'), ab: als(Uint32Array, 'ab.bin'), fragen: als(Uint32Array, 'fragen.bin'), themen: als(Uint8Array, 'themen.bin'), laenge: als(Float32Array, 'laenge.bin'), texte: roh('antworten.txt'), eigen: neuEigen(), punkte: null };
  S.punkte = new Float32Array(S.fragen.length);
  S.nachLaenge = []; vokabel.forEach((w, i) => (S.nachLaenge[w.length] = S.nachLaenge[w.length] || []).push(i));
  return S;
}
const neuEigen = () => ({ stand: '', docs: [], liste: new Map(), eintraege: 0 });
const fuell = w => FUELL.has(w) ? 0.12 : HALB.has(w) ? 0.45 : 1;
const gewicht = w => { const i = S.nr.get(w); return (i === undefined ? 1.4 : 1) * Math.log(1 + S.fragen.length / (i === undefined ? 1 : S.start[i + 1] - S.start[i])) * fuell(w); };

/* Abstand zweier Wörter in Tippfehlern (Buchstabe fehlt, zu viel, falsch oder vertauscht) */
function abstand(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return 9;
  let vv = null, v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const z = [i]; let min = i;
    for (let j = 1; j <= b.length; j++) { let k = Math.min(v[j] + 1, z[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) k = Math.min(k, vv[j - 2] + 1); z.push(k); if (k < min) min = k; }
    if (min > max) return 9; vv = v; v = z;
  }
  return v[b.length];
}
function korrigiere(w) {
  if (w.length < 4 || w.length > 30 || /\d/.test(w)) return w;
  const max = w.length > 7 ? 2 : 1; let best = w, d = max + 1, h = 0;
  const pruefe = (x, n) => { const k = abstand(w, x, max) + (x[0] === w[0] ? 0 : 0.5); if (k < d || k === d && n > h) { best = x; d = k; h = n; } };
  for (const x of S.eigen.liste.keys()) pruefe(x, 1e6);
  for (let l = w.length - max; l <= w.length + max; l++) for (const i of S.nachLaenge[l] || []) pruefe(S.vokabel[i], S.start[i + 1] - S.start[i]);
  return best;
}
function zerlege(frage) {
  const w = [...new Set(woerter(frage).slice(0, 40))].map(x => ({ x, g: gewicht(x) }));
  for (const t of w) if (!S.nr.has(t.x) && !S.eigen.liste.has(t.x) && !FUELL.has(t.x)) { const k = korrigiere(t.x); if (k !== t.x) { t.x = k; t.g = gewicht(k) * 0.9; } }
  return w;
}
const enthaelt = (nr, id) => { let a = S.start[nr], b = S.start[nr + 1] - 1; while (a <= b) { const m = a + b >> 1, v = S.posten[m]; if (v === id) return true; if (v < id) a = m + 1; else b = m - 1; } return false; };

/* Eigenes, im Admin-Panel trainiertes Wissen */
function sucheEigen(w) {
  const p = new Map(), summe = w.reduce((s, t) => s + t.g, 0); let best = null;
  for (const t of w) for (const id of new Set(S.eigen.liste.get(t.x))) p.set(id, (p.get(id) || 0) + t.g);
  /* Bonus, wenn alle Wörter der Frage vorkommen. Nicht, wenn das auf viele Antworten zutrifft. */
  const voll = new Set(); for (const [id, s] of p) if (s > 0.93 * summe) voll.add(S.eigen.docs[id].a);
  for (const [id, s] of p) { const d = S.eigen.docs[id], wert = Math.min(1, 2 * s / (summe + d.l) + (voll.size < 4 && s > 0.93 * summe ? 0.2 : 0)); if (!best || wert > best.wert) best = { wert, d }; }
  return best;
}
/* Die paar eigenen Einträge, die am ehesten zur Frage passen. Das große Modell bekommt sie mit. */
function umfeld(frage, vorher) {
  laden(); const w = zerlege(vorher ? frage + ' ' + vorher : frage).filter(t => !FUELL.has(t.x)), p = new Map(), summe = w.reduce((s, t) => s + t.g, 0), je = new Map();
  for (const t of w) for (const id of new Set(S.eigen.liste.get(t.x))) p.set(id, (p.get(id) || 0) + t.g);
  for (const [id, s] of p) { const d = S.eigen.docs[id], wert = 2 * s / (summe + d.l); if (wert > 0.2 && wert > (je.get(d.a)?.wert || 0)) je.set(d.a, { wert, frage: d.q, antwort: d.a }); }
  return [...je.values()].sort((a, b) => b.wert - a.wert).slice(0, 6).map(({ frage: q, antwort }) => ({ frage: q, antwort }));
}
function sucheBasis(w, thema, text) {
  const p = thema.p, wort = wortfrage(text), K = S.meta.klassen;
  const { start, posten, punkte, laenge, nr } = S, summe = w.reduce((s, t) => s + t.g, 0), beruehrt = [], spaeter = [], nurFuell = w.every(t => FUELL.has(t.x));
  for (const t of w) { const i = nr.get(t.x); if (i === undefined) continue; if (nurFuell ? false : FUELL.has(t.x)) { spaeter.push({ i, g: t.g }); continue; } for (let k = start[i]; k < start[i + 1]; k++) { const id = posten[k]; if (!punkte[id]) beruehrt.push(id); punkte[id] += t.g; } }
  const muss = w.filter(t => SCHLUESSEL.has(t.x) && nr.has(t.x)).map(t => nr.get(t.x)), top = [];
  for (const id of beruehrt) { let v = 2 * punkte[id] / (summe + laenge[id]) + 0.12 * p[S.themen[id]]; const m = punkte[id]; punkte[id] = 0; if (v > 0.3 && (top.length < 30 || v > top[29].v)) { top.push({ id, v, m }); top.sort((a, b) => b.v - a.v); if (top.length > 30) top.pop(); } }
  for (const t of top) for (const f of spaeter) if (enthaelt(f.i, t.id)) t.v += 2 * f.g / (summe + laenge[t.id]);
  for (const t of top) for (const m of muss) if (!enthaelt(m, t.id)) t.v *= 0.6;
  for (const t of top) {
    const k = K[S.themen[t.id]], h = HINWEIS[k]; if (h && !h.test(text)) t.v *= 0.6;
    if (BEREICHE.includes(k) && !nurFuell && t.m < (k === thema.typ && thema.sicher > 0.8 ? 0.55 : 0.75) * w.reduce((s, x) => s + (FUELL.has(x.x) ? 0 : x.g), 0)) t.v *= 0.6;
    if (k === 'smalltalk') t.v -= 0.12; else if (BEREICHE.includes(k) && k === thema.typ && thema.sicher > 0.8) t.v += 0.08;
  }
  top.sort((a, b) => b.v - a.v || a.id - b.id);
  return (wort ? top : top.filter(t => !SPRACHE.has(S.meta.klassen[S.themen[t.id]])))[0] || null;
}

/* Wörterbuch-Antworten nur, wenn wirklich nach einem Wort gefragt wird */
const SPRACHE = new Set(['englisch', 'franzoesisch', 'spanisch', 'deutsch']);
const wortfrage = n => /\b(englische?n?s?|franzoesische?n?s?|spanische?n?s?|deutsche?n?s?|uebersetz\w*)\b/.test(n) || !/\b(mein|dein|sein|ihr|unser)e?[mnrs]?\b/.test(n) && /^was (heisst|bedeutet|bedeuten) (das wort )?\S+( \S+)?$/.test(n);

/* Kurze Fakten nur, wenn auch danach gefragt wird ("Wie heißt meine Mutter" ist keine Artikel-Frage) */
const HINWEIS = { artikel: /\b(artikel|geschlecht|(der|die|das) (oder |und )?(der|die|das))\b/, stadt: /\b(wo|einwohner\w*|bevoelkerung|land|leben|liegt|menschen)\b|^\S+$/, element: /\b(symbol|ordnungszahl|element|chemi\w*)\b|^\S+$/ };

const NOT = /\b(suizid|selbstmord|mich umbringen|mir das leben nehmen|nicht mehr leben|will sterben|moechte sterben|mich (selbst )?(verletzen|ritzen))\b/;
const NOTTEXT = 'Das klingt sehr schwer, und es ist gut, dass du es aussprichst. Du musst da nicht allein durch.\n\nBitte rede jetzt mit einem Menschen:\n- Telefonseelsorge, Tag und Nacht, kostenlos: **0800 1110111** oder **116 123**\n- Kinder- und Jugendtelefon: **116 111**\n- Bei akuter Gefahr: **112**';

function antworte(frage, vorher) {
  laden(); frage = String(frage).slice(0, 1000).trim().replace(/^(hey|hi|hallo|ok|okay)?[\s,]*ayvo[\s,:!]+(?=\S)/i, '');
  const n = norm(frage), fertig = (antwort, bereich, sicherheit, quelle, mehr) => ({ antwort, bereich, sicherheit: Math.round(Math.min(sicherheit, 1) * 100) / 100, quelle, ...mehr });
  if (NOT.test(n)) return fertig(NOTTEXT, 'gesundheit', 1, 'regel');
  let w = zerlege(frage);
  /* Nachfrage wie "und von Spanien?": letzte Frage nehmen, wichtigstes Wort austauschen */
  if (vorher && /^(und|auch)\b/.test(n) && w.length <= 5) {
    const neu = w.filter(t => !FUELL.has(t.x)), alt = zerlege(vorher).sort((a, b) => b.g - a.g);
    if (neu.length) { const raus = SCHLUESSEL.has(neu[0].x) ? alt.find(t => SCHLUESSEL.has(t.x)) : alt.find(t => !SCHLUESSEL.has(t.x)); w = [...alt.filter(t => t !== raus), ...neu]; frage = w.map(t => t.x).join(' '); }
  }
  const thema = S.netz.thema(frage), e = sucheEigen(w);
  if (e && e.wert >= 0.7) return fertig(e.d.a, e.d.b, e.wert, 'eigen');
  let x;
  if ((x = mathe(frage))) return fertig(x, 'rechnen', 1, 'rechner');
  if ((x = einheiten(frage))) return fertig(x, 'einheit', 1, 'rechner');
  if ((x = datum(frage))) return fertig(x, 'datum', 1, 'rechner');
  if (thema.typ === 'steuern' && (x = befehl(frage))) return fertig(x.text, 'steuern', thema.sicher, 'regel', { aktion: x.aktion });
  const b = sucheBasis(w, thema, norm(frage)), wert = b ? b.v : 0, grenze = GRENZE + (thema.typ === 'offen' ? 0.25 * thema.sicher : 0);
  if (e && e.wert >= 0.6 && e.wert >= wert) return fertig(e.d.a, e.d.b, e.wert, 'eigen');
  if (wert >= grenze) { const a = S.fragen[b.id]; return fertig(S.texte.toString('utf8', S.ab[a], S.ab[a + 1]), S.meta.klassen[S.themen[b.id]], wert, 'startwissen'); }
  return fertig(thema.typ === 'offen' ? 'Freie Texte, Pläne oder aktuelle Neuigkeiten kann ich allein noch nicht. Ich antworte mit dem, was ich gelernt habe: Wissen, Übersetzungen, Rechnen und Alltagstipps.' : 'Das weiß ich noch nicht. Ich habe mir die Frage gemerkt, damit man mich darauf trainieren kann.', thema.typ, wert, 'keine');
}

/* Training: neue Einträge aufnehmen und das Netz mit ihnen weiter lernen lassen.
   Immer vom Grundnetz aus und mit festem Zufall, so entsteht auf jedem Server dasselbe Ergebnis. */
async function trainiere(eintraege, stand, melde) {
  laden();
  const neu = neuEigen(); neu.stand = stand; neu.eintraege = eintraege.length;
  const dazu = (e, w, extra) => { if (!w.length) return; const id = neu.docs.push({ a: e.antwort, b: e.bereich, q: e.fragen[0], l: 0, w }) - 1; for (const x of new Set([...w, ...extra])) { const l = neu.liste.get(x); if (l) l.push(id); else neu.liste.set(x, [id]); } };
  /* Stichwörter helfen beim Finden. Gehört ein Stichwort nur zu einer Antwort, reicht es sogar allein. */
  const anzahl = new Map(); for (const e of eintraege) for (const s of new Set((e.stichworte || []).map(norm))) anzahl.set(s, (anzahl.get(s) || 0) + 1);
  for (const e of eintraege) {
    const st = (e.stichworte || []).map(s => [...new Set(woerter(s))]), extra = st.flat().filter(x => !FUELL.has(x));
    for (const q of e.fragen) dazu(e, [...new Set(woerter(q))], extra);
    (e.stichworte || []).forEach((s, i) => { if (anzahl.get(norm(s)) === 1 && st[i].some(x => !FUELL.has(x))) dazu(e, st[i], []); });
  }
  const alt = S.eigen; for (const d of neu.docs) d.l = d.w.reduce((s, x) => s + gewicht(x), 0);
  const r = zufall(7), alle = eintraege.flatMap(e => e.fragen.map(q => ({ q, e }))), pr = alle.length > 200 ? Array.from({ length: 200 }, () => alle[Math.floor(r() * alle.length)]) : alle;
  const wackel = q => { const w = q.split(/\s+/); if (w.length > 4) w.splice(Math.floor(r() * w.length), 1); const s = w.join(' ').toLowerCase(), i = 1 + Math.floor(r() * Math.max(1, s.length - 2)); return s.length > 8 ? s.slice(0, i) + s.slice(i + 1) : s; };
  const test = pr.map(p => [wackel(p.q), p.e.antwort]), treffer = () => test.length ? test.filter(([q, a]) => antworte(q).antwort === a).length / test.length : 1;
  const vorher = melde ? treffer() : 0;
  const netz = Netz.laden(S.meta, S.basis), proben = [];
  /* Bei sehr vielen Fragen vorher auslosen, sonst dauert der Start unnötig lange */
  const dran = [...alle]; if (dran.length * 3 > MAX_FEIN * 2) { for (let i = 0; i < 2000; i++) { const j = i + Math.floor(r() * (dran.length - i)); [dran[i], dran[j]] = [dran[j], dran[i]]; } dran.length = 2000; }
  for (const { q, e } of dran) { const z = S.meta.klassen.indexOf(e.bereich); if (z >= 0) for (const s of [q, wackel(q), wackel(q)]) proben.push({ f: merkmale(s, netz.eimer), z }); }
  while (proben.length > MAX_FEIN) proben.splice(Math.floor(r() * proben.length), 1);
  for (let runde = 1; runde <= 6 && proben.length; runde++) {
    let v = 0; for (let i = proben.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [proben[i], proben[j]] = [proben[j], proben[i]]; }
    for (const p of proben) v += netz.lerne(p.f, p.z, 0.08);
    if (melde) { melde({ runde, von: 6, fehler: +(v / proben.length).toFixed(4) }); await new Promise(f => setImmediate(f)); }
  }
  S.netz = netz; S.eigen = neu;
  const erg = { vorher, nachher: melde ? treffer() : 0, eintraege: eintraege.length, proben: proben.length };
  if (melde && !stand) S.eigen = alt;
  return erg;
}
/* Bereich erraten, damit man ihn bei der Schnell-Eingabe nicht auswählen muss */
const bereichVon = text => { const t = laden().netz.thema(text).typ; return BEREICHE.includes(t) ? t : 'alltag'; };
module.exports = { laden, bereichVon, umfeld, antworte, trainiere, BEREICHE, stand: () => laden().eigen.stand, meta: () => laden().meta, hash };
