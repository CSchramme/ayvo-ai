'use strict';
/* Baut das Wissen, trainiert das neuronale Netz und schreibt alles nach modell/.
   Läuft bei jedem Hochladen automatisch (npm run build), dauert etwa eine Minute. */
const fs = require('fs'), path = require('path');
const { woerter, merkmale, FUELL, HALB } = require('../src/text');
const { Netz, zufall } = require('../src/netz');
const wissen = require('./wissen-bauen')();
const ziel = path.join(__dirname, '..', 'modell'), r = zufall(12), wahl = a => a[Math.floor(r() * a.length)];
fs.mkdirSync(ziel, { recursive: true });
if (wissen.length < 100000) throw new Error('Zu wenig Antworten: ' + wissen.length);

/* 1. Übungssätze: dieselbe Frage in vielen Formulierungen */
const M = {
  englisch: ['was heißt # auf englisch', 'wie sagt man # auf englisch', 'übersetze # ins englische', '# auf englisch', 'englisches wort für #', '# englisch', 'was ist # in englisch'],
  deutsch: ['was heißt # auf deutsch', 'was bedeutet #', 'übersetze # ins deutsche', '# auf deutsch', 'was heißt #', 'was bedeutet das englische wort #', '# deutsch'],
  artikel: ['heißt es der die oder das #', 'der die oder das #', 'welcher artikel gehört zu #', 'artikel von #', 'welches geschlecht hat #', 'sagt man der oder das #'],
  hauptstadt: ['was ist die hauptstadt von #', 'hauptstadt #', 'wie heißt die hauptstadt von #', 'welche hauptstadt hat #', 'nenn mir die hauptstadt von #'],
  waehrung: ['welche währung hat #', 'währung in #', 'womit bezahlt man in #', 'welches geld nutzt man in #'], sprache: ['welche sprache spricht man in #', 'sprache in #', 'was spricht man in #', 'amtssprache von #'],
  flaeche: ['wie groß ist #', 'fläche von #', 'wie viele quadratkilometer hat #'], nachbarlaender: ['welche nachbarländer hat #', 'an welche länder grenzt #', 'nachbarn von #'],
  vorwahl: ['welche vorwahl hat #', 'vorwahl #', 'telefonvorwahl von #'], domain: ['welche domain hat #', 'internet endung von #'], kontinent: ['auf welchem kontinent liegt #', 'kontinent von #', 'liegt # in europa'],
  einwohner: ['wie viele einwohner hat #', 'einwohnerzahl von #', 'wie viele menschen leben in #'], stadt: ['wo liegt #', 'wie viele einwohner hat #', 'in welchem land liegt #', 'wo ist #', 'einwohner von #'],
  element: ['welches symbol hat #', 'ordnungszahl von #', 'chemisches element #', 'symbol für #'], css: ['was macht die css eigenschaft #', 'css #', 'wie benutze ich # in css'], http: ['was bedeutet http #', 'fehler #', 'http status #', 'statuscode #']
};
M.franzoesisch = M.englisch.map(s => s.replace('englisches', 'französisches').replace('englische', 'französische').replace('englisch', 'französisch').replace('französischs', 'französisches'));
M.spanisch = M.englisch.map(s => s.replace('englisches', 'spanisches').replace('englische', 'spanische').replace('englisch', 'spanisch'));
const OFFEN = ['schreib mir eine geschichte über #', 'erfinde ein gedicht über #', 'schreibe einen aufsatz über #', 'mach mir eine website über #', 'programmiere mir eine app für #', 'fasse den text zusammen #', 'verbessere diesen text # #', 'schreib einen tiktok text über #', 'was hältst du von #', 'plane mir eine reise nach #', 'erstelle einen plan für #', 'schreibe code der # und # sortiert', 'wer hat gestern gegen # gewonnen', 'was gibt es neues über #', 'diskutiere vor und nachteile von #', 'entwirf ein logo für #'];
const RECHNEN = ['was ist % + %', '% mal %', '% * %', 'wie viel ist % geteilt durch %', '% prozent von %', 'rechne % minus % aus', 'wurzel aus %', '% / %', '(% + %) * %', '% hoch %', 'wie viel sind % % von %'];
const EINHEIT = ['wie viel sind % km in meilen', '% kg in gramm', 'rechne % celsius in fahrenheit um', '% liter in ml', '% cm in zoll', 'wie viele minuten sind % stunden', '% meter in fuß', '% gb in mb', '% kmh in ms'];
const DATUM = ['wie spät ist es', 'welcher tag ist heute', 'welches datum haben wir', 'wie viel uhr ist es', 'wie viele tage bis weihnachten', 'wann ist ostern', 'welcher wochentag war der %.%.%', 'wie viele tage bis zum %.%.', 'uhrzeit', 'datum heute', 'wann ist silvester'];
const RAUM = ['wohnzimmer', 'küche', 'schlafzimmer', 'bad', 'flur', 'büro', 'kinderzimmer', 'überall'];
const STEUERN = ['mach das licht im @ an', 'licht @ aus', 'schalte die lampe im @ ein', 'stell die heizung im @ auf % grad', 'rollladen @ hoch', 'mach die rollläden im @ runter', 'licht auf % prozent', 'schalte den fernseher aus', 'dimme das licht im @ auf %', 'mach alles aus', 'heizung auf % grad'];
const HOEFLICH = ['', '', '', '', 'kannst du mir sagen ', 'bitte ', 'hey ayvo ', 'ich wollte fragen ', 'sag mal ', 'weißt du '];
const proK = {}; for (const e of wissen) (proK[e.k] = proK[e.k] || []).push(e);
const dinge = proK.artikel.map(e => e.a.match(/\*\*(?:der|die|das) ([^*]+)\*\*/)[1]);
const ding = (k, e) => ['englisch', 'franzoesisch', 'spanisch', 'deutsch', 'artikel', 'element', 'css'].includes(k) ? (e.a.match(/\*\*(?:(?:der|die|das) )?([^*]+)\*\*/) || [, ''])[1] : k === 'http' ? e.a.match(/\d{3}/)[0] : wahl(e.q).split(' ').slice(k === 'stadt' ? 2 : -1).join(' ').replace(/^(viele Einwohner hat|welchem Land liegt|Land liegt|Einwohner hat|liegt) /, '');
const zahlW = () => String(Math.floor(r() ** 3 * 5000) + (r() < 0.2 ? '.5' : ''));
const tipp = s => { if (r() > 0.25 || s.length < 6) return s; const i = 1 + Math.floor(r() * (s.length - 2)); return r() < 0.5 ? s.slice(0, i) + s.slice(i + 1) : s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); };
const fuelle = s => s.replace(/#/g, () => wahl(dinge)).replace(/%/g, zahlW).replace(/@/g, () => wahl(RAUM));
const satz = (s, k) => [tipp(wahl(HOEFLICH) + s), k];
const proben = [];
for (const k in M) { const n = k === 'stadt' ? 9000 : ['englisch', 'deutsch', 'franzoesisch', 'spanisch', 'artikel'].includes(k) ? 12000 : 2500; for (let i = 0; i < n; i++) proben.push(satz(wahl(M[k]).replace('#', ding(k, wahl(proK[k]))), k)); }
for (const [k, l] of [['offen', OFFEN], ['rechnen', RECHNEN], ['einheit', EINHEIT], ['datum', DATUM], ['steuern', STEUERN]]) for (let i = 0; i < 6000; i++) proben.push(satz(fuelle(wahl(l)), k));
for (const e of wissen) if (e.kern) for (const q of e.q) for (let i = 0; i < 30; i++) { let w = q.split(' '); if (w.length > 3 && r() < 0.4) w.splice(Math.floor(r() * w.length), 1); proben.push(satz(w.join(' '), e.k)); }

/* 2. Netz trainieren, 5 Prozent der Sätze bleiben zum Prüfen draußen */
const klassen = [...new Set(proben.map(p => p[1]))], EIMER = 32768, BREITE = 32;
const daten = proben.map(([t, k]) => ({ f: merkmale(t, EIMER), z: klassen.indexOf(k) }));
for (let i = daten.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [daten[i], daten[j]] = [daten[j], daten[i]]; }
const pruef = daten.splice(0, Math.floor(daten.length * 0.05)), netz = new Netz(klassen, EIMER, BREITE), verlauf = [];
netz.start(r);
const quote = () => pruef.filter(d => { const p = netz.vor(d.f); let k = 0; for (let c = 1; c < p.length; c++) if (p[c] > p[k]) k = c; return k === d.z; }).length / pruef.length;
const RUNDEN = 5;
for (let e = 0; e < RUNDEN; e++) {
  let v = 0; daten.forEach((d, i) => { v += netz.lerne(d.f, d.z, 0.5 * (1 - (e + i / daten.length) / RUNDEN) + 0.02); });
  verlauf.push({ runde: e + 1, fehler: +(v / daten.length).toFixed(4), quote: +quote().toFixed(4) });
  console.log('Runde', e + 1, verlauf[e]);
}
fs.writeFileSync(path.join(ziel, 'netz.bin'), netz.packen());

/* 3. Suchindex: welches Wort kommt in welcher Frage vor */
const fragen = [], liste = new Map();
wissen.forEach((e, a) => { for (const q of e.q) { const id = fragen.length, w = [...new Set(woerter(q))]; fragen.push({ a, k: klassen.indexOf(e.k), w }); for (const x of w) { const l = liste.get(x); if (l) l.push(id); else liste.set(x, [id]); } } });
const vokabel = [...liste.keys()], N = fragen.length, idf = x => Math.log(1 + N / liste.get(x).length) * (FUELL.has(x) ? 0.12 : HALB.has(x) ? 0.45 : 1);
const start = new Uint32Array(vokabel.length + 1), posten = []; vokabel.forEach((w, i) => { start[i] = posten.length; for (const id of liste.get(w)) posten.push(id); }); start[vokabel.length] = posten.length;
const texte = wissen.map(e => Buffer.from(e.a)), ab = new Uint32Array(texte.length + 1); texte.forEach((t, i) => { ab[i + 1] = ab[i] + t.length; });
const schreib = (n, a) => fs.writeFileSync(path.join(ziel, n), Buffer.from(a.buffer, a.byteOffset, a.byteLength));
schreib('start.bin', start); schreib('posten.bin', Uint32Array.from(posten)); schreib('ab.bin', ab);
schreib('fragen.bin', Uint32Array.from(fragen, f => f.a)); schreib('themen.bin', Uint8Array.from(fragen, f => f.k)); schreib('laenge.bin', Float32Array.from(fragen, f => f.w.reduce((s, x) => s + idf(x), 0)));
fs.writeFileSync(path.join(ziel, 'antworten.txt'), Buffer.concat(texte)); fs.writeFileSync(path.join(ziel, 'vokabel.txt'), vokabel.join('\n'));
const bereiche = {}; for (const e of wissen) bereiche[e.k] = (bereiche[e.k] || 0) + 1;
fs.writeFileSync(path.join(ziel, 'meta.json'), JSON.stringify({ version: '1.0', stand: new Date().toISOString(), klassen, eimer: EIMER, breite: BREITE, parameter: netz.parameter, proben: daten.length, antworten: wissen.length, fragen: N, bereiche, verlauf }));
console.log(`Fertig: ${wissen.length} Antworten, ${N} Fragen, ${vokabel.length} Wörter, ${netz.parameter} Gewichte`);
