'use strict';
/* Alle Seiten und Schnittstellen der Ayvo KI */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const hirn = require('./hirn'), sp = require('./speicher'), an = require('./anmeldung'), gross = require('./gross'), lernen = require('./lernen'), internet = require('./internet'), auto = require('./auto'), dauer = require('./dauer'), bild = require('./bild'), web = require('./websuche'), anhang = require('./anhang'), stimme = require('./stimme'), { norm } = require('./text');
const WEB = path.join(__dirname, '..', 'web'), TYP = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' };
const DATEIEN = Object.fromEntries(fs.readdirSync(WEB).map(f => ['/' + f, { b: fs.readFileSync(path.join(WEB, f)), t: TYP[path.extname(f)] + '; charset=utf-8' }]));
const KOPF = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src blob:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin'
};
/* Vorschau für HTML aus dem Chat. "sandbox" gibt der Seite eine eigene, leere Herkunft: kein Zugriff auf Anmeldung, Chats oder Schnittstellen.
   Laden aus dem Internet ist aus. Der Inhalt kommt per postMessage nur vom eigenen Fenster darüber. */
const VORSCHAU_CSP = "sandbox allow-scripts allow-forms allow-modals; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const VORSCHAU = `<!doctype html><html lang="de"><meta charset="utf-8"><title>Vorschau</title><script>
if (parent !== window) {
  addEventListener('message', function los(e) {
    if (e.source !== parent || !e.data || typeof e.data.html !== 'string') return; removeEventListener('message', los);
    for (const n of ['localStorage', 'sessionStorage']) { const m = new Map(); Object.defineProperty(window, n, { value: { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } } }); }
    const oben = parent; document.open(); document.write(e.data.html); document.close();
    document.addEventListener('click', k => { const a = k.target.closest && k.target.closest('a[href]'), h = a && a.getAttribute('href'); if (!a || k.defaultPrevented || h[0] === '#') return; k.preventDefault(); if (!/^(javascript|mailto|tel):/i.test(h)) oben.postMessage({ link: h.slice(0, 300) }, '*'); });
  });
  parent.postMessage({ bereit: 1 }, '*');
}
</script></html>`;
class Halt extends Error { constructor(code, text) { super(text); this.code = code; } }
const id = () => crypto.randomBytes(8).toString('hex'), jetzt = () => new Date().toISOString();
const text = (v, max, was) => { if (typeof v !== 'string' || !v.trim()) throw new Halt(400, `${was} fehlt.`); if (v.length > max) throw new Halt(400, `${was} ist zu lang (höchstens ${max} Zeichen).`); return v.trim(); };
const json = (res, code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
async function koerper(req, max = 100e3) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new Halt(415, 'Bitte JSON senden.');
  let o; try { o = req.body; } catch { throw new Halt(400, 'Kein gültiges JSON.'); }
  if (o === undefined) { const t = []; let n = 0; for await (const c of req) { if ((n += c.length) <= max) t.push(c); else if (n > 2e7) break; } if (n > max) throw new Halt(413, 'Zu viele Daten auf einmal.'); try { o = JSON.parse(Buffer.concat(t)); } catch { throw new Halt(400, 'Kein gültiges JSON.'); } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Halt(400, 'Kein gültiges JSON.'); return o;
}

/* Rohdaten statt JSON */
async function roh(req, max) {
  if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] || '')) throw new Halt(415, 'Falsches Format.'); if (Buffer.isBuffer(req.body)) { if (req.body.length > max) throw new Halt(413, 'Zu viele Daten auf einmal.'); return req.body; }
  const t = []; let n = 0; for await (const c of req) { if ((n += c.length) <= max) t.push(c); else if (n > 2e7) break; } if (n > max) throw new Halt(413, 'Zu viele Daten auf einmal.'); return Buffer.concat(t);
}

const bereit = lernen.bereit;

/* Unbeantwortete Fragen sammeln (ohne Name und IP; Mailadressen und lange Zahlen werden geschwärzt) */
const merke = new Map(); let zuletzt = Date.now();
const schwaerze = s => s.replace(/\S+@\S+/g, '[Mail]').replace(/\+?\d[\d\s/-]{6,}\d/g, '[Nummer]').slice(0, 200);
const einsortieren = d => { for (const [k, v] of merke) { const o = d.offen.find(x => norm(x.frage) === k); if (o) { o.n += v.n; o.am = jetzt(); } else d.offen.push({ id: id(), frage: v.frage, n: v.n, am: jetzt() }); } merke.clear(); };
function offen(frage) {
  const s = schwaerze(frage), k = norm(s); if (k.length < 4) return;
  const m = merke.get(k); if (m) m.n++; else if (merke.size < 200) merke.set(k, { frage: s, n: 1 });
}
/* Nutzung zählen. Gespeichert wird höchstens alle fünf Minuten, sofort nur, wenn sich beim großen Modell etwas ändert. */
const leerZahl = () => ({ chat: 0, api: 0, gross: 0, bild: 0, netz: 0, je: {} });
let frei = leerZahl(), lage = null, gebucht = 0;
const tagHeute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), gemeldet = (g, x) => { lage = { ...x, am: jetzt(), fuer: g.url + ' ' + g.modell }; };
async function buche(sofort) {
  if (!frei.chat && !frei.api && !frei.gross && !frei.bild && !frei.netz && !lage || !sofort && Date.now() - gebucht < 5 * 60e3) return;
  const p = frei, l = lage; frei = leerZahl(); lage = null; gebucht = Date.now();
  try {
    await sp.aendere(d => {
      const n = d.nutzung, t = tagHeute(); if (n.tag !== t) { n.tag = t; n.heute = 0; n.bildHeute = 0; n.netzHeute = 0; }
      for (const k of d.schluessel) { const j = p.je[k.id]; if (!j) continue; const u = k.nutzung = k.nutzung?.tag === t ? k.nutzung : { gesamt: k.nutzung?.gesamt || 0, tag: t, heute: 0, gross: 0 }; u.heute += j.n; u.gesamt += j.n; u.gross += j.gross; u.am = j.am; }
      n.chat += p.chat; n.api += p.api; n.bild = (n.bild || 0) + p.bild; n.bildHeute = (n.bildHeute || 0) + p.bild; n.netz = (n.netz || 0) + p.netz; n.netzHeute = (n.netzHeute || 0) + p.netz; n.gross += p.gross; n.heute += p.gross; if (l && l.fuer === d.gross.url + ' ' + d.gross.modell) d.gross.lage = { ok: l.ok, am: l.am, grund: l.grund, ersatz: l.ersatz };
    });
  } catch (e) { for (const k of ['chat', 'api', 'gross', 'bild', 'netz']) frei[k] += p[k]; for (const [k, j] of Object.entries(p.je)) { const x = frei.je[k] ||= { n: 0, gross: 0, am: j.am }; x.n += j.n; x.gross += j.gross; } lage = lage || l; console.error('[nutzung]', e.message); }
}
const wechsel = d => !!lage && (!d.gross.lage || d.gross.lage.ok !== lage.ok || d.gross.lage.grund !== lage.grund || d.gross.lage.ersatz !== lage.ersatz);
/* Buchführung erst nach der Antwort, damit niemand darauf wartet. Auf Vercel bleibt die Funktion dafür über waitUntil wach. */
async function nacharbeit(d) { if (merke.size && Date.now() - zuletzt > 10 * 60e3) { zuletzt = Date.now(); await sp.aendere(einsortieren).catch(e => console.error('[offen]', e.message)); } await buche(wechsel(d)); }
function danach(d) { const p = nacharbeit(d).catch(e => console.error('[nacharbeit]', e.message)), c = globalThis[Symbol.for('@vercel/request-context')]?.get?.(); if (c?.waitUntil) c.waitUntil(p); else if (process.env.VERCEL) return p; }
/* Fürs Schreiben von Texten hilft Wikipedia nicht, da geht es direkt zum Modell */
const KREATIV = /^(bitte |kannst du |könntest du |hilf mir )*(mir |bitte )*(schreib|formulier|übersetz|erzähl|erfind|erstell|verfass|dichte|korrigier|verbesser)/i;
/* Dateiwünsche: ein Machen-Wort plus ein Format, oder eine Änderung an der Datei davor. Fragen wie "Was ist eine HTML-Datei?" zählen nicht. */
const MACH = /(^|\s)(mach|erstell|schreib|bau|generier|programmier|entwirf|entwickl|design|gib|brauch|will|möchte|hätte|exportier|pack|speicher|wandel|code)/i, FORMAT = /(^|[\s"(-])(html|web ?seite|website|homepage|landing ?page|internetseite|zip|dateien?|csv|excel\S*|xlsx|word\S*|docx|pdf|json|svg|skript|script|programm|python\S*|javascript|css|markdown|browser-?spiel|spiel|web-?app|app)(?![\wäöüß])/i;
const AENDERE = /^((bitte|und|jetzt|nun|okay|oke?|kannst du|könntest du)[\s,]+)*(mach|änder|füg|setz|entfern|lösch|tausch|verbesser|korrigier|ergänz|erweiter|nimm|schreib|gib|pack|übersetz|bau|noch )/i;
const willDatei = (frage, verlauf) => !/^(was|wie|warum|wann|wo|wer|welche[rs]?|wofür|wozu)\s.*\?\s*$/i.test(frage) && MACH.test(frage) && FORMAT.test(frage) || /```\S*\s+datei=/.test([...verlauf].reverse().find(m => m.role === 'assistant')?.content || '') && AENDERE.test(frage);
const warten = s => s <= 90 ? 'Warte eine Minute' : s < 5400 ? `Warte etwa ${Math.ceil(s / 60)} Minuten` : `Warte etwa ${Math.round(s / 3600)} Stunden`;
const LANG = 16000, verlaufVon = v => Array.isArray(v) ? v.slice(-8).filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m, i, l) => ({ role: m.role, content: m.content.slice(0, i === l.findLastIndex(x => x.role === 'assistant') ? LANG : 2000) })) : [];
/* Bilder: im Text deutlich gewünscht ("Mal mir ein Bild von ..."), oder eine Änderung am Bild davor */
const BILDTEXT = 'Hier ist dein Bild.', BILD = /(^|\s)(mal|zeichne?|mach|erstell|generier|erzeug|gestalte?|entwirf|will|möchte|brauch|hätte|gib|zeig|create|generate|draw|make)\S*\s([^.?!]*\s)?(bild|bildchen|foto|gemälde|illustration|zeichnung|wallpaper|hintergrundbild|poster|image|picture)(?![\wäöüß])/i;
/* Auch ohne das Wort Bild: "Mal mir einen Fuchs", "Zeichne ein Haus", "Kannst du einen Drachen malen?" */
const MALE = /^\s*((bitte|jetzt|und|oke?|okay|hey|ayvo)[\s,]+)*(male?|zeichne|skizziere?)\s+((mir|uns|mal|bitte|doch|jetzt)\s+)*(ein|eine|einen|einem|den|die|das|'n|nen|ne|zwei|drei|vier|fünf|viele)\s|^\s*((bitte|und|hey|ayvo)[\s,]+)*(kannst|könntest|magst|würdest) du\s[^?]*\s(malen|zeichnen|(bild|foto|poster|illustration|wallpaper)\s([^?]*\s)?(machen|erstellen|generieren|erzeugen|gestalten))\s*[?!.]*\s*$/i;
const bildHeute = d => (d.nutzung.tag === tagHeute() ? d.nutzung.bildHeute || 0 : 0) + frei.bild, netzHeute = d => (d.nutzung.tag === tagHeute() ? d.nutzung.netzHeute || 0 : 0) + frei.netz, mitTavily = d => !!(d.netz.an && d.netz.key), netzAn = d => !!(d.internet.an && (d.netz.frei !== false || mitTavily(d))), bildAn = d => !!(d.bild.frei !== false || d.bild.an && d.bild.konto && d.bild.key);
/* "Wie mache ich ein Foto?" oder "Ich will ein Bild aufhängen" ist kein Malauftrag */
const KEIN_BILD = /^\s*(wie|was|warum|wieso|weshalb|wo|womit|wann|wer|welche\S*|darf|soll)\s|(aufhäng|aufzuhäng|bearbeit|druck|speicher|hochlad|hochzulad|verschick|schick|send|lösch|scann|zuschneid|verkleiner|einfüg)/i;
const willBild = (frage, verlauf) => (BILD.test(frage) || MALE.test(frage)) && !KEIN_BILD.test(frage) && !/(^|[\s"(-])(html|web ?seite|website|homepage|svg|word\S*|pdf|excel\S*|zip)(?![\wäöüß])/i.test(frage) || [...verlauf].reverse().find(m => m.role === 'assistant')?.content === BILDTEXT && AENDERE.test(frage);
async function malen(req, d, frage, verlauf, admin) {
  const sag = antwort => ({ antwort, quelle: 'keine', bereich: 'bild', sicherheit: 0 });
  if (!bildAn(d)) return sag('Bilder sind noch nicht eingerichtet.' + (admin ? ' Das geht im KI-Labor unter „Bilder“.' : ''));
  const wer = an.ip(req); if (an.zuViel('b' + wer, 4, 60e3)) return sag('Das waren viele Bilder auf einmal. Warte eine Minute.');
  if (an.zuViel('bt' + wer, admin ? 300 : 15, 864e5) || bildHeute(d) >= d.bild.limit) return sag('Für heute sind die Bilder aufgebraucht. Morgen geht es weiter.');
  frei.bild++;
  try {
    const beginn = Date.now(), prompt = await bild.beschreibe(d.gross, frage, verlauf.filter(m => m.role === 'user').map(m => m.content)), b = await bild.male(d.bild, prompt, bild.masse(frage));
    console.log('[bild]', JSON.stringify({ fertig: Date.now() - beginn, kb: Math.round(b.length / 1365) })); return { antwort: BILDTEXT, bild: b, quelle: 'bild', bereich: 'bild', sicherheit: 1 };
  } catch (e) { if (frei.bild) frei.bild--; if (e.limit) return sag(`Das Gratis-Limit vom großen Modell ist gerade erreicht. ${warten(e.warte)} und versuch es noch einmal.`); if (!e.code) console.error('[bild]', e.message); return sag(Number.isInteger(e.code) ? e.message : 'Das Bild hat gerade nicht geklappt. Versuch es gleich noch einmal.'); }
}
/* Suche im Internet, ohne Schlüssel oder mit Tavily. Grenzen je Tag und je Besucher schonen die fremden Dienste. */
async function netzsuche(d, text, wer, admin) {
  if (netzHeute(d) >= (mitTavily(d) ? d.netz.limit : 500) || wer && (an.zuViel('n' + wer, 6, 60e3) || an.zuViel('nt' + wer, admin ? 300 : 20, 864e5))) return null;
  frei.netz++;
  try { const r = await web.suche(d.netz, text); if (r.gemerkt && frei.netz) frei.netz--; return r.funde.length ? r.funde : null; }
  catch (e) { if (frei.netz) frei.netz--; console.error('[netz]', e.message); return null; }
}
const modusVon = v => ['schnell', 'denken'].includes(v) ? v : 'mittel';
async function beantworte(d, frage, verlauf, stueck, { weiter = false, modus = 'mittel', bei = null, netz = false, wer = '', admin = false, sag = () => { } } = {}) {
  const beginn = Date.now(), tempo = {}; await bereit(d);
  const vor = [...verlauf].reverse().find(m => m.role === 'user'), a = hirn.antworte(frage, vor && vor.content), datei = !a.aktion && (weiter || willDatei(frage, verlauf));
  if (!datei) verlauf = verlauf.map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (bei) return mitAnhang(d, frage, verlauf, stueck, { modus, bei, datei, sag });
  /* Ins ganze Internet geht es auf Wunsch, bei aktuellen Themen und wenn Wikipedia zu einer Wissensfrage nichts hat */
  const kannNetz = netzAn(d) && !weiter && !datei && !a.aktion && !['rechner', 'regel'].includes(a.quelle), direkt = netz || web.direkt(frage) || /https:\/\/\S+\.\S+/.test(frage), sofort = kannNetz && (direkt || a.quelle !== 'eigen' && !KREATIV.test(frage) && web.frisch(frage));
  const suchen = async () => { sag('netz'); return netzsuche(d, web.begriff(frage, vor && vor.content), wer, admin); }; let funde = sofort ? await suchen() : null;
  /* Eigenes Wissen, Rechner und Regeln antworten immer selbst. Startwissen nur, wenn nicht das große Modell sprechen soll. */
  const gross_an = d.gross.an && d.gross.url, start = a.quelle === 'startwissen'; if (!funde && a.quelle !== 'keine' && !(gross_an && (datei || start && (d.gross.immer || modus === 'denken')))) return a;
  if (datei && !gross_an) return { ...a, antwort: 'Dateien erstellt das große Modell, und das ist gerade nicht eingeschaltet.' };
  let f = null; const sucht = !funde && d.internet.an && a.bereich !== 'offen' && !start && !datei && !(gross_an && KREATIV.test(frage)) ? internet.suche(frage).catch(e => { console.error('[internet]', e.message); return null; }) : null;
  /* Das große Modell wartet höchstens 0,7 Sekunden auf Wikipedia. Ohne Modell wird das Ergebnis gebraucht. */
  if (sucht) f = await (gross_an ? Promise.race([sucht, new Promise(r => setTimeout(r, 700, null))]) : sucht);
  if (sucht && !f && kannNetz && !sofort && web.fragt(frage) && await sucht.then(x => { f = x; return !x; })) funde = await suchen(); tempo.vorher = Date.now() - beginn;
  if (gross_an) try {
    const wie = { datei, weiter, modus, netz: funde }, wissen = weiter ? [] : hirn.umfeld(frage, vor && vor.content).slice(0, datei ? 2 : 6); if (start && !datei && !funde) wissen.push({ frage, antwort: a.antwort }); if (f) wissen.push({ frage: f.titel, antwort: f.text });
    const text = await gross.frage(d.gross, frage, verlauf, wissen, stueck && (t => { tempo.erstes ??= Date.now() - beginn; stueck(t); }), wie); console.log('[tempo]', JSON.stringify({ modus, ...tempo, fertig: Date.now() - beginn, zeichen: text.length, ...(datei && { datei }), ...(funde && { netz: funde.length }), ...(wie.ersatz && { ersatz: true }), ...(wie.abgeschnitten && { abgeschnitten: true }) })); frei.gross++; if (modus === 'mittel') gemeldet(d.gross, { ok: true, ersatz: wie.ersatz }); return { ...a, antwort: f ? `${text}\n\nNachgeschlagen bei Wikipedia, „${f.titel}“\n${f.url}` : text, quelle: 'grosses-modell', ...(wie.ersatz && { ersatz: true }), ...(wie.abgeschnitten && { abgeschnitten: true }), ...(f && { link: f.url }), ...(funde && { quellen: quellen(funde) }) };
  } catch (e) { if (modus === 'mittel') gemeldet(d.gross, { ok: false, grund: String(e.message).slice(0, 120) }); console.error('[gross]', modus, e.message); if (!funde && (!start || datei)) {
    /* Limit leer: erst Wikipedia versuchen, sonst ehrlich sagen, wie lange es dauert. Wissensfragen landen bei den offenen Fragen. */
    if (e.limit && !datei && !f && sucht) f = await sucht;
    if (datei || e.limit && !f) { if (!datei && a.bereich !== 'offen' && !KREATIV.test(frage)) offen(frage); return { ...a, quelle: 'keine', antwort: e.limit ? `Das Gratis-Limit vom großen Modell ist gerade erreicht. ${warten(e.warte)} und versuch es noch einmal.` : 'Das große Modell hat gerade nicht geantwortet. Versuch es gleich noch einmal.' }; }
  } }
  if (funde) return { ...a, antwort: web.antwort(funde), quelle: 'internet', quellen: quellen(funde) };
  if (start) return a;
  if (!f && sucht) f = await sucht;
  if (f) { offen(frage); return { ...a, antwort: internet.antwort(f), quelle: 'internet', link: f.url }; }
  /* Weiß Ayvo nichts, bekommt man eine fertige Google-Suche zum Anklicken. Die Ergebnisse liest Ayvo nicht. */
  offen(frage); return a.quelle === 'keine' && !a.aktion ? { ...a, antwort: `${a.antwort}\n\nBei Google suchen: https://www.google.com/search?${new URLSearchParams({ q: frage.slice(0, 200) })}` } : a;
}
const quellen = l => l.map(({ titel, url }) => ({ titel, url }));
/* Fotos, Videobilder und Dateien sieht sich immer das große Modell an */
async function mitAnhang(d, frage, verlauf, stueck, { modus, bei, datei, sag }) {
  const beginn = Date.now(), a = { quelle: 'keine', bereich: 'anhang', sicherheit: 0 }; if (!(d.gross.an && d.gross.url)) return { ...a, antwort: 'Anhänge schaut sich das große Modell an, und das ist gerade nicht eingeschaltet.' };
  sag('anhang'); const m = anhang.fuerModell(bei, frage), wie = { modus, datei, anhang: { bilder: bei.bilder, text: m.text } };
  try {
    const text = await gross.frage(d.gross, frage, verlauf, [], stueck, wie); frei.gross++; console.log('[anhang]', JSON.stringify({ modus, bilder: bei.bilder.length, texte: bei.texte.length, fertig: Date.now() - beginn, zeichen: text.length }));
    return { ...a, antwort: text, quelle: 'grosses-modell', sicherheit: 1, ...(m.gekuerzt && { gekuerzt: true }), ...(wie.ersatz && { ersatz: true }), ...(wie.abgeschnitten && { abgeschnitten: true }) };
  } catch (e) { console.error('[anhang]', e.message); return { ...a, antwort: e.limit ? `Das Gratis-Limit fürs Ansehen ist gerade erreicht. ${warten(e.warte)} und versuch es noch einmal.` : 'Den Anhang konnte ich gerade nicht ansehen. Versuch es gleich noch einmal.' }; }
}

function eintrag(b) {
  const fragen = (Array.isArray(b.fragen) ? b.fragen : String(b.fragen || '').split('\n')).filter(x => typeof x === 'string' && x.trim()).slice(0, 12).map(x => text(x, 300, 'Eine Frage'));
  if (!fragen.length) throw new Halt(400, 'Schreib mindestens eine Frage.');
  return { fragen, antwort: text(b.antwort, 4000, 'Die Antwort'), bereich: hirn.BEREICHE.includes(b.bereich) ? b.bereich : 'alltag', stichworte: lernen.worte(b.stichworte) };
}
/* Einstellungen eines API-Schlüssels. tag 0 heißt: kein Tageslimit. */
const grenze = (v, sonst, min, max) => { const n = parseInt(v, 10); return Math.min(Math.max(Number.isNaN(n) ? sonst : n, min), max); };
const schluesselWerte = b => ({ name: text(b.name, 60, 'Der Name'), limit: grenze(b.limit, 60, 1, 600), tag: grenze(b.tag, 0, 0, 1e6), gross: b.gross !== false, an: b.an !== false, trotz: b.trotz === true, lernen: b.lernen === true });
const schluesselHeute = k => (k.nutzung?.tag === tagHeute() ? k.nutzung.heute : 0) + (frei.je[k.id]?.n || 0);
const MAX = lernen.MAX, log = (d, was) => d.log.push({ am: jetzt(), was });
const ADMIN = {
  async wissen(b) { const e = eintrag(b); return sp.aendere(d => { const x = b.id && d.eintraege.find(y => y.id === b.id); if (b.id && !x) throw new Halt(404, 'Eintrag nicht gefunden.'); if (x) lernen.aendern(x, e); else { if (d.eintraege.length >= MAX) throw new Halt(400, `Mehr als ${MAX} eigene Antworten gehen nicht.`); d.eintraege.push({ id: id(), ...e, neu: true, am: jetzt() }); } if (typeof b.offen === 'string') d.offen = d.offen.filter(o => o.id !== b.offen); log(d, (x ? 'Antwort geändert: ' : 'Antwort eingetragen: ') + e.fragen[0].slice(0, 80)); return {}; }); },
  schnell: b => lernen.schnell(b), nachschlagen: () => lernen.nachschlagen(),
  async auto(b) { const d = await sp.hole(); await bereit(d); try { return await auto.runde(b, d.gross, d.dauer); } catch (e) { if (Number.isInteger(e.code)) throw new Halt(e.code, e.message); throw e; } },
  dauer: b => sp.aendere(d => {
    const neu = typeof b.key === 'string' ? b.key.trim() : ''; if (neu && !/^sk-or-[\w-]{10,300}$/.test(neu)) throw new Halt(400, 'Der Schlüssel muss von openrouter.ai sein, er beginnt mit „sk-or-“.'); const key = neu || d.dauer.key;
    if (b.an === true && !key) throw new Halt(400, 'Trag den Schlüssel von OpenRouter ein.');
    const themen = [...new Set((Array.isArray(b.themen) ? b.themen : String(b.themen || '').split('\n')).filter(x => typeof x === 'string').map(x => x.replace(/[\s"\\]+/g, ' ').trim().slice(0, 60)).filter(Boolean))].slice(0, 12); if (!themen.length) throw new Halt(400, 'Schreib mindestens ein Thema.');
    const seiten = b.seiten === undefined ? d.dauer.seiten || [] : [...new Set(String(b.seiten).split('\n').map(x => x.trim()).filter(Boolean).map(x => { let u; try { u = new URL(/^[a-z]+:/i.test(x) ? x : 'https://' + x); } catch { u = null; } if (u?.protocol !== 'https:' || u.port || u.username || u.href.length > 300 || !u.hostname.includes('.')) throw new Halt(400, 'Diese Webadresse geht nicht: ' + x.slice(0, 80)); u.hash = ''; return u.href; }))]; if (seiten.length > 20) throw new Halt(400, 'Höchstens 20 Webseiten.');
    d.dauer = { ...d.dauer, seiten, an: b.an === true, key, themen, selbst: b.selbst !== false, limit: grenze(b.limit, 48, 1, 1000), ...(JSON.stringify(themen) !== JSON.stringify(d.dauer.themen) && { plan: [] }), ...(neu && { weg: {}, lage: undefined }) }; log(d, 'Selbstlernen ' + (b.selbst !== false || b.an === true ? 'eingeschaltet' : 'ausgeschaltet')); return {};
  }),
  async dauerjetzt() { const x = (await sp.hole(true)).dauer; if (x.selbst === false && !x.key) throw new Halt(400, 'Schalte zuerst das Selbstlernen ein.'); const r = await dauer.lauf({ sofort: true }); if (r.fehler) throw new Halt(502, r.text); return r; },
  autoweg: () => sp.aendere(d => { const n = d.eintraege.length; d.eintraege = d.eintraege.filter(e => !e.auto); d.training.stand = id(); log(d, `Auto-Training gelöscht: ${n - d.eintraege.length} Einträge`); return {}; }),
  leere: () => sp.aendere(d => { d.eintraege = d.eintraege.filter(e => !e.leer); log(d, 'Fragen ohne Fund verworfen'); return {}; }),
  loeschen: b => sp.aendere(d => { const n = d.eintraege.length; d.eintraege = d.eintraege.filter(e => e.id !== b.id); if (n === d.eintraege.length) throw new Halt(404, 'Eintrag nicht gefunden.'); d.training.stand = id(); log(d, 'Antwort gelöscht'); return {}; }),
  async internet(b) {
    const themen = (Array.isArray(b.themen) ? b.themen : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 20).map(x => text(x, 200, 'Ein Thema')); if (!themen.length) throw new Halt(400, 'Schreib mindestens ein Thema.');
    const funde = []; for (let i = 0; i < themen.length; i += 4) funde.push(...await Promise.all(themen.slice(i, i + 4).map(async t => { try { const f = await internet.suche(t); return { thema: t, ...(f && { titel: f.titel, url: f.url, antwort: internet.antwort(f) }) }; } catch (e) { console.error('[internet]', e.message); return { thema: t, fehler: true }; } })));
    return { funde };
  },
  internetschalter: b => sp.aendere(d => { d.internet = { an: b.an === true }; log(d, 'Internet-Suche im Chat ' + (b.an === true ? 'eingeschaltet' : 'ausgeschaltet')); return {}; }),
  offen: b => sp.aendere(d => { d.offen = b.alle === true ? [] : d.offen.filter(o => o.id !== b.id); return {}; }),
  async schluessel(b) { const w = schluesselWerte(b), k = an.neuerSchluessel(); await sp.aendere(d => { if (d.schluessel.length >= 50) throw new Halt(400, 'Höchstens 50 Schlüssel.'); d.schluessel.push({ id: id(), ...w, hash: k.hash, zu: k.zu, anfang: k.anfang, am: jetzt() }); log(d, 'API-Schlüssel erstellt: ' + w.name); }); return { klar: k.klar }; },
  async schluesselzeigen(b) { return sp.aendere(d => { const k = d.schluessel.find(x => x.id === b.id); if (!k) throw new Halt(404, 'Schlüssel nicht gefunden.'); if (!k.zu) throw new Halt(400, 'Dieser Schlüssel stammt von vor dem Update und lässt sich nicht mehr anzeigen.'); log(d, 'API-Schlüssel angezeigt: ' + k.name); return { klar: an.zeigeSchluessel(k) }; }); },
  schluesselaendern: b => sp.aendere(d => { const w = schluesselWerte(b), k = d.schluessel.find(x => x.id === b.id); if (!k) throw new Halt(404, 'Schlüssel nicht gefunden.'); Object.assign(k, w); log(d, 'API-Schlüssel geändert: ' + k.name); return {}; }),
  schluesselweg: b => sp.aendere(d => { const k = d.schluessel.find(x => x.id === b.id); if (!k) throw new Halt(404, 'Schlüssel nicht gefunden.'); d.schluessel = d.schluessel.filter(x => x !== k); log(d, 'API-Schlüssel gelöscht: ' + k.name); return {}; }),
  sperre: b => sp.aendere(d => { d.sperre = { an: b.an === true, titel: text(b.titel, 100, 'Die Überschrift'), text: String(b.text || '').slice(0, 400) }; log(d, 'KI ' + (b.an === true ? 'gesperrt' : 'freigegeben')); return {}; }),
  ansage: b => sp.aendere(d => { d.ansage = { an: b.an === true, art: ['info', 'update', 'wichtig'].includes(b.art) ? b.art : 'info', text: b.an === true ? text(b.text, 160, 'Der Text') : String(b.text || '').slice(0, 160) }; log(d, 'Ankündigung ' + (b.an === true ? 'veröffentlicht' : 'entfernt')); return {}; }),
  async gross(b) {
    const url = b.url ? gross.pruefeUrl(String(b.url).slice(0, 300)) : ''; if (url === null) throw new Halt(400, 'Diese Adresse geht nicht. Sie muss mit https:// beginnen und öffentlich erreichbar sein.');
    if (b.an === true && (!url || !b.modell)) throw new Halt(400, 'Trag Adresse und Modellname ein.');
    return sp.aendere(d => { const alt = d.gross, key = typeof b.key === 'string' && b.key.trim() ? b.key.trim().slice(0, 400) : alt.url === url ? alt.key : ''; const neuKey = typeof b.key === 'string' && b.key.trim(); d.gross = { lage: alt.url === url && alt.modell === String(b.modell || '').slice(0, 120) && !neuKey ? alt.lage : undefined, an: b.an === true, immer: b.immer === true, ersatz: b.ersatz !== false, url, modell: String(b.modell || '').slice(0, 120), key, limit: Math.min(Math.max(parseInt(b.limit, 10) || 200, 1), 5000) }; log(d, 'Großes Modell ' + (b.an === true ? 'eingeschaltet' : 'ausgeschaltet')); return {}; });
  },
  bild: b => sp.aendere(d => {
    const konto = String(b.konto || '').trim(), neu = typeof b.key === 'string' ? b.key.trim() : ''; if (konto && !bild.KONTO.test(konto)) throw new Halt(400, 'Die Konto-ID hat 32 Zeichen, nur Ziffern und die Buchstaben a bis f.');
    if (neu && !/^[\x21-\x7e]{20,300}$/.test(neu)) throw new Halt(400, 'Der Schlüssel sieht nicht richtig aus.'); const key = neu || (d.bild.konto === konto ? d.bild.key : '');
    if (b.an === true && (!konto || !key)) throw new Halt(400, 'Trag Konto-ID und Schlüssel ein.'); d.bild = { frei: b.frei !== false, an: b.an === true, konto, key, limit: grenze(b.limit, 90, 1, 5000) }; log(d, 'Bilder ' + (b.frei !== false || b.an === true ? 'eingeschaltet' : 'ausgeschaltet')); return {};
  }),
  netz: b => sp.aendere(d => {
    const neu = typeof b.key === 'string' ? b.key.trim() : ''; if (neu && !/^tvly-[\w-]{10,200}$/.test(neu)) throw new Halt(400, 'Der Schlüssel von Tavily beginnt mit „tvly-“.'); const key = neu || d.netz.key;
    if (b.an === true && !key) throw new Halt(400, 'Trag den Schlüssel von Tavily ein.'); d.netz = { frei: b.frei !== false, an: b.an === true, key, limit: grenze(b.limit, 33, 1, 5000) }; log(d, 'Suche im Internet ' + (b.frei !== false || b.an === true ? 'eingeschaltet' : 'ausgeschaltet')); return {};
  }),
  async stimmen() { const s = (await sp.hole(true)).stimme; if (!s.key) throw new Halt(400, 'Speichere zuerst den Schlüssel.'); try { return { stimmen: await stimme.liste(s.key) }; } catch (e) { throw new Halt(502, e.message); } },
  async stimme(b) {
    const alt = (await sp.hole(true)).stimme, neu = typeof b.key === 'string' ? b.key.trim() : ''; if (neu && !/^[\x21-\x7e]{20,200}$/.test(neu)) throw new Halt(400, 'Der Schlüssel sieht nicht richtig aus.');
    const key = neu || alt.key; if (!key) throw new Halt(400, 'Trag den Schlüssel von ElevenLabs ein.');
    let alle; try { alle = await stimme.liste(key); } catch (e) { throw new Halt(502, e.message); }
    const wahl = (w, sonst) => w === undefined ? sonst : w ? alle.find(v => v.id === w) || (() => { throw new Halt(400, 'Diese Stimme gibt es in deinem Konto nicht.'); })() : null;
    const eins = wahl(b.eins, alt.eins) || alle[0] || null, zwei = wahl(b.zwei, alt.zwei);
    return sp.aendere(d => { d.stimme = { ...d.stimme, an: b.an !== false, key, eins, zwei, limit: grenze(b.limit, 5000, 100, 1e6) }; log(d, 'Vorlesen ' + (b.an !== false ? 'eingerichtet' : 'ausgeschaltet')); return {}; });
  },
  async netztest() { const d = await sp.hole(true); try { const { funde } = await web.suche(d.netz, 'Wetter Berlin heute'); frei.netz++; return { funde: quellen(funde) }; } catch (e) { throw new Halt(502, e.message); } },
  async bildtest() { const d = await sp.hole(true); try { const b = await bild.male(d.bild, 'A small friendly white ghost with sunglasses waving, dark background, soft golden light, clean 3D illustration'); frei.bild++; return { bild: b }; } catch (e) { throw new Halt(502, e.message); } },
  async grosstest() { const d = await sp.hole(true); if (!d.gross.url) throw new Halt(400, 'Speichere zuerst eine Adresse.'); const hallo = g => gross.frage({ ...g, ersatz: false }, 'Sag in einem Satz Hallo.', [], [], null, { sofort: true }), mehr = gross.modelle({ ...d.gross, ersatz: true }).filter(m => m !== d.gross.modell);
    try { const antwort = await hallo(d.gross); gemeldet(d.gross, { ok: true }); await buche(true); return { antwort, ...(mehr.length && { ersatz: (await Promise.all(mehr.map(m => hallo({ ...d.gross, modell: m }).then(() => `${m.split('/').pop()} antwortet auch.`, x => `${m.split('/').pop()} klappt nicht: ${x.message}.`)))).join(' ') }) }; } catch (e) { gemeldet(d.gross, { ok: false, grund: String(e.message).slice(0, 120) }); await buche(true); throw new Halt(502, 'Verbindung klappt nicht: ' + e.message); } }
};
async function uebersicht() {
  if (merke.size) await sp.aendere(einsortieren); await buche(true);
  const d = await sp.hole(true), m = hirn.meta();
  return { startwissen: m.antworten, bereiche: m.bereiche, parameter: m.parameter, proben: m.proben, verlauf: m.verlauf, eigene: d.eintraege.length, gelernt: d.eintraege.filter(e => e.live).length, ...lernen.zahlen(d), autos: d.eintraege.filter(e => e.auto).length, stimme: { an: d.stimme.an, hatKey: !!d.stimme.key, eins: d.stimme.eins, zwei: d.stimme.zwei, limit: d.stimme.limit, heute: d.stimme.tag === tagHeute() ? d.stimme.heute : 0 }, auto: auto.lage(d.gross, d.dauer), dauer: dauer.lage(d.dauer), eintraege: [...d.eintraege.filter(e => e.leer).slice(-100), ...d.eintraege.filter(e => !e.leer).slice(-300).reverse()].map(({ live: l, ...e }) => ({ ...e, live: !!l })), offen: [...d.offen].sort((a, b) => b.n - a.n).slice(0, 100), schluessel: d.schluessel.map(k => ({ id: k.id, name: k.name, anfang: k.anfang, am: k.am, limit: k.limit, tag: k.tag || 0, gross: k.gross !== false, an: k.an !== false, trotz: !!k.trotz, lernen: !!k.lernen, zeigbar: !!k.zu, heute: schluesselHeute(k), grossHeute: k.nutzung?.tag === tagHeute() ? k.nutzung.gross : 0, gesamt: k.nutzung?.gesamt || 0, zuletzt: k.nutzung?.am })), sperre: d.sperre, ansage: d.ansage, internet: d.internet, netz: { frei: d.netz.frei !== false, an: d.netz.an, limit: d.netz.limit, hatKey: !!d.netz.key, heute: netzHeute(d), gesamt: d.nutzung.netz || 0 }, gross: { ...d.gross, key: undefined, hatKey: !!d.gross.key, ersatzModell: gross.ersatzVon(d.gross) }, bild: { frei: d.bild.frei !== false, an: d.bild.an, konto: d.bild.konto, limit: d.bild.limit, hatKey: !!d.bild.key, heute: bildHeute(d), gesamt: d.nutzung.bild || 0 }, trainings: [...d.trainings].reverse(), log: [...d.log].reverse().slice(0, 100), nutzung: { ...d.nutzung, heute: d.nutzung.tag === tagHeute() ? d.nutzung.heute : 0 }, namen: hirn.BEREICHE, speicher: sp.imBlob() || !process.env.VERCEL };
}
async function training(res) {
  const d = await sp.hole(true); if (!d.eintraege.some(e => e.antwort)) throw new Halt(400, 'Trag zuerst eine Antwort ein, dann kann ich lernen.');
  res.statusCode = 200; res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const zeile = o => res.write(JSON.stringify(o) + '\n');
  try {
    const t = await lernen.trainiere(d, zeile);
    zeile({ fertig: true, ...t, ...lernen.zahlen(await sp.hole()) });
  } catch (e) { console.error('[training]', e); zeile({ fehlertext: 'Das Training wurde abgebrochen. Der alte Stand gilt weiter.' }); const alt = await sp.hole(true).catch(() => null); if (alt) await hirn.trainiere(lernen.live(alt), alt.training.stand); }
  res.end();
}

/* Lernen über die API: Andere Programme bringen Ayvo etwas bei. Nur mit eigenem Recht am Schlüssel. */
async function lernenApi(req, res, d, k) {
  if (!k.lernen) throw new Halt(403, 'Dieser API-Schlüssel darf Ayvo nichts beibringen. Das Recht gibt es im Admin-Panel unter „API-Schlüssel“.');
  if (req.method === 'GET') { const l = d.eintraege.filter(e => e.api === k.id); return json(res, 200, { eintraege: l.length, gelernt: l.filter(e => e.live === true).length, wartend: l.filter(e => e.neu || e.suche).length, ohneFund: l.filter(e => e.leer).length }); }
  if (req.method !== 'POST') throw new Halt(405, 'Bitte GET oder POST benutzen.');
  if (an.zuViel('lm' + k.id, 10, 60e3)) { res.setHeader('Retry-After', '60'); throw new Halt(429, 'Höchstens 10 Lern-Aufrufe pro Minute. Schick lieber viele Einträge auf einmal.'); }
  if (an.zuViel('lt' + k.id, 40, 864e5)) { res.setHeader('Retry-After', '3600'); throw new Halt(429, 'Höchstens 40 Lern-Aufrufe am Tag. Schick lieber bis zu 500 Einträge auf einmal.'); }
  const b = await koerper(req, 1e6), l = Array.isArray(b.eintraege) ? b.eintraege : []; if (!l.length) throw new Halt(400, 'Schick eine Liste „eintraege“ mit Frage und Antwort.'); if (l.length > 500) throw new Halt(400, 'Höchstens 500 Einträge auf einmal.');
  const r = await lernen.schnell({ eintraege: l.map(e => ({ frage: e?.frage, fragen: e?.fragen, antwort: e?.antwort, stichworte: e?.stichworte, bereich: e?.bereich, id: id() })) }, k.id);
  frei.api++; const j = frei.je[k.id] ||= { n: 0, gross: 0 }; j.n++; j.am = jetzt();
  json(res, 200, { neu: r.neu, geaendert: r.ersetzt, schonDa: r.doppelt, abgelehnt: r.falsch, hinweis: 'Ayvo lernt neue Einträge spätestens in etwa einer Stunde.' }); return danach(d);
}

/* Modellnamen der API und die Stufe dahinter */
const V1 = { 'ayvo-1': 'mittel', 'ayvo-schnell': 'schnell', 'ayvo-nachdenken': 'denken' };
async function v1(req, res, p) {
  let d = await sp.hole(), k = an.findeSchluessel(req, d.schluessel);
  /* Frisch erstellte Schlüssel kennt diese Instanz vielleicht noch nicht, dann einmal neu nachsehen */
  if (!k && /^Bearer ayvo_sk_/.test(req.headers.authorization || '')) { d = await sp.hole(10e3); k = an.findeSchluessel(req, d.schluessel); }
  if (!k) { if (an.zuViel('k' + an.ip(req), 30, 60e3)) throw new Halt(429, 'Zu viele Versuche.'); throw new Halt(401, 'API-Schlüssel fehlt oder ist ungültig.'); }
  if (k.an === false) throw new Halt(403, 'Dieser API-Schlüssel ist pausiert.');
  if (an.zuViel('s' + k.id, k.limit, 60e3)) { res.setHeader('Retry-After', '60'); throw new Halt(429, `Limit erreicht: ${k.limit} Anfragen pro Minute.`); }
  if (d.sperre.an && !k.trotz) throw new Halt(503, d.sperre.titel);
  if (p === '/api/v1/models' && req.method === 'GET') return json(res, 200, { object: 'list', data: Object.keys(V1).map(id => ({ id, object: 'model', created: 1798106400, owned_by: 'ayvo' })) });
  if (p === '/api/v1/lernen') return lernenApi(req, res, d, k);
  if (req.method !== 'POST') throw new Halt(405, 'Bitte POST benutzen.');
  const b = await koerper(req), name = typeof b.model === 'string' && Object.hasOwn(V1, b.model) ? b.model : 'ayvo-1'; let frage, verlauf, modus = V1[name];
  if (p === '/api/v1/chat/completions') { if (b.stream) throw new Halt(400, 'stream wird nicht unterstützt.'); verlauf = verlaufVon(b.messages); frage = verlauf.pop(); if (!frage || frage.role !== 'user') throw new Halt(400, 'Die letzte Nachricht muss von "user" sein.'); frage = text(frage.content, 2000, 'Die Frage'); }
  else if (p === '/api/v1/frage') { frage = text(b.frage, 1000, 'Die Frage'); verlauf = verlaufVon(b.verlauf); modus = modusVon(b.modus); } else throw new Halt(404, 'Diese Schnittstelle gibt es nicht.');
  if (k.tag && schluesselHeute(k) >= k.tag) { res.setHeader('Retry-After', '3600'); throw new Halt(429, `Tageslimit erreicht: ${k.tag} Anfragen am Tag.`); }
  frei.api++; const j = frei.je[k.id] ||= { n: 0, gross: 0 }; j.n++; j.am = jetzt();
  const a = await beantworte(k.gross === false ? { ...d, gross: { ...d.gross, an: false } } : d, frage, verlauf, null, { modus, netz: b.internet === true }); if (a.quelle === 'grosses-modell') (frei.je[k.id] ||= { n: 0, gross: 0, am: jetzt() }).gross++;
  if (p === '/api/v1/frage') json(res, 200, a);
  else json(res, 200, { id: 'chatcmpl-' + id(), object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: name, choices: [{ index: 0, message: { role: 'assistant', content: a.antwort }, finish_reason: 'stop' }], ayvo: { bereich: a.bereich, sicherheit: a.sicherheit, quelle: a.quelle, aktion: a.aktion } });
  return danach(d);
}

async function seite(req, res) {
  const p = new URL(req.url, 'http://x').pathname, GET = req.method === 'GET' || req.method === 'HEAD';
  if (!p.startsWith('/api/')) {
    if (!GET) throw new Halt(405, 'Nicht erlaubt.');
    if (p === '/robots.txt') { res.setHeader('Content-Type', 'text/plain'); return res.end('User-agent: *\nDisallow: /\n'); }
    if (p === '/vorschau') { res.setHeader('Content-Security-Policy', VORSCHAU_CSP); res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.removeHeader('Cross-Origin-Opener-Policy'); res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-cache'); return res.end(VORSCHAU); }
    const f = p === '/' || p === '/admin' || p === '/ansicht' ? DATEIEN['/app.html'] : Object.hasOwn(DATEIEN, p) ? DATEIEN[p] : null; if (!f) throw new Halt(404, 'Seite nicht gefunden.');
    res.setHeader('Content-Type', f.t); res.setHeader('Cache-Control', /^\/pdf|\.mjs$/.test(p) ? 'public, max-age=86400' : 'no-cache'); return res.end(f.b);
  }
  if (p.startsWith('/api/v1/')) return v1(req, res, p);
  /* Ab hier nur Aufrufe von der eigenen Seite */
  const o = req.headers.origin; if (!GET && (!o || (() => { try { return new URL(o).host; } catch { return ''; } })() !== req.headers.host)) throw new Halt(403, 'Fremde Seite.');
  if (p === '/api/status' && GET) { const admin = an.istAdmin(req), d = await sp.hole(admin), m = hirn.meta(); return json(res, 200, { admin, ...(admin && { arbeit: lernen.zahlen(d) }), antworten: m.antworten, version: m.version, modi: !!(d.gross.an && d.gross.url), bild: bildAn(d), netz: netzAn(d), hoeren: anhang.kannHoeren(d.gross), stimmen: stimme.stimmen(d.stimme), sperre: d.sperre.an ? { titel: d.sperre.titel, text: d.sperre.text } : null, ansage: d.ansage.an ? { art: d.ansage.art, text: d.ansage.text } : null }); }
  if (p === '/api/chat' && !GET) {
    const wer = an.ip(req); if (an.zuViel('c' + wer, 20, 60e3) || an.zuViel('t' + wer, 500, 864e5)) throw new Halt(429, 'Das waren viele Fragen. Warte kurz und versuch es noch einmal.');
    const b = await koerper(req, 4.4e6), admin = an.istAdmin(req), d = await sp.hole(admin && 10e3); if (d.sperre.an && !admin) throw new Halt(503, d.sperre.titel);
    let bei; try { bei = b.weiter === true ? null : anhang.lies(b.anhang); } catch (e) { if (e.anhang) throw new Halt(400, e.message); throw e; }
    const frage = bei && !String(b.frage || '').trim() ? 'Schau dir den Anhang an und sag mir das Wichtigste dazu.' : text(b.frage, 1000, 'Die Frage');
    if (bei && (an.zuViel('a' + wer, 8, 60e3) || an.zuViel('at' + wer, admin ? 300 : 30, 864e5))) throw new Halt(429, 'Das waren viele Anhänge. Warte etwas und versuch es noch einmal.'); frei.chat++;
    /* Schreibt das große Modell, gehen die Wörter sofort raus (eine JSON-Zeile je Stück), am Ende folgt die ganze Antwort */
    const zeile = o => { if (!res.headersSent) { res.statusCode = 200; res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.setHeader('Cache-Control', 'no-store, no-transform'); res.setHeader('X-Accel-Buffering', 'no'); } if (!res.destroyed) res.write(JSON.stringify(o) + '\n'); }, stueck = b.stream === true ? t => zeile({ t }) : null, sag = art => { if (stueck) zeile({ art }); }, ende = a => { if (res.headersSent) res.end(JSON.stringify({ fertig: a }) + '\n'); else json(res, 200, a); return danach(d); };
    const verlauf = verlaufVon(b.verlauf); if (b.weiter !== true && !bei && (b.modus === 'bild' || willBild(frage, verlauf))) { if (bildAn(d)) sag('bild'); return ende(await malen(req, d, frage, verlauf, admin)); }
    const a = await beantworte(d, frage, verlauf, stueck, { weiter: b.weiter === true, modus: modusVon(b.modus), bei, netz: b.internet === true, wer, admin, sag });
    /* Nur der Admin darf Antworten ins Wissen übernehmen, der Knopf hängt an diesem Feld. Das Speichern prüft die Anmeldung noch einmal selbst. */
    if (admin && !bei && a.quelle === 'grosses-modell' && !a.abgeschnitten && a.antwort.length <= 4000 && !/```\S*\s+datei=/.test(a.antwort) && gross.lernbar(d.gross)) a.lernbar = true;
    return ende(a);
  }
  /* Ton aus einem Video oder einer Aufnahme in Text verwandeln. Gespeichert wird nichts. */
  if (p === '/api/hoeren' && !GET) {
    const wer = an.ip(req), admin = an.istAdmin(req), d = await sp.hole(); if (d.sperre.an && !admin) throw new Halt(503, d.sperre.titel);
    if (an.zuViel('h' + wer, 6, 60e3) || an.zuViel('ht' + wer, admin ? 200 : 20, 864e5)) throw new Halt(429, 'Das war viel Ton. Warte etwas und versuch es noch einmal.'); if (!anhang.kannHoeren(d.gross)) throw new Halt(503, 'Zuhören ist nicht eingerichtet.');
    const ton = await roh(req, 4.3e6); try { return json(res, 200, { text: await anhang.hoere(d.gross, ton) }); } catch (e) { console.error('[hoeren]', e.message); throw new Halt(e.anhang ? 400 : 502, e.anhang ? e.message : 'Den Ton konnte ich gerade nicht verstehen.'); }
  }
  /* Text vorlesen lassen. Grenzen je Besucher und je Tag, damit niemand das Guthaben leerräumt. */
  if (p === '/api/sprich' && !GET) {
    const wer = an.ip(req), admin = an.istAdmin(req), b = await koerper(req, 20e3), d = await sp.hole(10e3); if (d.sperre.an && !admin) throw new Halt(503, d.sperre.titel);
    if (an.zuViel('v' + wer, 6, 60e3) || an.zuViel('vt' + wer, admin ? 300 : 30, 864e5)) throw new Halt(429, 'Das war viel Vorlesen. Warte etwas und versuch es noch einmal.');
    const s = d.stimme, v = b.stimme === 2 ? s.zwei : s.eins; if (!stimme.stimmen(s).length || !v) throw new Halt(503, 'Vorlesen ist nicht eingerichtet.');
    const t = stimme.sprechbar(text(b.text, 8000, 'Der Text')); if (!t) throw new Halt(400, 'Hier gibt es nichts vorzulesen.');
    /* Erst zählen, dann sprechen: so hält die Tagesgrenze auch bei gleichzeitigen Aufrufen */
    await sp.aendere(n => { const x = n.stimme, heute = x.tag === tagHeute() ? x.heute : 0; if (heute + t.length > x.limit) throw new Halt(429, 'Für heute ist genug vorgelesen. Morgen geht es weiter.'); x.tag = tagHeute(); x.heute = heute + t.length; });
    let ton; try { ton = await stimme.sprich(s.key, v.id, t); } catch (e) { console.error('[stimme]', e.message); throw new Halt(502, e.message); }
    res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store'); return res.end(ton);
  }
  if (p === '/api/admin/login' && !GET) {
    const b = await koerper(req, 2000); if (!an.eingerichtet()) throw new Halt(503, 'Es ist noch kein Admin-Passwort eingerichtet.');
    if (an.zuViel('l' + an.ip(req), 5, 15 * 60e3) || an.zuViel('login', 100, 15 * 60e3)) throw new Halt(429, 'Zu viele Versuche. Bitte 15 Minuten warten.');
    if (!await an.passwortStimmt(typeof b.passwort === 'string' ? b.passwort : '')) throw new Halt(401, 'Das Passwort stimmt nicht.');
    res.setHeader('Set-Cookie', an.sitzung(req)); return json(res, 200, { ok: true });
  }
  if (p.startsWith('/api/admin/')) {
    if (!an.istAdmin(req)) throw new Halt(401, 'Bitte neu anmelden.');
    const was = p.slice(11);
    if (GET) { if (was === 'daten') return json(res, 200, await uebersicht()); if (was === 'export') { const d = await sp.hole(true); res.setHeader('Content-Disposition', 'attachment; filename="ayvo-wissen.json"'); return json(res, 200, d.eintraege.map(e => ({ ...lernen.bild(e), ...(e.auto && { auto: e.auto }) }))); } throw new Halt(404, 'Nicht gefunden.'); }
    const b = await koerper(req, 4e6);
    if (was === 'logout') { res.setHeader('Set-Cookie', an.abmelden(req)); return json(res, 200, {}); }
    if (was === 'training') return training(res);
    if (Object.hasOwn(ADMIN, was)) return json(res, 200, await ADMIN[was](b));
  }
  throw new Halt(404, 'Nicht gefunden.');
}
module.exports = async function (req, res) {
  for (const k in KOPF) res.setHeader(k, KOPF[k]);
  try { await seite(req, res); } catch (e) {
    if (!(e instanceof Halt)) console.error('[fehler]', e);
    if (res.headersSent) return res.end();
    json(res, e.code >= 400 && e instanceof Halt ? e.code : 500, { fehler: e instanceof Halt ? e.message : 'Da ist etwas schiefgelaufen. Versuch es noch einmal.' });
  }
};
