'use strict';
/* Baut Ayvo-KI 2.0 auf Vercel: alte Dateien Schritt für Schritt auf den neuen Stand bringen, neue Dateien prüfen, dann trainieren. */
const fs = require('fs'), { execFileSync } = require('child_process'), los = f => execFileSync(process.execPath, ['scripts/' + f + '.js'], { stdio: 'inherit' });
const neu = fs.readFileSync('package.json'); fs.copyFileSync('scripts/paket-alt.json', 'package.json');
for (const n of ['', 3, 4, 5, 6, 7, 8, 9, 10, 11]) los('patch' + n);
fs.writeFileSync('package.json', neu);
const SOLL = {
  'api/lernen.js': '980972953a4f8eef0fd182722417aefa91c5f205',
  'scripts/pdf-holen.js': 'f2cd7bcb932f8c24cc409520a2808561d4cdf879',
  'src/anhang.js': 'f600832f152f378be0710a33240b9829ae98ece4',
  'src/dauer.js': '4e79ba2429e4c0a1e6e8228d4b7bfd8433348b87',
  'src/websuche.js': '058b1c010520b089e4eae4033834ee3f86676aed',
  'web/anhang.js': 'bac59e5a51424847d7066c3bd7fccac4c7b0ca4b'
};
const falsch = Object.keys(SOLL).filter(f => require('crypto').createHash('sha1').update(fs.readFileSync(f)).digest('hex') !== SOLL[f]); if (falsch.length) throw new Error('Prüfsumme stimmt nicht: ' + falsch.join(', '));
for (const f of ['pdf-holen', 'trainieren', 'internet-test']) los(f);
