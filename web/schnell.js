'use strict';
/* Schnell-Eingabe: Jeder Eintrag landet sofort in einer Warteschlange im Browser, das Feld ist gleich wieder frei.
   Gespeichert wird gebündelt nebenher. Suchen und Lernen folgt, sobald du kurz Pause machst. */
const Schnell = (() => {
  const LAGER = 'ayvo.schnell', zahl = n => Number(n).toLocaleString('de-DE'), warte = ms => new Promise(f => setTimeout(f, ms));
  let schlange = []; try { const x = JSON.parse(localStorage.getItem(LAGER)); if (Array.isArray(x)) schlange = x; } catch { }
  let stand = { suchend: 0, wartend: 0, leer: 0 }, heute = 0, getippt = 0, sendet = false, arbeitet = false, trainiert = false, sicherUhr, text = '', stoerung = '', karte = null, nachher = () => { };
  const lagern = () => { clearTimeout(sicherUhr); sicherUhr = 0; try { schlange.length ? localStorage.setItem(LAGER, JSON.stringify(schlange)) : localStorage.removeItem(LAGER); } catch { stoerung = 'Dein Browser-Speicher ist voll. Lass die Seite offen, bis alles gespeichert ist.'; } };
  const kennung = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  function rein(liste) {
    for (const e of liste) schlange.push({ ...e, id: kennung() });
    heute += liste.length; getippt = Date.now();
    /* Einzelne Einträge sofort sichern, bei sehr vielen kurz bündeln */
    if (schlange.length < 300) lagern(); else if (!sicherUhr) sicherUhr = setTimeout(lagern, 300);
    zeige(); senden(); arbeiten();
  }

  /* 1. Speichern: höchstens alle paar Sekunden ein Paket, damit Tippen und Server ruhig bleiben */
  async function senden() {
    if (sendet) return; sendet = true; let pause = 2000;
    while (schlange.length) {
      const seit = Date.now(); while (schlange.length < 100 && Date.now() - seit < 8000 && Date.now() - getippt < 2500) await warte(250);
      const paket = []; let gross = 0; for (const e of schlange) { gross += JSON.stringify(e).length * 2; if (paket.length && (paket.length >= 500 || gross > 3e6)) break; paket.push(e); }
      try {
        const r = await ruf('/api/admin/schnell', { eintraege: paket }), weg = new Set(paket); schlange = schlange.filter(e => !weg.has(e)); lagern(); stand = r; pause = 2000; stoerung = '';
        if (r.falsch.length) stoerung = `${zahl(r.falsch.length)} nicht übernommen, zum Beispiel „${r.falsch[0].frage}“: ${r.falsch[0].grund}.`;
      } catch (e) {
        if (e.code === 401) { stoerung = 'Du bist abgemeldet. Melde dich neu an, deine Einträge bleiben erhalten.'; break; }
        stoerung = 'Speichern klappt gerade nicht. Ich versuche es weiter, nichts geht verloren.'; zeige(); await warte(pause); pause = Math.min(pause * 2, 60000);
      }
      zeige();
    }
    sendet = false; zeige(); arbeiten();
  }

  /* 2. Die eigentliche Arbeit: nachschlagen, dann lernen. Wartet, solange du tippst. */
  async function arbeiten() {
    if (arbeitet || trainiert) return; arbeitet = true; let gestoert = 0;
    try {
      for (; ;) {
        if (schlange.length || Date.now() - getippt < 4000) { if (schlange.length && !sendet) break; await warte(500); continue; }
        if (stand.suchend && gestoert < 3) {
          text = `Sucht im Internet, noch ${zahl(stand.suchend)}`; zeige(); stand = await ruf('/api/admin/nachschlagen', {});
          if (stand.gestoert) { gestoert++; if (gestoert < 3) await warte(5000 * gestoert); else stoerung = 'Wikipedia antwortet gerade nicht. Beim nächsten Öffnen suche ich weiter.'; } else gestoert = 0; continue;
        }
        if (stand.wartend) { await trainiere(); continue; }
        break;
      }
    } catch (e) { if (e.code !== 401) stoerung = e.message; }
    arbeitet = false; text = ''; zeige(); nachher();
  }
  async function trainiere(melde = () => { }) {
    if (trainiert) throw new Error('Das Training läuft schon.'); trainiert = true; text = 'Lernt'; zeige();
    try {
      const r = await fetch('/api/admin/training', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); if (!r.ok) throw Object.assign(new Error((await r.json()).fehler), { code: r.status });
      const les = r.body.getReader(), dec = new TextDecoder(); let rest = '', fertig = false;
      for (; ;) {
        const { done, value } = await les.read(); if (done) break; rest += dec.decode(value, { stream: true }); const zl = rest.split('\n'); rest = zl.pop();
        for (const x of zl) { const o = JSON.parse(x); if (o.fehlertext) throw new Error(o.fehlertext); if (o.runde) { text = `Lernt, Runde ${o.runde} von ${o.von}`; melde(o); zeige(); } if (o.fertig) { fertig = true; stand = { suchend: o.suchend, wartend: o.wartend, leer: o.leer }; } }
      }
      if (!fertig) throw new Error('Das Training ist abgebrochen. Starte es noch einmal.');
    } finally { trainiert = false; text = ''; zeige(); }
  }

  /* Viele Zeilen: "Frage ; Antwort # Stichwort, Stichwort", Tabelle aus Excel (Tab) oder JSON */
  function zerlege(t) {
    try { const j = JSON.parse(t); if (Array.isArray(j)) return j.filter(x => x && typeof x === 'object').map(({ frage, fragen, antwort, stichworte, bereich, auto }) => ({ fragen: fragen || [frage], antwort, stichworte, bereich, auto })); } catch { }
    const s = x => (x || '').trim().replace(/^"([\s\S]*)"$/, '$1').replace(/""/g, '"').trim();
    return t.split(/\r?\n/).filter(z => z.trim()).map(z => {
      let f, a, st; if (z.includes('\t')) [f, a, st] = z.split('\t'); else { const m = /\s#\s*([^#]*)$/.exec(z); if (m) { st = m[1]; z = z.slice(0, m.index); } const i = z.indexOf(';'); f = i < 0 ? z : z.slice(0, i); a = i < 0 ? '' : z.slice(i + 1); }
      return { fragen: s(f).split(' | ').map(x => x.trim()).filter(Boolean), antwort: s(a), stichworte: s(st) };
    }).filter(x => x.fragen.length);
  }

  function zeige() {
    if (!karte) return; const { zeile, balken, fehler } = karte, rest = schlange.length, t = [];
    if (heute) t.push(`${zahl(heute)} übernommen`); if (rest) t.push(`${zahl(rest)} werden gespeichert`); if (text) t.push(text); else if (stand.suchend || stand.wartend) t.push(`${zahl(stand.suchend + stand.wartend)} warten auf Suchen und Lernen`);
    if (stand.leer) t.push(`${zahl(stand.leer)} ohne Fund`);
    zeile.textContent = t.length ? (!rest && !text && !stand.suchend && !stand.wartend ? 'Alles gelernt. ' : '') + t.join(' · ') : 'Bereit.'; balken.hidden = !(rest || text); fehler.textContent = stoerung; fehler.hidden = !stoerung;
  }
  /* Die Karte wird nur einmal gebaut. So bleibt beim Neuzeichnen stehen, was du gerade tippst. */
  function ansicht(fertig) {
    nachher = fertig; if (karte) { zeige(); return karte.e; }
    const F = (n, e) => el('label.feld', {}, n, e), f = el('input', { maxLength: 300, required: true, autocomplete: 'off', enterKeyHint: 'next' }), a = el('textarea', { maxLength: 4000, rows: 2 }), s = el('input', { maxLength: 600, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'mit Komma getrennt' });
    const letzte = el('div', { ariaLive: 'off' }), zeile = el('p', { role: 'status' }), fehler = el('p.warnung', { role: 'alert', hidden: true }), balken = el('div.balken.laeuft', { hidden: true }, el('i'));
    const ab = () => { if (!f.value.trim()) return f.focus(); const x = { fragen: [f.value.trim()], antwort: a.value.trim(), stichworte: s.value.trim() }; f.value = a.value = s.value = ''; f.focus(); letzte.prepend(el('div.zeile', {}, el('div', {}, el('b', {}, x.fragen[0]), el('small', {}, x.antwort.slice(0, 90) || 'Antwort wird im Internet gesucht')))); while (letzte.children.length > 4) letzte.lastChild.remove(); rein([x]); };
    const taste = weiter => e => { if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return; e.preventDefault(); if (e.ctrlKey || e.metaKey) ab(); else weiter(); };
    f.addEventListener('keydown', taste(() => f.value.trim() && a.focus())); a.addEventListener('keydown', taste(() => s.focus())); s.addEventListener('keydown', taste(ab)); for (const x of [f, a, s]) x.addEventListener('input', () => { getippt = Date.now(); });
    const viele = el('textarea', { placeholder: 'Wie heißt unser Hund? ; Er heißt Bello. # Hund, Haustier\nWas ist ein Schwarzes Loch?' }), nimm = t => { const l = zerlege(t); if (!l.length) return hinweis('Keine Zeilen gefunden.'); rein(l); hinweis(`${zahl(l.length)} übernommen`); };
    const e = el('section.karte', {}, el('h2', {}, 'Schnell trainieren'), el('p', {}, 'Enter springt weiter, am Ende ist es gespeichert. Ohne Antwort sucht Ayvo selbst in Wikipedia. Mit Strg und Enter speicherst du sofort.'),
      el('form', { onsubmit: ev => { ev.preventDefault(); ab(); } }, F('Frage', f), F('Antwort', a), F('Stichwörter (optional)', s), el('div.reihe.rechts', {}, el('button.knopf.gold', { type: 'submit' }, 'Übernehmen'))),
      balken, zeile, fehler, letzte,
      el('details', {}, el('summary', {}, 'Viele auf einmal einfügen'), F('Eine Zeile je Eintrag: Frage ; Antwort # Stichwörter', viele), el('div.reihe.rechts', {}, el('label.knopf', {}, 'Datei wählen', el('input', { type: 'file', accept: '.csv,.txt,.json', hidden: true, onchange: async ev => { const d = ev.target.files[0]; if (d) nimm(await d.text()); ev.target.value = ''; } })), el('button.knopf.hell', { type: 'button', onclick: () => { nimm(viele.value); viele.value = ''; } }, 'Alle übernehmen'))));
    karte = { e, zeile, balken, fehler }; zeige(); return e;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) lagern(); }); addEventListener('pagehide', lagern);
  return { ansicht, trainiere, zerlege, weiter(z) { if (z) stand = z; stoerung = ''; if (schlange.length) senden(); arbeiten(); zeige(); } };
})();
