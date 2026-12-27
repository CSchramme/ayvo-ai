'use strict';
/* Schnelle Prüfung vor dem Hochladen: Syntax, kein Inline-CSS/JS, kein innerHTML/eval, keine Emojis, keine Geheimnisse */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = path.join(__dirname, '..'); let schlecht = 0, n = 0;
const nein = (f, was) => { console.error(was + ':', f); schlecht++; };
for (const o of ['.', 'api', 'src', 'web', 'scripts', 'wissen']) for (const f of fs.readdirSync(path.join(root, o))) {
  const p = path.join(o, f), voll = path.join(root, p); if (!/\.(js|html|css|txt|json|svg)$/.test(f) || f === 'package-lock.json') continue; n++; const s = fs.readFileSync(voll, 'utf8');
  if (f.endsWith('.js')) try { execFileSync(process.execPath, ['--check', voll], { stdio: 'pipe' }); } catch { nein(p, 'Syntaxfehler'); }
  if (o === 'web' && (/\sstyle="(?!thin")|\son\w+="|<script>/.test(s) || /\.(inner|outer)HTML|insertAdjacentHTML|\beval\(/.test(s))) nein(p, 'Unsicherer Code');
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s)) nein(p, 'Emoji');
  if (/scrypt\$[0-9a-f]{16}|ayvo_sk_[\w-]{43}|BLOB_READ_WRITE_TOKEN\s*=\s*\S/.test(s)) nein(p, 'Geheimnis im Code');
}
console.log(schlecht ? schlecht + ' Problem(e)' : `Alles gut (${n} Dateien)`); process.exit(schlecht ? 1 : 0);
