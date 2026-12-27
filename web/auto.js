'use strict';
/* Auto-Training: Ein starkes Modell schreibt Einträge, solange die Seite offen ist. Danach lernt Ayvo sie.
   Der Schlüssel steht nur in dieser Variablen. Er wird nirgends gespeichert und nach dem Lauf gelöscht. */
const Auto = (() => {
  const ARTEN = {
    gratis: { name: 'Gratis', text: 'Läuft über offene Gratis-Modelle bei OpenRouter, das Limit der Chat-KI bleibt unberührt. Gratis sind 50 Anfragen am Tag, zusammen mit dem Lernen rund um die Uhr.', gleichzeitig: 1, seite: 'openrouter.ai' },
    voll: { name: 'Volle Kraft', text: 'Läuft über OpenRouter und kostet wenig Geld. Eine halbe Stunde kann mehrere Tausend Einträge bringen, meist für unter einem Dollar.', gleichzeitig: 4, seite: 'openrouter.ai' }
  };
  const zahl = n => Number(n).toLocaleString('de-DE'), warte = ms => new Promise(f => setTimeout(f, ms)), kennung = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  let key = '', karte = null, lauf = null, lage = null, meldung = '', wach = null, nachher = () => { };
  const an = () => !!lauf && !lauf.stopp && Date.now() < lauf.ende;
  const ruhe = async s => { const bis = Date.now() + s * 1000; while (an() && Date.now() < bis) await warte(Math.min(500, bis - Date.now())); };
  addEventListener('beforeunload', e => { if (lauf) e.preventDefault(); });

  async function sichern(alles) {
    const l = lauf; while (l.sichert) await l.sichert; if (!l.vorrat.length || !alles && l.vorrat.length < 200 && Date.now() - l.gesichert < 120e3) return;
    l.sichert = (async () => {
      do {
        const paket = l.vorrat.slice(0, 500);
        for (let i = 0; ; i++) try { const r = await ruf('/api/admin/schnell', { eintraege: paket }); l.stand = r; l.neu += r.neu; if (r.autoVoll) halt('Mehr als 10.000 Einträge aus dem Auto-Training gehen nicht.'); break; } catch (e) { if (e.code === 401 || i > 3) throw e; await warte(2000 * (i + 1)); }
        l.vorrat.splice(0, paket.length);
      } while (alles && l.vorrat.length);
      l.gesichert = Date.now();
    })();
    try { await l.sichert; } finally { l.sichert = null; }
  }
  function halt(grund) { if (lauf && !lauf.stopp) { lauf.stopp = true; meldung = grund; zeige(); } }
  async function frage(daten) {
    const l = lauf;
    for (let i = 0; an(); i++) {
      if (l.kosten + l.offen * l.teuer >= l.grenze) { halt('Deine Kostengrenze ist erreicht.'); return null; }
      const seit = Date.now(); l.offen++; let r; try { r = await ruf('/api/admin/auto', { ...daten, quelle: l.quelle, key }); } catch (e) { if ([400, 401, 502].includes(e.code)) throw e; r = { warte: 10 }; } finally { l.offen--; }
      if (r.ende) { halt(r.ende); return null; }
      if (r.warte) { if (i > 7) { halt('Der Anbieter antwortet gerade nicht. Versuch es später noch einmal.'); return null; } l.text = 'Wartet kurz auf den Anbieter'; zeige(); await ruhe(r.warte); l.text = ''; continue; }
      l.kosten += r.kosten; l.teuer = Math.max(l.teuer, r.kosten); l.modell = r.modell;
      /* Gratis gehen 20 Anfragen in der Minute, darum gleichmäßig verteilen */
      if (l.quelle === 'gratis') l.frei = seit + 4000; return r;
    }
    return null;
  }
  async function arbeiter() {
    const l = lauf;
    while (an()) {
      if (l.frei > Date.now()) await ruhe((l.frei - Date.now()) / 1000); if (!an()) return;
      const nr = l.nr++, a = l.plan[nr % l.plan.length]; if (nr >= l.plan.length * 4) return halt('Zu diesen Themen fällt dem Modell nichts Neues mehr ein. Nimm beim nächsten Mal andere.');
      const r = await frage({ thema: a.thema, schon: a.schon.slice(-40), tiefer: nr >= l.plan.length }); if (!r) return;
      for (const e of r.eintraege) { a.schon.push(e.fragen[0]); l.vorrat.push({ ...e, id: kennung(), auto: r.modell.split('/').pop() }); } l.fertig += r.eintraege.length; l.weg += r.weg;
      if (r.eintraege[0]) l.letzte = r.eintraege[0]; zeige(); await sichern();
    }
  }
  async function start(quelle, themen, minuten, grenze) {
    lauf = { quelle, start: Date.now(), ende: Date.now() + minuten * 60e3, grenze: quelle === 'voll' ? grenze : Infinity, kosten: 0, teuer: 0.003, offen: 0, frei: 0, nr: 0, plan: [], vorrat: [], fertig: 0, weg: 0, neu: 0, gesichert: Date.now(), text: 'Plant die Unterthemen' };
    meldung = ''; zeige(); const uhr = setInterval(zeige, 1000), l = lauf; let schief = '';
    try { wach = await navigator.wakeLock?.request('screen'); } catch { }
    try {
      const listen = [];
      for (const t of themen) { if (l.frei > Date.now()) await ruhe((l.frei - Date.now()) / 1000); if (!an()) break; const r = await frage({ thema: t, plan: true }); if (!r) break; listen.push((r.themen.length ? r.themen : [t]).map(x => ({ thema: x === t ? t : `${t}: ${x}`, schon: [] }))); }
      for (let i = 0; listen.some(x => x[i]); i++) for (const x of listen) if (x[i]) l.plan.push(x[i]);
      l.text = ''; if (l.plan.length) { const erg = await Promise.allSettled(Array.from({ length: ARTEN[quelle].gleichzeitig }, () => arbeiter().catch(e => { halt(e.message); throw e; }))); const f = erg.find(x => x.status === 'rejected'); if (f) throw f.reason; }
    } catch (e) { schief = e.code === 401 ? 'Du bist abgemeldet. Melde dich neu an.' : e.message; }
    key = ''; if (karte) karte.key.value = ''; l.stopp = true; l.text = 'Speichert'; zeige();
    try { await sichern(true); } catch (e) { schief = e.message; }
    clearInterval(uhr); try { await wach?.release(); } catch { } wach = null; lauf = null;
    const min = Math.max(1, Math.round((Date.now() - l.start) / 60e3));
    meldung = schief && !l.neu ? schief : `Fertig: ${zahl(l.neu)} neue Einträge in ${min} ${min === 1 ? 'Minute' : 'Minuten'}${l.quelle === 'voll' ? `, Kosten etwa ${l.kosten.toFixed(2).replace('.', ',')} Dollar` : ''}. Der Schlüssel ist aus der Seite gelöscht. ${schief || meldung}`.trim();
    zeige(); if (l.stand) Schnell.weiter({ suchend: l.stand.suchend, wartend: l.stand.wartend, leer: l.stand.leer }); nachher();
  }
  function zeige() {
    if (!karte) return; const { form, laeuft, balken, zeile, probe, stopp, info } = karte, l = lauf; form.hidden = !!l; laeuft.hidden = !l; info.textContent = meldung; info.hidden = !meldung;
    if (!l) return; const rest = Math.max(0, l.ende - Date.now()), m = Math.floor(rest / 60e3), s = String(Math.floor(rest / 1000) % 60).padStart(2, '0');
    balken.style.width = Math.min(100, (Date.now() - l.start) / (l.ende - l.start) * 100) + '%'; stopp.disabled = !!l.stopp;
    zeile.textContent = [`${zahl(l.fertig)} Einträge geschrieben`, !l.stopp && `noch ${m}:${s} Minuten`, l.quelle === 'voll' && `${l.kosten.toFixed(2).replace('.', ',')} von ${l.grenze.toFixed(2).replace('.', ',')} Dollar`, l.text].filter(Boolean).join(' · ');
    probe.replaceChildren(...(l.letzte ? [el('div.zeile', {}, el('div', {}, el('b', {}, l.letzte.fragen[0]), el('small', {}, l.letzte.antwort)))] : []));
  }
  function ansicht(neueLage, fertig) {
    lage = neueLage; nachher = fertig; if (karte) { karte.stell(); zeige(); return karte.e; }
    const F = (n, e) => el('label.feld', {}, n, e), wahl = (name, l) => el('select', { name }, l.map(([v, t, s]) => el('option', { value: v, selected: !!s }, t)));
    const quelle = wahl('quelle', Object.entries(ARTEN).map(([k, a]) => [k, a.name])), was = el('p'), themen = el('textarea', { value: 'Smart Home\nTechnik-Hilfe\nAlltag', maxLength: 1500, required: true }), dauer = wahl('dauer', [['10', '10 Minuten'], ['30', '30 Minuten', true], ['60', '1 Stunde']]);
    const k = el('input', { type: 'password', autocomplete: 'off', maxLength: 400 }), kn = el('span'), grenze = wahl('grenze', [['0.5', '0,50 Dollar'], ['1', '1 Dollar', true], ['3', '3 Dollar'], ['5', '5 Dollar']]), gf = F('Höchstens ausgeben', grenze);
    const stell = () => { const q = quelle.value, a = ARTEN[q], s = lage[q]; was.textContent = `${a.text} Modell: ${s.modell.split('/').pop().replace(/:free$/, '')}.`; kn.textContent = s.da ? 'Schlüssel (leer lassen, dann gilt der gespeicherte)' : `Schlüssel von ${a.seite}, nur für diesen Lauf`; k.required = !s.da; gf.hidden = q !== 'voll'; };
    const balken = el('i'), zeile = el('p', { role: 'status' }), probe = el('div'), stopp = el('button.knopf', { type: 'button', onclick: () => halt('Von dir gestoppt.') }, 'Stoppen'), info = el('p', { role: 'status', hidden: true });
    const form = el('form', { onsubmit: e => { e.preventDefault(); if (lauf) return; const t = [...new Set(themen.value.split('\n').map(x => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 12); if (!t.length) return themen.focus(); key = k.value.trim(); k.value = ''; start(quelle.value, t, Number(dauer.value), Number(grenze.value)); } },
      F('Womit', quelle), was, F('Themen, eins je Zeile', themen), F('Wie lange', dauer), gf, el('label.feld', {}, kn, k), el('div.reihe.rechts', {}, el('button.knopf.gold', { type: 'submit' }, 'Auto-Training starten')));
    quelle.addEventListener('change', stell);
    const laeuft = el('div', { hidden: true }, el('div.balken', {}, balken), zeile, probe, el('p', {}, 'Lass diese Seite offen, bis es fertig ist.'), el('div.reihe.rechts', {}, stopp));
    const e = el('section.karte', {}, el('h2', {}, 'Auto-Training'), el('p', {}, 'Ein starkes Modell schreibt Fragen und Antworten zu deinen Themen, Ayvo lernt sie. Es kann sich irren, schau danach drüber.'), form, laeuft, info);
    karte = { e, form, laeuft, balken, zeile, probe, stopp, info, key: k, stell }; stell(); zeige(); return e;
  }
  return { ansicht, laeuft: () => !!lauf };
})();
