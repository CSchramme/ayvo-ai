'use strict';
/* Trefferquote: von Hand geschriebene Fragen, null heißt: hier soll Ayvo ehrlich passen */
const test = require('node:test'), assert = require('node:assert'), h = require('../src/hirn');
for (const [datei, min] of [['fragen', 0.9], ['fragen2', 0.8], ['fragen3', 0.8], ['fragen4', 0.8]]) test(datei, () => {
  const F = require('./' + datei + '.json'); h.laden(); let ok = 0, falsch = 0;
  for (const [q, a, v] of F) { const r = h.antworte(q, v); if (a === null ? r.quelle === 'keine' : r.quelle !== 'keine' && r.antwort.includes(a)) ok++; else { if (r.quelle !== 'keine') falsch++; console.log('daneben:', q, '->', r.quelle, r.antwort.slice(0, 70).replace(/\n/g, ' ')); } }
  console.log(`${datei}: ${ok} von ${F.length}`); assert.ok(ok / F.length >= min); assert.ok(falsch / F.length <= 0.03, 'zu viele falsche Antworten');
});
test('mindestens 100.000 verschiedene Antworten', () => assert.ok(h.meta().antworten >= 100000));
