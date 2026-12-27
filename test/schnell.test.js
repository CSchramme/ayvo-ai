'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ayvo-s-'));
global.fetch = async u => { const q = u.searchParams.get('gsrsearch'); return { ok: true, json: async () => ({ query: { pages: q.includes('Quark') ? [{ title: 'Quark', extract: 'Quark ist ein Frischkäse.', index: 1, canonicalurl: 'https://de.wikipedia.org/wiki/Quark' }] : [] } }) }; };
const l = require('../src/lernen'), hirn = require('../src/hirn'), sp = require('../src/speicher'), id = n => 'test' + String(n).padStart(8, '0');
const lerne = async () => { const d = await sp.hole(true); await hirn.trainiere(d.eintraege.filter(e => e.antwort).map(l.bild), 'x' + Math.random()); };
test('1.000 Einträge in Paketen: schnell, vollständig, ohne Doppelte', async () => {
  const alle = Array.from({ length: 1000 }, (_, i) => ({ id: id(i), frage: `Wie lautet der Code von Projekt Zubrofel${i}?`, antwort: `Der Code ist ${i * 7}.`, stichworte: `Kennung${i}x, Projekt` })), t = Date.now();
  for (let i = 0; i < 1000; i += 100) { const r = await l.schnell({ eintraege: alle.slice(i, i + 100) }); assert.equal(r.neu, 100); assert.ok(Date.now() - t < 5000); }
  assert.equal((await l.schnell({ eintraege: alle.slice(0, 100) })).neu, 0); assert.equal((await sp.hole(true)).eintraege.length, 1000);
  const s = Date.now(); await lerne(); console.log('1.000 gelernt in', Date.now() - s, 'ms');
  let ok = 0; for (let i = 0; i < 1000; i += 25) if (hirn.antworte(alle[i].frage).antwort === alle[i].antwort) ok++; assert.equal(ok, 40);
  assert.equal(hirn.antworte('Kennung500x').antwort, 'Der Code ist 3500.'); assert.notEqual(hirn.antworte('Projekt').quelle, 'eigen');
});
test('Ohne Antwort wird gesucht, eigene Antwort gewinnt', async () => {
  const r = await l.schnell({ eintraege: [{ id: id(5001), frage: 'Was ist Quark?' }, { id: id(5002), frage: 'Was ist Blorbitanz?' }] }); assert.equal(r.suchend, 2);
  const n = await l.nachschlagen(); assert.equal(n.gefunden, 1); assert.equal(n.suchend, 0); assert.equal(n.leer, 1);
  let e = (await sp.hole(true)).eintraege.find(x => x.id === id(5001)); assert.match(e.antwort, /Frischkäse[\s\S]*Quelle: Wikipedia/);
  assert.equal((await l.schnell({ eintraege: [{ id: id(5003), frage: 'was ist quark', antwort: 'Lecker.' }, { id: id(5004), frage: 'Was ist Quark' }] })).ersetzt, 1);
  e = (await sp.hole(true)).eintraege.find(x => x.id === id(5001)); assert.equal(e.antwort, 'Lecker.'); await lerne(); assert.equal(hirn.antworte('Was ist Quark?').antwort, 'Lecker.');
});
test('Schlechte Eingaben werden gemeldet, der Rest kommt rein', async () => {
  const r = await l.schnell({ eintraege: [null, 5, {}, { id: id(1), frage: 'x'.repeat(301), antwort: 'a' }, { id: '../x', frage: 'q', antwort: 'a' }, { id: id(6000), frage: 'Gute Frage Zwofel', antwort: 'ja', stichworte: [1, 'gut', {}] }] }); assert.equal(r.falsch.length, 5); assert.equal(r.neu, 1);
  assert.equal((await l.schnell({ eintraege: 'x' })).neu, 0);
});
