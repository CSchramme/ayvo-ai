'use strict';
/* Suche im Internet: mit Schlüssel über Tavily, sonst (oder bei Ausfall) über freie Quellen ohne Schlüssel.
   Die Funde sind fremde Texte: Sie gehen nur als Information ans Modell, nie als Anweisung. */
const { norm, FUELL } = require('./text'), seite = require('./seite');
const ADRESSE = 'https://api.tavily.com/search', merk = new Map();
const fehler = (text, leer) => Object.assign(new Error(text), { code: 502, leer: !!leer });
/* Ausdrücklich gewünscht: "Such im Internet nach ...", "Google mal ...", "Schau online nach ..." */
const DIREKT = /(^|\s)(im|ins|aus dem|übers?|durchs?) (inter)?net(?![\wäöüß])|(^|\s)im web(?![\wäöüß])|(^|\s)(google|googel|googl)\S*\s|(^|\s)recherchier|(^|\s)(such|schau|guck|sieh)\S*\s([^.?!]*\s)?(online|web)(?![\wäöüß])/i;
/* Ein Ausdruck wie "WLAN mit dem Internet verbinden" ist keine Suche */
const KEINE = /internet\s*(geht|verbind|verbund|funktioniert|langsam|ausgefallen|weg)|(ohne|kein|mit dem|mein|unser) (inter)?net/i;
/* Themen, bei denen gelerntes Wissen schnell veraltet */
const FRISCH = /(^|[^\wäöüß])(aktuell\S*|heute|gestern|morgen|zurzeit|derzeit\S*|momentan|gerade eben|neueste\S*|neuste\S*|letzte[nrs]? (woche|monat|spiel\S*|jahr)|diese[nrs]? (woche|monat|jahr|wochenende)|nachrichten|news|schlagzeilen|wetter\S*|temperaturen|öffnungszeiten|geöffnet|preis\S*|kostet|kosten|teuer|billig\S*|angebot\S*|verfügbar|spielstand|ergebnis\S*|tabelle der|bundesliga|champions league|aktienkurs|kurs von|bitcoin|erscheint|erscheinungsdatum|release|veröffentlicht|testsieger|bewertungen|fahrplan|stau|streik\S*|feiertag\S*|20(2[5-9]|3\d))(?![\wäöüß])/i;
const FRAGT = /\?\s*$|^\s*(wer|was|wie|wo|wann|welche\S*|wieviel|gibt|ist|hat|zeig|sag|nenn|finde?)\s/i;
const PERSOENLICH = /(^|\s)(ich|mir|mich|mein\S*|wir|uns)(\s|$)[^?]*(heute|morgen|gestern)|(guten morgen|wie geht)/i;
const direkt = f => DIREKT.test(f) && !KEINE.test(f), fragt = f => FRAGT.test(f) && !PERSOENLICH.test(f), frisch = f => FRISCH.test(f) && FRAGT.test(f) && !PERSOENLICH.test(f);

/* Aus "Such mal im Internet nach dem Wetter in Ulm" wird "dem Wetter in Ulm". Kurze Nachfragen bekommen die Frage davor dazu. */
function begriff(frage, davor) {
  let s = frage.replace(/^\s*((bitte|kannst du|könntest du|und|okay?|ja|jetzt)[\s,]+)*(such|schau|guck|sieh|google|googel|googl|recherchier)\S*\s+((mal|bitte|mir|für mich|doch|kurz)\s+)*((im|ins|online|web|internet|netz)\s+)*((mal|bitte)\s+)*((nach|über|zu)\s+)?/i, '').replace(/\s+/g, ' ').trim();
  if (norm(s).length < 3) s = davor || frage; else if (davor && (s.split(' ').length < 4 || /^(und|auch)\b|\b(das|davon|dazu|dies\w*|er|sie|es|ihn|ihm|dort|da)\b/i.test(s))) s = `${davor} ${s}`;
  return s.split(/(https:\/\/\S+)/i).map((t, i) => i % 2 ? t : t.replace(/\S+@\S+/g, ' ').replace(/\+?\d[\d\s/-]{6,}\d/g, ' ')).join('').replace(/\s+/g, ' ').trim().slice(0, 350);
}
const putz = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
/* Nur https, gekürzt und gesäubert, ohne Text fliegt der Fund raus */
const fund = (titel, url, text, am, max = 800) => { let u; try { u = new URL(url); } catch { return null; } if (u.protocol !== 'https:' || u.username || u.href.length > 500) return null; const t = putz(text, max); return t ? { titel: putz(titel, 140) || u.hostname, url: u.href, text: t, ...(putz(am, 40) && { am: putz(am, 40) }) } : null; };
const adresse = (basis, werte) => { const u = new URL(basis); for (const [a, b] of Object.entries(werte)) u.searchParams.set(a, b); return u.href; };
const json = async url => { const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'AyvoKI/2.0', accept: 'application/json' } }); if (!r.ok) throw new Error(new URL(url).hostname + ' meldet ' + r.status); return r.json(); };

/* Wetter: Ort finden, dann Vorhersage (Open-Meteo, CC BY 4.0) */
const WETTER = /wetter|temperatur|vorhersage|regnet|regen(?![\wäöüß])|schneit|schnee(?![\wäöüß])|sonnig|wie (warm|kalt|heiss|heiß)|grad (ist|sind|hat)/i;
const KEIN_ORT = /^(der|die|das|den|dem|ein|eine|einer|einem|diese\S*|nächste\S*|kommende\S*|heute|morgen|übermorgen|gestern|aktuell\S*|jetzt|gerade|wie|was|wo|wird|ist|es|im|am|in|für|bei|und|oder|auch|denn|bitte|mal|mir|uns|das|wetter\S*|temperatur\S*|vorhersage|wochenende|woche|tagen?|stunden|abend|nachmittag|vormittag|nacht|früh|mittag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|regnet|regen|schneit|schnee|sonnig|warm|kalt|heiss|heiß|grad|hat|sind|gibt|sag|zeig|nenn|draußen|momentan|derzeit|zurzeit|so|dort|da|aus|um|von|zur|zum)$/i;
function ort(text) {
  const w = text.replace(/[?!.,;:"„“()]/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = w.length - 2; i >= 0; i--) if (/^(in|für|bei)$/i.test(w[i])) { const a = []; for (let j = i + 1; j < w.length && a.length < 3 && !KEIN_ORT.test(w[j]) && !/^\d+$/.test(w[j]); j++) a.push(w[j]); if (a.length) return a.join(' '); }
  return w.filter(x => !KEIN_ORT.test(x) && !/^\d+$/.test(x)).slice(-2).join(' ');
}
const HIMMEL = [[0, 'klar'], [2, 'leicht bewölkt'], [3, 'bedeckt'], [48, 'Nebel'], [57, 'Nieselregen'], [67, 'Regen'], [77, 'Schnee'], [82, 'Regenschauer'], [86, 'Schneeschauer'], [99, 'Gewitter']];
const himmel = c => HIMMEL.find(x => c <= x[0])?.[1] || 'unbekannt';
async function wetter(text) {
  let name = ort(text); if (!name) return [];
  const finde = async q => (await json(adresse('https://geocoding-api.open-meteo.com/v1/search', { name: q, count: 1, language: 'de', format: 'json' }))).results?.[0];
  const o = await finde(name) || (name.includes(' ') ? await finde(name.split(' ').pop()) : null); if (!o) return [];
  const j = await json(adresse('https://api.open-meteo.com/v1/forecast', { latitude: o.latitude, longitude: o.longitude, current: 'temperature_2m,weather_code,wind_speed_10m', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: 'auto', forecast_days: 4 }));
  const c = j.current, d = j.daily, tag = d.time.map((t, i) => `${['heute', 'morgen', 'übermorgen'][i] || 'danach'} (${t.split('-').reverse().join('.')}): ${himmel(d.weather_code[i])}, ${Math.round(d.temperature_2m_min[i])} bis ${Math.round(d.temperature_2m_max[i])} Grad, Regenrisiko ${d.precipitation_probability_max[i] ?? '?'} %`);
  return [fund(`Wetter ${o.name}${o.country ? ', ' + o.country : ''} (Open-Meteo)`, 'https://open-meteo.com/', `Jetzt ${Math.round(c.temperature_2m)} Grad, ${himmel(c.weather_code)}, Wind ${Math.round(c.wind_speed_10m)} km/h. ${tag.join('; ')}.`, c.time)];
}

/* Wechselkurse (Europäische Zentralbank über frankfurter.dev) */
const GELD = [['EUR', /\beuros?\b|€|\bEUR\b/i], ['CHF', /franken|\bCHF\b/i], ['GBP', /(britisch\S* )?\bpfund\b|£|\bGBP\b/i], ['JPY', /\byen\b|\bJPY\b/i], ['PLN', /z[lł]oty|\bPLN\b/i], ['TRY', /\blira\b|\bTRY\b/], ['CZK', /tschechisch\S* kron|\bCZK\b/i], ['SEK', /schwedisch\S* kron|\bSEK\b/i], ['NOK', /norwegisch\S* kron|\bNOK\b/i], ['DKK', /dänisch\S* kron|\bDKK\b/i], ['HUF', /forint|\bHUF\b/i], ['CNY', /yuan|renminbi|\bCNY\b/i], ['AUD', /australisch\S* dollar|\bAUD\b/i], ['CAD', /kanadisch\S* dollar|\bCAD\b/i], ['USD', /(us[- ]?)?dollar|\$|\bUSD\b/i]];
function geld(text) {
  let s = text; const da = [];
  for (const [code, muster] of GELD) { const m = muster.exec(s); if (m) { da.push([code, m.index]); s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); } }
  da.sort((a, b) => a[1] - b[1]); const c = da.map(x => x[0]);
  if (!c.length || c.length === 1 && (c[0] === 'EUR' || !/kurs|umrechn|in euro|wert|wie ?viel/i.test(text))) return null;
  if (c.length === 1) c.push('EUR'); const zahl = /\d+(?:\.\d{3})*(?:,\d+)?/.exec(text)?.[0];
  return { von: c[0], nach: c[1], menge: zahl ? +zahl.replace(/\./g, '').replace(',', '.') : 1 };
}
async function kurs(g) {
  const j = await json(adresse('https://api.frankfurter.dev/v1/latest', { base: g.von, symbols: g.nach })), k = j.rates?.[g.nach]; if (!k) return [];
  const zahl = x => x.toLocaleString('de-DE', { maximumFractionDigits: 4 });
  return [fund(`Wechselkurs ${g.von} zu ${g.nach} (EZB)`, 'https://frankfurter.dev/', `Stand ${j.date}: 1 ${g.von} = ${zahl(k)} ${g.nach}.${g.menge !== 1 ? ` ${zahl(g.menge)} ${g.von} = ${zahl(Math.round(g.menge * k * 100) / 100)} ${g.nach}.` : ''}`, j.date)];
}

/* Die Wörter, um die es geht */
const WEG = /^(aktuell\S*|heute|gestern|neu|neue[nrs]?|neueste\S*|neuste\S*|nachrichten|news|schlagzeilen|tagesschau|passiert|gibt|los|welt|infos?|information\S*|internet|online|suche?|google|zurzeit|derzeit\S*|momentan|gerade|eigentlich|dazu|davon|thema|steht|stand)$/i;
const kern = text => text.replace(/[?!.,;:"„“()]/g, ' ').split(/\s+/).filter(w => { const n = norm(w); return n && !FUELL.has(n) && !WEG.test(w); }).slice(0, 8).join(' ').slice(0, 200);
const AKTUELL = /nachrichten|news|schlagzeilen|tagesschau|aktuell|heute|gestern|neueste|neuste|passiert|zurzeit|derzeit|momentan|streik|wahl|krieg|regierung|bundestag|minister|kanzler/i;
async function schau(wort) {
  const j = await json(wort ? adresse('https://www.tagesschau.de/api2u/search/', { searchText: wort, pageSize: 5 }) : 'https://www.tagesschau.de/api2u/homepage');
  return ((wort ? j.searchResults : j.news) || []).map(x => fund(x.title, x.shareURL || x.detailsweb, [x.topline, x.title, x.firstSentence || x.content?.find?.(c => c.type === 'text')?.value].filter(Boolean).join('. ').replace(/<[^>]{0,300}>/g, ''), x.date)).filter(Boolean).slice(0, 5);
}
async function wiki(wort) {
  if (!wort) return [];
  const j = await json(adresse('https://de.wikipedia.org/w/api.php', { action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrsearch: wort, gsrlimit: 3, prop: 'extracts|info', exintro: 1, explaintext: 1, exlimit: 3, inprop: 'url', list: 'search', srsearch: wort, srlimit: 3 }));
  const seiten = (j.query?.pages || []).sort((a, b) => a.index - b.index).map(p => fund(p.title + ' (Wikipedia)', p.canonicalurl || p.fullurl, p.extract)).filter(Boolean);
  /* Ohne Einleitungen bleiben die Textschnipsel der Suche */
  return seiten.length ? seiten : (j.query?.search || []).map(x => fund(x.title + ' (Wikipedia)', 'https://de.wikipedia.org/wiki/' + encodeURIComponent(String(x.title).replace(/ /g, '_')), String(x.snippet || '').replace(/<[^>]{0,300}>/g, ''))).filter(Boolean);
}
async function ente(wort) {
  if (!wort) return [];
  const j = await json(adresse('https://api.duckduckgo.com/', { q: wort, format: 'json', no_html: 1, skip_disambig: 1, kl: 'de-de' }));
  return [fund(j.Heading, j.AbstractURL, j.AbstractText || (typeof j.Answer === 'string' ? j.Answer : ''))].filter(Boolean);
}
const still = p => p.catch(e => { console.error('[netz]', e.message); return []; });
const LINK = /https:\/\/[^\s<>"'`]+/gi;
/* Freie Quellen ohne Schlüssel. Wirft nie, im schlimmsten Fall ist die Liste leer. */
async function frei(text) {
  const link = text.match(LINK)?.pop()?.replace(/[.,;:!?)\]}»“]+$/, '');
  if (link) {
    const s = await seite.lies(link).catch(e => { console.error('[netz]', e.message); return null; }), f = s && fund(s.titel, s.url, s.text, '', 6000); if (f) return [f];
  }
  text = text.replace(LINK, ' ').trim(); if (!text) return [];
  const g = geld(text), genau = await still((async () => g ? kurs(g) : WETTER.test(text) ? wetter(text) : [])()); if (genau.length) return genau.filter(Boolean);
  const wort = kern(text), neu = AKTUELL.test(text);
  const [n, e, w] = await Promise.all([neu ? still(schau(wort)) : [], still(ente(wort)), still(wiki(wort))]);
  const alle = neu ? [...n.slice(0, 3), ...e, ...w] : [...e, ...w], gesehen = new Set();
  return alle.filter(f => !gesehen.has(f.url) && gesehen.add(f.url)).slice(0, 5);
}

/* Tavily, wenn ein Schlüssel eingeschaltet ist */
async function tavily(n, text) {
  let r; try { r = await fetch(ADRESSE, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(9000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + n.key }, body: JSON.stringify({ query: text, search_depth: 'basic', topic: 'general', country: 'germany', max_results: 5, safe_search: true, include_answer: false, include_raw_content: false }) }); }
  catch (e) { throw fehler('Die Internet-Suche antwortet gerade nicht (' + e.name + ').'); }
  if (r.status === 401 || r.status === 403) throw fehler('Tavily nimmt den Schlüssel nicht an.');
  if (r.status === 432 || r.status === 433) throw fehler('Das Gratis-Kontingent der Internet-Suche ist für diesen Monat leer.', true);
  if (r.status === 429) throw fehler('Gerade zu viele Suchen auf einmal. Warte eine Minute.');
  if (!r.ok) throw fehler('Die Internet-Suche meldet Fehler ' + r.status + '.');
  const j = await r.json().catch(() => null);
  return (Array.isArray(j?.results) ? j.results : []).map(x => fund(x.title, x.url, x.content, x.published_date)).filter(Boolean).slice(0, 5);
}
async function suche(n, text) {
  const mit = !!(n.key && n.an !== false), ohne = n.frei !== false, key = (mit ? 't ' : 'f ') + (/https:\/\//i.test(text) ? text.trim() : norm(text) || text), da = merk.get(key); if (da && Date.now() - da.t < 18e5) return { funde: da.funde, gemerkt: true };
  let funde;
  /* Steht eine Adresse in der Frage, wird genau diese Seite gelesen */
  if (!mit || ohne && /https:\/\//i.test(text)) funde = ohne ? await frei(text) : [];
  else try { funde = await tavily(n, text); }
  catch (e) { if (!ohne) throw e; funde = await frei(text); if (!funde.length) throw e; }
  if (merk.size > 300) merk.clear(); if (funde.length || mit) merk.set(key, { t: Date.now(), funde }); return { funde };
}
/* Ohne großes Modell: die besten Funde kurz zeigen */
const antwort = funde => 'Das habe ich dazu im Internet gefunden:\n\n' + funde.slice(0, 3).map(f => `- **${f.titel.replace(/\*/g, '')}**: ${f.text.replace(/[*`#]/g, '').slice(0, 260)}${f.text.length > 260 ? ' …' : ''}`).join('\n');
module.exports = { direkt, frisch, fragt, begriff, suche, antwort };
