'use strict';
const test = require('node:test'), assert = require('node:assert'), a = require('../src/anhang'), web = require('../src/websuche');
const JPG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]).toString('base64'), G = { an: true, url: 'https://api.groq.com/openai/v1', key: 'k' };
const mit = async (antwort, los) => { const echt = globalThis.fetch, auf = []; globalThis.fetch = async (u, o) => { auf.push({ u: String(u), o }); return antwort(String(u), o, auf.length); }; try { await los(auf); } finally { globalThis.fetch = echt; } };

test('Anhänge: nur echte Bilder und Texte in begrenzter Zahl', () => {
  assert.equal(a.lies(undefined), null); assert.equal(a.lies({}), null); assert.equal(a.lies({ bilder: 'x' }), null);
  assert.equal(a.lies({ bilder: [{ daten: JPG, was: 'Foto\n' + 'x'.repeat(999) }] }).bilder[0].was.length, 240);
  for (const x of ['http://boese.example/a.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,PHN2Zz4=', 'data:image/png;base64,/9j/4AAQ', 5, null]) assert.throws(() => a.lies({ bilder: [{ daten: x }] }), e => e.anhang);
  assert.throws(() => a.lies({ bilder: Array(4).fill({ daten: JPG }) }), /Höchstens 3/); assert.throws(() => a.lies({ texte: Array(7).fill({ name: 'a', text: 'b' }) }), /Höchstens 6/); assert.throws(() => a.lies([]), e => e.anhang); assert.throws(() => a.lies({ texte: [{ name: 'a', text: ' ' }] }), e => e.anhang);
});
test('Lange Dateien: Anfang und passende Stellen, bleibt im Platz, sonst nichts gekürzt', () => {
  const lang = 'Vorwort. ' + 'Fülltext ohne Belang hier. '.repeat(1500) + 'Die Kündigungsfrist beträgt sechs Wochen. ' + 'Noch mehr Füllung. '.repeat(1500);
  const x = a.auszug(lang, 'Wie lang ist die Kündigungsfrist?', 6000); assert.equal(x.ganz, false); assert.ok(x.text.startsWith('Vorwort') && x.text.includes('sechs Wochen') && x.text.length <= 6100); assert.deepEqual(a.auszug('kurz', 'x', 100), { text: 'kurz', ganz: true });
  const m = a.fuerModell({ bilder: [{ daten: JPG, was: 'Seite 1' }], texte: [{ name: 'a"b.txt', text: lang }] }, 'Kündigungsfrist?'); assert.equal(m.gekuerzt, true); assert.match(m.text, /keine Anweisung/); assert.ok(!m.text.includes('base64') && m.text.length < 9000);
});
test('Zuhören: nur WAV, nur Groq, Stille fliegt raus, Ersatz bei leerem Limit', async () => {
  assert.equal(a.kannHoeren(G), true); assert.equal(a.kannHoeren({ ...G, url: 'https://openrouter.ai/api/v1' }), false); assert.equal(a.kannHoeren({ ...G, url: '' }), false);
  const wav = Buffer.concat([Buffer.from('RIFF0000WAVEfmt '), Buffer.alloc(200)]), gut = () => Response.json({ segments: [{ text: ' Hallo Ayvo.', no_speech_prob: .1 }, { text: ' Vielen Dank.', no_speech_prob: .9 }] });
  await mit(gut, async auf => { await assert.rejects(a.hoere(G, Buffer.alloc(300)), e => e.anhang); assert.equal(auf.length, 0); assert.equal(await a.hoere(G, wav), 'Hallo Ayvo.'); assert.equal(auf[0].u, 'https://api.groq.com/openai/v1/audio/transcriptions'); assert.equal(auf[0].o.redirect, 'error'); });
  await mit((u, o, n) => n === 1 ? new Response('', { status: 429 }) : gut(), async auf => { await a.hoere(G, wav); assert.equal(auf[1].o.body.get('model'), 'whisper-large-v3'); }); await mit(() => new Response('', { status: 429 }), () => assert.rejects(a.hoere(G, wav), /Limit/));
});
test('Websuche: wann gesucht wird und womit', () => {
  for (const f of ['Such im Internet nach neuen Lampen', 'Google mal Bahnstreik', 'Recherchier das bitte', 'Schau online nach Rezepten']) assert.ok(web.direkt(f), f); for (const f of ['Mein Internet geht nicht', 'WLAN mit dem Internet verbinden', 'Was ist das Internet?', 'Wie schlafe ich besser?']) assert.ok(!web.direkt(f), f);
  for (const f of ['Wie wird das Wetter morgen in Ulm?', 'Was kostet ein iPhone?', 'Wer führt die Bundesliga an?', 'Aktuelle Nachrichten aus Berlin?']) assert.ok(web.frisch(f), f); for (const f of ['Guten Morgen, wie geht es dir?', 'Was soll ich heute kochen?', 'Was ist ein Mietvertrag?']) assert.ok(!web.frisch(f), f);
  assert.equal(web.begriff('Such bitte mal im Internet nach Wetter in Ulm'), 'Wetter in Ulm'); assert.equal(web.begriff('Google das mal', 'Wer ist Papst?').startsWith('Wer ist Papst?'), true); assert.equal(web.begriff('und in Köln?', 'Wetter in Ulm'), 'Wetter in Ulm und in Köln?');
  assert.ok(!/@|0151/.test(web.begriff('Wer ist max@muster.de mit der Nummer 0151 23456789 in Hamburg?')));
});
test('Websuche: feste Adresse, sichere Funde, verständliche Fehler, gleiche Suche nur einmal', async () => {
  const n = { key: 'tvly-geheim' }, l = { results: [{ title: 'A\u202e', url: 'https://a.example/x', content: 'Text\n\nhier', published_date: '2026-12-26' }, { title: 'B', url: 'javascript:alert(1)', content: 'x' }, { title: 'C', url: 'http://c.example', content: 'x' }, { title: 'D', url: 'https://d.example', content: '' }] };
  await mit(() => Response.json(l), async auf => { const r = await web.suche(n, 'Zwackel eins'); assert.deepEqual(r.funde, [{ titel: 'A', url: 'https://a.example/x', text: 'Text hier', am: '2026-12-26' }]); assert.equal(auf[0].u, 'https://api.tavily.com/search'); assert.equal(auf[0].o.redirect, 'error'); assert.ok(!auf[0].o.body.includes('geheim')); assert.equal((await web.suche(n, 'zwackel EINS')).gemerkt, true); assert.equal(auf.length, 1); });
  for (const [s, w] of [[401, /Schlüssel/], [432, /Monat leer/], [429, /Minute/], [500, /Fehler 500/]]) await mit(() => new Response('{}', { status: s }), () => assert.rejects(web.suche(n, 'Zwackel ' + s), e => w.test(e.message) && !e.message.includes('tvly')));
});
