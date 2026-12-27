'use strict';
const test = require('node:test'), assert = require('node:assert'), http = require('http');
const { frage, ersatzVon, lernbar, ERSATZ } = require('../src/gross'), hirn = require('../src/hirn');
test('Großes Modell bekommt passendes Wissen, Nachdenken wird entfernt, unbekannte Felder schaden nicht', async () => {
  const auf = []; let streng = false; const srv = http.createServer(async (q, r) => { let t = ''; for await (const c of q) t += c; const b = JSON.parse(t); auf.push(b); if (streng && b.reasoning_effort) { r.statusCode = 400; return r.end('{}'); } r.end(JSON.stringify({ choices: [{ message: { content: '<think>hm</think>\nHallo.' } }] })); });
  await new Promise(f => srv.listen(0, f)); const g = { url: `http://127.0.0.1:${srv.address().port}/v1`, modell: 'm', limit: 50 };
  await hirn.trainiere([{ fragen: ['Wann öffnet das Vereinsheim Zwackelburg?'], antwort: 'Um 17 Uhr.', bereich: 'alltag' }, { fragen: ['Wie heißt der Kater?'], antwort: 'Mikesch.', bereich: 'alltag' }], 'g1');
  const w = hirn.umfeld('Schreib eine Einladung ins Vereinsheim Zwackelburg'); assert.deepEqual(w, [{ frage: 'Wann öffnet das Vereinsheim Zwackelburg?', antwort: 'Um 17 Uhr.' }]); assert.deepEqual(hirn.umfeld('Erzähl eine Geschichte vom Mond'), []);
  assert.equal(await frage(g, 'x', [], w), 'Hallo.'); assert.match(auf[0].messages[0].content, /Um 17 Uhr/); assert.equal(auf[0].reasoning_effort, 'none');
  streng = true; assert.equal(await frage(g, 'x'), 'Hallo.'); assert.equal(auf.length, 3); assert.ok(!auf[2].messages[0].content.includes('gespeichertes Wissen')); srv.closeAllConnections(); srv.close();
});
test('Antwort kommt Stück für Stück, Nachdenken bleibt unsichtbar, das passende Feld wird gemerkt', async () => {
  let n = 0, art = 0; const auf = [], srv = http.createServer(async (q, r) => {
    let t = ''; for await (const c of q) t += c; const b = JSON.parse(t); n++; auf.push(b); if (b.max_tokens === 1200) { r.statusCode = 400; return r.end('{}'); }
    r.setHeader('content-type', 'text/event-stream'); r.write(': bitte warten\n\n');
    for (const s of ['<thi', 'nk>geheim</th', 'ink>\n', 'Grü', 'ße ', 'dich']) { const z = Buffer.from('data: ' + JSON.stringify({ choices: [{ delta: { content: s } }] }) + '\n\n'); r.write(z.subarray(0, z.length - 9)); await new Promise(f => setTimeout(f, 15)); r.write(z.subarray(z.length - 9)); }
    if (art === 1) return r.destroy(); if (art === 2) return r.end('data: {"error":{"message":"x"}}\n\n'); r.end('data: [DONE]\n\n');
  });
  await new Promise(f => srv.listen(0, f)); const g = { url: `http://127.0.0.1:${srv.address().port}/v1`, modell: 's', limit: 50 }, st = [];
  assert.equal(await frage(g, 'x', [], [], t => st.push(t)), 'Grüße dich'); assert.deepEqual(st, ['Grü', 'ße ', 'dich']); assert.equal(n, 2); assert.equal(auf[1].stream, true);
  await frage(g, 'x', [], [], () => { }); assert.equal(n, 3);
  for (art of [1, 2]) { const wie = {}; assert.match(await frage(g, 'x', [], [], () => { }, wie), /^Grüße/); assert.equal(wie.abgeschnitten, true); }
  srv.closeAllConnections(); srv.close();
});
test('Limit leer: das Ersatzmodell springt ein, leere Modelle werden übersprungen, sonst ehrliche Wartezeit', async () => {
  const auf = [], leer = {}, srv = http.createServer(async (q, r) => { let t = ''; for await (const c of q) t += c; const b = JSON.parse(t); auf.push(b.modell || b.model); const l = leer[b.model]; if (l) { r.statusCode = l.s; if (l.w) r.setHeader('retry-after', l.w); return r.end('{}'); } if (!b.stream) return r.end(JSON.stringify({ choices: [{ message: { content: b.model } }] })); r.setHeader('content-type', 'text/event-stream'); r.end('data: ' + JSON.stringify({ choices: [{ delta: { content: b.model } }] }) + '\n\ndata: [DONE]\n\n'); });
  await new Promise(f => srv.listen(0, f)); ERSATZ.set('127.0.0.1', ['a', 'b']); const g = { url: `http://127.0.0.1:${srv.address().port}/v1`, modell: 'a', key: 'k', limit: 50 };
  let wie = {}; assert.equal(await frage(g, 'x', [], [], null, wie), 'a'); assert.equal(wie.ersatz, undefined);
  leer.a = { s: 429, w: 1 }; const st = []; assert.equal(await frage(g, 'x', [], [], t => st.push(t), wie = {}), 'b'); assert.equal(wie.ersatz, 'b'); assert.deepEqual(st, ['b']); assert.deepEqual(auf, ['a', 'a', 'b']);
  assert.equal(await frage(g, 'x'), 'b'); assert.equal(auf.length, 4);
  leer.b = { s: 429, w: 7200 }; await assert.rejects(frage(g, 'x'), e => e.limit && e.warte <= 1); await assert.rejects(frage({ ...g, ersatz: false }, 'x'), /Limit/); assert.equal(auf.length, 5);
  delete leer.a; await new Promise(f => setTimeout(f, 1050)); assert.equal(await frage(g, 'x', [], [], null, wie = {}), 'a'); assert.equal(wie.ersatz, undefined);
  delete leer.b; assert.equal(await frage({ ...g, modell: 'b', ersatz: false }, 'x', [], [], null, { sofort: true }), 'b');
  leer.a = { s: 503 }; assert.equal(await frage(g, 'x'), 'b'); leer.a = { s: 401 }; await assert.rejects(frage(g, 'x'), /Schlüssel/); delete leer.a;
  const eng = { ...g, key: 'k2', limit: 1 }; assert.equal(await frage(eng, 'x'), 'a'); assert.equal(await frage(eng, 'x'), 'b'); await assert.rejects(frage(eng, 'x'), /Tageslimit/);
  ERSATZ.delete('127.0.0.1'); srv.closeAllConnections(); srv.close();
});
test('Ersatz nur bei Groq, Mitlernen nur bei Modellen, die es erlauben', () => {
  const q = { url: 'https://api.groq.com/openai/v1', modell: 'qwen/qwen3.8-27b' }; assert.equal(ersatzVon(q), 'openai/gpt-oss-120b'); assert.equal(ersatzVon({ ...q, modell: 'openai/gpt-oss-120b' }), 'qwen/qwen3.8-27b'); assert.equal(ersatzVon({ ...q, ersatz: false }), null); assert.equal(ersatzVon({ url: 'https://openrouter.ai/api/v1', modell: 'x' }), null); assert.equal(ersatzVon({ url: '' }), null);
  for (const modell of ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'qwen4:35b-a3b']) assert.ok(lernbar({ ...q, modell }), modell); for (const modell of ['anthropic/claude-opus-5', 'google/gemini-3', 'openai/gpt-5', 'openai/o3', 'x-ai/grok-4']) assert.ok(!lernbar({ url: 'https://openrouter.ai/api/v1', modell }), modell); assert.ok(!lernbar({ url: 'https://api.openai.com/v1', modell: 'x' }));
});
test('Schnell, Mittel, Nachdenken: jede Stufe nimmt ihr Modell, denkt passend lange und hat Ersatz', async () => {
  const auf = [], echt = globalThis.fetch, leer = new Set(); globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); auf.push(b); return leer.has(b.model) ? new Response('{}', { status: 429, headers: { 'retry-after': '1' } }) : Response.json({ choices: [{ message: { content: b.model, reasoning: 'geheim' } }] }); };
  try {
    const g = { url: 'https://api.groq.com/openai/v1', modell: 'qwen/qwen3.8-27b', key: 'stufen', limit: 50 };
    assert.equal(await frage(g, 'x', [], [], null, { modus: 'schnell' }), 'openai/gpt-oss-20b'); assert.equal(auf[0].reasoning_effort, 'low'); assert.equal(auf[0].include_reasoning, false);
    assert.equal(await frage(g, 'x', [], [], null, { modus: 'mittel' }), 'qwen/qwen3.8-27b'); assert.equal(auf[1].reasoning_effort, 'none'); assert.equal(auf[1].include_reasoning, undefined);
    assert.equal(await frage(g, 'x', [], [], null, { modus: 'denken' }), 'openai/gpt-oss-120b'); assert.equal(auf[2].reasoning_effort, 'high'); assert.ok(auf[2].max_tokens > 5000 && auf[2].max_tokens <= 6500); assert.match(auf[2].messages[0].content, /gründlich/);
    leer.add('openai/gpt-oss-120b'); const wie = { modus: 'denken' }; assert.equal(await frage(g, 'x', [], [], null, wie), 'qwen/qwen3.8-27b'); assert.equal(wie.ersatz, 'qwen/qwen3.8-27b'); assert.equal(auf.at(-1).reasoning_effort, 'high'); assert.equal(auf.at(-1).reasoning_format, 'hidden');
    assert.equal(await frage({ url: 'https://openrouter.ai/api/v1', modell: 'z', limit: 50 }, 'x', [], [], null, { modus: 'denken' }), 'z'); assert.deepEqual(auf.at(-1).reasoning, { effort: 'high' });
  } finally { globalThis.fetch = echt; }
});
