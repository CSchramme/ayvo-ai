'use strict';
const test = require('node:test'), assert = require('node:assert'), i = require('../src/internet');
const seite = (title, extract, index, mehr) => ({ title, extract, index, canonicalurl: 'https://de.wikipedia.org/wiki/' + encodeURIComponent(title), ...mehr });
const mit = async (pages, fn) => { const alt = global.fetch; let url; global.fetch = async u => { url = u; return { ok: true, json: async () => ({ query: { pages } }) }; }; try { return [await fn(), url]; } finally { global.fetch = alt; } };
test('findet Passendes, nennt die Quelle und kürzt', async () => {
  const [f, url] = await mit([seite('Quantenverschränkung', 'Von Verschränkung spricht man in der Quantenphysik, wenn z. B. zwei Teilchen einen gemeinsamen Zustand haben. ' + 'Das ist ein weiterer langer Satz über Physik. '.repeat(40), 1)], () => i.suche('Was ist Quantenverschränkung?'));
  assert.equal(f.titel, 'Quantenverschränkung'); assert.ok(f.text.length < 500 && /z\. B\. zwei/.test(f.text)); assert.match(i.antwort(f), /Quelle: Wikipedia.*CC BY-SA/); assert.equal(url.host, 'de.wikipedia.org'); assert.equal(url.searchParams.get('gsrsearch'), 'Quantenverschränkung');
});
test('verwirft Unpassendes, Begriffsklärungen und fremde Adressen', async () => {
  assert.equal((await mit([seite('Rheinische Mundart', 'Etwas ganz anderes.', 1)], () => i.suche('Döner Preis Berlin')))[0], null);
  assert.equal((await mit([seite('Merkur', 'Merkur steht für:', 1, { pageprops: { disambiguation: '' } })], () => i.suche('Merkur')))[0], null);
  assert.equal((await mit([{ ...seite('Venus', 'Venus ist ein Planet.', 1), canonicalurl: 'https://boese.example/' }], () => i.suche('Venus')))[0], null);
});
test('kennt Kurzformen und meldet Fehler der Wikipedia', async () => {
  assert.equal((await mit([seite('Automobil', 'Ein Automobil ist ein Kraftfahrzeug.', 1)], () => i.suche('Wie funktioniert ein Auto?')))[0].titel, 'Automobil');
  assert.equal((await mit([seite('Raspberry Pi', 'Der Raspberry Pi ist ein Einplatinencomputer.', 1)], () => i.suche('Raspberry Pi 5')))[0].titel, 'Raspberry Pi');
  const alt = global.fetch; global.fetch = async () => ({ ok: true, json: async () => ({ error: { code: 'ratelimited' } }) });
  try { await assert.rejects(i.suche('Angela Merkel'), /ratelimited/); } finally { global.fetch = alt; }
});
