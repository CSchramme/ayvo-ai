'use strict';
/* Speicher: eine verschlüsselte Datei (AES-256-GCM). Auf Vercel im privaten Blob-Speicher, auf dem eigenen Server unter data/.
   APP_SECRET nie ändern, sonst sind alte Daten nicht mehr lesbar. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DATEN = process.env.DATA_DIR || path.join(__dirname, '..', 'data'), DATEI = path.join(DATEN, 'ayvo-ki.enc'), BLOB = 'ayvo-ki/daten.enc';
const imBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

let geheim = null;
function secret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  if (process.env.VERCEL) throw new Error('APP_SECRET fehlt');
  if (geheim) return geheim;
  const f = path.join(DATEN, 'secret.key');
  try { return (geheim = fs.readFileSync(f, 'utf8').trim()); } catch { }
  fs.mkdirSync(DATEN, { recursive: true, mode: 0o700 }); geheim = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(f, geheim, { mode: 0o600 }); return geheim;
}
const key = zweck => crypto.createHash('sha256').update(`ayvo-ki-${zweck}|${secret()}`).digest();
function zu(o) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key('daten'), iv), d = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); }
function auf(b) { const d = crypto.createDecipheriv('aes-256-gcm', key('daten'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); }

const leer = () => ({ eintraege: [], offen: [], schluessel: [], sperre: { an: false, titel: 'Wir arbeiten an Ayvo.', text: 'Gleich geht es weiter.' }, ansage: { an: false, art: 'info', text: '' }, internet: { an: true }, netz: { frei: true, an: false, key: '', limit: 33 }, dauer: { selbst: true, an: false, key: '', limit: 48, themen: ['Smart Home', 'Technik-Hilfe', 'Alltag'] }, stimme: { an: false, key: '', eins: null, zwei: null, limit: 5000, tag: '', heute: 0 }, bild: { frei: true, an: false, konto: '', key: '', limit: 90 }, gross: { an: false, url: '', modell: '', key: '', limit: 200 }, nutzung: { chat: 0, api: 0, gross: 0, tag: '', heute: 0 }, training: { stand: '' }, trainings: [], log: [] });
let cache = null, zeit = 0;
/* Ungepackt laden: Bei gepackten Antworten beginnt die Kennung (ETag) mit W/, und damit lehnt der Blob-Speicher jedes Schreiben ab */
async function lies() {
  let roh = null, etag = null;
  if (imBlob()) { const r = await require('@vercel/blob').get(BLOB, { access: 'private', useCache: false, headers: { 'accept-encoding': 'identity' } }); if (r && r.statusCode === 200) { roh = Buffer.from(await new Response(r.stream).arrayBuffer()); etag = r.blob.etag.replace(/^W\//, ''); } }
  else { try { roh = fs.readFileSync(DATEI); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  cache = { ...leer(), ...(roh ? auf(roh) : {}) }; zeit = Date.now(); return { d: cache, etag };
}
async function schreib(d, etag) {
  const b = zu(d);
  if (imBlob()) await require('@vercel/blob').put(BLOB, b, { access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream', cacheControlMaxAge: 60, ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }) });
  else { fs.mkdirSync(DATEN, { recursive: true, mode: 0o700 }); fs.writeFileSync(DATEI + '.neu', b, { mode: 0o600 }); fs.renameSync(DATEI + '.neu', DATEI); }
}
/* Zwischenspeicher, damit nicht jede Frage den Speicher liest: normal zwei Minuten, auf Wunsch kürzer (in Millisekunden) oder ganz frisch (true) */
const hole = alter => alter !== true && cache && Date.now() - zeit < (alter || 120e3) ? Promise.resolve(cache) : lies().then(x => x.d);
let reihe = Promise.resolve();
function aendere(fn) {
  const lauf = reihe.then(async () => {
    for (let i = 0; ; i++) {
      const stand = await lies(), d = structuredClone(stand.d), erg = await fn(d);
      d.log = d.log.slice(-200); d.offen = d.offen.slice(-500); d.trainings = d.trainings.slice(-20);
      try { await schreib(d, stand.etag); cache = d; zeit = Date.now(); return erg; } catch (e) { if (i > 4 || !/precondition|etag|already exists/i.test(e.name + e.message)) throw e; await new Promise(f => setTimeout(f, 100 + Math.random() * 400 * i)); }
    }
  });
  reihe = lauf.catch(() => { }); return lauf;
}
module.exports = { hole, aendere, key, imBlob };
