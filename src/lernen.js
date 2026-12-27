'use strict';
/* Schnell-Eingabe: erst sofort speichern, danach in Ruhe im Internet nachschlagen. Gelernt wird im Training. */
const sp = require('./speicher'), hirn = require('./hirn'), internet = require('./internet'), { norm } = require('./text');
const MAX = 20000, MAX_AUTO = 10000, HALBZEIT = 25e3, jetzt = () => new Date().toISOString();
const kurz = (v, max) => typeof v === 'string' ? v.trim().slice(0, max + 1) : '';
const worte = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean))].slice(0, 20).map(x => x.slice(0, 60));

/* Der gelernte Stand eines Eintrags: true heißt "so wie er jetzt dasteht", sonst liegt hier die alte Fassung */
const bild = e => ({ fragen: e.fragen, antwort: e.antwort, bereich: e.bereich, stichworte: e.stichworte || [] });
const gleich = (a, b) => JSON.stringify(bild(a)) === JSON.stringify(bild(b));
const live = d => d.eintraege.filter(e => e.live).map(e => e.live === true ? bild(e) : e.live);
function aendern(x, neu) { if (x.live === true) x.live = bild(x); delete x.suche; delete x.leer; delete x.netz; delete x.auto; delete x.api; Object.assign(x, neu, { neu: true }); }
const zahlen = d => { let suchend = 0, wartend = 0, leer = 0; for (const e of d.eintraege) if (e.suche) suchend++; else if (e.leer) leer++; else if (e.neu) wartend++; return { suchend, wartend, leer }; };

function lesen(b) {
  const fragen = (Array.isArray(b?.fragen) ? b.fragen : [b?.frage]).map(x => kurz(x, 300)).filter(Boolean).slice(0, 12), antwort = kurz(b?.antwort, 4000);
  if (!fragen.length) return { grund: 'Frage fehlt' }; if (fragen.some(x => x.length > 300)) return { grund: 'Frage zu lang' }; if (antwort.length > 4000) return { grund: 'Antwort zu lang' };
  if (!/^[a-z0-9]{8,40}$/.test(b.id || '')) return { grund: 'Kennung fehlt' };
  const stichworte = worte(b.stichworte); return { id: b.id, fragen, antwort, stichworte, bereich: hirn.BEREICHE.includes(b.bereich) ? b.bereich : hirn.bereichVon([...fragen, ...stichworte].join(' ')), ...(antwort && typeof b.auto === 'string' && b.auto && { auto: kurz(b.auto, 60).slice(0, 60) }) };
}
/* Ein ganzer Schwung auf einmal, mit einem einzigen Speichervorgang. Doppelt gesendete Einträge schaden nicht. */
async function schnell(b, api) {
  const liste = Array.isArray(b.eintraege) ? b.eintraege.slice(0, 500) : [], falsch = [], gut = [];
  for (const x of liste) { const e = lesen(x); if (e.grund) falsch.push({ frage: kurz(x?.frage || x?.fragen?.[0], 60), grund: e.grund }); else gut.push(api ? { ...e, auto: undefined, api } : e); }
  return sp.aendere(d => ({ ...einfuegen(d, gut, falsch), ...zahlen(d) }));
}
/* api: Kennung des Schlüssels, über den der Eintrag kam. Ein Programm darf nur ändern, was es selbst eingetragen hat. */
function einfuegen(d, gut, falsch = []) {
    const ids = new Set(d.eintraege.map(e => e.id)), nach = new Map(d.eintraege.map(e => [norm(e.fragen[0]), e])), voll = []; let neu = 0, ersetzt = 0, doppelt = 0, autos = d.eintraege.filter(e => e.auto).length;
    for (const e of gut) {
      if (ids.has(e.id)) continue;
      const k = norm(e.fragen[0]), da = nach.get(k);
      /* Auto-Training überschreibt nie etwas, das schon da ist */
      if (da && (e.auto || e.api && da.api !== e.api && !da.auto)) { doppelt++; continue; }
      if (e.auto && autos >= MAX_AUTO) { voll.push({ frage: e.fragen[0].slice(0, 60), grund: `Mehr als ${MAX_AUTO} Einträge aus dem Auto-Training gehen nicht` }); continue; }
      if (da) { if (e.antwort || !da.antwort) { const { id: _, ...rest } = e; if (!rest.antwort) rest.suche = true; if (!rest.stichworte.length) rest.stichworte = da.stichworte || []; if (!e.antwort || !gleich(da, rest)) aendern(da, rest); ersetzt++; } continue; }
      if (d.eintraege.length >= MAX) { voll.push({ frage: e.fragen[0].slice(0, 60), grund: `Mehr als ${MAX} eigene Antworten gehen nicht` }); continue; }
      const x = { ...e, neu: true, am: jetzt(), ...(e.antwort ? {} : { suche: true }) }; d.eintraege.push(x); ids.add(x.id); nach.set(k, x); neu++; if (x.auto) autos++;
    }
    if (neu + ersetzt) d.log.push({ am: jetzt(), was: `${gut.every(e => e.auto) ? 'Auto-Training' : gut.every(e => e.api) ? 'Lernen über API' : 'Schnell-Eingabe'}: ${neu} neu, ${ersetzt} aktualisiert` });
    return { neu, ersetzt, doppelt, autoVoll: autos >= MAX_AUTO, falsch: [...falsch, ...voll].slice(0, 50) };
}
/* Fragen ohne Antwort in Wikipedia suchen. Ein Aufruf arbeitet höchstens rund 30 Sekunden, der Rest kommt beim nächsten. */
async function nachschlagen() {
  const dran = (await sp.hole(true)).eintraege.filter(e => e.suche).slice(0, 100), fund = new Map(), start = Date.now(); let i = 0, fehler = 0;
  await Promise.all([1, 2, 3].map(async () => {
    while (i < dran.length && Date.now() - start < HALBZEIT && fehler < 6) {
      const e = dran[i++];
      try { const f = await internet.suche(e.fragen[0]) || (e.stichworte?.length ? await internet.suche(e.stichworte.join(' ')) : null); fund.set(e.id, f ? internet.antwort(f) : ''); } catch (x) { fehler++; console.error('[internet]', x.message); }
    }
  }));
  if (!fund.size) return { gefunden: 0, gestoert: fehler > 0, ...zahlen(await sp.hole()) };
  return sp.aendere(d => {
    let gefunden = 0;
    for (const e of d.eintraege) if (e.suche && fund.has(e.id)) { const a = fund.get(e.id); delete e.suche; if (a) { e.antwort = a; e.neu = true; e.netz = true; gefunden++; } else e.leer = true; }
    d.log.push({ am: jetzt(), was: `Internet: ${gefunden} Antworten gefunden, ${fund.size - gefunden} ohne Fund` });
    return { gefunden, gestoert: fehler > 0, ...zahlen(d) };
  });
}
/* Gelerntes Wissen laden, falls diese Server-Instanz den neuesten Trainingsstand noch nicht hat, danach
   lernen: das Netz mit allen eigenen Einträgen neu trainieren und den Stand speichern. zeile meldet den Fortschritt. */
let ladend = null;
async function bereit(d) { if (d.training.stand === hirn.stand()) return; if (!ladend) ladend = hirn.trainiere(live(d), d.training.stand).finally(() => { ladend = null; }); await ladend; }
async function trainiere(d, zeile) {
  await bereit(d); const stand = require('crypto').randomBytes(8).toString('hex'), beginn = Date.now(), dran = new Map(d.eintraege.filter(e => e.antwort).map(e => [e.id, bild(e)]));
  const erg = await hirn.trainiere([...dran.values()], stand, zeile), t = { am: jetzt(), stand, ms: Date.now() - beginn, ...erg };
  await sp.aendere(x => { for (const e of x.eintraege) { const g = dran.get(e.id); if (!g) continue; if (gleich(e, g)) { e.live = true; e.neu = false; } else e.live = g; } x.training = t; x.trainings.push(t); x.log.push({ am: jetzt(), was: `Training: ${erg.eintraege} eigene Antworten, Treffer ${Math.round(erg.vorher * 100)} auf ${Math.round(erg.nachher * 100)} Prozent` }); });
  return t;
}
module.exports = { MAX, MAX_AUTO, bereit, trainiere, einfuegen, schnell, nachschlagen, worte, bild, gleich, live, aendern, zahlen };
