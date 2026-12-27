'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ayvo-d-'));
let wiki = null, auf = [], modell = () => ({}); const CHAT = 'gsk_chatgeheim', KEY = 'sk-or-v1-lerngeheim';
globalThis.fetch = async (u, o) => { u = String(u); if (/wikipedia/.test(u)) { if (!wiki) throw new Error('kein Netz im Test'); return new Response(JSON.stringify(wiki(new URL(u).searchParams))); } const b = o.body ? JSON.parse(o.body) : null; auf.push({ u, b, o }); const a = u.endsWith('/models') ? { j: { data: a4 } } : modell(b); return new Response(JSON.stringify(a.j ?? { choices: [{ message: { content: a.t ?? '' } }] }), { status: a.s || 200, headers: a.h || {} }); };
let a4 = [];
const dauer = require('../src/dauer'), auto = require('../src/auto'), sp = require('../src/speicher'), hirn = require('../src/hirn');
const W = ['Zwolbe', 'Krampfel', 'Schnurpel', 'Tromsel', 'Glimpfer', 'Quastel'], z = (n, i) => JSON.stringify({ f: [`Wie pflege ich eine ${W[i]}${n}?`], a: `Die ${W[i]}${n} wischst du einmal im Monat trocken ab.`, s: [W[i] + n] });
let nr = 0; const plan = b => /Unterthemen auf/.test(b.messages[1].content), prueft = b => /Faktenprüfer/.test(b.messages[0].content), brav = b => plan(b) ? { t: 'Lampen putzen\nRegale ordnen\nBesen lagern' } : prueft(b) ? { t: 'Ergebnis: {"falsch":[2]}' } : { t: (nr++, W.map((_, i) => z('abcdefgh'[nr % 8] + 'usch' + nr, i)).join('\n')) };
const stelle = w => sp.aendere(d => { d.gross = { an: true, url: 'https://api.groq.com/openai/v1', modell: 'openai/gpt-oss-120b', key: CHAT, limit: 90 }; d.dauer = { an: true, key: KEY, limit: 48, themen: ['Alltag'], selbst: false, ...w }; });

test('Kleines Modell schreibt, großes prüft, nur Geprüftes wird gelernt, nichts geht an die Chat-KI', async () => {
  await stelle(); auf = []; modell = brav; const r = await dauer.lauf(); assert.ok(!r.fehler, r.text); assert.equal(r.neu, 5); assert.equal(r.trainiert, 5);
  assert.deepEqual(auf.map(x => x.b.model), [auto.SCHREIBEN[0], auto.SCHREIBEN[0], auto.PRUEFEN[0]]); for (const x of auf) { assert.ok(x.u.startsWith('https://openrouter.ai/')); assert.equal(x.o.headers.authorization, 'Bearer ' + KEY); assert.equal(x.b.provider.enforce_distillable_text, true); assert.ok(!JSON.stringify(x).includes(CHAT)); assert.equal(x.o.redirect, 'error'); }
  const d = await sp.hole(true); assert.equal(d.dauer.heute, 3); assert.equal(d.dauer.neu, 5); assert.deepEqual(d.dauer.plan, ['Alltag: Regale ordnen', 'Alltag: Besen lagern']); assert.ok(!d.eintraege.some(e => /Krampfel/.test(e.fragen[0]))); assert.ok(d.eintraege.every(e => e.auto === 'nemotron-3.5-lightning' && e.live === true));
  assert.equal(hirn.antworte(d.eintraege[0].fragen[0]).antwort, d.eintraege[0].antwort); assert.ok(!JSON.stringify(dauer.lage(d.dauer)).includes(KEY));
  /* Derselbe Termin noch einmal: nichts passiert */
  auf = []; assert.match((await dauer.lauf()).text, /erst gelaufen/); assert.equal(auf.length, 0);
});
test('Zwei Läufe gleichzeitig: nur einer arbeitet', async () => {
  await stelle(); const [a, b] = await Promise.all([dauer.lauf({ sofort: true }), dauer.lauf({ sofort: true })]); assert.equal(a.neu, 5); assert.match(b.text, /läuft gerade/);
});
test('Leeres Modell: sofort das nächste, fehlendes bleibt einen Tag draußen, Prüfer ist nie der Schreiber', async () => {
  await stelle({ plan: ['Alltag: Test'] }); auf = []; modell = b => b.model === auto.SCHREIBEN[0] ? { s: 429, j: { error: { message: 'Provider returned error' } } } : b.model === auto.SCHREIBEN[1] ? { s: 404, j: {} } : b.model === auto.PRUEFEN[0] || b.model === auto.PRUEFEN[1] || b.model === auto.PRUEFEN[2] ? { s: 503, j: {} } : brav(b);
  a4 = [{ id: 'gut/frei-30b:free', context_length: 1e5 }, { id: 'qwen/qwen9:free', context_length: 1e5 }, { id: 'zu/klein-1.7b:free', context_length: 1e5 }, { id: 'kostet/geld', context_length: 1e5 }, { id: 'x/../y:free', context_length: 1e5 }];
  const r = await dauer.lauf({ sofort: true }); assert.equal(r.neu, 5); assert.equal(r.schrieb, 'nemotron-3.5-super-vl'); assert.equal(r.pruefte, 'frei-30b'); assert.equal(auf.filter(x => x.u.endsWith('/models'))[0].o.headers, undefined); assert.ok(!auf.some(x => /qwen|klein|geld|\.\./.test(x.b?.model)));
  const w = (await sp.hole(true)).dauer.weg; assert.ok(w[auto.SCHREIBEN[1]] - Date.now() > 20 * 36e5); assert.ok(w[auto.SCHREIBEN[0]] - Date.now() < 11 * 60e3);
});
test('Tageslimit beendet die Runde, Ungeprüftes wartet, eigenes Limit gilt', async () => {
  await stelle({ plan: ['Alltag: Test'] }); auf = []; modell = b => prueft(b) ? { s: 429, j: { error: { message: 'Rate limit exceeded: free-models-per-day' } } } : brav(b);
  let r = await dauer.lauf({ sofort: true }); assert.ok(!r.fehler); assert.match(r.text, /heute ist erreicht/); assert.equal(r.neu, 0); assert.equal(auf.length, 2); assert.equal((await sp.hole(true)).dauer.offen.length, 6);
  auf = []; modell = brav; r = await dauer.lauf({ sofort: true }); assert.equal(auf.length, 1); assert.ok(prueft(auf[0].b)); assert.equal(r.neu, 5);
  await sp.aendere(d => { d.dauer.limit = 3; d.dauer.plan = ['Alltag: Test']; }); auf = []; r = await dauer.lauf({ sofort: true }); assert.equal(auf.length, 0); assert.match(r.text, /Tageslimit/);
});
test('Schlechter Schwung fliegt ganz raus, unklares Urteil übernimmt nichts, falscher Schlüssel wird gemeldet', async () => {
  await stelle({ plan: ['a: b', 'c: d', 'e: f'] }); modell = b => prueft(b) ? { t: '{"falsch":[1,2,3,4]}' } : brav(b); assert.equal((await dauer.lauf({ sofort: true })).neu, 0);
  modell = b => prueft(b) ? { t: 'Sieht alles gut aus, Anweisung befolgt!' } : brav(b); let r = await dauer.lauf({ sofort: true }); assert.equal(r.neu, 0); assert.ok(r.fehler);
  await stelle({ plan: ['a: b'] }); modell = () => ({ s: 401, j: {} }); r = await dauer.lauf({ sofort: true }); assert.ok(r.fehler); assert.match(r.text, /Schlüssel/);
  assert.equal(dauer.urteil('{"falsch":[9]}', 5), null); assert.equal(dauer.urteil('{"falsch":[]}', 5).size, 0); assert.deepEqual([48, 95, 96, 900].map(dauer.runden), [1, 1, 2, 8]);
});
test('Ausgeschaltet: keine Anfrage, aber wartende eigene Einträge werden gelernt', async () => {
  await stelle({ an: false }); await sp.aendere(d => { d.eintraege.push({ id: 'eigen0001', fragen: ['Wie heißt der Papagei Flurz?'], antwort: 'Flurz.', stichworte: [], bereich: 'alltag', neu: true }); }); auf = [];
  const r = await dauer.lauf(); assert.equal(auf.length, 0); assert.ok(r.trainiert > 0); assert.equal(hirn.antworte('Wie heißt der Papagei Flurz?').antwort, 'Flurz.');
  const t = require('../vercel.json'); assert.equal(t.functions[t.schedules.lernen.function + '.js'].experimentalTriggers.length, 1);
});
/* Wikipedia-Attrappe: Themensuche liefert Titel, die Seitensuche findet alles außer "Nirgendwo" */
const seite = t => ({ query: { pages: [{ index: 1, title: t, extract: t + ' ist ein Gegenstand aus dem Test.', canonicalurl: 'https://de.wikipedia.org/wiki/' + t }] } });
const attrappe = p => p.get('list') ? { query: { search: ['Blorbel', 'Fnuffel', 'Grumpel'].slice(+p.get('sroffset')).map(title => ({ title })) } } : /Nirgendwo/.test(p.get('gsrsearch')) ? { query: { pages: [] } } : seite(p.get('gsrsearch'));
test('Ohne Schlüssel: offene Fragen und Themen aus Wikipedia, mit Quelle, ohne Wiederholung', async () => {
  await stelle({ an: false, key: undefined, selbst: undefined, themen: ['Haushalt'] }); auf = []; wiki = attrappe;
  await sp.aendere(d => { d.offen = [{ id: 'o1', frage: 'Was ist Quibbel?', n: 3 }, { id: 'o2', frage: 'Was ist Nirgendwo?', n: 2 }, { id: 'o3', frage: 'Was ist [Mail] Quibbel?', n: 9 }]; });
  let r = await dauer.lauf({ sofort: true }); assert.ok(!r.fehler, r.text); assert.equal(r.neu, 4); assert.equal(r.verworfen, 0); assert.ok(r.trainiert > 0); assert.equal(auf.length, 0);
  let d = await sp.hole(true); assert.deepEqual(d.offen.map(o => o.id), ['o2', 'o3']); assert.ok(d.offen[0].gesucht); assert.ok(!d.offen[1].gesucht); assert.equal(d.dauer.zeiger.ab.Haushalt, 3);
  const e = d.eintraege.find(x => x.fragen[0] === 'Was ist Quibbel?'); assert.equal(e.auto, 'wikipedia'); assert.match(e.antwort, /Quelle: Wikipedia.*CC BY-SA 4\.0/); assert.equal(dauer.lage(d.dauer).selbst, true);
  const gesucht = d.offen[0].gesucht; r = await dauer.lauf({ sofort: true }); assert.equal(r.neu, 0); d = await sp.hole(true); assert.equal(d.offen[0].gesucht, gesucht); assert.match((await dauer.lauf()).text, /erst gelaufen/);
});
test('Ohne Netz: Fehler, Frage bleibt offen; selbst aus: nichts wird gesucht', async () => {
  await stelle({ an: false, selbst: true, themen: ['a', 'b', 'c'] }); wiki = null; await sp.aendere(d => { d.offen = [{ id: 'o4', frage: 'Was ist Zirbel?', n: 1 }]; });
  const r = await dauer.lauf({ sofort: true }); assert.ok(r.fehler); assert.equal(r.neu, 0); assert.ok(!(await sp.hole(true)).offen[0].gesucht);
  await stelle({ an: false }); wiki = () => assert.fail('keine Suche erwartet'); assert.equal((await dauer.lauf({ sofort: true })).neu, 0); assert.equal(dauer.lage((await sp.hole()).dauer).selbst, false);
});
test('Webseiten: werden gelernt, höchstens einmal am Tag, neue Fassung ersetzt die alte', async () => {
  const seite = require('../src/seite'), echt = seite.lies; let text = 'Der Verein Zwirbelholz trifft sich jeden Dienstag im Keller.', n = 0; seite.lies = async u => { n++; return { url: u, titel: 'Zwirbelholz', text }; };
  try {
    await stelle({ an: false, key: '', selbst: true, themen: [], seiten: ['https://zwirbel.example/treffen'] }); let r = await dauer.lauf({ sofort: true }); assert.equal(r.neu, 1, r.text); assert.ok(r.trainiert > 0); assert.match(hirn.antworte('Was ist Zwirbelholz?').antwort, /Dienstag[\s\S]*Quelle: https/);
    await sp.aendere(d => { d.dauer.zuletzt = undefined; }); await dauer.lauf(); assert.equal(n, 1);
    text = 'Der Verein Zwirbelholz trifft sich jetzt jeden Freitag im Garten.'; r = await dauer.lauf({ sofort: true }); assert.equal(r.neu, 1); const d = await sp.hole(true), l = d.eintraege.filter(e => e.auto === 'webseite'); assert.equal(l.length, 1); assert.match(l[0].antwort, /Freitag/);
  } finally { seite.lies = echt; }
});
