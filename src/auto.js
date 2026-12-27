'use strict';
/* Auto-Training: Ein offenes Sprachmodell schreibt Fragen und Antworten, Ayvo prüft und lernt sie.
   Ein eingetippter Schlüssel gilt nur für den Aufruf, er wird weder gespeichert noch protokolliert.
   Gratis läuft über eigene Modelle bei OpenRouter. Das Limit der Chat-KI bleibt davon unberührt.
   Bewusst nur offene Modelle, deren Anbieter das Training mit ihren Texten erlauben: Claude, GPT und Gemini verbieten es, mit ihren Texten andere Chat-KIs zu trainieren. */
const hirn = require('./hirn'), lernen = require('./lernen'), { norm } = require('./text'), { befehl } = require('./rechnen');
/* Die Kette: Ein kleines Modell schreibt, ein größeres prüft. Ist eins leer oder weg, kommt sofort das nächste dran. */
const SCHREIBEN = ['nvidia/nemotron-3.5-lightning:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-31b-it:free'];
const PRUEFEN = ['nvidia/nemotron-3-ultra-550b-a55b:free', 'z-ai/glm-5.3:free', 'prime-intellect/intellect-4:free', 'nvidia/nemotron-3.5-super-vl:free'];
const QUELLEN = {
  gratis: { url: 'https://openrouter.ai/api/v1', modelle: SCHREIBEN, menge: 18, laenge: 6000, frei: true },
  voll: { url: 'https://openrouter.ai/api/v1', modelle: ['qwen/qwen4-35b-a3b'], menge: 30, laenge: 5500, preis: [0.06, 0.36] }
};
const fehler = (code, text) => Object.assign(new Error(text), { code }), kurz = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
const passt = (q, g) => !!g.key && !!g.url && new URL(g.url).host === new URL(q.url).host;
function schluessel(b, q, g, dauer) {
  const k = kurz(b.key, 400);
  if (/^sk-ant-/.test(k)) throw fehler(400, 'Das ist ein Claude-Schlüssel. Anthropic erlaubt nicht, mit Claude-Texten eine andere Chat-KI zu trainieren. Nimm einen Schlüssel von OpenRouter.');
  if (k && !/^[\x21-\x7e]{10,400}$/.test(k)) throw fehler(400, 'Der Schlüssel sieht nicht richtig aus.');
  if (k && q.frei && !/^sk-or-/.test(k)) throw fehler(400, 'Der Schlüssel muss von openrouter.ai sein, er beginnt mit „sk-or-“.');
  if (k) return k; if (q.frei ? dauer?.key : passt(q, g)) return q.frei ? dauer.key : g.key; throw fehler(400, 'Trag einen Schlüssel ein.');
}
const REGELN = 'Du schreibst deutsches Übungsmaterial für einen Frage-Antwort-Assistenten. Nimm nur gesichertes, zeitloses Allgemeinwissen. Lass alles weg, was du nicht sicher weißt oder was sich schnell ändert: Preise, Rekorde, Versionen, Nachrichten, Amtsinhaber. Schreib nichts über einzelne Privatpersonen und nichts über den Assistenten selbst. Bei Strom, Gas, Medizin und Recht nenn nur Grundlagen und verweise bei Gefahr auf Fachleute. Keine Links, keine Emojis.';
const antworten = (thema, menge, schon, tiefer) => `Schreib ${menge} verschiedene Einträge zum Thema "${thema}". ${tiefer ? 'Die naheliegenden Fragen gibt es schon, geh mehr ins Detail. ' : 'Nimm Fragen, die Menschen wirklich oft stellen. '}Jede Frage muss für sich allein verständlich sein.\nJede Zeile ist genau ein JSON-Objekt, sonst nichts:\n{"f":["Frage","dieselbe Frage anders gestellt"],"a":"Antwort in ein bis drei Sätzen","s":["Stichwort","Stichwort"]}${schon.length ? '\nDiese Fragen gibt es schon, nicht wiederholen:\n' + schon.join('\n') : ''}`;
const planen = thema => `Teile das Thema "${thema}" in 40 klar getrennte Unterthemen auf, zu denen Menschen im Alltag Fragen stellen. Schreib je Zeile nur ein Unterthema mit höchstens acht Wörtern, das ohne das Oberthema verständlich ist. Keine Nummern, keine Einleitung.`;

async function sende(q, modell, key, text, laenge, { regeln = REGELN, frist = 50000 } = {}) {
  const ende = AbortSignal.timeout(Math.max(frist, 1000));
  const ruf = mehr => fetch(q.url + '/chat/completions', { method: 'POST', redirect: 'error', signal: ende, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify({ model: modell, messages: [{ role: 'system', content: regeln }, { role: 'user', content: text }], max_tokens: laenge, provider: q.frei ? { enforce_distillable_text: true } : { data_collection: 'deny' }, ...mehr }) });
  let r;
  try { r = await ruf({ reasoning: { effort: 'none' } }); if (r.status === 400 || r.status === 422) r = await ruf({}); }
  catch (e) { console.error('[auto]', e.name); return { warte: 10 }; }
  if (r.status === 401 || r.status === 403) throw fehler(400, 'Der Anbieter nimmt den Schlüssel nicht an.');
  if (q.frei && r.status === 404) return { weg: true };
  /* Gratis gibt es zwei Limits: eins für den ganzen Tag über alle Modelle, eins je Modell. Beim zweiten hilft das nächste Modell. */
  if (q.frei && r.status === 429) { const t = JSON.stringify(await r.json().catch(() => '')).slice(0, 2000); if (/per-day/i.test(t) || Number(r.headers.get('x-ratelimit-limit')) >= 50) return { ende: 'Das Gratis-Limit für heute ist erreicht. Nach Mitternacht (Weltzeit) geht es weiter.' }; return { warte: 20 }; }
  if (r.status === 429 || r.status === 402 || r.status >= 500) {
    const s = Math.ceil(Number(r.headers.get('retry-after')) || 0);
    if (r.status === 402 && !s) return { ende: 'Das Guthaben oder das Limit des Schlüssels ist aufgebraucht.' };
    if (s > 180) return { ende: 'Das Gratis-Limit für heute ist erreicht. Morgen geht es weiter.' };
    return { warte: s || 20 };
  }
  if (!r.ok) throw fehler(502, 'Der Anbieter meldet Fehler ' + r.status + '.');
  let j; try { j = await r.json(); } catch { return { warte: 10 }; }
  const zahl = x => Number.isFinite(x) && x > 0 ? x : 0, u = j?.usage || {}, rein = zahl(u.prompt_tokens), raus = zahl(u.completion_tokens), roh = j?.choices?.[0]?.message?.content;
  return { text: typeof roh === 'string' ? roh.replace(/<think>[\s\S]*?(<\/think>|$)/g, '') : '', token: rein + raus, kosten: q.preis ? zahl(u.cost) || (rein * q.preis[0] + raus * q.preis[1]) / 1e6 : 0 };
}
/* Taugt keins der bekannten Modelle mehr, nach anderen kostenlosen und offenen sehen. Die Liste ist öffentlich, der Schlüssel geht nicht mit. */
const NICHT = /qwen|guard|safety|decider|toolcall|router|embed|omni|-vl|(^|[^\d.])[01](\.\d)?b(?![a-z])|latest/i; let liste = null, geholt = 0;
async function andere() {
  if (!liste || Date.now() - geholt > 6 * 36e5) {
    geholt = Date.now(); liste = [];
    try { const r = await fetch(QUELLEN.gratis.url + '/models', { redirect: 'error', signal: AbortSignal.timeout(10000) }), j = r.ok ? await r.json() : null; liste = (Array.isArray(j?.data) ? j.data : []).filter(m => typeof m.id === 'string' && /^[\w.-]+\/[\w.-]+:free$/.test(m.id) && m.is_open_weight !== false && m.context_length >= 32000 && !NICHT.test(m.id)).map(m => m.id); } catch (e) { console.error('[auto] Modell-Liste', e.name); }
  }
  return liste.filter(m => !SCHREIBEN.includes(m) && !PRUEFEN.includes(m)).slice(0, 4);
}
/* Ein Auftrag für die Kette. weg merkt sich leere Modelle, zaehle sagt, ob noch eine Anfrage frei ist. Zurück kommt { text, modell } oder { ende } oder { warte }. */
async function kette(key, modelle, text, laenge, { weg = {}, zaehle = () => true, ohne, bis = Date.now() + 50000, regeln } = {}) {
  const probiere = async l => {
    for (const modell of l) {
      if (modell === ohne || weg[modell] > Date.now()) continue; if (bis - Date.now() < 5000) return { warte: 60 }; if (!zaehle()) return { ende: 'Das eingestellte Tageslimit ist erreicht.' };
      const r = await sende(QUELLEN.gratis, modell, key, text, laenge, { regeln, frist: Math.min(bis - Date.now(), 100000) }); if (r.ende) return r; if (r.text?.trim()) return { ...r, modell };
      weg[modell] = Date.now() + (r.weg ? 24 * 36e5 : 10 * 60e3); console.log('[auto] nächstes Modell nach', modell, r.weg ? 'fehlt' : 'leer');
    }
    return null;
  };
  return await probiere(modelle) || await probiere(await andere()) || { warte: 60 };
}
const SPERRE = /https?:|www\.|\bayvo\b|\baibo\b|sprachmodell|als (eine )?ki\b/i, BUNT = /\p{Extended_Pictographic}/u;
/* Nur saubere, neue Einträge durchlassen. Was Ayvo schon kann oder als Schaltbefehl versteht, bleibt draußen. */
function pruefe(roh) {
  const gut = [], da = new Set(); let weg = 0;
  for (const s of roh.match(/\{[^{}]*\}/g) || []) {
    let x; try { x = JSON.parse(s); } catch { weg++; continue; }
    const fragen = [...new Set((Array.isArray(x.f) ? x.f : [x.f]).map(y => kurz(y, 220)))].filter(y => y.length >= 8 && y.length <= 200).slice(0, 3), antwort = kurz(x.a, 900), stichworte = lernen.worte(Array.isArray(x.s) ? x.s : []).slice(0, 6);
    const alles = [...fragen, antwort, ...stichworte].join(' '), k = fragen.length && norm(fragen[0]);
    if (!k || da.has(k) || antwort.length < 12 || antwort.length > 800 || SPERRE.test(alles) || BUNT.test(alles)) { weg++; continue; }
    const kann = hirn.antworte(fragen[0]); if (fragen.some(f => befehl(f)) || kann.quelle === 'regel' || kann.quelle === 'rechner' || kann.quelle !== 'keine' && kann.sicherheit >= 0.9) { weg++; continue; }
    da.add(k); gut.push({ fragen, antwort, stichworte });
  }
  return { gut, weg };
}
const themenAus = t => [...new Set(t.split('\n').map(z => kurz(z.replace(/^[\s\d.)*•-]+/, ''), 120)).filter(z => z.length > 2 && z.length < 100 && !z.endsWith(':') && !SPERRE.test(z)))].slice(0, 50), gemerkt = {};
async function runde(b, g, dauer) {
  const q = Object.hasOwn(QUELLEN, String(b.quelle)) ? QUELLEN[b.quelle] : null; if (!q) throw fehler(400, 'Diese Quelle gibt es nicht.');
  const thema = kurz(b.thema, 120).replace(/["\\]/g, ''); if (!thema) throw fehler(400, 'Das Thema fehlt.');
  const key = schluessel(b, q, g, dauer), hol = async (text, laenge) => q.frei ? kette(key, q.modelle, text, laenge, { weg: gemerkt, bis: Date.now() + 100000 }) : { modell: q.modelle[0], ...await sende(q, q.modelle[0], key, text, laenge) };
  if (b.plan === true) { const r = await hol(planen(thema), 1500); if (r.text === undefined) return r; return { modell: r.modell, token: r.token, kosten: r.kosten, themen: themenAus(r.text) }; }
  const schon = (Array.isArray(b.schon) ? b.schon : []).map(x => kurz(x, 90)).filter(Boolean).slice(0, 40), r = await hol(antworten(thema, q.menge, schon, b.tiefer === true), q.laenge); if (r.text === undefined) return r;
  const { gut, weg } = pruefe(r.text); return { modell: r.modell, token: r.token, kosten: r.kosten, eintraege: gut, weg };
}
const MODELLE = Object.values(QUELLEN).flatMap(q => q.modelle);
module.exports = { runde, pruefe, kette, planen, antworten, themenAus, SCHREIBEN, PRUEFEN, MODELLE, lage: (g, dauer) => ({ gratis: { modell: SCHREIBEN[0], da: !!dauer?.key }, voll: { modell: QUELLEN.voll.modelle[0], da: passt(QUELLEN.voll, g) } }) };
