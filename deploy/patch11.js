'use strict';
/* Bringt die Dateien von 1.9.1 beim Bauen auf 2.0. Jede Datei wird per Prüfsumme kontrolliert, sonst bricht der Bau ab. */
const fs = require('fs'), sha = s => require('crypto').createHash('sha1').update(s).digest('hex');
for (const t of fs.readFileSync(__dirname + '/patch11.txt', 'utf8').split('§§').slice(1)) {
  const [kopf, ...h] = t.split('§'), [f, ziel] = kopf.trim().split(' '); let s = fs.readFileSync(f, 'utf8'); if (sha(s) === ziel) continue;
  for (const x of h.reverse()) { const e = x.indexOf('\n'), [i, n] = x.slice(0, e).split(' ').map(Number); s = s.slice(0, i) + x.slice(e + 1, -1) + s.slice(i + n); }
  if (sha(s) !== ziel) throw new Error('Prüfsumme stimmt nicht: ' + f); fs.writeFileSync(f, s); console.log('aktualisiert', f);
}
