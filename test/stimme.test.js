'use strict';
process.env.DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'ayvo-stimme-'));
const test = require('node:test'), assert = require('assert/strict'), http = require('http');
const app = require('../src/app'), sp = require('../src/speicher'), stimme = require('../src/stimme');

test('Sprechbarer Text: ohne Code, Adressen und Formatzeichen', () => {
  assert.equal(stimme.sprechbar('**Hallo** `du`\n```js\nx()\n```\nBei Google suchen: https://www.google.com/search?q=a'), 'Hallo du');
  assert.equal(stimme.sprechbar('a'.repeat(5000)).length, 1000);
});

test('Vorlesen: zwei Stimmen, Tagesgrenze, Schlüssel bleibt auf dem Server', async () => {
  const echt = global.fetch, rufe = [];
  global.fetch = async (u, o) => { if (!String(u).startsWith('https://api.elevenlabs.io/')) return echt(u, o); rufe.push(String(u)); assert.equal(o.headers['xi-api-key'], 'sk_test_0123456789012345678901'); return new Response(Buffer.from('TON')); };
  const s = http.createServer(typeof app === 'function' ? app : app.handle); await new Promise(f => s.listen(0, f)); const u = 'http://127.0.0.1:' + s.address().port;
  const ruf = (p, b) => echt(u + p, { method: b ? 'POST' : 'GET', headers: b && { origin: u, 'content-type': 'application/json' }, body: b && JSON.stringify(b) });
  try {
    assert.equal((await ruf('/api/sprich', { text: 'Hallo' })).status, 503);
    await sp.aendere(d => { d.stimme = { ...d.stimme, an: true, key: 'sk_test_0123456789012345678901', eins: { id: 'aaaaaaaaaaaaaaaaaaaa', name: 'Eins' }, zwei: { id: 'bbbbbbbbbbbbbbbbbbbb', name: 'Zwei' }, limit: 100 }; });
    const st = await (await ruf('/api/status')).text(); assert.match(st, /"stimmen":\[\{"nr":1,"name":"Eins"\},\{"nr":2,"name":"Zwei"\}\]/); assert.doesNotMatch(st, /sk_test/);
    const r = await ruf('/api/sprich', { text: 'Hallo', stimme: 2 }); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg'); assert.equal(await r.text(), 'TON'); assert.match(rufe[0], /text-to-speech\/bbbb/);
    assert.equal((await ruf('/api/sprich', { text: 'x'.repeat(99), stimme: 1 })).status, 429); assert.equal(rufe.length, 1);
    assert.equal((await ruf('/api/admin/stimmen', {})).status, 401);
  } finally { global.fetch = echt; s.close(); }
});
