'use strict';
/* Einmal selbst ausführen: node scripts/vercel-einrichten.js
   Fragt nach deinem Admin-Passwort, erzeugt APP_SECRET und legt beides bei Vercel ab. Nichts davon wird gespeichert oder angezeigt. */
const crypto = require('crypto'), readline = require('readline'), { execSync } = require('child_process');
/* Global installierte Befehle findet nicht jedes Fenster, darum den npm-Ordner selbst dazunehmen */
const path = require('path'); if (process.platform === 'win32') process.env.PATH = path.join(process.env.APPDATA, 'npm') + ';' + process.env.PATH;
const frage = t => new Promise(ok => { const r = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true }); r.question(t, a => { r.close(); process.stdout.write('\n'); ok(a); }); r._writeToOutput = s => { if (s.includes(t)) r.output.write(t); }; });
const setze = (name, wert, ueber) => execSync(`vercel env add ${name} production --sensitive${ueber ? ' --force' : ''}`, { input: wert, stdio: ['pipe', 'pipe', 'pipe'] });
(async () => {
  const pw = await frage('Neues Admin-Passwort (mindestens 10 Zeichen, die Eingabe bleibt unsichtbar): ');
  if (pw.length < 10) throw new Error('Zu kurz.');
  if (pw !== await frage('Noch einmal: ')) throw new Error('Die beiden Eingaben sind verschieden.');
  const salz = crypto.randomBytes(16);
  setze('ADMIN_PASSWORD_HASH', 'scrypt$' + salz.toString('hex') + '$' + crypto.scryptSync(pw, salz, 32).toString('hex'), true);
  /* APP_SECRET nie überschreiben, sonst sind gespeicherte Daten nicht mehr lesbar */
  try { setze('APP_SECRET', crypto.randomBytes(32).toString('hex')); } catch (e) { if (!/already|exist/i.test(String(e.stderr) + e.stdout)) throw new Error(String(e.stderr || e.message)); }
  console.log('Fertig. Jetzt neu veröffentlichen: vercel deploy --prod');
})().catch(e => { console.error(e.message); process.exit(1); });
