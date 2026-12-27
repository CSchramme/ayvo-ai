'use strict';
/* Bilder und Anhänge aus dem Chat: liegen nur in diesem Browser (IndexedDB), höchstens 80 Bilder und 40 Anhänge */
const Lager = (() => {
  let db = null; const auf = () => db ||= new Promise((ok, nein) => { const r = indexedDB.open('ayvo', 2); r.onupgradeneeded = () => { for (const n of ['bilder', 'anhaenge']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => { db = null; nein(r.error); }; });
  return { async tu(fach, art, fn) { const t = (await auf()).transaction(fach, art), r = fn(t.objectStore(fach)); return new Promise((ok, nein) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => nein(t.error); }); }, id: () => String(Date.now()).padStart(15, '0') + Math.random().toString(36).slice(2, 7) };
})();
const Bilder = (() => {
  const ECHT = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, da = new Map(), tu = (art, fn) => Lager.tu('bilder', art, fn);
  async function merke(daten) {
    if (!ECHT.test(daten)) throw new Error('Das Bild ist nicht lesbar.'); const id = Lager.id(); da.set(id, daten);
    try { await tu('readwrite', s => s.put(daten, id)); const alle = await tu('readonly', s => s.getAllKeys()); if (alle.length > 80) await weg(alle.slice(0, alle.length - 80)); } catch { hinweis('Dein Browser speichert das Bild nicht. Lade es am besten gleich herunter.'); } return id;
  }
  const hole = async id => { if (!da.has(id)) { const x = await tu('readonly', s => s.get(id)).catch(() => null); if (!x || !ECHT.test(x)) return null; da.set(id, x); } return da.get(id); };
  const weg = async l => { for (const id of l) da.delete(id); if (l.length) await tu('readwrite', s => { for (const id of l) s.delete(id); }).catch(() => { }); };
  function lade(daten) { const art = ECHT.exec(daten)[1], roh = atob(daten.slice(daten.indexOf(',') + 1)), u = URL.createObjectURL(new Blob([Uint8Array.from(roh, c => c.charCodeAt(0))], { type: 'image/' + art })), a = el('a', { href: u, download: 'ayvo-ki-bild.' + (art === 'jpeg' ? 'jpg' : art), hidden: true }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
  function gross(daten, alt) { const g = el('dialog.bildgross', { onclose: () => g.remove(), onclick: () => g.close() }, el('img', { src: daten, alt }), el('button.knopf', { type: 'button' }, 'Schließen')); document.body.append(g); g.showModal(); }
  /* Karte mit Bild. Der Hinweis "Mit KI erzeugt" bleibt immer dabei. */
  function karte(daten, alt) { return [el('button.malerei', { type: 'button', ariaLabel: 'Bild groß ansehen', onclick: () => gross(daten, alt) }, el('img', { src: daten, alt, onload: () => { const v = $('.verlauf'); if (v && !App.laeuft) v.scrollTop = v.scrollHeight; } })), el('div.fuss', {}, el('span', {}, 'Mit KI erzeugt'), el('button.knopf', { type: 'button', onclick: () => lade(daten) }, bild('laden'), 'Herunterladen'))]; }
  function zeige(id, alt) { const k = el('div.bildkarte'); if (da.has(id)) k.append(...karte(da.get(id), alt)); else hole(id).then(d => { d ? k.append(...karte(d, alt)) : k.append(el('p', {}, 'Dieses Bild liegt nicht mehr in diesem Browser.')); }); return k; }
  return { merke, zeige, weg, karte, gross };
})();
/* Anhänge: das kleine Vorschaubild und das, was Ayvo daraus gelesen hat. Das Original wird nicht gespeichert. */
const Ablage = (() => {
  const da = new Map(), SICHER = /^data:image\/(png|jpeg|webp);base64,/, sicher = s => typeof s === 'string' && SICHER.test(s) ? s : null;
  function neu(m, teile) { m.anhang = Lager.id(); m.teile = teile.map(t => ({ name: t.name.slice(0, 120), art: t.art, info: t.info })); da.set(m.anhang, { vorschau: teile.map(t => sicher(t.vorschau)) }); }
  async function merke(m, inhalt) {
    const x = { ...da.get(m.anhang), ...inhalt }; da.set(m.anhang, x);
    try { await Lager.tu('anhaenge', 'readwrite', s => s.put(x, m.anhang)); const alle = await Lager.tu('anhaenge', 'readonly', s => s.getAllKeys()); if (alle.length > 40) await weg(alle.slice(0, alle.length - 40)); } catch { hinweis('Dein Browser speichert den Anhang nicht, er ist nach dem Neuladen weg.'); }
  }
  async function hole(id) { if (!da.has(id)) { const x = await Lager.tu('anhaenge', 'readonly', s => s.get(id)).catch(() => null); if (!x) return null; da.set(id, x); } const x = da.get(id); return x.bilder ? x : null; }
  const weg = async l => { for (const id of l) da.delete(id); if (l.length) await Lager.tu('anhaenge', 'readwrite', s => { for (const id of l) s.delete(id); }).catch(() => { }); };
  function zeige(m) {
    const box = el('div.beigabe'), male = x => box.replaceChildren(...m.teile.map((t, i) => { const v = sicher(x?.vorschau?.[i]); return v && t.art === 'bild' ? el('button.foto', { type: 'button', ariaLabel: 'Groß ansehen: ' + t.name, onclick: () => Bilder.gross(sicher(x.bilder?.length === 1 && x.bilder[0].daten) || v, t.name) }, el('img', { src: v, alt: t.name })) : el('div.marke-datei', {}, vorschau({ art: t.art, vorschau: v }), el('span', {}, el('b', {}, t.name), t.info && el('small', {}, t.info))); }));
    male(da.get(m.anhang)); if (!da.has(m.anhang)) hole(m.anhang).then(x => { if (x) male(x); }); return box;
  }
  return { neu, merke, hole, weg, zeige };
})();
