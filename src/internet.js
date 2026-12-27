'use strict';
/* Internet: sucht in der deutschen Wikipedia nach (kostenlos, ohne Schlüssel, feste Adresse).
   Gefunden wird nur, was wirklich zur Frage passt. Quelle steht immer dabei (Lizenz CC BY-SA 4.0). */
const { woerter, norm, FUELL, HALB } = require('./text');
const merk = new Map(), WEG = /^(heisst|bedeutet|erklaeren|definition|aktuell|aktuelle|aktueller|neue|neuer|neues|infos|information|informationen|wikipedia|internet|suche|such|google|erzaehl|ueber|jemand|lebt|derzeit|momentan|eigentlich|funktioniert|funktionieren)$/;
/* Wichtige Wörter der Frage: [so geschrieben wie eingegeben, vereinheitlicht] */
const kern = frage => { const p = String(frage).replace(/[?!.,;:"„“()]/g, ' ').split(/\s+/).filter(Boolean).map(w => [w, woerter(w)[0]]).filter(([, n]) => n && !WEG.test(n)); const k = p.filter(([, n]) => !FUELL.has(n)); return (k.length ? k : p).slice(0, 8); };
const kurz = t => { const s = t.replace(/\s*\([^()]*(\[|IPA|\/)[^()]*\)/g, '').replace(/\s+/g, ' ').trim().split(/(?<=[a-zäöüß)“"\d]{2}[.!?])\s+(?=[A-ZÄÖÜ„])/); let r = s[0]; for (const x of s.slice(1)) { if (r.length + x.length > 480) break; r += ' ' + x; } return r.slice(0, 900); };
const aehnlich = (a, b) => a === b || a.length > 4 && b.length > 4 && (a.startsWith(b.slice(0, Math.max(5, b.length - 2))) || b.startsWith(a.slice(0, Math.max(5, a.length - 2))));

async function suche(frage) {
  const k = kern(frage); if (!k.length || k.every(([, n]) => HALB.has(n))) return null;
  const begriff = k.map(x => x[0]).join(' ').slice(0, 200), key = norm(begriff), da = merk.get(key); if (da && Date.now() - da.t < 36e5) return da.r;
  const u = new URL('https://de.wikipedia.org/w/api.php');
  for (const [a, b] of Object.entries({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrsearch: begriff, gsrlimit: 5, prop: 'extracts|info|pageprops', ppprop: 'disambiguation', exintro: 1, explaintext: 1, exlimit: 5, inprop: 'url' })) u.searchParams.set(a, b);
  const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; WissensBot/1.0)', accept: 'application/json' } });
  if (!r.ok) throw new Error('Wikipedia meldet ' + r.status);
  const j = await r.json(); if (j.error) throw new Error('Wikipedia meldet ' + j.error.code);
  const seiten = (j.query?.pages || []).filter(p => p.extract && !(p.pageprops && 'disambiguation' in p.pageprops) && /^https:\/\/de\.wikipedia\.org\//.test(p.canonicalurl || p.fullurl));
  let best = null;
  for (const p of seiten) {
    const erster = p.index === 1, titel = woerter(p.title), text = [...new Set(woerter(p.extract.slice(0, 1500)))], w = k.map(x => x[1]);
    const imTitel = w.filter(x => titel.some(t => aehnlich(t, x))).length / w.length, imText = w.filter(x => titel.concat(text).some(t => aehnlich(t, x))).length / w.length;
    const ganz = titel.length && titel.every(t => w.some(x => aehnlich(t, x))), kurzform = erster && w.length === 1 && w[0].length > 3 && titel.length === 1 && titel[0].startsWith(w[0]);
    const wert = kurzform && !ganz ? 1.2 : imText * 0.6 + imTitel * 0.4 + (ganz ? 0.25 : 0) - (p.index || 1) * 0.02;
    if ((kurzform || imTitel > 0 && imText >= (ganz && erster ? 0.6 : 0.75)) && (!best || wert > best.wert)) best = { wert, titel: p.title, text: kurz(p.extract), url: p.canonicalurl || p.fullurl };
  }
  const erg = best && best.wert >= 0.75 ? best : null;
  if (merk.size > 500) merk.clear(); merk.set(key, { t: Date.now(), r: erg }); return erg;
}
const antwort = f => `${f.text}\n\nQuelle: Wikipedia, „${f.titel}“ (CC BY-SA 4.0)\n${f.url}`;
module.exports = { suche, antwort };
