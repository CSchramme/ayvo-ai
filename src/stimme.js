'use strict';
/* Vorlesen über ElevenLabs. Der Schlüssel bleibt auf dem Server. Verschickt wird nur der Text, der vorgelesen werden soll. */
const API = 'https://api.elevenlabs.io/v1/', MODELL = 'eleven_flash_v2_5', MAX = 1000;
async function ruf(key, pfad, daten) {
  let r; try { r = await fetch(API + pfad, { method: daten ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'xi-api-key': key, ...(daten && { 'content-type': 'application/json' }) }, ...(daten && { body: JSON.stringify(daten) }) }); } catch { throw new Error('ElevenLabs ist gerade nicht erreichbar.'); }
  if (r.ok) return r;
  const grund = await r.text().catch(() => '');
  throw new Error(/quota_exceeded/.test(grund) ? 'Das Guthaben bei ElevenLabs ist aufgebraucht.' : r.status === 401 ? 'ElevenLabs nimmt den Schlüssel nicht an. Er braucht die Rechte „Text to Speech“ und „Voices lesen“.' : r.status === 429 ? 'ElevenLabs ist gerade ausgelastet. Versuch es gleich noch einmal.' : `ElevenLabs meldet Fehler ${r.status}.`);
}
const liste = async key => ((await (await ruf(key, 'voices')).json()).voices || []).map(v => ({ id: String(v.voice_id), name: String(v.name).slice(0, 80) })).filter(v => /^[A-Za-z0-9]{10,40}$/.test(v.id));
/* Zum Vorlesen ohne Codeblöcke, Adressen und Zeichen der Formatierung */
const sprechbar = t => String(t).replace(/```[\s\S]*?(```|$)/g, ' ').replace(/(Bei Google suchen|Quelle|Nachgeschlagen bei)[^\n]*(?=\nhttps:|https:)/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[*_`#>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX);
const sprich = async (key, stimme, text) => Buffer.from(await (await ruf(key, `text-to-speech/${encodeURIComponent(stimme)}?output_format=mp3_44100_64`, { text, model_id: MODELL })).arrayBuffer());
/* Die eingerichteten Stimmen, Haupt- und Zweitstimme */
const stimmen = s => s?.an && s.key ? [s.eins && { nr: 1, name: s.eins.name }, s.zwei && { nr: 2, name: s.zwei.name }].filter(Boolean) : [];
module.exports = { liste, sprich, sprechbar, stimmen };
