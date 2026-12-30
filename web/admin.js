'use strict';
/* Steuerzentrale: Übersicht, Funktionen, Wissen (Training), API-Schlüssel, Sperren und Ankündigung, Logs */
window.Admin = (() => {
  let d = null, reiter = 'uebersicht', bearbeite = null, neuerKey = null;
  const offen = new Set();
  const REITER = { uebersicht: 'Übersicht', funktionen: 'Funktionen', sprache: 'Sprache', wissen: 'Wissen', schluessel: 'API-Schlüssel', sperren: 'Sperren & Ankündigung', logs: 'Logs' };
  const NAMEN = { ayvo: 'Ayvo', smarthome: 'Smart Home', alltag: 'Alltag', schreiben: 'Schreiben', lernen: 'Lernen', kochen: 'Kochen', gesundheit: 'Gesundheit', technik: 'Technik', programmieren: 'Programmieren', geld: 'Geld', smalltalk: 'Smalltalk', englisch: 'Englisch', franzoesisch: 'Französisch', spanisch: 'Spanisch', deutsch: 'Deutsch', artikel: 'der, die, das', stadt: 'Städte', css: 'CSS', element: 'Chemie', http: 'HTTP-Codes', laender: 'Länder' };
  const z = n => Number(n).toLocaleString('de-DE'), zeit = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }), pro = x => Math.round(x * 100) + ' %';
  const karte = (titel, text, ...k) => el('section.karte', {}, el('h2', {}, titel), text && el('p', {}, text), ...k);
  const feld = (name, e) => el('label.feld', {}, name, e), knopf = (t, f, art = '') => el('button.knopf' + (art && '.' + art), { type: 'button', onclick: f }, t);
  const formular = (f, ...k) => el('form', { onsubmit: async e => { e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; try { await f(Object.fromEntries(new FormData(e.target)), e.target); } catch (x) { fehler(x); } if (b) b.disabled = false; } }, ...k);
  const senden = (t, art = 'hell') => el('button.knopf.' + art, { type: 'submit' }, t);
  const schalter = (name, titel, an) => el('label.schalter', {}, el('b', {}, titel), el('input', { type: 'checkbox', name, checked: an, role: 'switch' }));
  async function fehler(e) { hinweis(e.message); if (e.code === 401) { d = null; await ladeStatus(); zeige(); } }
  async function tu(was, daten, sag) { await ruf('/api/admin/' + was, daten); if (sag) hinweis(sag); await neu(); }
  const klick = (was, daten, sag, frage) => async () => { if (frage && !await sicher(frage)) return; try { await tu(was, daten, sag); } catch (e) { fehler(e); } };
  function sicher(frage) { return new Promise(ja => { const alt = document.querySelector('dialog'); if (alt) alt.remove(); const g = el('dialog.karte', { onclose: () => { ja(g.returnValue === 'ja'); g.remove(); } }, el('h2', {}, frage), el('form.reihe.rechts', { method: 'dialog' }, el('button.knopf', { value: 'nein' }, 'Abbrechen'), el('button.knopf.rot', { value: 'ja' }, 'Löschen'))); document.body.append(g); g.showModal(); }); }
  async function neu() { d = await ruf('/api/admin/daten'); zeichne(); }

  function login() {
    $('#inhalt').replaceChildren(el('div.login', {}, el('img', { src: '/geist-brille.svg', alt: '', width: 90, height: 93 }), el('h1', {}, 'Steuerzentrale'),
      formular(async f => { await ruf('/api/admin/login', f); await ladeStatus(); await neu(); Schnell.weiter(App.status.arbeit); }, feld('Admin-Passwort', el('input', { type: 'password', name: 'passwort', required: true, autocomplete: 'current-password' })), senden('Anmelden'))));
  }
  /* Funktionen: oben der einfache Schalter, eigene Schlüssel klappen darunter auf */
  const istAn = () => ({ internet: !!d.internet.an, bilder: !!(d.bild.frei || (d.bild.an && d.bild.hatKey)), selbst: !!(d.dauer.selbst || (d.dauer.an && d.dauer.hatKey)), gross: !!d.gross.an });
  const FUNKTIONEN = { internet: 'Internet', bilder: 'Bilder', selbst: 'Selbstlernen', gross: 'Großes Modell' };
  function sofort(titel, an, f) {
    return el('label.schalter', {}, el('b', {}, titel), el('input', { type: 'checkbox', role: 'switch', checked: an, onchange: async ev => { const i = ev.target; i.disabled = true; try { await f(i.checked); } catch (x) { await fehler(x); zeichne(); } } }));
  }
  const speichern = async (was, daten) => { await tu(was, daten, 'Gespeichert'); await ladeStatus(); };
  const eigen = (id, ...k) => el('details', { open: offen.has(id), ontoggle: e => e.target.open ? offen.add(id) : offen.delete(id) }, el('summary', {}, 'Mit eigenem Schlüssel (optional)'), ...k);
  const geheim = (name, max) => feld(name, el('input', { name: 'key', type: 'password', maxLength: max, autocomplete: 'off' }));
  const zahlFeld = (name, wert, max, muss) => feld(name, el('input', { name: 'limit', type: 'number', min: 1, max, required: muss, value: wert }));
  function test(text, lauf, probe, warte, f) {
    return knopf(text, async ev => { const k = ev.currentTarget; k.disabled = true; probe.replaceChildren(el('p', {}, warte)); try { probe.replaceChildren(...await f(await ruf('/api/admin/' + lauf, {}))); } catch (x) { probe.replaceChildren(); fehler(x); } k.disabled = false; });
  }
  function funktion(id, text, ...k) {
    const e = karte(FUNKTIONEN[id], text, ...k); e.id = 'f-' + id; return e;
  }
  function internetKarte() {
    const n = d.netz, probe = el('div', { role: 'status' }), werte = { frei: n.frei, an: n.an, limit: n.limit, key: '' };
    return funktion('internet', 'Ayvo schaut in Wikipedia und bei der tagesschau nach, kennt Wetter und Wechselkurse und liest Links. Dafür braucht es keinen Schlüssel.',
      sofort('Internet im Chat', d.internet.an, an => speichern('internetschalter', { an })),
      sofort('Freie Suche ohne Schlüssel', n.frei, frei => speichern('netz', { ...werte, frei })),
      el('div.reihe', {}, test('Suche testen', 'netztest', probe, 'Sucht.', ({ funde }) => [el('p', {}, funde.length ? 'Klappt. Gefunden zu „Wetter Berlin heute“:' : 'Die Verbindung klappt, gefunden wurde nichts.'), ...funde.map(q => el('div.zeile', {}, el('div', {}, el('b', {}, q.titel), el('small', {}, q.url))))])), probe,
      eigen('internet', el('p', {}, 'Suche im ganzen Internet über Tavily: 1.000 Suchen im Monat gratis, ohne Karte. Das Konto auf app.tavily.com muss ein Erwachsener anlegen. Schaltet dort „Allow Use of Query Data“ aus.'),
        formular(f => speichern('netz', { ...f, frei: n.frei, an: !!f.an }), schalter('an', 'Tavily benutzen', n.an), geheim(n.hatKey ? 'Schlüssel von Tavily (gespeichert, leer lassen zum Behalten)' : 'Schlüssel von Tavily, beginnt mit tvly-', 210), zahlFeld('Höchstens Suchen am Tag', n.limit, 5000),
          el('p', {}, `Heute ${z(n.heute)} von ${z(n.limit)}, insgesamt ${z(n.gesamt)}. 33 am Tag passen genau in die 1.000 im Monat.`), el('div.reihe.rechts', {}, senden('Speichern')))));
  }
  function bilderKarte() {
    const b = d.bild, probe = el('div');
    return funktion('bilder', 'Schreib im Chat „Mal mir einen Fuchs“. Ohne Schlüssel malt Pollinations.',
      sofort('Bilder', istAn().bilder, an => speichern('bild', { frei: an, an: an && b.an, konto: b.konto, limit: b.limit, key: '' })),
      el('p', {}, `Heute ${z(b.heute)} Bilder, insgesamt ${z(b.gesamt)}.`),
      el('div.reihe', {}, test('Testbild malen', 'bildtest', probe, 'Malt.', r => Bilder.karte(r.bild, 'Testbild'))), probe,
      eigen('bilder', el('p', {}, 'FLUX über Cloudflare, rund 90 Bilder am Tag gratis.'),
        formular(f => speichern('bild', { ...f, frei: b.frei, an: !!f.an }), schalter('an', 'Cloudflare benutzen', b.an), feld('Konto-ID von Cloudflare', el('input', { name: 'konto', maxLength: 32, autocomplete: 'off', value: b.konto })), geheim(b.hatKey ? 'API-Token (gespeichert, leer lassen zum Behalten)' : 'API-Token mit dem Recht „Workers AI“', 300), zahlFeld('Höchstens Bilder am Tag', b.limit, 5000), el('div.reihe.rechts', {}, senden('Speichern')))));
  }
  /* Sprach-Hub: ElevenLabs verbinden, Haupt- und Zweitstimme wählen */
  let stimmListe = null;
  function sprachKarte() {
    const s = d.stimme, wahl = (name, titel, gewaehlt, leer) => feld(titel, el('select', { name }, leer && el('option', { value: '' }, leer), ...(stimmListe || [gewaehlt].filter(Boolean)).map(v => el('option', { value: v.id, selected: v.id === gewaehlt?.id }, v.name))));
    const laden = async () => { stimmListe = (await ruf('/api/admin/stimmen', {})).stimmen; zeichne(); };
    if (s.hatKey && !stimmListe) laden().catch(e => { stimmListe = []; fehler(e); });
    return karte('Sprach-Hub', 'Ayvo liest Antworten mit Stimmen von ElevenLabs vor. Im Chat erscheint unter jeder Antwort ein Knopf je Stimme.',
      formular(async f => { await speichern('stimme', { ...f, an: !!f.an }); stimmListe = null; zeichne(); },
        geheim(s.hatKey ? 'Schlüssel von ElevenLabs (gespeichert, leer lassen zum Behalten)' : 'Schlüssel von ElevenLabs', 200),
        s.hatKey && wahl('eins', 'Hauptstimme', s.eins), s.hatKey && wahl('zwei', 'Zweitstimme', s.zwei, 'Keine'),
        schalter('an', 'Vorlesen im Chat', s.hatKey ? s.an : true),
        zahlFeld('Höchstens Zeichen am Tag', s.limit, 1000000),
        el('p', {}, `Heute ${z(s.heute)} von ${z(s.limit)} Zeichen.`),
        el('div.reihe.rechts', {}, s.hatKey && s.an && s.eins && knopf('Hauptstimme testen', () => vorlesen('Hallo, ich bin Ayvo.', 1)), s.hatKey && s.an && s.zwei && knopf('Zweitstimme testen', () => vorlesen('Hallo, ich bin Ayvo.', 2)), senden(s.hatKey ? 'Speichern' : 'Verbinden'))));
  }
  function selbstKarte() {
    const x = d.dauer, l = x.lage, extra = x.an && x.hatKey, wer = l && [l.schrieb && 'geschrieben von ' + l.schrieb, l.pruefte && 'geprüft von ' + l.pruefte].filter(Boolean).join(', ');
    const werte = { selbst: x.selbst, an: x.an, themen: x.themen.join('\n'), seiten: x.seiten.join('\n'), limit: x.limit, key: '' };
    const jetzt = (x.selbst || x.hatKey) && knopf('Jetzt eine Runde', async ev => { const k = ev.currentTarget; k.disabled = true; k.textContent = 'Lernt, dauert bis zu vier Minuten'; try { const r = await ruf('/api/admin/dauerjetzt', {}); hinweis(`${z(r.neu)} neue Einträge. ${r.text || ''}`.trim()); } catch (e) { fehler(e); } try { await neu(); } catch { } k.disabled = false; k.textContent = 'Jetzt eine Runde'; });
    return funktion('selbst', 'Ayvo lernt von allein aus Wikipedia und deinen Webseiten, auch wenn keine Seite offen ist. Dafür braucht es keinen Schlüssel.',
      sofort('Selbstlernen', istAn().selbst, an => speichern('dauer', { ...werte, selbst: an, an: an && x.an })),
      el('p', { role: 'status' }, !istAn().selbst ? 'Gerade aus.' : `Heute ${z(x.neu)} neue Einträge, insgesamt ${z(x.gesamt)}.` + (extra ? ` ${z(x.heute)} von ${z(x.limit)} Anfragen.` : '')),
      l && el('div.zeile', {}, el('div', {}, el('b', {}, 'Letzte Runde ' + zeit(l.am)), el('small', {}, [`${z(l.neu)} neu, ${z(l.verworfen)} aussortiert`, wer].filter(Boolean).join(', ')), l.text && el('small', {}, l.text)), el('span.marker' + (l.ok ? '' : '.wartet'), {}, l.ok ? 'Läuft' : 'Achtung')),
      formular(f => speichern('dauer', { ...f, selbst: x.selbst, an: !!f.an }), feld('Themen, eins je Zeile', el('textarea', { name: 'themen', required: true, maxLength: 800, value: x.themen.join('\n') })), feld('Webseiten, eine je Zeile (jede wird einmal am Tag gelesen)', el('textarea', { name: 'seiten', maxLength: 6000, placeholder: 'https://www.beispiel.de/seite', value: x.seiten.join('\n') })),
        eigen('selbst', el('p', {}, 'Ein kleines Modell schreibt Fragen und Antworten, ein größeres prüft sie. Den Gratis-Schlüssel gibt es auf openrouter.ai, das Konto muss ein Erwachsener anlegen.'), schalter('an', 'Zusätzliche Modelle benutzen', x.an), geheim(x.hatKey ? 'Schlüssel von OpenRouter (gespeichert, leer lassen zum Behalten)' : 'Schlüssel von OpenRouter', 400), zahlFeld('Höchstens Anfragen am Tag', x.limit, 1000)),
        el('div.reihe.rechts', {}, jetzt, senden('Speichern'))));
  }
  function grossStand() {
    const g = d.gross, l = g.lage;
    if (!g.url || !g.modell) return ['Nicht eingerichtet', 'Braucht einen Schlüssel'];
    return !g.an ? ['Aus', g.modell.split('/').pop()] : !l ? ['Ungetestet', 'Noch keine Antwort bekommen'] : l.ok && l.ersatz ? ['Ersatz aktiv', `${l.ersatz.split('/').pop()} springt ein, ${zeit(l.am)}`] : l.ok ? ['Verbunden', 'Letzte Meldung ' + zeit(l.am)] : ['Fehler', l.grund + ', ' + zeit(l.am)];
  }
  function grossKarte() {
    const g = d.gross, [status, info] = grossStand(), werte = { an: g.an, immer: g.immer, ersatz: g.ersatz !== false, url: g.url, modell: g.modell, limit: g.limit, key: '' };
    const vorlagen = [['Qwen, 27 Milliarden, gratis', 'https://api.groq.com/openai/v1', 'qwen/qwen3.8-27b', 100], ['GPT-OSS, 120 Milliarden, gratis', 'https://api.groq.com/openai/v1', 'openai/gpt-oss-120b', 100], ['Qwen, 35 Milliarden, bezahlt', 'https://openrouter.ai/api/v1', 'qwen/qwen4-35b-a3b', 200], ['Qwen, 35 Milliarden, eigener Server', 'http://localhost:11434/v1', 'qwen4:35b-a3b', 5000]].slice(0, location.hostname.endsWith('.vercel.app') ? 3 : 4);
    return funktion('gross', 'Schreibt freie Texte und bekommt dein passendes Wissen bei jeder Frage mit. Braucht einen Schlüssel oder einen eigenen Server.',
      sofort('Großes Modell', g.an, an => speichern('gross', { ...werte, an })),
      el('p', { role: 'status' }, `${status}. ${info}`),
      eigen('gross', el('p', {}, 'Fragen und passendes Wissen gehen an die Adresse unten. Den Gratis-Schlüssel gibt es auf console.groq.com, das Konto muss ein Erwachsener anlegen. Bei Groq nimmt „Schnell“ GPT-OSS 20B, „Nachdenken“ GPT-OSS 120B und „Mittel“ das Modell unten.'),
        formular(f => speichern('gross', { ...f, an: g.an, immer: !!f.immer, ersatz: !!f.ersatz }), schalter('immer', 'Auch beim Startwissen antworten', g.immer), schalter('ersatz', 'Ersatzmodell, wenn das Limit leer ist (nur Groq)', g.ersatz !== false),
          el('div.reihe', {}, vorlagen.map(([t, u, m, n]) => knopf(t, ev => { const o = ev.currentTarget.form; o.elements.url.value = u; o.elements.modell.value = m; o.elements.limit.value = n; }))),
          feld('Adresse', el('input', { name: 'url', type: 'url', value: g.url, placeholder: 'https://…/v1' })), feld('Modellname', el('input', { name: 'modell', value: g.modell })), geheim(g.hatKey ? 'API-Schlüssel des Anbieters (gespeichert, leer lassen zum Behalten)' : 'API-Schlüssel des Anbieters'), zahlFeld('Höchstens Anfragen am Tag, je Modell', g.limit, 5000),
          el('div.reihe.rechts', {}, knopf('Verbindung testen', async ev => { const b = ev.currentTarget; b.disabled = true; try { const t = await ruf('/api/admin/grosstest', {}); hinweis([t.antwort, t.ersatz].filter(Boolean).join(' ')); } catch (x) { fehler(x); } b.disabled = false; }), senden('Speichern')))));
  }
  function springe(id) { reiter = 'funktionen'; zeichne(); const e = document.getElementById('f-' + id); e.scrollIntoView({ block: 'start' }); e.querySelector('input').focus({ preventScroll: true }); }
  function statusKacheln() {
    const an = istAn(), info = { internet: an.internet ? (d.netz.an && d.netz.hatKey ? 'Ganzes Internet' : d.netz.frei ? 'Freie Quellen' : 'Nur Wikipedia') : 'Ayvo schaut nirgends nach', bilder: `${z(d.bild.heute)} heute, ${z(d.bild.gesamt)} insgesamt`, selbst: `${z(d.dauer.neu)} neue Einträge heute`, gross: grossStand().join('. ') };
    return el('div.zahlen.status', {}, Object.entries(FUNKTIONEN).map(([k, n]) => el('button' + (an[k] ? '.an' : ''), { type: 'button', onclick: () => springe(k) }, el('span', {}, n), el('b', {}, an[k] ? 'An' : 'Aus'), el('small', {}, info[k]))));
  }
  const schluesselFelder = k => [feld('Anfragen pro Minute', el('input', { name: 'limit', type: 'number', min: 1, max: 600, required: true, value: k.limit })), feld('Anfragen am Tag (0 = kein Tageslimit)', el('input', { name: 'tag', type: 'number', min: 0, max: 1000000, required: true, value: k.tag })), schalter('gross', 'Darf das große Modell benutzen', k.gross), schalter('trotz', 'Geht auch, wenn die KI gesperrt ist', k.trotz), schalter('lernen', 'Darf Ayvo Neues beibringen', k.lernen)];
  const schluesselDaten = f => ({ ...f, gross: !!f.gross, trotz: !!f.trotz, lernen: !!f.lernen });
  /* Ein Schlüssel mit Verwendung, darunter klappt "Anzeigen" oder "Einstellen" auf */
  function schluesselKarte(k) {
    const platz = el('div'), zu = () => platz.replaceChildren(), auf = (art, ...e) => { platz.dataset.art = art; platz.replaceChildren(...e); }, um = art => platz.firstChild && platz.dataset.art === art;
    const anzeigen = async ev => { if (um('klar')) return zu(); const b = ev.currentTarget; b.disabled = true; try { const { klar } = await ruf('/api/admin/schluesselzeigen', { id: k.id }); auf('klar', el('div.geheim', {}, el('code', {}, klar), knopf('Kopieren', () => kopiere(klar)))); } catch (x) { fehler(x); } b.disabled = false; };
    const einstellen = () => { if (um('form')) return zu(); auf('form', formular(async f => tu('schluesselaendern', { ...schluesselDaten(f), an: !!f.an, id: k.id }, 'Gespeichert, gilt überall in höchstens zwei Minuten.'), feld('Name', el('input', { name: 'name', required: true, maxLength: 60, value: k.name })), ...schluesselFelder(k), schalter('an', 'Schlüssel aktiv', k.an), el('div.reihe.rechts', {}, knopf('Abbrechen', zu), senden('Speichern')))); };
    return el('div.schluessel', {}, el('div.zeile', {}, el('div', {}, el('b', {}, k.name), el('small', {}, `${k.anfang}… · seit ${zeit(k.am)}`)), el('span.marker' + (k.an ? '' : '.wartet'), {}, k.an ? 'Aktiv' : 'Pausiert'), el('button.nackt', { ariaLabel: 'Schlüssel löschen: ' + k.name, onclick: klick('schluesselweg', { id: k.id }, 'Schlüssel gelöscht', `Schlüssel „${k.name}“ löschen? Programme damit kommen nicht mehr rein.`) }, bild('muell'))),
      el('dl', {}, [['Heute', z(k.heute) + (k.tag ? ' von ' + z(k.tag) : '')], ['Davon großes Modell', k.gross ? z(k.grossHeute) : 'Aus'], ['Insgesamt', z(k.gesamt)], ['Pro Minute', 'höchstens ' + z(k.limit)], ['Beibringen', k.lernen ? 'Erlaubt' : 'Aus'], ['Zuletzt', k.zuletzt ? zeit(k.zuletzt) : 'Noch nie']].map(([n, t]) => el('div', {}, el('dt', {}, n), el('dd', {}, t)))),
      el('div.reihe', {}, k.zeigbar ? knopf('Anzeigen', anzeigen) : el('small', {}, 'Von vor dem Update, lässt sich nicht mehr anzeigen.'), knopf('Einstellen', einstellen)), platz);
  }
  const S = {
    uebersicht() {
      const L = ['hauptstadt', 'waehrung', 'sprache', 'flaeche', 'nachbarlaender', 'vorwahl', 'domain', 'kontinent', 'einwohner'], b = {}; for (const k in d.bereiche) { const n = L.includes(k) ? 'laender' : k; b[n] = (b[n] || 0) + d.bereiche[k]; }
      const l = Object.entries(b).sort((x, y) => y[1] - x[1]), max = l[0][1], kopf = ['ayvo', 'smarthome', 'alltag', 'schreiben', 'lernen', 'kochen', 'gesundheit', 'technik', 'programmieren', 'geld', 'smalltalk'].reduce((s, k) => s + (d.bereiche[k] || 0), 0);
      return [!d.speicher && el('section.karte', {}, el('p.warnung', {}, 'Achtung: Es ist noch kein dauerhafter Speicher verbunden.')),
        statusKacheln(),
        el('div.zahlen', {}, [[d.startwissen, 'Antworten Startwissen'], [d.gelernt, 'Selbst trainiert'], [d.offen.length, 'Offene Fragen'], [d.nutzung.heute, 'Antworten großes Modell heute'], [d.nutzung.chat, 'Chatfragen insgesamt'], [d.nutzung.api, 'API-Aufrufe insgesamt'], [d.nutzung.gross, 'Antworten großes Modell insgesamt'], [d.schluessel.length, 'API-Schlüssel'], [d.parameter, 'Gewichte im Netz'], [d.proben, 'Übungssätze im Grundtraining']].map(([n, t]) => el('div', {}, el('b', {}, z(n)), el('span', {}, t)))),
        karte('Was Ayvo weiß', `${z(kopf)} Antworten sind von Hand geschrieben, der Rest kommt aus offenen Wörterbüchern und Länderdaten.`, l.map(([k, n]) => { const i = el('i'); i.style.width = Math.max(n / max * 100, .6) + '%'; return el('div.bereich', {}, el('span', {}, NAMEN[k] || k), el('div.balken', {}, i), el('span', {}, z(n))); })),
        karte('Quellen', 'Diese Daten sind frei nutzbar, wenn man die Quelle nennt.', el('p', {}, 'Wörterbücher: Wiktionary über Langle (CC BY-SA 4.0). Städte: GeoNames (CC BY 4.0). Länder: mledoze/countries (ODbL). CSS: MDN (CC0).'))];
    },
    funktionen: () => [el('div.zwei', {}, el('div', {}, internetKarte(), selbstKarte()), el('div', {}, bilderKarte(), grossKarte()))],
    sprache: () => [sprachKarte()],
    wissen() {
      const e = bearbeite || {}, balken = el('i'), stand = el('p', { role: 'status' }), t = d.trainings[0];
      if (t) stand.textContent = `Letztes Training ${zeit(t.am)}: ${z(t.eintraege)} Antworten, Treffer vorher ${pro(t.vorher)}, nachher ${pro(t.nachher)}.`; else stand.textContent = 'Noch kein eigenes Training.';
      if (t && !d.wartend) balken.style.width = '100%';
      const start = async ev => {
        const b = ev.currentTarget; b.disabled = true; balken.style.width = '4%'; stand.textContent = 'Ayvo prüft, was er schon kann.';
        try {
          await Schnell.trainiere(o => { balken.style.width = o.runde / o.von * 95 + '%'; stand.textContent = `Runde ${o.runde} von ${o.von}, Fehler ${String(o.fehler).replace('.', ',')}`; });
          hinweis('Training fertig'); await neu();
        } catch (x) { b.disabled = false; stand.textContent = x.message; fehler(x); }
      };
      const test = el('div'), liste = el('div'); let nurAuto = false, such = '';
      const filter = (s = such) => liste.replaceChildren(...d.eintraege.filter(x => (!nurAuto || x.auto) && (!s || (x.fragen.join(' ') + x.antwort).toLowerCase().includes(s))).slice(0, 60).map(x => el('div.zeile', {}, el('div', {}, el('b', {}, x.fragen[0]), el('small', {}, x.antwort.slice(0, 160))), x.auto && el('span.marker.auto', { title: x.auto }, 'Auto'), x.api && el('span.marker.auto', { title: d.schluessel.find(k => k.id === x.api)?.name || 'Gelöschter Schlüssel' }, 'API'), el('span.marker' + (x.neu || x.leer ? '.wartet' : ''), {}, x.leer ? 'Kein Fund' : x.suche ? 'Sucht' : x.neu ? 'Wartet' : 'Gelernt'), el('button.nackt', { ariaLabel: 'Bearbeiten', onclick: () => { bearbeite = x; zeichne(); $('.admin').scrollTop = 0; $('[name=fragen]').focus(); } }, bild('stift')), el('button.nackt', { ariaLabel: 'Löschen', onclick: klick('loeschen', { id: x.id }, 'Gelöscht', 'Diese Antwort löschen?') }, bild('muell')))));
      filter('');
      const funde = el('div'), lerne = async (themen, offen) => {
        const { funde: l } = await ruf('/api/admin/internet', { themen });
        funde.replaceChildren(...l.map(f => {
          if (!f.antwort) return el('div.zeile', {}, el('div', {}, el('b', {}, f.thema), el('small', {}, f.fehler ? 'Wikipedia ist gerade nicht erreichbar. Versuch es gleich noch einmal.' : 'Dazu habe ich nichts Passendes gefunden.')));
          const fr = [...new Set([f.thema, 'Was ist ' + f.titel, f.titel])], q = el('textarea', { value: fr.join('\n'), maxLength: 3600 }), a = el('textarea', { value: f.antwort, maxLength: 4000 });
          const box = el('div.fund', {}, el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, 'Gefunden: ' + f.titel), feld('Fragen', q), feld('Antwort', a), el('div.reihe.rechts', {}, knopf('Verwerfen', () => box.remove()), knopf('Übernehmen', async ev => { ev.currentTarget.disabled = true; try { await ruf('/api/admin/wissen', { fragen: q.value, antwort: a.value, bereich: 'lernen', offen }); box.remove(); d = await ruf('/api/admin/daten'); wartet.textContent = `${z(d.wartend)} neue oder geänderte Antworten warten.`; startKnopf.disabled = false; hinweis('Übernommen, Ayvo lernt es gleich.'); Schnell.weiter({ suchend: d.suchend, wartend: d.wartend, leer: d.leer }); } catch (x) { fehler(x); } }, 'hell'))); return box;
        }));
      };
      const wartet = el('p', {}, d.wartend ? `${z(d.wartend)} neue oder geänderte ${d.wartend === 1 ? 'Antwort wartet' : 'Antworten warten'}.` : 'Alles gelernt.'), startKnopf = el('button.knopf.gold', { type: 'button', onclick: start, disabled: !d.eigene }, 'Training starten');
      const thema = el('textarea', { name: 'themen', required: true, maxLength: 4000, placeholder: 'z. B. Quantenverschränkung' });
      /* Nach getaner Arbeit neu zeichnen, aber nie, während jemand tippt */
      const schnell = Schnell.ansicht(async () => { if (location.pathname !== '/admin' || reiter !== 'wissen' || bearbeite) return; try { d = await ruf('/api/admin/daten'); if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !funde.children.length) zeichne(); } catch { } });
      const auto = Auto.ansicht(d.auto, async () => { if (location.pathname !== '/admin' || reiter !== 'wissen' || bearbeite) return; try { await neu(); } catch { } });
      return [el('div.zwei', {}, el('div', {},
        el('section.karte', {}, el('h2', {}, 'Training'), wartet, el('div.balken', {}, balken), stand, el('div.reihe', {}, startKnopf)),
        !bearbeite && schnell,
        bearbeite && karte(e.id ? 'Antwort bearbeiten' : 'Frage beantworten', 'Schreib die Frage am besten in zwei oder drei Varianten, eine je Zeile.', formular(async f => { await tu('wissen', { ...f, id: e.id, offen: e.offen }, 'Gespeichert, Ayvo lernt es gleich.'); bearbeite = null; zeichne(); Schnell.weiter({ suchend: d.suchend, wartend: d.wartend, leer: d.leer }); },
          feld('Fragen', el('textarea', { name: 'fragen', required: true, maxLength: 3600, value: (e.fragen || []).join('\n') })), feld('Antwort', el('textarea', { name: 'antwort', required: true, maxLength: 4000, value: e.antwort || '' })),
          feld('Stichwörter (optional)', el('input', { name: 'stichworte', maxLength: 600, value: (e.stichworte || []).join(', ') })),
          feld('Bereich', el('select', { name: 'bereich' }, d.namen.map(n => el('option', { value: n, selected: n === (e.bereich || 'alltag') }, NAMEN[n])))), el('div.reihe.rechts', {}, bearbeite && knopf('Abbrechen', () => { bearbeite = null; zeichne(); }), senden('Speichern')))),
        karte('Offene Fragen', 'Hier musste Ayvo passen. Bring ihm die Antwort bei.', d.offen.length ? d.offen.slice(0, 25).map(o => el('div.zeile', {}, el('div', {}, el('b', {}, o.frage), el('small', {}, o.n + ' Mal gefragt')), knopf('Nachschlagen', async ev => { const b = ev.currentTarget; b.disabled = true; thema.value = o.frage; try { await lerne([o.frage], o.id); $('.admin').scrollTop = 0; } catch (x) { fehler(x); } b.disabled = false; }), knopf('Beantworten', () => { bearbeite = { fragen: [o.frage], offen: o.id }; zeichne(); $('.admin').scrollTop = 0; $('[name=antwort]').focus(); }), el('button.nackt', { ariaLabel: 'Frage verwerfen', onclick: klick('offen', { id: o.id }) }, bild('muell')))) : el('p', {}, 'Gerade keine.'))),
      el('div', {},
        karte('Aus dem Internet lernen', 'Schreib Themen oder Fragen auf, eine je Zeile. Ayvo sucht in Wikipedia, du prüfst und übernimmst.', formular(async f => { funde.replaceChildren(el('p', {}, 'Ayvo sucht.')); try { await lerne(f.themen.split('\n')); } catch (x) { funde.replaceChildren(); throw x; } }, feld('Themen', thema), el('div.reihe.rechts', {}, senden('Im Internet suchen'))), funde),
        karte('Ausprobieren', 'So antwortet Ayvo gerade.', formular(async f => { const a = await ruf('/api/chat', { frage: f.frage }); test.replaceChildren(el('div.ki.reihe', {}, el('div', {}, ...Dateien.schoen(a.antwort), el('div.fuss', {}, `${QUELLE[a.quelle]}${a.ersatz ? ' (Ersatz)' : ''} · ${NAMEN[a.bereich] || a.bereich} · Sicherheit ${pro(a.sicherheit)}`)))); }, feld('Testfrage', el('input', { name: 'frage', required: true, maxLength: 1000 })), el('div.reihe.rechts', {}, senden('Fragen'))), test),
        !bearbeite && auto)),
      karte('Dein Wissen', `${z(d.eigene)} eigene Einträge.${d.eigene > 300 ? ' Hier stehen die neuesten 300.' : ''}${d.leer ? ` Zu ${z(d.leer)} Fragen gab es keinen Fund, sie stehen oben.` : ''}`, el('div.reihe', {}, el('a.knopf', { href: '/api/admin/export', download: 'ayvo-wissen.json' }, 'Eigenes Wissen sichern'), d.autos > 0 && knopf('Nur Auto-Training zeigen', ev => { nurAuto = !nurAuto; ev.currentTarget.textContent = nurAuto ? 'Alles zeigen' : 'Nur Auto-Training zeigen'; filter(); }), d.autos > 0 && knopf(`Auto-Training löschen (${z(d.autos)})`, klick('autoweg', {}, 'Gelöscht', `Alle ${z(d.autos)} Einträge aus dem Auto-Training löschen? Deine eigenen bleiben.`), 'rot'), d.leer > 0 && knopf('Fragen ohne Fund verwerfen', klick('leere', {}, 'Verworfen', 'Alle Fragen ohne Fund löschen?'), 'rot')), d.eigene ? feld('Suchen', el('input', { type: 'search', oninput: ev => filter(such = ev.target.value.toLowerCase()) })) : null, liste)];
    },
    schluessel() {
      const adr = location.origin, bsp = `curl ${adr}/api/v1/frage \\\n  -H "Authorization: Bearer DEIN_SCHLUESSEL" \\\n  -H "Content-Type: application/json" \\\n  -d '{"frage":"Was ist Ayvo?"}'`, lern = `curl ${adr}/api/v1/lernen \\\n  -H "Authorization: Bearer DEIN_SCHLUESSEL" \\\n  -H "Content-Type: application/json" \\\n  -d '{"eintraege":[{"frage":"Wie heißt unser Hund?","antwort":"Er heißt Bello.","stichworte":["Hund"]}]}'`;
      return [el('div.zwei', {}, el('div', {}, karte('Neuer Schlüssel', 'Damit können andere Programme Ayvo fragen.', formular(async f => { neuerKey = (await ruf('/api/admin/schluessel', schluesselDaten(f))).klar; await neu(); }, feld('Name', el('input', { name: 'name', required: true, maxLength: 60, placeholder: 'z. B. Discord-Bot' })), ...schluesselFelder({ limit: 60, tag: 0, gross: true }), el('div.reihe.rechts', {}, senden('Erstellen'))),
        neuerKey && el('div', {}, el('div.geheim', {}, el('code', {}, neuerKey), knopf('Kopieren', () => kopiere(neuerKey))), el('p.warnung', {}, 'Gib ihn nur an Programme weiter, denen du vertraust. Unter „Deine Schlüssel“ kannst du ihn jederzeit wieder ansehen.'))),
        karte('Deine Schlüssel', '', d.schluessel.length ? d.schluessel.map(schluesselKarte) : el('p', {}, 'Noch keine Schlüssel.'))),
      el('div', {}, karte('So benutzt du sie', 'Der Schlüssel gehört auf einen Server oder Bot, nie in eine öffentliche Website.', el('pre', { tabIndex: 0 }, el('code', {}, bsp)), el('div.reihe', {}, knopf('Beispiel kopieren', () => kopiere(bsp)))),
        karte('Ayvo etwas beibringen', 'Der Schlüssel braucht das Recht „Darf Ayvo Neues beibringen“. Bis zu 500 Einträge auf einmal, 40 Aufrufe am Tag. Ändern kann ein Programm nur, was es selbst eingetragen hat.', el('pre', { tabIndex: 0 }, el('code', {}, lern)), el('div.reihe', {}, knopf('Beispiel kopieren', () => kopiere(lern)))),
        karte('Passt zu vielen KI-Programmen', 'Programme mit eigener OpenAI-Adresse können Ayvo direkt nutzen.', el('div.zeile', {}, el('div', {}, el('b', {}, 'Adresse'), el('code', {}, adr + '/api/v1'))), el('div.zeile', {}, el('div', {}, el('b', {}, 'Modell'), el('code', {}, 'ayvo-1'))))))];
    },
    sperren: () => [el('div.zwei', {}, karte('KI sperren', 'Alle sehen nur noch deinen Hinweis, auch die API antwortet nicht, außer bei Schlüsseln mit Freigabe. Du als Admin kommst weiter rein. Es kann bis zu zwei Minuten dauern, bis es überall gilt.', formular(async f => { await tu('sperre', { ...f, an: !!f.an }, 'Gespeichert'); await ladeStatus(); }, schalter('an', 'KI gesperrt', d.sperre.an), feld('Überschrift', el('input', { name: 'titel', required: true, maxLength: 100, value: d.sperre.titel })), feld('Deine Nachricht an alle', el('textarea', { name: 'text', maxLength: 400, value: d.sperre.text })), el('div.reihe.rechts', {}, senden('Speichern')))), karte('Ankündigung', 'Erscheint oben auf der Seite, bei allen.', formular(async f => { await tu('ansage', { ...f, an: !!f.an }, 'Gespeichert'); await ladeStatus(); }, schalter('an', 'Anzeigen', d.ansage.an), feld('Text', el('input', { name: 'text', maxLength: 160, value: d.ansage.text })), feld('Art', el('select', { name: 'art' }, [['info', 'Info'], ['update', 'Update'], ['wichtig', 'Wichtig']].map(([v, t]) => el('option', { value: v, selected: v === d.ansage.art }, t)))), el('div.reihe.rechts', {}, senden('Veröffentlichen')))))],
    logs: () => [karte('Logs', 'Die letzten 100 Änderungen.', d.log.length ? d.log.map(l => el('div.zeile', {}, el('div', {}, l.was), el('small', {}, zeit(l.am)))) : el('p', {}, 'Noch nichts passiert.'))]
  };
  function zeichne() {
    if (location.pathname !== '/admin' || !d) return; document.title = REITER[reiter] + ' · Ayvo KI'; const alt = $('.admin'), oben = alt ? alt.scrollTop : 0;
    const a = el('div.admin', {}, el('div.kopf', {}, el('div', {}, el('p.klein', {}, 'Admin-Panel'), el('h1', {}, 'Steuerzentrale'), el('p', {}, 'Trainieren, Schlüssel vergeben, alles im Blick.')), el('img', { src: '/geist-brille.svg', alt: '', width: 84, height: 87 })),
      el('div.reiter', { role: 'tablist' }, Object.entries(REITER).map(([k, n]) => el('button', { role: 'tab', ariaSelected: String(k === reiter), onclick: () => { reiter = k; neuerKey = null; bearbeite = null; zeichne(); } }, n)), el('button', { onclick: async () => { try { await ruf('/api/admin/logout', {}); } catch { } d = null; await ladeStatus(); geh('/'); } }, 'Abmelden')), ...S[reiter]().filter(Boolean));
    $('#inhalt').replaceChildren(a); a.scrollTop = oben;
  }
  async function zeige() { if (!App.status || !App.status.admin) return login(); try { await neu(); } catch (e) { hinweis(e.message); if (e.code === 401) login(); } }
  return { zeige };
})();
