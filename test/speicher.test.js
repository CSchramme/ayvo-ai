'use strict';
/* Der Blob-Speicher wird nachgestellt, mit seiner Eigenheit: Gepackte Antworten tragen eine Kennung mit W/, zum Schreiben zählt nur die ohne. */
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto');
process.env.BLOB_READ_WRITE_TOKEN = 'nur-test'; process.env.APP_SECRET = 'nur-test';
let datei = null, etag = null, gepackt = false; const halt = () => { throw Object.assign(new Error('Precondition failed: ETag mismatch.'), { name: 'BlobPreconditionFailedError' }); };
const p = require.resolve('@vercel/blob'); require.cache[p] = { id: p, filename: p, loaded: true, exports: {
  async get(n, o) { if (!datei) return null; const schwach = gepackt || o.headers?.['accept-encoding'] !== 'identity'; return { statusCode: 200, stream: new Blob([datei]).stream(), blob: { etag: (schwach ? 'W/' : '') + etag } }; },
  async put(n, b, o) { await new Promise(f => setTimeout(f, 5)); if (datei && o.ifMatch !== etag) halt(); datei = b; etag = `"${crypto.randomBytes(8).toString('hex')}"`; return { etag }; }
} };
const sp = require('../src/speicher');
test('Speichern klappt auch bei großen, gepackten Dateien, fremde Änderungen gehen nicht verloren', async () => {
  await sp.aendere(d => { d.offen.push({ id: 'a' }); }); await sp.aendere(d => { d.offen.push({ id: 'b' }); }); gepackt = true; await sp.aendere(d => { d.offen.push({ id: 'c' }); });
  let einmal = true; await sp.aendere(d => { if (einmal) { einmal = false; etag = '"fremd"'; } d.offen.push({ id: 'd' }); });
  assert.deepEqual((await sp.hole(true)).offen.map(x => x.id), ['a', 'b', 'c', 'd']);
});
