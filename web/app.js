'use strict';
/* Ayvo KI: Chat. Chats liegen nur im Browser (localStorage). */
const $ = s => document.querySelector(s);
/* Kleiner Helfer: Element bauen. Text wird immer als Text gesetzt, nie als HTML. */
function el(art, eig = {}, ...kinder) {
  const [tag, ...kl] = art.split('.'), e = document.createElement(tag || 'div'); if (kl.length) e.className = kl.join(' ');
  for (const [k, v] of Object.entries(eig)) if (v !== undefined && v !== null) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v);
  e.append(...kinder.flat().filter(k => k !== null && k !== undefined && k !== false)); return e;
}
const BILD = { ton: 'M4 9h4l5-4v14l-5-4H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11', plus: 'M12 5v14M5 12h14', lupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', leiste: 'M4 5h16v14H4zM9.5 5v14', pfeil: 'M5 12h14M13 6l6 6-6 6', hoch: 'M12 19V5M6 11l6-6 6 6', muell: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', kopie: 'M9 9h11v11H9zM5 15H4V4h11v1', schild: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4', laden: 'M12 4v11M7 11l5 5 5-5M5 20h14', weg: 'M6 6l12 12M18 6L6 18', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.500v.5', stift: 'M4 20l4-1L20 7l-3-3L5 16z', klammer: 'M20 11.500l-8.500 8.200a5 5 0 0 1-7-7.200L13 4.200a3.400 3.400 0 0 1 4.800 4.800l-8.300 8.200a1.700 1.700 0 0 1-2.400-2.400l7.700-7.600', datei: 'M6 3h8l4 4v14H6zM14 3v5h4M9 13h6M9 17h6', ton: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4', video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3', bild: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15.500 9v.1' };
function bild(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', BILD[n]); s.append(p); return s; }
let hinweisUhr; function hinweis(t) { const h = $('#hinweis'); h.textContent = t; h.classList.add('an'); clearTimeout(hinweisUhr); hinweisUhr = setTimeout(() => h.classList.remove('an'), 3800); }
async function ruf(pfad, daten) {
  let r; try { r = await fetch(pfad, daten ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(daten) } : {}); } catch { throw new Error('Keine Verbindung. Prüf dein Internet.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.fehler || 'Das hat nicht geklappt.'), { code: r.status }); return j;
}
const kopiere = async t => { try { await navigator.clipboard.writeText(t); hinweis('Kopiert'); } catch { hinweis('Kopieren ging nicht. Markier den Text selbst.'); } };

/* Fett, Code und Links in einer Zeile. Alles andere macht dateien.js. */
function zeile(t) { return t.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|https:\/\/[^\s<>"„“]+)/).filter(Boolean).map(s => s.startsWith('**') && s.length > 4 ? el('b', {}, s.slice(2, -2)) : s[0] === '`' && s.length > 2 ? el('code', {}, s.slice(1, -1)) : s.startsWith('https://') ? el('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, s.replace(/^https:\/\//, '')) : s); }

const App = { status: null, chat: null, laeuft: null, text: '', vor: '', entwurf: '', dabei: [] };
let chats = []; try { chats = JSON.parse(localStorage.getItem('ayvo.chats')) || []; if (!Array.isArray(chats)) chats = []; } catch { }
/* Ist der Browser-Speicher voll, fallen die ältesten Chats weg */
const sichern = () => { for (let n = Math.min(chats.length, 60); n >= 0; n = n > 1 ? n >> 1 : n - 1) try { return localStorage.setItem('ayvo.chats', JSON.stringify(chats.slice(0, n))); } catch { } };
function menue() {
  const such = $('#suche').value.toLowerCase(), heute = new Date().setHours(0, 0, 0, 0), gr = {};
  for (const c of chats) { if (such && !(c.titel + c.n.map(m => m.content).join(' ')).toLowerCase().includes(such)) continue; const t = (heute - new Date(c.am).setHours(0, 0, 0, 0)) / 864e5; (gr[t < 1 ? 'Heute' : t < 2 ? 'Gestern' : t < 8 ? 'Letzte 7 Tage' : 'Älter'] ||= []).push(c); }
  const teile = Object.entries(gr).flatMap(([n, l]) => [el('h2', {}, n), ...l.map(c => el(c === App.chat ? 'div.da' : 'div', {}, el('a', { href: '/#' + c.id }, c.titel), el('button.nackt', { ariaLabel: 'Chat löschen: ' + c.titel, onclick: () => { chats = chats.filter(x => x !== c); Bilder.weg(c.n.map(m => m.bild).filter(Boolean)); Ablage.weg(c.n.map(m => m.anhang).filter(Boolean)); sichern(); if (App.chat === c) neuerChat(); else menue(); } }, bild('muell'))))]);
  $('#chats').replaceChildren(...(teile.length ? teile : [el('p', {}, such ? 'Nichts gefunden.' : 'Deine Chats erscheinen hier.')]));
}
/* Welches Modell antwortet: bleibt im Browser gemerkt */
const MODI = { schnell: ['Schnell', 'Kurze Antworten, sofort da'], mittel: ['Mittel', 'Gut für fast alles'], denken: ['Nachdenken', 'Gründlich, dauert länger'] };
let modus = 'mittel'; try { const m = localStorage.getItem('ayvo.modus'); if (Object.hasOwn(MODI, m)) modus = m; } catch { }
const modi = () => App.status?.modi ? Object.keys(MODI) : [], modusJetzt = () => modi().includes(modus) ? modus : 'mittel';
function wahl() {
  const l = modi(); if (!l.length) return null; const box = el('div.modi', { role: 'radiogroup', ariaLabel: 'Modell' });
  box.replaceChildren(...l.map(k => el('label', { title: MODI[k][1] }, el('input', { type: 'radio', name: 'modus', value: k, checked: k === modusJetzt(), onchange: () => { modus = k; try { localStorage.setItem('ayvo.modus', k); } catch { } } }), el('span', {}, MODI[k][0]))));
  return box;
}
function eingabe() {
  const f = el('textarea', { rows: 1, maxLength: 1000, placeholder: 'Frag Ayvo etwas', ariaLabel: 'Deine Frage', value: App.entwurf }), b = el('button', { type: 'submit', ariaLabel: 'Senden', disabled: true }, bild('hoch'));
  const wahlFeld = el('input', { type: 'file', multiple: true, hidden: true, accept: Anhang.ERLAUBT, onchange: () => { haenge([...wahlFeld.files]); wahlFeld.value = ''; } });
  const klammer = el('button.klammer', { type: 'button', ariaLabel: 'Fotos, Videos oder Dateien anhängen', title: 'Anhängen', onclick: () => wahlFeld.click() }, bild('klammer')), leiste = el('div.dabei', { role: 'list', ariaLabel: 'Anhänge' });
  const stand = () => { b.disabled = App.dabei.some(x => x.laedt) || !f.value.trim() && !App.dabei.some(x => x.fertig); }; Feld.zeig = () => { leiste.replaceChildren(...App.dabei.map(marke)); leiste.hidden = !App.dabei.length; stand(); };
  const form = el('form.eingabe', { onsubmit: e => { e.preventDefault(); if (!b.disabled && !App.laeuft) sende(f.value.trim()); } }, App.status?.modi && klammer, wahlFeld, f, b);
  f.addEventListener('paste', e => { const l = [...e.clipboardData?.files || []]; if (l.length && App.status?.modi) { e.preventDefault(); haenge(l); } });
  f.addEventListener('input', () => { App.entwurf = f.value; stand(); f.style.height = 'auto'; f.style.height = f.scrollHeight + 'px'; });
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  Feld.zeig(); if (App.entwurf) requestAnimationFrame(() => { f.style.height = f.scrollHeight + 'px'; });
  if (matchMedia('(min-width:861px)').matches) setTimeout(() => f.focus()); return el('div.eingang', {}, leiste, form, wahl());
}
/* Anhänge: anhang.js macht aus jeder Datei Bilder und Text, hier liegen sie bis zum Senden bereit */
const Feld = { zeig() { } }, MAX_BILDER = 3, MAX_TEXTE = 6, MAX_BYTES = 4.1e6;
const zaehle = l => l.reduce((s, x) => { const t = x.fertig; if (t) { s.bilder += t.bilder.length; s.texte += t.texte.length + (t.ton?.length ? 1 : 0); s.bytes += t.bilder.reduce((n, b) => n + b.daten.length, 0); } return s; }, { bilder: 0, texte: 0, bytes: 0 });
const vorschau = t => t.vorschau ? el('img', { src: t.vorschau, alt: '' }) : el('i', {}, bild({ bild: 'bild', video: 'video', ton: 'ton' }[t.art] || 'datei'));
function marke(x) {
  const t = x.fertig || { art: 'datei', name: x.name }; return el('div.marke-datei' + (x.fehler ? '.schief' : x.laedt ? '.laedt' : ''), { role: 'listitem' }, vorschau(t), el('span', {}, el('b', {}, x.name), el('small', { role: 'status' }, x.fehler || (x.laedt ? x.text || 'Wird gelesen' : t.info || ''))), el('button', { type: 'button', ariaLabel: 'Entfernen: ' + x.name, onclick: () => { App.dabei = App.dabei.filter(y => y !== x); Feld.zeig(); $('.eingabe textarea')?.focus(); } }, bild('weg')));
}
async function haenge(dateien) {
  if (!dateien.length) return; if (!App.status?.modi) return hinweis('Anhänge gehen erst, wenn das große Modell eingeschaltet ist.');
  App.dabei = App.dabei.filter(x => !x.fehler); const neu = dateien.slice(0, 9 - App.dabei.length).map(d => ({ d, name: d.name || 'Bild', laedt: true })); App.dabei.push(...neu); Feld.zeig();
  if (neu.length < dateien.length) hinweis('So viele Dateien gehen nicht auf einmal.');
  for (const x of neu) {
    if (!App.dabei.includes(x)) continue;
    try {
      const t = await Anhang.lese(x.d, s => { x.text = s; if (App.dabei.includes(x)) Feld.zeig(); }), n = zaehle([...App.dabei.filter(y => y !== x), { fertig: t }]);
      if (n.bilder > MAX_BILDER) throw new Error(`Höchstens ${MAX_BILDER} Bilder auf einmal, ein Video zählt wie zwei.`); if (n.texte > MAX_TEXTE) throw new Error(`Höchstens ${MAX_TEXTE} Dateien auf einmal.`); if (n.bytes > MAX_BYTES) throw new Error('Das ist zusammen zu groß. Nimm etwas weg.');
      x.fertig = t;
    } catch (e) { x.fehler = e.message || 'Diese Datei lässt sich nicht lesen.'; }
    x.laedt = false; delete x.d; Feld.zeig();
  }
}
/* Ton in Text verwandeln lassen, Stück für Stück */
async function hoere(stuecke) {
  let text = ''; for (const s of stuecke) { const r = await fetch('/api/hoeren', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: s }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.fehler || 'Den Ton konnte ich gerade nicht verstehen.'); text += (text ? ' ' : '') + j.text; } return text.trim();
}
async function packe(teile) {
  const bilder = [], texte = [];
  for (const t of teile) {
    const b = t.bilder.map(x => ({ ...x })), l = [...t.texte];
    if (t.ton?.length) {
      let mit = '', grund = ''; if (!App.status?.hoeren) grund = 'Zuhören ist gerade nicht eingerichtet.'; else try { zustand('ton'); mit = await hoere(t.ton); } catch (e) { grund = e.message; }
      if (mit) l.push({ name: 'Ton von ' + t.name, text: mit });
      else if (t.art === 'ton' && teile.length === 1) throw new Error(grund || 'In der Aufnahme war nichts zu verstehen.');
      else { const s = grund ? 'Der Ton fehlt, er konnte nicht gehört werden.' : 'Im Ton war keine Sprache zu verstehen.'; if (b.length) b[0].was = `${b[0].was || t.name} ${s}`; else l.push({ name: 'Ton von ' + t.name, text: s }); if (grund) hinweis(`${t.name}: Ton fehlt. ${grund}`); }
    }
    bilder.push(...b); texte.push(...l);
  }
  const a = { bilder, texte: texte.slice(0, MAX_TEXTE).map(t => ({ name: t.name, text: t.text.slice(0, 120000) })) };
  while (a.texte.length && new Blob([JSON.stringify(a)]).size > 4.2e6) for (const t of a.texte) t.text = t.text.slice(0, t.text.length >> 1); return a;
}
/* In den nächsten zwei Fragen schaut Ayvo noch einmal auf denselben Anhang, außer es soll ein neues Bild entstehen */
const MALWUNSCH = /^\s*((bitte|und|jetzt|oke?|okay)[\s,]+)*(male?|zeichne)\s|(mal|mach|erstell|generier|zeichne|erzeug)\S*\s([^.?!]*\s)?(ein|neues) (bild|foto|poster|gemälde|wallpaper)/i;
const vorhin = n => n.filter(m => m.role === 'user').slice(-2).reverse().find(m => m.anhang);
const QUELLE = { eigen: 'Selbst trainiert', bild: 'Bild', rechner: 'Ausgerechnet', startwissen: 'Gelernt', internet: 'Aus dem Internet', 'grosses-modell': 'Großes Modell', regel: 'Erkannt', keine: 'Noch nicht gelernt' };
/* Weiterschreiben, wenn eine Antwort am Längenlimit endet. Das neue Stück wird nahtlos angehängt. */
async function weiter(m) {
  const c = App.chat, i = c ? c.n.indexOf(m) : -1; if (App.laeuft || i < 1) return; const f = [...c.n.slice(0, i)].reverse().find(x => x.role === 'user');
  App.laeuft = c; App.modus = ''; App.text = ''; App.vor = m.content; m.offen = false; zeichne();
  try { const a = await frag({ frage: (f.content || ANSEHEN).slice(0, 1000), verlauf: [{ role: 'assistant', content: m.content.slice(-6000) }], weiter: true, modus: modusJetzt() }); if (a.quelle === 'grosses-modell') { m.content = klebe(m.content, a.antwort); m.offen = a.abgeschnitten; } else { m.offen = true; hinweis(a.antwort); } } catch (e) { m.offen = true; hinweis(e.message); }
  App.laeuft = null; App.vor = App.text = ''; sichern(); if (App.chat === c && location.pathname === '/') zeichne(); else menue();
}
/* Manche Modelle fangen beim Weiterschreiben einen neuen Codeblock an oder wiederholen das Ende: beides weg */
function klebe(a, b) { b = b.replace(/^\s*```[^\n]*\n/, ''); for (let n = Math.min(200, a.length, b.length); n > 7; n--) if (a.endsWith(b.slice(0, n))) return a + b.slice(n); return a + b; }
/* Mitlernen: Der Admin übernimmt eine Antwort des großen Modells mit einem Klick, danach kommt sie ohne Limit aus dem eigenen Wissen.
   Nachfragen wie "und warum?" versteht später niemand allein, darum fragt Ayvo dort zuerst nach der vollen Frage. */
const NACHFRAGE = /^(und|auch|oder|aber|noch|nochmal|mehr|weiter|warum|wieso|ja|nein|ok|okay)\b|\b(das|dies\w*|davon|damit|dazu|daran|darin|es|ihn|sie|ihm|ihr)\b/i;
/* Antwort vorlesen. Noch einmal tippen hält an. */
let spielt = null;
async function vorlesen(text, stimme) {
  const lief = spielt; if (lief) { lief.ton.pause(); URL.revokeObjectURL(lief.ton.src); spielt = null; if (lief.text === text && lief.stimme === stimme) return; }
  const ton = new Audio(), jetzt = spielt = { ton, text, stimme };
  try {
    const r = await fetch('/api/sprich', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 8000), stimme }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || 'Vorlesen ging nicht.');
    const b = await r.blob(); if (spielt !== jetzt) return; ton.src = URL.createObjectURL(b); await ton.play();
  } catch (e) { if (spielt === jetzt) { spielt = null; hinweis(e.name === 'Error' ? e.message : 'Den Ton konnte ich nicht abspielen.'); } }
}
function lerne(m, i, alle) {
  if (!m.lernbar || !App.status?.admin || !alle) return null; const f = alle[i - 1]?.content || '', box = el('span.lerne');
  const fertig = () => box.replaceChildren(el('span.gut', {}, 'Im Wissen'), m.gelernt !== true && el('button', { onclick: async e => { e.currentTarget.disabled = true; try { await ruf('/api/admin/loeschen', { id: m.gelernt }); m.gelernt = undefined; sichern(); start(); hinweis('Wieder vergessen'); } catch (x) { hinweis(x.message); start(); } } }, 'Rückgängig') || '');
  const merke = async frage => {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    try { const r = await ruf('/api/admin/schnell', { eintraege: [{ id, fragen: [frage], antwort: m.content }] }); if (r.falsch.length) throw new Error(r.falsch[0].grund); m.gelernt = r.neu ? id : true; sichern(); fertig(); hinweis('Gemerkt, Ayvo lernt es gleich.'); Schnell.weiter(r); } catch (x) { hinweis(x.message); start(); }
  };
  const frage = () => { const q = el('input', { value: f.slice(0, 300), maxLength: 300, required: true, ariaLabel: 'Vollständige Frage' }); box.replaceChildren(el('form', { onsubmit: e => { e.preventDefault(); if (q.value.trim()) { e.submitter && (e.submitter.disabled = true); merke(q.value.trim()); } } }, el('small', {}, 'Schreib die Frage so, dass man sie allein versteht.'), q, el('button', { type: 'submit' }, 'Merken'), el('button', { type: 'button', onclick: () => start() }, 'Abbrechen'))); q.focus(); };
  const start = () => box.replaceChildren(el('button', { onclick: e => { if (f.length > 300 || i > 1 && (NACHFRAGE.test(f) || f.split(/\s+/).length < 3)) return frage(); e.currentTarget.disabled = true; merke(f); } }, 'Ins Wissen'));
  m.gelernt ? fertig() : start(); return box;
}
/* Quellen stehen nicht in der Antwort. Bei Wikipedia verlangt die Lizenz (CC BY-SA) die Angabe, sie liegt darum hinter dem kleinen i. */
const HERKUNFT = /\n\n(?:Quelle:|Nachgeschlagen bei) (Wikipedia, [^\n]*)\n(https:\/\/\S+)\s*$/;
function herkunft(text, quellen) {
  const t = HERKUNFT.exec(text), l = (Array.isArray(quellen) ? quellen : []).filter(q => /^https:\/\//.test(q?.url)).slice(0, 6); if (t) l.unshift({ url: t[2], titel: t[1] }); if (!l.length) return { rein: text };
  const zeige = el('small.herkunft', { hidden: true }, l.map(q => el('a', { href: q.url, target: '_blank', rel: 'noopener noreferrer' }, q.titel || q.url))), knopf = el('button.nackt', { ariaLabel: 'Herkunft anzeigen', title: 'Herkunft', ariaExpanded: 'false', onclick: () => { zeige.hidden = !zeige.hidden; knopf.ariaExpanded = String(!zeige.hidden); } }, bild('info'));
  return { rein: t ? text.slice(0, t.index) : text, knopf, zeige };
}
function nachricht(m, i, alle) {
  if (m.role === 'user') return el('div.ich', {}, m.teile && Ablage.zeige(m), m.content && el('p', {}, m.content));
  if (m.bild) return el('div.ki', {}, el('img', { src: '/geist.svg', alt: 'Ayvo', width: 26, height: 23 }), el('div', {}, el('p', {}, m.content), Bilder.zeige(m.bild, alle?.[i - 1]?.content || 'Bild')));
  const h = herkunft(m.content, m.quellen);
  return el('div.ki', {}, el('img', { src: '/geist.svg', alt: 'Ayvo', width: 26, height: 23 }), el('div', {}, ...Dateien.schoen(h.rein, { adresse: n => `/ansicht#${App.chat.id}/${i}/${n}`, zip: /\bzip\b/i.test(alle?.[i - 1]?.content) }), m.offen && el('button.knopf', { onclick: () => weiter(m) }, 'Weiterschreiben'), m.gekuerzt && el('small.auszug', {}, 'Die Datei ist lang. Ich habe den Anfang und die passenden Stellen gelesen, nicht alles.'), el('div.fuss', {}, el('button.nackt', { ariaLabel: 'Antwort kopieren', onclick: () => kopiere(h.rein) }, bild('kopie')), ...(App.status?.stimmen || []).map(s => el('button.nackt.vorlesen', { ariaLabel: 'Vorlesen mit ' + s.name, title: 'Vorlesen mit ' + s.name, onclick: () => vorlesen(h.rein, s.nr) }, bild('ton'), s.nr === 2 && '2')), h.knopf, h.zeige, lerne(m, i, alle))));
}
/* Was gerade passiert, meldet der Server vor der Antwort */
const ZUSTAND = { denken: 'Denkt gründlich nach', bild: 'Malt dein Bild', netz: 'Sucht im Internet', anhang: 'Schaut sich deinen Anhang an', ton: 'Hört sich den Ton an' };
function zustand(art) { App.modus = art; const s = $('.live .denkt span'); if (s) s.textContent = ZUSTAND[art] || ''; }
function zeichne() {
  const c = App.chat, s = App.status, m = $('#inhalt'); document.title = c ? c.titel + ' · Ayvo KI' : 'Ayvo KI'; menue();
  if (s && s.sperre && !s.admin) return m.replaceChildren(el('div.gesperrt', {}, el('img', { src: '/geist-brille.svg', alt: '', width: 110, height: 113 }), el('h1', {}, s.sperre.titel), el('p', {}, s.sperre.text)));
  if (!c) {
    const ideen = ['Was heißt Freundschaft auf Spanisch?', '15 Prozent von 240', 'Wie schlafe ich besser ein?', 'Bewerbung schreiben', s?.netz ? 'Was gibt es heute Neues?' : 'Baue eine Webseite für ein Café', s?.bild ? 'Mal ein Bild von einem Fuchs im Schnee' : 'Schnelles Abendessen'];
    return m.replaceChildren(el('div.start', {}, el('img', { src: '/geist-brille.svg', alt: '', width: 96, height: 99 }), el('h1', {}, 'Was willst du wissen?'), el('p', {}, s ? s.antworten.toLocaleString('de-DE') + ' Antworten im Kopf, und du kannst mir neue beibringen.' : ''), eingabe(), el('div.ideen', {}, ideen.map(t => el('button', { onclick: () => sende(t) }, t)))));
  }
  const v = el('div.verlauf', { ariaLive: 'polite' }, (App.vor ? c.n.slice(0, -1) : c.n).map(nachricht), App.laeuft === c && el('div.ki.live', { ariaBusy: 'true' }, el('img', { src: '/geist.svg', alt: '', width: 26, height: 23 }), App.vor || App.text ? el('div', {}, ...live()) : el('div.denkt', { ariaLabel: 'Ayvo denkt nach' }, el('i'), el('i'), el('i'), el('span', {}, ZUSTAND[App.modus] || ''))));
  m.replaceChildren(v, el('div.unten', {}, eingabe(), el('small', {}, 'Ayvo kann sich irren. Prüf Wichtiges nach.'))); v.scrollTop = v.scrollHeight;
}
/* Neue Wörter höchstens einmal je Bild zeichnen. Mitscrollen nur, wenn man unten ist. */
let geplant = false; const live = () => Dateien.schoen(App.vor ? klebe(App.vor, App.text) : App.text, { laeuft: true });
function lebe() {
  if (geplant) return; geplant = true;
  requestAnimationFrame(() => { geplant = false; const k = $('.live'), v = $('.verlauf'); if (!k || !App.text) return; const unten = v.scrollHeight - v.scrollTop - v.clientHeight < 90; k.lastChild.replaceWith(el('div', {}, ...live())); if (unten) v.scrollTop = v.scrollHeight; });
}
/* Frage stellen: Kurze Antworten kommen am Stück, das große Modell Wort für Wort */
async function frag(daten) {
  let r; try { r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...daten, stream: true }) }); } catch { throw new Error('Keine Verbindung. Prüf dein Internet.'); }
  if (!/ndjson/.test(r.headers.get('content-type'))) { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.fehler || 'Das hat nicht geklappt.'); return j; }
  const l = r.body.getReader(), dec = new TextDecoder(); let rest = '';
  try {
    for (;;) { const { done, value } = await l.read(); if (done) break; rest += dec.decode(value, { stream: true }); const z = rest.split('\n'); rest = z.pop(); for (const x of z) { const j = JSON.parse(x); if (j.fertig) return j.fertig; if (j.art) zustand(j.art); else if (typeof j.t === 'string') App.text += j.t; } lebe(); }
  } catch { }
  if (!App.text) throw new Error('Die Verbindung ist abgerissen. Versuch es gleich noch einmal.');
  return { antwort: App.text, abgeschnitten: true, quelle: 'grosses-modell' };
}
/* Für Änderungen braucht das Modell die letzte Datei ganz, der Rest vom Verlauf reicht gekürzt */
const ANSEHEN = 'Schau dir meinen Anhang an.', rueckblick = n => { const l = n.slice(-6), k = l.findLastIndex(m => m.role === 'assistant'); return l.map(({ role, content, teile }, i) => ({ role, content: ((content || ANSEHEN) + (teile ? ` (Anhang: ${teile.map(t => t.name).join(', ')})` : '')).slice(0, i === k ? 16000 : 2000) })); };
async function sende(text) {
  const teile = App.dabei.filter(x => x.fertig).map(x => x.fertig); if (App.laeuft || App.dabei.some(x => x.laedt) || !text && !teile.length) return; App.dabei = []; App.entwurf = '';
  if (!App.chat) { App.chat = { id: 'c' + Date.now().toString(36), titel: (text || teile[0].name).slice(0, 60), am: Date.now(), n: [] }; chats.unshift(App.chat); history.replaceState(null, '', '/#' + App.chat.id); }
  const c = App.chat, verlauf = rueckblick(c.n), alt = !teile.length && !MALWUNSCH.test(text) && vorhin(c.n), m = { role: 'user', content: text };
  if (teile.length) Ablage.neu(m, teile); c.n.push(m); c.am = Date.now(); App.laeuft = c; App.modus = modusJetzt(); App.text = ''; zeichne();
  try {
    const modus = App.modus; let anhang; if (teile.length) { anhang = await packe(teile); await Ablage.merke(m, anhang); } else if (alt) anhang = await Ablage.hole(alt.anhang); zustand(modus);
    const a = await frag({ frage: text, verlauf, modus, ...(anhang && { anhang: { bilder: anhang.bilder, texte: anhang.texte } }) }); c.n.push({ ...(a.quellen && { quellen: a.quellen }), ...(a.gekuerzt && { gekuerzt: true }), bild: a.bild && await Bilder.merke(a.bild), role: 'assistant', content: a.antwort, quelle: a.quelle, offen: a.abgeschnitten, lernbar: a.lernbar });
  } catch (e) { c.n.push({ role: 'assistant', content: e.message }); }
  const v = $('.verlauf'), hoch = v && v.scrollHeight - v.scrollTop - v.clientHeight >= 90 ? v.scrollTop : null;
  App.laeuft = null; App.text = ''; sichern(); if (App.chat === c && location.pathname === '/') { zeichne(); if (hoch !== null) $('.verlauf').scrollTop = hoch; if (matchMedia('(min-width:1100px)').matches && !c.n.at(-1).offen && /```\S*\s+datei=\S+\.html/.test(c.n.at(-1).content)) [...document.querySelectorAll('.ki')].at(-1).querySelector('.datei .knopf')?.click(); } else menue();
}
function neuerChat() { App.chat = null; geh('/'); }
function geh(p) { history.pushState(null, '', p); zeige(); }
function zeige() {
  document.body.classList.remove('offen'); Dateien.schliesse(); if (location.pathname === '/ansicht') { const [c, m, n] = location.hash.slice(1).split('/'); return Dateien.voll(chats.find(x => x.id === c)?.n[+m]?.content, +n); }
  if (location.pathname === '/admin') { App.chat = null; menue(); window.Admin.zeige(); } else { App.chat = chats.find(c => c.id === location.hash.slice(1)) || null; zeichne(); } }
async function ladeStatus() {
  try { App.status = await ruf('/api/status'); } catch { return; }
  const s = App.status, a = $('#ansage'); $('#panel').hidden = !s.admin; $('#anmelden').hidden = s.admin; a.hidden = !s.ansage;
  if (s.ansage) { a.className = s.ansage.art; a.replaceChildren(el('b', {}, s.ansage.art), el('span', {}, s.ansage.text)); }
}
document.addEventListener('DOMContentLoaded', async () => {
  $('#neu').prepend(bild('plus')); $('#sucheFeld').prepend(bild('lupe')); $('#zu').append(bild('leiste')); $('#auf').append(bild('leiste')); $('#schild').append(bild('schild')); $('#panel').append(bild('pfeil'));
  const schmal = () => matchMedia('(max-width:860px)').matches;
  $('#neu').onclick = neuerChat; $('#suche').oninput = menue; $('#zu').onclick = () => document.body.classList.toggle(schmal() ? 'offen' : 'zu'); $('#auf').onclick = () => schmal() ? document.body.classList.add('offen') : document.body.classList.remove('zu'); $('#schleier').onclick = () => document.body.classList.remove('offen');
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); neuerChat(); } if (e.key === 'Escape') document.body.classList.remove('offen'); });
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="/"]'); if (a && !a.target && !e.ctrlKey && !e.metaKey && !a.download) { e.preventDefault(); geh(a.getAttribute('href')); } });
  addEventListener('popstate', zeige);
  /* Dateien irgendwo auf den Chat ziehen */
  const zieht = e => [...e.dataTransfer?.types || []].includes('Files'); let tief = 0; const weg = () => { tief = 0; document.body.classList.remove('zieht'); };
  addEventListener('dragenter', e => { if (zieht(e) && location.pathname === '/') { tief++; document.body.classList.add('zieht'); } }); addEventListener('dragleave', e => { if (zieht(e) && --tief <= 0) weg(); });
  addEventListener('dragover', e => { if (zieht(e)) e.preventDefault(); }); addEventListener('drop', e => { if (!zieht(e)) return; e.preventDefault(); weg(); if (location.pathname === '/' && $('.eingabe')) haenge([...e.dataTransfer.files]); });
  await ladeStatus(); zeige(); if (App.status && App.status.admin) Schnell.weiter(App.status.arbeit);
});
