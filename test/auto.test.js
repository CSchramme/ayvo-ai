'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ayvo-a-'));
let gesendet = [], antwort = () => ({}); const kopf = h => ({ get: k => h?.[k] ?? null });
global.fetch = async (u, o) => { gesendet.push({ u: String(u), o, b: JSON.parse(o.body) }); const a = antwort(gesendet.at(-1)); return { status: 200, ok: !a.status || a.status < 300, headers: kopf(a.kopf), json: async () => a.j, ...(a.status && { status: a.status }) }; };
const auto = require('../src/auto'), l = require('../src/lernen'), sp = require('../src/speicher'), hirn = require('../src/hirn');
const text = (t, usage) => ({ j: { choices: [{ message: { content: t } }], usage } }), KEY = 'sk-or-v1-testtesttest', G = { url: '', modell: '', key: '' }, id = n => 'auto' + String(n).padStart(8, '0');
const z = (f, a, s = []) => JSON.stringify({ f: [].concat(f), a, s });
test('Nur saubere und neue Einträge kommen durch', () => {
  const { gut, weg } = auto.pruefe(['```json', z(['Wofür ist ein Blorbventil am Heizkörper da?', 'Was macht ein Blorbventil?'], 'Es regelt den Durchfluss im Heizkörper.', ['Blorbventil']), z('Was kann Ayvo alles steuern?', 'Ayvo steuert Lampen und Heizungen.'), z('Wo finde ich Zwackelhilfe im Netz?', 'Schau auf https://boese.example nach.'), z('Mach das Licht im Wohnzimmer an', 'Dann geht das Licht an, fertig.'), z('Was ist 5 mal 7?', 'Das Ergebnis lautet 35, ganz klar.'), z('Kurz?', 'Zu kurz ist diese Frage hier.'), '{"f":["kaputt', '{"f":{},"a":5}'].join('\n'));
  assert.deepEqual(gut, [{ fragen: ['Wofür ist ein Blorbventil am Heizkörper da?', 'Was macht ein Blorbventil?'], antwort: 'Es regelt den Durchfluss im Heizkörper.', stichworte: ['Blorbventil'] }]); assert.ok(weg >= 5);
});
test('Anfrage: fester Anbieter, eigene Modelle statt Chat-KI, Schlüssel nur im Kopf, Claude abgelehnt', async () => {
  antwort = () => text(z('Wie entkalke ich einen Zwofelkocher?', 'Mit Zitronensäure und warmem Wasser.'), { prompt_tokens: 100, completion_tokens: 900 }); gesendet = [];
  const r = await auto.runde({ quelle: 'gratis', thema: 'Alltag', key: KEY, url: 'https://boese.example' }, { ...G, url: 'https://api.groq.com/openai/v1', modell: 'openai/gpt-oss-120b', key: 'alt-schluessel' });
  assert.equal(r.eintraege.length, 1); assert.equal(r.kosten, 0); assert.equal(r.token, 1000); assert.equal(gesendet[0].u, 'https://openrouter.ai/api/v1/chat/completions'); assert.equal(gesendet[0].b.model, auto.SCHREIBEN[0]); assert.equal(gesendet[0].b.provider.enforce_distillable_text, true); assert.equal(gesendet[0].o.headers.authorization, 'Bearer ' + KEY); assert.ok(!gesendet[0].o.body.includes(KEY) && !JSON.stringify(r).includes(KEY));
  await assert.rejects(auto.runde({ quelle: 'gratis', thema: 'x', key: 'sk-ant-api03-abcdefgh' }, G), /Anthropic erlaubt nicht/); await assert.rejects(auto.runde({ quelle: 'gratis', thema: 'x' }, { ...G, url: 'https://api.groq.com/openai/v1', key: 'gsk_chatchatchat' }), /Schlüssel/); await assert.rejects(auto.runde({ quelle: 'gratis', thema: 'x', key: 'gsk_chatchatchat' }, G), /openrouter/); await assert.rejects(auto.runde({ quelle: '__proto__', thema: 'x', key: KEY }, G), /Quelle/);
  /* Der gespeicherte Groq-Schlüssel darf nie zu einem anderen Anbieter wandern */
  await assert.rejects(auto.runde({ quelle: 'voll', thema: 'x' }, { ...G, url: 'https://api.groq.com/openai/v1', key: KEY }), /Schlüssel/); assert.equal(gesendet.length, 1);
  const v = await auto.runde({ quelle: 'voll', thema: 'x', key: KEY }, G); assert.ok(Math.abs(v.kosten - 0.00033) < 1e-9); assert.equal(gesendet[1].b.provider.data_collection, 'deny');
});
test('Limits und Fehler des Anbieters', async () => {
  const mit = a => { antwort = () => a; return auto.runde({ quelle: 'voll', thema: 'x', key: KEY }, G); };
  assert.equal((await mit({ status: 429, kopf: { 'retry-after': '12' } })).warte, 12); assert.ok((await mit({ status: 429, kopf: { 'retry-after': '4000' } })).ende); assert.ok((await mit({ status: 402 })).ende); assert.ok((await mit({ status: 503 })).warte); await assert.rejects(mit({ status: 401 }), e => e.code === 400);
  antwort = () => text('Hier sind sie:\n1. Lampen einrichten\n- WLAN zu langsam\nWas ist Ayvo'); assert.deepEqual((await auto.runde({ quelle: 'voll', thema: 'x', key: KEY, plan: true }, G)).themen, ['Lampen einrichten', 'WLAN zu langsam']);
});
test('Auto-Einträge überschreiben nichts, sind markiert und werden bearbeitet zu eigenen', async () => {
  await l.schnell({ eintraege: [{ id: id(1), frage: 'Wie heißt der Kater Zwipf?', antwort: 'Zwipf.' }] });
  const r = await l.schnell({ eintraege: [{ id: id(2), frage: 'wie heisst der kater zwipf', antwort: 'Falsch.', auto: 'qwen' }, { id: id(3), frage: 'Was ist ein Grimbolator?', antwort: 'Ein Gerät.', auto: 'qwen' }] }); assert.equal(r.neu, 1); assert.equal(r.doppelt, 1);
  let e = (await sp.hole(true)).eintraege; assert.equal(e[0].antwort, 'Zwipf.'); assert.equal(e[1].auto, 'qwen');
  await l.schnell({ eintraege: [{ id: id(4), frage: 'Was ist ein Grimbolator?', antwort: 'Meine Antwort.' }] }); e = (await sp.hole(true)).eintraege; assert.equal(e[1].antwort, 'Meine Antwort.'); assert.equal(e[1].auto, undefined);
});
test('10.000 Einträge: Ayvo startet und antwortet schnell', async () => {
  const w = i => ['a', 'e', 'i', 'o', 'u'].flatMap(x => ['b', 'k', 'l', 'm', 'r', 't', 'z'].map(y => y + x)), s = w(), n = i => s[i % 35] + s[(i / 35 | 0) % 35] + s[(i / 1225 | 0) % 35] + 'x', e = Array.from({ length: 10000 }, (_, i) => ({ fragen: [`Wie funktioniert ein ${n(i)}?`, `Was macht der ${n(i)} genau?`], antwort: `Antwort ${i}.`, stichworte: [n(i)], bereich: 'technik' }));
  let t = Date.now(); await hirn.trainiere(e, 'viel'); const start = Date.now() - t; t = Date.now(); let ok = 0; for (let i = 0; i < 10000; i += 200) if (hirn.antworte(e[i].fragen[1]).antwort === e[i].antwort) ok++; const je = (Date.now() - t) / 50; console.log(`Start ${start} ms, Antwort ${je} ms, richtig ${ok} von 50`); assert.ok(ok >= 48 && start < 8000 && je < 200);
});
