'use strict';
const test = require('node:test'), assert = require('node:assert'), bild = require('../src/bild');
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]), KONTO = 'a'.repeat(32), g = { url: 'https://api.groq.com/openai/v1', modell: 'qwen/qwen3.8-27b', key: 'bildtest', limit: 90 }, b = { an: true, konto: KONTO, key: 'x'.repeat(40) };
const mit = async (antwort, los) => { const echt = globalThis.fetch, auf = []; globalThis.fetch = async (u, o) => { auf.push({ u: String(u), o }); return antwort(String(u), o, auf.length); }; try { await los(auf); } finally { globalThis.fetch = echt; } };
const sagt = t => () => Response.json({ choices: [{ message: { content: t } }] });

test('Wunsch wird übersetzt, Verbotenes abgelehnt, auch wenn das Textmodell es durchlässt', async () => {
  await mit(sagt('Klar: {"ok":true,"prompt":"A red fox in snow"}'), async () => assert.equal(await bild.beschreibe(g, 'ein Fuchs im Schnee', []), 'A red fox in snow'));
  await mit(sagt('{"ok":false}'), async () => assert.rejects(bild.beschreibe(g, 'ein bekannter Politiker', []), e => e.code === 400));
  await mit(sagt('{"ok":true,"prompt":"a naked person"}'), async () => assert.rejects(bild.beschreibe(g, 'harmlos', []), e => e.code === 400));
  await mit(sagt('{"ok":true,"prompt":"x"}'), async auf => { await assert.rejects(bild.beschreibe(g, 'eine nackte Frau', []), e => e.code === 400); assert.equal(auf.length, 0); });
  await mit(sagt('kein JSON'), async () => assert.rejects(bild.beschreibe(g, 'Haus', []), /noch einmal/));
});
test('Bild kommt an, Ersatzmodell springt ein, Schlüssel geht nur an Cloudflare, Fehler sind verständlich', async () => {
  const gut = () => Response.json({ result: { image: JPG.toString('base64') } });
  await mit(gut, async auf => { assert.match(await bild.male(b, 'fox', [768, 1360]), /^data:image\/jpeg;base64,/); assert.ok(auf[0].u.startsWith(`https://api.cloudflare.com/client/v4/accounts/${KONTO}/ai/run/@cf/`)); assert.equal(auf[0].o.body.get('width'), '768'); assert.equal(auf[0].o.redirect, 'error'); });
  await mit((u, o, n) => n === 1 ? new Response('{}', { status: 404 }) : gut(), async auf => { await bild.male(b, 'fox'); assert.match(auf[1].u, /flux-1-schnell$/); });
  await mit(() => Response.json({ result: { image: Buffer.from('<svg onload=1>').toString('base64') } }), async () => assert.rejects(bild.male(b, 'fox'), /brauchbares/));
  await mit(() => new Response('{"errors":[{"code":10000}]}', { status: 401 }), async () => assert.rejects(bild.male(b, 'fox'), /Schlüssel/));
  await mit(() => new Response('{"errors":[{"code":4006,"message":"daily free allocation"}]}', { status: 429 }), async () => assert.rejects(bild.male(b, 'fox'), e => e.code === 429 && /heute leer/.test(e.message)));
  await mit(gut, async auf => { await assert.rejects(bild.male({ an: true, konto: '../x', key: 'k', frei: false }, 'fox'), /eingerichtet/); assert.equal(auf.length, 0); });
  assert.deepEqual(bild.masse('Hintergrund fürs Handy'), [768, 1360]); assert.deepEqual(bild.masse('ein Fuchs'), [1024, 1024]);
});
test('Ohne Schlüssel: Pollinations prüft und malt, bei Ausfall wird nichts gemalt', async () => {
  const frei = { an: false, frei: true }, ohne = { an: false, url: '' };
  await mit(sagt('{"ok":true,"prompt":"A red fox"}'), async auf => { assert.equal(await bild.beschreibe(ohne, 'ein Fuchs', []), 'A red fox'); assert.equal(auf[0].u, 'https://text.pollinations.ai/openai'); assert.equal(auf[0].o.redirect, 'error'); assert.equal(JSON.parse(auf[0].o.body).messages[0].role, 'system'); });
  for (const antwort of [() => { throw new TypeError('weg'); }, () => new Response('x', { status: 500 }), () => new Response('kein JSON'), sagt('kein JSON'), sagt('{"ok":false}')]) await mit(antwort, async () => assert.rejects(bild.beschreibe(ohne, 'Haus', [])));
  await mit(() => new Response(JPG), async auf => {
    assert.match(await bild.male(frei, 'a fox & a/b?', [768, 1360]), /^data:image\/jpeg;base64,/);
    assert.equal(auf[0].u, 'https://image.pollinations.ai/prompt/a%20fox%20%26%20a%2Fb%3F?width=768&height=1360&nologo=true&safe=true&private=true'); assert.equal(auf[0].o.redirect, 'error'); assert.equal(auf[0].o.headers, undefined);
  });
  await mit(() => new Response('', { status: 429 }), async () => assert.rejects(bild.male(frei, 'fox'), e => e.code === 429 && /15 Sekunden/.test(e.message)));
  await mit(() => new Response('<svg>'), async () => assert.rejects(bild.male(frei, 'fox'), /brauchbares/));
});
