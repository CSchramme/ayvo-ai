'use strict';
/* Prüft beim Hochladen, ob die Internet-Suche klappt. Ein Fehler hier hält das Hochladen nicht auf. */
const { suche } = require('../src/internet');
(async () => { for (const q of ['Was ist Quantenverschränkung?', 'Wer ist Bundeskanzler von Deutschland?', 'Wer hat die WM 2014 gewonnen?', 'Wie funktioniert ein Auto?', 'Was ist ein Mietvertrag', 'Wie alt ist der Papst', 'Was denkt meine Freundin über mich', 'asdf jkl qwertz', 'Raspberry Pi 5', 'Wer ist Angela Merkel'])
  try { const r = await suche(q); console.log('[internet]', q, '=>', r ? `${r.titel} (${r.wert.toFixed(2)}): ${r.text.slice(0, 140)}` : 'nichts Passendes'); } catch (e) { console.log('[internet]', q, 'Fehler:', e.message); } })();
