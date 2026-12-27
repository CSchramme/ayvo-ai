'use strict';
/* Was man ausrechnen kann, wird gerechnet statt auswendig gelernt: Mathe, Prozente, Einheiten, Datum, Gerätebefehle. */
const { norm } = require('./text');
const zahl = s => parseFloat(/,\d/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s);
const zeig = n => Number.isFinite(n) ? (Math.abs(n) >= 1e15 || n && Math.abs(n) < 1e-6 ? n.toExponential(6).replace('.', ',') : n.toLocaleString('de-DE', { maximumFractionDigits: 6 })) : null;
const Z = '(-?\\d[\\d.]*(?:,\\d+)?)';

/* Eigener Rechner ohne eval: Klammern, hoch, mal, geteilt, plus, minus */
function rechne(s) {
  let i = 0, tiefe = 0; const t = s.replace(/\s+/g, '');
  const nimm = c => t[i] === c && ++i;
  const atom = () => {
    if (++tiefe > 60) throw 0;
    try {
      if (nimm('-')) return -hoch();
      if (nimm('√')) return Math.sqrt(atom());
      if (nimm('(')) { const v = summe(); if (!nimm(')')) throw 0; return v; }
      const m = /^\d[\d.]*(,\d+)?/.exec(t.slice(i)); if (!m) throw 0; i += m[0].length; return zahl(m[0]);
    } finally { tiefe--; }
  };
  const hoch = () => { const a = atom(); return nimm('^') ? a ** hoch() : a; };
  const punkt = () => { let a = hoch(); for (; ;) { if (nimm('*')) a *= hoch(); else if (nimm('/')) a /= hoch(); else return a; } };
  const summe = () => { let a = punkt(); for (; ;) { if (nimm('+')) a += punkt(); else if (nimm('-')) a -= punkt(); else return a; } };
  const v = summe(); if (i !== t.length) throw 0; return v;
}
function mathe(roh) {
  let s = roh.toLowerCase().replace(/[?!=]+\s*$/, '').replace(/−|–/g, '-');
  let m = new RegExp(`${Z}\\s*(?:%|prozent)\\s*(?:von|aus)\\s*${Z}`).exec(s);
  if (m) { const p = zahl(m[1]), g = zahl(m[2]); return `${zeig(p)} Prozent von ${zeig(g)} sind **${zeig(p * g / 100)}**.`; }
  m = new RegExp(`wie ?viel prozent (?:sind|ist) ${Z} (?:von|aus) ${Z}`).exec(s);
  if (m && zahl(m[2])) return `${zeig(zahl(m[1]))} von ${zeig(zahl(m[2]))} sind **${zeig(zahl(m[1]) / zahl(m[2]) * 100)} Prozent**.`;
  s = s.replace(/\b(was ist|was sind|was ergibt|was macht|was kommt bei|kommt raus|raus$|kommt$|wie ?viel (ist|sind|macht|ergibt|gibt)|rechne|berechne|kannst du|bitte|mal eben|aus$|ausrechnen|das ergebnis von|die|hey ayvo|ayvo)\b/g, ' ')
    .replace(/geteilt durch|dividiert durch|durch|[:÷]/g, '/').replace(/\bmal\b|\bmultipliziert mit\b|×|·|(?<=\d)\s*x\s*(?=\d)/g, '*').replace(/\bplus\b|\bund\b/g, '+').replace(/\bminus\b|\bweniger\b/g, '-')
    .replace(/\bhoch\b|\*\*/g, '^').replace(/(quadrat)?wurzel (aus|von)/g, '√').replace(/²/g, '^2').replace(/³/g, '^3').replace(/,(?!\d)/g, ' ').trim();
  if (s.length > 200 || !/\d/.test(s) || !/[+\-*/^√]/.test(s) || !/^[\d.,+\-*/^√()\s]+$/.test(s) || /^\d+\.\d+\.\d*$/.test(s) || /^[\d+\-/\s]*$/.test(s) && /^\+|^0\d/.test(s)) return null;
  try { const v = rechne(s); return zeig(v) === null ? 'Das lässt sich nicht berechnen, zum Beispiel weil durch 0 geteilt wird.' : `${s.replace(/\s+/g, '').replace(/\*/g, ' · ').replace(/([+/])/g, ' $1 ').replace(/(?<=[\d)])-/g, ' - ')} = **${zeig(v)}**`; } catch { return null; }
}

const E = {};
const einheit = (art, f, namen) => namen.split(' ').forEach((n, i, a) => { E[n] = { art, f, name: a[0] }; });
[['l', 1, 'm meter metern'], ['l', 1000, 'km kilometer kilometern'], ['l', .01, 'cm zentimeter zentimetern'], ['l', .001, 'mm millimeter millimetern'], ['l', 1609.344, 'Meilen meilen meile mi miles'], ['l', .3048, 'Fuß fuss feet ft'], ['l', .0254, 'Zoll zoll inch'], ['l', .9144, 'Yard yard yards'], ['l', 1852, 'Seemeilen seemeilen seemeile'],
['g', 1, 'g gramm'], ['g', 1000, 'kg kilo kilogramm kilos'], ['g', 1e6, 't tonne tonnen'], ['g', 453.59237, 'Pfund(lb) lb lbs'], ['g', 500, 'Pfund pfund'], ['g', 28.349523125, 'Unzen unzen unze oz'], ['g', .001, 'mg milligramm'],
['v', 1, 'l liter litern'], ['v', .001, 'ml milliliter'], ['v', .01, 'cl zentiliter'], ['v', 3.785411784, 'US-Gallonen gallonen gallone'], ['z', 1, 's sekunde sekunden sek'], ['z', 60, 'Minuten minuten minute min'], ['z', 3600, 'Stunden stunden stunde h std'], ['z', 86400, 'Tage tage tag tagen'], ['z', 604800, 'Wochen wochen woche'], ['z', 31557600, 'Jahre jahre jahr jahren'],
['d', 1, 'MB mb megabyte'], ['d', 1000, 'GB gb gigabyte'], ['d', 1e6, 'TB tb terabyte'], ['d', .001, 'KB kb kilobyte'], ['s', 1, 'km/h kmh'], ['s', 3.6, 'm/s ms'], ['s', 1.609344, 'mph mph']].forEach(x => einheit(...x));
function einheiten(roh) {
  const s = ' ' + roh.toLowerCase().replace(/km\/h/g, 'kmh').replace(/m\/s/g, 'ms').replace(/ß/g, 'ss').replace(/°\s*c\b|grad celsius/g, 'celsius').replace(/°\s*f\b|grad fahrenheit/g, 'fahrenheit').replace(/[?!]/g, ' ') + ' ';
  let m = new RegExp(`${Z}\\s*(celsius|fahrenheit)`).exec(s);
  if (m && /celsius.*fahrenheit|fahrenheit.*celsius/.test(s)) { const n = zahl(m[1]); return m[2] === 'celsius' ? `${zeig(n)} °C sind **${zeig(+(n * 1.8 + 32).toFixed(2))} °F**.` : `${zeig(n)} °F sind **${zeig(+((n - 32) / 1.8).toFixed(2))} °C**.`; }
  m = new RegExp(`${Z}\\s*([a-z]+)\\s+(?:in|nach|zu|sind(?: das)?(?: in)?|wie viele|wieviele)\\s+(?:wie viele?\\s+)?([a-z]+)`).exec(s);
  let n, a, b;
  if (m) [n, a, b] = [m[1], m[2], m[3]];
  else if ((m = new RegExp(`wie ?viele? ([a-z]+) (?:sind|hat|haben|ist|in|entsprechen)\\s+(?:in )?(?:${Z}\\s*|eine?[mr]? )?([a-z]+)`).exec(s))) [n, a, b] = [m[2] || '1', m[3], m[1]];
  if (!m || !E[a] || !E[b] || E[a].art !== E[b].art) return null;
  const v = zahl(n) * E[a].f / E[b].f; return `${zeig(zahl(n))} ${E[a].name} sind **${zeig(+v.toPrecision(8))} ${E[b].name}**.`;
}

const ZONE = 'Europe/Berlin', TAG = 864e5;
function ostern(j) { const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = (19 * b + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - c % 4) % 7, f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114; return [Math.floor(f / 31), f % 31 + 1]; }
function datum(roh, jetzt = new Date()) {
  const s = norm(roh.replace(/(\d)\.(?=\d)/g, '$1 .')), f = (d, o) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...o }).format(d), lang = d => f(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const [y, mo, t] = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(jetzt).split('-').map(Number), heute = new Date(Date.UTC(y, mo - 1, t));
  if (/\b(wie spaet|wieviel uhr|wie viel uhr|uhrzeit)\b/.test(s)) return `Es ist **${new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }).format(jetzt)} Uhr** (deutsche Zeit).`;
  if (/\b(datum|welcher (wochen)?tag|welchen (wochen)?tag|der wievielte|wievielten)\b/.test(s) && /\b(heute|haben wir|ist es)\b/.test(s) || /^(datum|datum heute|heute)$/.test(s)) return `Heute ist **${lang(heute)}**.`;
  const FEST = { weihnachten: [12, 24], heiligabend: [12, 24], silvester: [12, 31], neujahr: [1, 1], halloween: [10, 31], nikolaus: [12, 6], valentinstag: [2, 14], ostern: 0 };
  let ziel, name; const k = Object.keys(FEST).find(x => new RegExp('\\b' + x + '\\b').test(s));
  const hol = j => { const [m, d] = k === 'ostern' ? ostern(j) : FEST[k]; return new Date(Date.UTC(j, m - 1, d)); };
  if (k && /\b(wann|wie lange|wieviele?|wie viele?)\b/.test(s)) { ziel = hol(y); if (ziel < heute) ziel = hol(y + 1); name = { weihnachten: 'Heiligabend', ostern: 'Ostersonntag' }[k] || k[0].toUpperCase() + k.slice(1); }
  else {
    const m = /(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4})?/.exec(roh); if (!m || !/\b(wochentag|welcher tag|wie viele tage|wieviele tage|wie lange)\b/.test(s)) return null;
    ziel = new Date(Date.UTC(+m[3] || y, m[2] - 1, +m[1])); if (ziel.getUTCDate() !== +m[1] || ziel.getUTCMonth() !== m[2] - 1) return 'Dieses Datum gibt es nicht.';
    if (!m[3] && ziel < heute) ziel.setUTCFullYear(y + 1);
  }
  const n = Math.round((ziel - heute) / TAG), rest = n === 0 ? 'Das ist heute.' : n > 0 ? `Das ist in **${n} ${n === 1 ? 'Tag' : 'Tagen'}**.` : `Das ist ${-n} ${n === -1 ? 'Tag' : 'Tage'} her.`;
  return name ? `${name} ist am ${lang(ziel)}. ${rest}` : `Der ${f(ziel, { day: 'numeric', month: 'numeric', year: 'numeric' })} ist ein **${f(ziel, { weekday: 'long' })}**. ${rest}`;
}

/* Gerätebefehl erkennen. Geschaltet wird hier nichts, das macht später das Smart Home. */
const GERAET = [['licht', /\b(licht|lichter|lampe|lampen|beleuchtung)\b/], ['heizung', /\b(heizung|thermostat)\b/], ['rollladen', /\b(rol+[a-z]*den|rollo|rollos|jalousie[n]?)\b/], ['fernseher', /\b(fernseher|tv)\b/], ['steckdose', /\b(steckdosen?)\b/], ['alles', /\b(alles|alle geraete)\b/]];
const RAUM = 'wohnzimmer kueche schlafzimmer bad badezimmer flur buero kinderzimmer esszimmer keller garage garten balkon'.split(' ');
function befehl(roh) {
  const s = norm(roh), g = GERAET.find(x => x[1].test(s)); if (!g || /^(was|wie|warum|wer|wo|welche|wann|wieso|kann man)\b/.test(s)) return null;
  const z = /\bauf (\d{1,3})\b/.exec(s), w = z ? Math.min(+z[1], 100) : /\b(aus|ausschalten|ausmachen)\b/.test(s) ? 'aus' : /\b(an|ein|einschalten|anmachen)\b/.test(s) ? 'an' : /\b(hoch|auf|oeffnen|oeffne|rauf)\b/.test(s) ? 'auf' : /\b(runter|zu|schliessen|schliesse)\b/.test(s) ? 'zu' : null;
  if (w === null) return null;
  const raum = RAUM.find(r => new RegExp('\\b' + r + '\\b').test(s)) || null, N = { kueche: 'Küche', buero: 'Büro', rollladen: 'Rollladen' }, nm = x => N[x] || x[0].toUpperCase() + x.slice(1);
  return { text: `Verstanden: **${nm(g[0])}${raum ? ', ' + nm(raum) : ''}: ${w}${typeof w === 'number' ? (g[0] === 'heizung' ? ' Grad' : ' Prozent') : ''}**.\nGeschaltet habe ich noch nichts, mit mir ist kein Smart Home verbunden.`, aktion: { geraet: g[0], raum, wert: w } };
}
module.exports = { mathe, einheiten, datum, befehl };
