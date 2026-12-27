'use strict';
/* Admin-Login (Passwort nur als scrypt-Hash in ADMIN_PASSWORD_HASH), Sitzungs-Cookie, API-Schlüssel, Anfrage-Bremse */
const crypto = require('crypto'), { promisify } = require('util');
const { key } = require('./speicher'), scrypt = promisify(crypto.scrypt), DAUER = 12 * 3600;
const gleich = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b), sha = s => crypto.createHash('sha256').update(s).digest('hex');
const HASH = () => String(process.env.ADMIN_PASSWORD_HASH || '');

async function passwortStimmt(pw) {
  const [art, salz, soll] = HASH().split('$'); if (art !== 'scrypt' || !salz || !soll) return false;
  const s = Buffer.from(soll, 'hex'); return gleich(s, await scrypt(String(pw).slice(0, 200), Buffer.from(salz, 'hex'), s.length));
}
const sicher = req => !!process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' && process.env.TRUST_PROXY === '1';
const name = req => (sicher(req) ? '__Host-' : '') + 'ayvo_ki';
const siegel = s => crypto.createHmac('sha256', key('sitzung')).update(s + HASH()).digest();
function sitzung(req) { const p = Date.now() + DAUER * 1000 + '.' + crypto.randomBytes(9).toString('base64url'); return `${name(req)}=${p}.${siegel(p).toString('base64url')}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAUER}${sicher(req) ? '; Secure' : ''}`; }
const abmelden = req => `${name(req)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${sicher(req) ? '; Secure' : ''}`;
function istAdmin(req) {
  const c = String(req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(name(req) + '=')); if (!c || !HASH()) return false;
  const [bis, z, s] = c.slice(name(req).length + 1).split('.'); if (!s || !(+bis > Date.now())) return false;
  return gleich(siegel(bis + '.' + z), Buffer.from(s, 'base64url'));
}
/* Zum Wiederansehen liegt der Schlüssel zusätzlich verschlüsselt da (AES-256-GCM, an seinen Hash gebunden). Geprüft wird weiter nur gegen den Hash. */
function verschliesse(k, hash) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key('schluessel'), iv).setAAD(Buffer.from(hash)), d = Buffer.concat([c.update(k), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); }
function zeigeSchluessel(k) { const b = Buffer.from(k.zu, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key('schluessel'), b.subarray(0, 12)).setAAD(Buffer.from(k.hash)).setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString(); }
function neuerSchluessel() { const k = 'ayvo_sk_' + crypto.randomBytes(32).toString('base64url'), hash = sha(k); return { klar: k, hash, zu: verschliesse(k, hash), anfang: k.slice(0, 13) }; }
const findeSchluessel = (req, liste) => { const m = /^Bearer (ayvo_sk_[\w-]{43})$/.exec(req.headers.authorization || ''); if (!m) return null; const h = Buffer.from(sha(m[1])); return liste.find(k => gleich(h, Buffer.from(k.hash))) || null; };

/* Bremse: höchstens n Anfragen je Zeitfenster (gilt je Server-Instanz) */
const topf = new Map();
function zuViel(wer, n, ms) {
  const t = Date.now(); let e = topf.get(wer); if (!e || t > e.bis) topf.set(wer, e = { n: 0, bis: t + ms });
  if (topf.size > 20000) for (const [k, v] of topf) if (t > v.bis || topf.size > 20000) topf.delete(k);
  return ++e.n > n;
}
const ip = req => (process.env.VERCEL && req.headers['x-real-ip']) || (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket?.remoteAddress || '?';
module.exports = { passwortStimmt, sitzung, abmelden, istAdmin, neuerSchluessel, zeigeSchluessel, findeSchluessel, zuViel, ip, eingerichtet: () => !!HASH() };
