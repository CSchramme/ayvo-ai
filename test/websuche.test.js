'use strict';
const test = require('node:test'), assert = require('node:assert'), { EventEmitter } = require('node:events'), web = require('../src/websuche'), seite = require('../src/seite');
console.error = () => { };
const mit = async (antwort, los) => { const echt = globalThis.fetch, auf = []; globalThis.fetch = async (u, o) => { auf.push(String(u)); return antwort(new URL(String(u)), o); }; try { await los(auf); } finally { globalThis.fetch = echt; } };
const quellen = u => {
  if (u.hostname === 'geocoding-api.open-meteo.com') return Response.json({ results: [{ name: u.searchParams.get('name'), country: 'Deutschland', latitude: 48, longitude: 10 }] });
  if (u.hostname === 'api.open-meteo.com') return Response.json({ current: { time: '2026-12-27T10:00', temperature_2m: 3.4, weather_code: 61, wind_speed_10m: 12 }, daily: { time: ['2026-12-27'], weather_code: [3], temperature_2m_max: [5], temperature_2m_min: [1], precipitation_probability_max: [40] } });
  if (u.hostname === 'api.frankfurter.dev') return Response.json({ date: '2026-12-24', rates: { USD: 1.1 } });
  if (u.hostname === 'www.tagesschau.de') { const x = [{ title: 'Meldung\u202e', firstSentence: 'Es ist passiert.', shareURL: 'https://www.tagesschau.de/a.html', date: '2026-12-27' }, { title: 'http', shareURL: 'http://x.example' }]; return Response.json(u.pathname.includes('search') ? { searchResults: x } : { news: x }); }
  if (u.hostname === 'api.duckduckgo.com') return new Response(JSON.stringify({ Heading: 'Ente', AbstractURL: 'https://e.example/', AbstractText: 'Kurz erklärt.' }), { status: 202 });
  if (u.hostname === 'de.wikipedia.org') return Response.json({ query: { pages: [{ index: 1, title: 'Seite', extract: 'Lexikontext.', fullurl: 'https://de.wikipedia.org/wiki/Seite' }] } });
  return new Response('{}', { status: 500 });
};
test('Freie Quellen passend zur Frage', () => mit(quellen, async auf => {
  const w = await web.suche({}, 'Wie wird das Wetter morgen in Ulm?'); assert.match(w.funde[0].titel, /Wetter Ulm/); assert.match(w.funde[0].text, /Jetzt 3 Grad, Regen/); assert.equal(auf.length, 2);
  const k = await web.suche({}, 'Was sind 100 Euro in Dollar?'); assert.match(k.funde[0].text, /100 EUR = 110 USD/); assert.ok(auf.at(-1).includes('base=EUR&symbols=USD'));
  const n = await web.suche({}, 'Aktuelle Nachrichten?'); assert.ok(auf.some(u => u.endsWith('/api2u/homepage'))); assert.deepEqual(n.funde.map(f => f.url), ['https://www.tagesschau.de/a.html']); assert.equal(n.funde[0].titel, 'Meldung');
  await web.suche({}, 'Aktuelle Nachrichten zur Bahn'); assert.ok(auf.some(u => u.includes('searchText=Bahn')));
  const a = await web.suche({}, 'Wer war Ada Lovelace?'); assert.deepEqual(a.funde.map(f => f.titel), ['Ente', 'Seite (Wikipedia)']);
  assert.equal((await web.suche({}, 'wer war ADA Lovelace')).gemerkt, true);
}));
test('Alle Quellen kaputt: leer statt Fehler, frei:false sucht nicht', () => mit(() => { throw new Error('aus'); }, async auf => {
  for (const f of ['Wetter in Kiel', 'Dollar Kurs', 'Nachrichten heute', 'Qwertz']) assert.deepEqual(await web.suche({}, f), { funde: [] });
  const vor = auf.length; assert.deepEqual(await web.suche({ frei: false }, 'Qwertz zwei'), { funde: [] }); assert.equal(auf.length, vor);
}));
test('Tavily fällt aus: freie Quellen, ausgeschalteter Schlüssel wird nicht benutzt', () => mit(quellen, async auf => {
  assert.equal((await web.suche({ an: true, key: 'tvly-x' }, 'Wer war Goethe?')).funde.length, 2); assert.equal(auf[0], 'https://api.tavily.com/search');
  await assert.rejects(web.suche({ an: true, key: 'tvly-x', frei: false }, 'Wer war Schiller?'), /Fehler 500/);
  const vor = auf.length; await web.suche({ an: false, key: 'tvly-x' }, 'Wer war Heine?'); assert.ok(auf.slice(vor).every(u => !u.includes('tavily')));
}));
test('Adresse in der Frage: Seite lesen, Adresse bleibt beim Kürzen heil', async () => {
  const echt = seite.lies; seite.lies = async u => ({ url: u, titel: 'T', text: 'Inhalt\n\nder Seite' });
  try { await mit(quellen, async auf => { const u = 'https://a.example/2026/12/2712345'; assert.equal(web.begriff(`Was steht auf ${u} ?`), `Was steht auf ${u} ?`); assert.deepEqual((await web.suche({}, `Fasse ${u}.`)).funde, [{ titel: 'T', url: u, text: 'Inhalt der Seite' }]); assert.equal(auf.length, 0); }); } finally { seite.lies = echt; }
});
const netz = antworten => { const auf = []; return { auf, anfrage: (u, o, cb) => { const q = new EventEmitter(); q.end = () => o.lookup(u.hostname, {}, (e, ip) => { if (e) return q.emit('error', e); auf.push([u.href, ip]); const [status, headers, body] = antworten(u), r = new EventEmitter(); Object.assign(r, { statusCode: status, headers, destroy() { } }); cb(r); if (body !== undefined) { r.emit('data', Buffer.from(body)); r.emit('end'); } }); return q; } }; };
const dns = ips => (h, o, cb) => cb(null, [].concat(ips[h] || '93.184.216.34').map(address => ({ address, family: address.includes(':') ? 6 : 4 })));
test('Nur öffentliche Adressen', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.31.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fc00::1', 'fd12::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::a00:1', '2002:a00:1::', 'ff02::1']) assert.equal(seite.oeffentlich(ip), false, ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700::1111']) assert.equal(seite.oeffentlich(ip), true, ip);
});
test('Seite lesen: Text ohne Code, Weiterleitungen geprüft, Grenzen', async () => {
  const html = { 'content-type': 'text/html; charset=utf-8' };
  let n = netz(() => [200, html, '<html><head><title>Hal&amp;lo</title></head><body><script>boese()</script><!-- x --><p>Gr&uuml;&szlig;e</p></body>']);
  const s = await seite.lies('https://a.example/', { loese: dns({}), anfrage: n.anfrage }); assert.equal(s.titel, 'Hal&lo'); assert.equal(s.text.trim(), 'Grüße');
  for (const u of ['http://a.example/', 'https://a.example:8443/', 'https://u:p@a.example/', 'https://127.0.0.1/', 'https://[::1]/', 'https://2130706433/']) await assert.rejects(seite.lies(u, { loese: dns({}), anfrage: n.anfrage }), /nicht|interne/, u);
  await assert.rejects(seite.lies('https://innen.example/', { loese: dns({ 'innen.example': ['93.184.216.34', '10.0.0.1'] }), anfrage: n.anfrage }), /interne/);
  n = netz(() => [302, { location: 'https://innen.example/' }]); await assert.rejects(seite.lies('https://a.example/', { loese: dns({ 'innen.example': '192.168.0.1' }), anfrage: n.anfrage }), /interne/); assert.equal(n.auf.length, 1);
  n = netz(() => [302, { location: '/weiter' }]); await assert.rejects(seite.lies('https://a.example/', { loese: dns({}), anfrage: n.anfrage }), /zu viele/); assert.equal(n.auf.length, 4);
  n = netz(() => [200, { 'content-type': 'application/pdf' }, 'x']); await assert.rejects(seite.lies('https://a.example/', { loese: dns({}), anfrage: n.anfrage }), /keine Textseite/);
  n = netz(() => [200, { 'content-type': 'text/plain' }, 'x'.repeat(600 * 1024)]); assert.equal((await seite.lies('https://a.example/', { loese: dns({}), anfrage: n.anfrage })).text.length, 500 * 1024);
});
