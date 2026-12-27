'use strict';
/* Eine Seite lesen, deren Adresse in der Frage steht. Schutz vor SSRF: nur https auf Port 443, nur öffentliche Adressen,
   verbunden wird genau mit der geprüften Adresse, jede Weiterleitung wird neu geprüft. Der Inhalt ist fremder Text. */
const https = require('https'), dns = require('dns'), net = require('net');
const GRENZE = 500 * 1024, SPRUENGE = 3;
const liste = (art, a) => { const b = new net.BlockList(); for (const x of a) { const [ip, n] = x.split('/'); b.addSubnet(ip, +n, art); } return b; };
const V4 = liste('ipv4', ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4', '168.63.129.16/32']);
/* Bei IPv6 ist nur der weltweite Bereich erlaubt: damit fallen ::1, fc00::/7, fe80::/10, ::ffff:0:0/96 und NAT64 weg */
const WELT = liste('ipv6', ['2000::/3']), V6 = liste('ipv6', ['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20']);
const oeffentlich = ip => { const art = net.isIP(ip); return art === 4 ? !V4.check(ip, 'ipv4') : art === 6 && !ip.includes('%') && WELT.check(ip, 'ipv6') && !V6.check(ip, 'ipv6'); };
const nein = was => new Error('Seite nicht lesbar: ' + was);
function pruefe(adresse) {
  const u = new URL(adresse), host = u.hostname.replace(/^\[|\]$/g, '');
  if (u.protocol !== 'https:' || u.port || u.username || u.password) throw nein('Adresse nicht erlaubt');
  if (net.isIP(host) && !oeffentlich(host)) throw nein('interne Adresse');
  return u;
}
/* Namensauflösung für die Verbindung selbst, so kann sich die Adresse zwischen Prüfen und Verbinden nicht ändern */
const sicher = loese => (host, opt, cb) => loese(host, { all: true, verbatim: true }, (e, a) => {
  if (e) return cb(e); if (!a.length || !a.every(x => oeffentlich(x.address))) return cb(nein('interne Adresse'));
  if (opt && opt.all) cb(null, a); else cb(null, a[0].address, a[0].family);
});
const hole = (u, signal, loese, anfrage) => new Promise((gut, schlecht) => {
  const q = anfrage(u, { agent: false, signal, lookup: sicher(loese), headers: { 'user-agent': 'AyvoKI/2.0', accept: 'text/html, text/plain', 'accept-encoding': 'identity' } }, r => {
    const ende = e => { r.destroy(); schlecht(e); };
    if ([301, 302, 303, 307, 308].includes(r.statusCode)) { r.destroy(); return r.headers.location ? gut({ weiter: r.headers.location }) : schlecht(nein('Weiterleitung ohne Ziel')); }
    const art = String(r.headers['content-type'] || '').toLowerCase();
    if (r.statusCode !== 200) return ende(nein('Fehler ' + r.statusCode));
    if (!/^text\/(html|plain)\b/.test(art)) return ende(nein('keine Textseite'));
    if (!/^(identity)?$/.test(r.headers['content-encoding'] || '')) return ende(nein('gepackt'));
    const teile = []; let n = 0; const fertig = () => gut({ art, roh: Buffer.concat(teile).subarray(0, GRENZE) });
    r.on('data', t => { teile.push(t); n += t.length; if (n >= GRENZE) { fertig(); r.destroy(); } }); r.on('end', fertig); r.on('error', schlecht); r.on('aborted', () => schlecht(nein('abgebrochen')));
  });
  q.on('error', schlecht); q.end();
});
const ZEICHEN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '–', mdash: '—', euro: '€' };
const zurueck = s => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, x) => { if (x[0] !== '#') return ZEICHEN[x] ?? m; const n = x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : +x.slice(1); return n <= 0x10ffff ? String.fromCodePoint(n) : m; });
/* Ein Durchlauf von vorn nach hinten, damit kaputtes HTML nicht bremst */
function ohneTags(html) {
  const klein = html.replace(/[A-Z]+/g, x => x.toLowerCase()), aus = []; let i = 0;
  while (i < html.length) {
    const a = html.indexOf('<', i); if (a < 0) { aus.push(html.slice(i)); break; } aus.push(html.slice(i, a), ' ');
    if (klein.startsWith('<!--', a)) { const e = klein.indexOf('-->', a + 4); if (e < 0) break; i = e + 3; continue; }
    const block = /^<(script|style|noscript|template|svg|nav|head|footer)(?![a-z0-9-])/.exec(klein.slice(a, a + 12));
    let e = a; if (block) { e = klein.indexOf('</' + block[1], a); if (e < 0) break; }
    e = klein.indexOf('>', e); if (e < 0) break; i = e + 1;
  }
  return zurueck(aus.join(''));
}
async function lies(adresse, { loese = dns.lookup, anfrage = https.request, zeit = 8000 } = {}) {
  const signal = AbortSignal.timeout(zeit); let u = pruefe(adresse);
  for (let i = 0; i <= SPRUENGE; i++) {
    const r = await hole(u, signal, loese, anfrage); if (r.weiter) { u = pruefe(new URL(r.weiter, u)); continue; }
    const satz = /charset=["']?([\w-]+)/.exec(r.art)?.[1]; let s; try { s = new TextDecoder(satz || 'utf-8').decode(r.roh); } catch { s = new TextDecoder().decode(r.roh); }
    if (!r.art.startsWith('text/html')) return { url: u.href, titel: u.hostname, text: s };
    /* Gibt es einen Hauptteil, zählt nur er: ohne Menüs und Kopfzeilen */
    const von = s.search(/<(main|article)[\s>]/i), bis = Math.max(s.lastIndexOf('</main>'), s.lastIndexOf('</article>')), haupt = von >= 0 ? ohneTags(s.slice(von, bis > von ? bis : s.length)) : '';
    return { url: u.href, titel: zurueck(/<title[^<>]{0,200}>([^<]{0,300})/i.exec(s)?.[1] || '').trim() || u.hostname, text: haupt.trim().length > 200 ? haupt : ohneTags(s) };
  }
  throw nein('zu viele Weiterleitungen');
}
module.exports = { lies, oeffentlich };
