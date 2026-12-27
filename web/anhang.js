'use strict';
/* Anhänge: Der Browser liest Fotos, Videos, Ton und Dateien selbst und macht daraus kleine Bilder und Text.
   So verlässt nie die ganze Datei das Gerät, nur das, was Ayvo zum Ansehen braucht. */
const Anhang = (() => {
  const MB = 1048576, TEXT = 100000, KANTE = 1280, ENTPACKT = 40 * MB;
  const FOTO = /^(jpe?g|jfif|png|webp|gif|bmp|avif|hei[cf])$/, FILM = /^(mp4|m4v|mov|webm|mkv|ogv|3gp)$/, TON = /^(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/, ZIP = /^(docx|xlsx|xlsm|pptx|odt|ods|odp|zip)$/;
  const SCHRIFT = /^(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|m?js|cjs|jsx|tsx?|svg|py|java|c|h|cpp|hpp|cs|go|rs|rb|php|lua|luau|kt|swift|sh|bat|ps1|sql|ya?ml|toml|ini|cfg|conf|env|log|ics|vcf|srt|vtt|tex|rtf|ino|vue|svelte|gitignore)$/;
  const ERLAUBT = 'image/*,video/*,audio/*,text/*,.pdf,.docx,.xlsx,.xlsm,.pptx,.odt,.ods,.odp,.zip,.md,.csv,.json,.xml,.yaml,.yml,.toml,.ini,.log,.py,.js,.ts,.java,.c,.cpp,.h,.cs,.go,.rs,.php,.lua,.sql,.sh,.ino,.srt';
  const endung = n => (/\.([a-z0-9]+)$/i.exec(n) || [])[1]?.toLowerCase() || '', fehler = t => Object.assign(new Error(t), { klar: true });
  const uhr = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const mal = (n, ein, viele) => `${n.toLocaleString('de-DE')} ${n === 1 ? ein : viele}`;
  const flaeche = (b, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b)); c.height = Math.max(1, Math.round(h)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return [c, x]; };
  const frist = (p, ms, text) => { let u; return Promise.race([p, new Promise((_, nein) => { u = setTimeout(() => nein(fehler(text)), ms); })]).finally(() => clearTimeout(u)); };
  /* Als JPEG ausgeben und so lange verkleinern, bis es unter die Grenze passt */
  function jpeg(quelle, breite, hoehe, kante = KANTE, grenze = 900e3) {
    let f = Math.min(1, kante / Math.max(breite, hoehe)), q = .84;
    for (let i = 0; ; i++) { const [c, x] = flaeche(breite * f, hoehe * f); x.imageSmoothingQuality = 'high'; x.drawImage(quelle, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', q); if (d.length <= grenze || i > 6) return d; q > .6 ? q -= .12 : f *= .8; }
  }
  const klein = (quelle, b, h) => jpeg(quelle, b, h, 160, 40e3);

  async function foto(file) {
    if (file.size > 60 * MB) throw fehler('Dieses Foto ist zu groß. Höchstens 60 MB gehen.');
    let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw fehler(/^hei[cf]$/.test(endung(file.name)) ? 'Dein Browser kann HEIC-Fotos nicht öffnen. Speichere das Foto als JPG oder mach einen Screenshot davon.' : 'Dieses Bild lässt sich nicht öffnen. Vielleicht ist die Datei beschädigt.'); }
    try { return { bilder: [{ daten: jpeg(b, b.width, b.height), was: 'Foto' }], vorschau: klein(b, b.width, b.height), info: `${b.width} × ${b.height}` }; } finally { b.close(); }
  }

  /* Ton: auf 16 kHz und eine Spur bringen, in Stücke von zwei Minuten teilen. Mehr als vier Minuten passen nicht ins Gratis-Limit. */
  const RATE = 16000, STUECK = 120, STUECKE = 2;
  function wav(werte) {
    const b = new Uint8Array(44 + werte.length * 2), v = new DataView(b.buffer), wort = (i, s) => { for (let k = 0; k < s.length; k++) b[i + k] = s.charCodeAt(k); };
    wort(0, 'RIFF'); v.setUint32(4, 36 + werte.length * 2, true); wort(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); wort(36, 'data'); v.setUint32(40, werte.length * 2, true);
    for (let i = 0; i < werte.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, werte[i])) * 32767, true); return b;
  }
  async function hoer(file) {
    const Netz = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!Netz) return { ton: [], dauer: 0 };
    const roh = await file.arrayBuffer(), puffer = await new Netz(1, 1, RATE).decodeAudioData(roh), sek = Math.min(puffer.duration, STUECK * STUECKE); if (sek < .3) return { ton: [], dauer: puffer.duration };
    const n = new Netz(1, Math.ceil(sek * RATE), RATE), q = n.createBufferSource(); q.buffer = puffer; q.connect(n.destination); q.start();
    const w = (await n.startRendering()).getChannelData(0); let laut = 0; for (let i = 0; i < w.length; i += 7) laut = Math.max(laut, Math.abs(w[i]));
    /* Völlige Stille gar nicht erst schicken */
    const ton = []; if (laut > .004) for (let i = 0; i < w.length; i += RATE * STUECK) { const s = w.subarray(i, i + RATE * STUECK); if (s.length > RATE * .3) ton.push(wav(s)); } return { ton, dauer: puffer.duration };
  }
  async function tonDatei(file) {
    if (file.size > 100 * MB) throw fehler('Diese Aufnahme ist zu groß. Höchstens 100 MB gehen.');
    let h; try { h = await hoer(file); } catch { throw fehler('Diese Aufnahme lässt sich nicht öffnen.'); } if (!h.ton.length) throw fehler('In dieser Aufnahme ist nichts zu hören.');
    return { ton: h.ton, info: uhr(h.dauer) + (h.dauer > STUECK * STUECKE + 1 ? ', davon die ersten 4 Minuten' : '') };
  }

  /* Video: zwölf Standbilder auf zwei Bögen, dazu der Ton */
  const ZU = 'Dieses Video kann dein Browser nicht öffnen. MP4 klappt am besten.';
  async function film(file, melde) {
    if (file.size > 500 * MB) throw fehler('Dieses Video ist zu groß. Höchstens 500 MB gehen.');
    const v = document.createElement('video'), adresse = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const bis = (name, ms = 20000) => frist(new Promise((ok, nein) => { v.addEventListener(name, ok, { once: true }); v.addEventListener('error', () => nein(fehler(ZU)), { once: true }); }), ms, ZU);
    try {
      const da = bis('loadeddata'); v.src = adresse; v.load(); await da; if (!v.videoWidth) { if (v.duration) return tonDatei(file); throw fehler(ZU); }
      /* Aufnahmen aus dem Browser kennen ihre Länge erst, wenn man ans Ende springt */
      if (!Number.isFinite(v.duration)) { const e = bis('durationchange'); v.currentTime = 1e7; await e; } const dauer = v.duration; if (!(dauer > 0) || !Number.isFinite(dauer)) throw fehler(ZU);
      const SPALTEN = v.videoWidth >= v.videoHeight ? 2 : 3, f = Math.min(1, (SPALTEN === 2 ? 640 : 426) / v.videoWidth), b = Math.round(v.videoWidth * f), h = Math.round(v.videoHeight * f), ZEILEN = 6 / SPALTEN, bilder = []; let vorschau = null;
      const anzahl = dauer < 1 ? 2 : 12, je = 6;
      for (let s = 0; s * je < anzahl; s++) {
        const n = Math.min(je, anzahl - s * je), [c, x] = flaeche(b * SPALTEN, h * Math.ceil(n / SPALTEN)), zeiten = []; x.textBaseline = 'middle';
        for (let i = 0; i < n; i++) {
          const nr = s * je + i, t = Math.min(dauer * (nr + .5) / anzahl, Math.max(0, dauer - .05)), l = i % SPALTEN * b, o = Math.floor(i / SPALTEN) * h; melde?.(`Schaut Bild ${nr + 1} von ${anzahl} an`);
          const fertig = bis('seeked', 15000); v.currentTime = t; await fertig; x.drawImage(v, l, o, b, h); if (!vorschau || nr === 1) vorschau = klein(v, v.videoWidth, v.videoHeight);
          const g = Math.max(14, Math.round(h / 16)), z = uhr(t); zeiten.push(z); x.font = `600 ${g}px system-ui, sans-serif`; x.fillStyle = '#000'; x.fillRect(l, o, x.measureText(z).width + g, g * 1.6); x.fillStyle = '#fff'; x.fillText(z, l + g / 2, o + g * .85);
        }
        bilder.push({ daten: jpeg(c, c.width, c.height, KANTE), was: `Standbilder aus einem Video von ${uhr(dauer)} Länge, zeilenweise bei ${zeiten.join(', ')}` });
      }
      let ton = []; if (file.size <= 200 * MB) { melde?.('Holt den Ton'); ton = await hoer(file).then(r => r.ton, () => []); }
      return { bilder, vorschau, ton, info: uhr(dauer) + (ton.length && dauer > STUECK * STUECKE + 1 ? ', Ton aus den ersten 4 Minuten' : '') };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(adresse); }
  }

  /* ZIP lesen, auch das Innere von Word, Excel und PowerPoint. Die Größe wird beim Entpacken gezählt, nicht geglaubt. */
  const KAPUTT = 'Diese Datei ist beschädigt oder mit Passwort geschützt.';
  async function auspacken(file) {
    if (file.size > 60 * MB) throw fehler('Diese Datei ist zu groß. Höchstens 60 MB gehen.');
    const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer); let e = b.length - 22; while (e >= 0 && e > b.length - 65558 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw fehler(KAPUTT);
    const liste = new Map(), dec = new TextDecoder(); let summe = 0;
    try { for (let i = 0, p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); i < n && v.getUint32(p, true) === 0x02014b50; i++) { const l = v.getUint16(p + 28, true), name = dec.decode(b.subarray(p + 46, p + 46 + l)); if (!name.endsWith('/')) liste.set(name, { geheim: v.getUint16(p + 8, true) & 1, art: v.getUint16(p + 10, true), packt: v.getUint32(p + 20, true), gross: v.getUint32(p + 24, true), ort: v.getUint32(p + 42, true) }); p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); } } catch { throw fehler(KAPUTT); }
    async function lies(name, grenze = 20 * MB) {
      const x = liste.get(name); if (!x) return null; if (x.geheim || x.art !== 0 && x.art !== 8 || x.ort + 30 > b.length) throw fehler(KAPUTT);
      const von = x.ort + 30 + v.getUint16(x.ort + 26, true) + v.getUint16(x.ort + 28, true), roh = b.subarray(von, von + x.packt), teile = []; let da = 0;
      if (x.art === 0) { summe += roh.length; if (summe > ENTPACKT) throw fehler('Diese Datei ist entpackt zu groß.'); return dec.decode(roh.subarray(0, grenze)); }
      const l = new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      try { for (;;) { const { done, value } = await l.read(); if (done) break; da += value.length; summe += value.length; if (summe > ENTPACKT || da > grenze) { l.cancel().catch(() => { }); throw fehler('Diese Datei ist entpackt zu groß.'); } teile.push(value); } } catch (f) { throw f.klar ? f : fehler(KAPUTT); }
      const o = new Uint8Array(da); let i = 0; for (const t of teile) { o.set(t, i); i += t.length; } return dec.decode(o);
    }
    return { namen: [...liste.keys()], liste, lies };
  }
  const xml = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw fehler(KAPUTT); return d; };
  const alle = (e, name) => [...e.getElementsByTagNameNS('*', name)], nr = n => Number(/(\d+)\.xml$/.exec(n)?.[1] || 0);
  /* Text der Reihe nach einsammeln: Absätze, Tabellenzeilen, Umbrüche */
  function laufe(e, aus) {
    for (const k of e.childNodes) {
      if (k.nodeType === 3) { if (/opendocument/.test(e.namespaceURI) ? /^(p|h|span|a)$/.test(e.localName) : e.localName === 't') aus.push(k.data); continue; } if (k.nodeType !== 1) continue; const n = k.localName;
      if (n === 'tab') aus.push('\t'); else if (n === 'br' || n === 'cr' || n === 'line-break') aus.push('\n'); else if (n === 's' && /opendocument/.test(k.namespaceURI)) aus.push(' '); else if (n === 'del' || n === 'delText' || n === 'tracked-changes' || n === 'Fallback') continue;
      else if (n === 'tc' || n === 'table-cell') { const z = []; laufe(k, z); aus.push(z.join('').trim().replace(/\n+/g, ' '), ' | '); } else { laufe(k, aus); if (n === 'p' || n === 'h' || n === 'tr' || n === 'table-row') aus.push('\n'); }
    }
  }
  const text = e => { const a = []; laufe(e, a); return a.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
  async function word(z) { const s = await z.lies('word/document.xml'); if (!s) throw fehler(KAPUTT); return text(xml(s).documentElement); }
  async function folien(z) {
    const l = z.namen.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => nr(a) - nr(b)); if (!l.length) throw fehler(KAPUTT); let t = '';
    for (const [i, n] of l.entries()) { t += `Folie ${i + 1}:\n${text(xml(await z.lies(n)).documentElement)}\n\n`; if (t.length > TEXT) break; } return { t: t.trim(), info: mal(l.length, 'Folie', 'Folien') };
  }
  async function tabelle(z) {
    const buch = await z.lies('xl/workbook.xml'); if (!buch) throw fehler(KAPUTT); const s = await z.lies('xl/sharedStrings.xml'), worte = s ? alle(xml(s), 'si').map(x => alle(x, 't').filter(y => y.parentNode.localName !== 'rPh').map(y => y.textContent).join('')) : [];
    /* Welche Zahlen in Wahrheit ein Datum sind, steht in den Formaten */
    const st = await z.lies('xl/styles.xml'), datum = []; if (st) { const d = xml(st), eigen = new Map(alle(d, 'numFmt').map(x => [x.getAttribute('numFmtId'), x.getAttribute('formatCode') || ''])); for (const x of alle(alle(d, 'cellXfs')[0] || d.createElement('x'), 'xf')) { const f = x.getAttribute('numFmtId'); datum.push(+f >= 14 && +f <= 22 || /[dy]/i.test((eigen.get(f) || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''))); } }
    const ziel = new Map(alle(xml(await z.lies('xl/_rels/workbook.xml.rels') || '<x/>'), 'Relationship').map(x => [x.getAttribute('Id'), x.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/')])), blaetter = alle(xml(buch), 'sheet'); let t = '';
    for (const b of blaetter) {
      const id = [...b.attributes].find(a => a.localName === 'id' && a.prefix)?.value, roh = await z.lies(ziel.get(id) || ''); if (!roh) continue; t += `Blatt "${b.getAttribute('name')}":\n`;
      for (const r of alle(xml(roh), 'row')) {
        const zeile = []; for (const c of alle(r, 'c')) {
          const ort = /^[A-Z]+/.exec(c.getAttribute('r') || '')?.[0], i = ort ? [...ort].reduce((s, x) => s * 26 + x.charCodeAt(0) - 64, 0) - 1 : zeile.length, art = c.getAttribute('t'), w = alle(c, 'v')[0]?.textContent ?? ''; if (i > 200) continue;
          zeile[i] = art === 's' ? worte[+w] ?? '' : art === 'inlineStr' ? alle(c, 't').map(x => x.textContent).join('') : art === 'b' ? (w === '1' ? 'WAHR' : 'FALSCH') : w && (!art || art === 'n') && datum[+c.getAttribute('s')] && +w > 59 && +w < 2958466 ? new Date(Math.round((+w - 25569) * 864e5)).toISOString().replace('T00:00:00.000Z', '').replace(/:\d\d\.\d+Z$/, '').replace('T', ' ') : w;
        }
        if (zeile.some(Boolean)) t += Array.from(zeile, x => (x ?? '').replace(/\s*\n\s*/g, ' ')).join(' | ') + '\n'; if (t.length > TEXT) return { t, info: mal(blaetter.length, 'Blatt', 'Blätter') };
      }
      t += '\n';
    }
    return { t: t.trim(), info: mal(blaetter.length, 'Blatt', 'Blätter') };
  }
  async function archiv(z) {
    const n = z.namen.filter(x => !/(^|\/)(__MACOSX|\.DS_Store|node_modules|\.git)(\/|$)/.test(x)); if (!n.length) throw fehler('Diese ZIP-Datei ist leer.'); let t = `Inhalt (${mal(n.length, 'Datei', 'Dateien')}):\n${n.slice(0, 300).join('\n')}${n.length > 300 ? '\n…' : ''}\n`;
    for (const x of n) { if (t.length > TEXT) break; if (!SCHRIFT.test(endung(x)) || z.liste.get(x).gross > 2 * MB) continue; const s = await z.lies(x, 2 * MB); if (s && !s.includes('\0')) t += `\n--- ${x} ---\n${s.slice(0, 30000)}\n`; } return { t, info: mal(n.length, 'Datei', 'Dateien') };
  }

  /* PDF: Text je Seite. Steht keiner drin (Scan), werden die ersten drei Seiten als Bild angesehen. */
  let leser = null;
  async function pdf(file, melde) {
    if (file.size > 60 * MB) throw fehler('Diese PDF ist zu groß. Höchstens 60 MB gehen.');
    const P = await (leser ||= import('/pdf.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs'; return m; }).catch(e => { leser = null; throw e; })).catch(() => { throw fehler('Der PDF-Leser lässt sich gerade nicht laden. Prüf dein Internet.'); });
    const lauf = P.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: '/', useWasm: false, enableXfa: false, stopAtErrors: false, verbosity: 0 }); let d;
    try { d = await frist(lauf.promise, 60000, 'Diese PDF braucht zu lange zum Öffnen.'); } catch (e) { lauf.destroy(); throw e.klar ? e : fehler(e.name === 'PasswordException' ? 'Diese PDF ist mit einem Passwort geschützt.' : 'Diese PDF lässt sich nicht öffnen. Vielleicht ist sie beschädigt.'); }
    try {
      const alsBild = async (s, kante) => { const p = await d.getPage(s), g = p.getViewport({ scale: 1 }), a = p.getViewport({ scale: Math.min(4, kante / Math.max(g.width, g.height)) }), [c] = flaeche(a.width, a.height); await frist(p.render({ canvas: c, viewport: a, background: '#fff' }).promise, 30000, 'Eine Seite dieser PDF lässt sich nicht zeichnen.'); return c; };
      let t = '', zeichen = 0, s = 1; for (; s <= Math.min(d.numPages, 400) && t.length < TEXT; s++) {
        if (s % 10 === 1) melde?.(`Liest Seite ${s} von ${d.numPages}`); const p = await d.getPage(s), i = (await p.getTextContent()).items, z = i.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('').replace(/[ \t]+\n/g, '\n').trim(); p.cleanup(); if (z) { zeichen += z.replace(/\s/g, '').length; t += `Seite ${s}:\n${z}\n\n`; }
      }
      const erste = await alsBild(1, 400).catch(() => null), aus = { info: mal(d.numPages, 'Seite', 'Seiten'), vorschau: erste && klein(erste, erste.width, erste.height), bilder: [], texte: [] };
      if (zeichen >= 25 * Math.min(d.numPages, s - 1) || zeichen > 1500) { aus.texte.push({ name: file.name, text: t.trim() }); return aus; }
      for (let n = 1; n <= Math.min(3, d.numPages); n++) { melde?.(`Schaut Seite ${n} an`); const c = await alsBild(n, KANTE); aus.bilder.push({ daten: jpeg(c, c.width, c.height), was: `Seite ${n} von ${d.numPages} aus der PDF` }); }
      if (d.numPages > 3) aus.info += ', gescannt, davon die ersten 3'; if (zeichen) aus.texte.push({ name: file.name, text: t.trim() }); return aus;
    } finally { lauf.destroy(); }
  }

  async function schrift(file) {
    if (file.size > 20 * MB) throw fehler('Diese Datei ist zu groß. Höchstens 20 MB gehen.');
    const b = new Uint8Array(await file.slice(0, 2 * MB).arrayBuffer()), breit = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : ''; let t; if (breit) t = new TextDecoder(breit).decode(b); else { if (b.subarray(0, 8000).includes(0)) throw fehler('Diese Art von Datei kann ich nicht lesen.'); t = new TextDecoder().decode(b); if ((t.match(/\uFFFD/g) || []).length > 2) t = new TextDecoder('windows-1252').decode(b); }
    if (endung(file.name) === 'rtf') t = t.replace(/\{\\(\*|fonttbl|colortbl|stylesheet|info|pict)[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '').replace(/\\'([0-9a-f]{2})/gi, (_, h) => new TextDecoder('windows-1252').decode(Uint8Array.of(parseInt(h, 16)))).replace(/\\u(-?\d+)\s?\??/g, (_, n) => String.fromCharCode(n & 65535)).replace(/\\(par|line)\b ?/g, '\n').replace(/\\[a-z]+-?\d* ?|[{}]/gi, '');
    return { t, info: mal(t.split('\n').length, 'Zeile', 'Zeilen') };
  }

  async function lese(file, melde) {
    const e = endung(file.name), art = file.type || '', name = (file.name || 'Datei').slice(0, 120), fertig = (was, r) => ({ art: was, name, info: '', vorschau: null, bilder: [], ton: [], ...r, texte: (r.texte || []).map(t => ({ name: t.name.slice(0, 120), text: t.text.slice(0, TEXT) })) });
    if (!file.size) throw fehler('Diese Datei ist leer.');
    try {
      if (e === 'pdf' || art === 'application/pdf') return fertig('datei', await pdf(file, melde));
      if (ZIP.test(e) || art === 'application/zip') {
        const z = await auspacken(file), r = e === 'docx' ? { t: await word(z), info: 'Word' } : /^xls/.test(e) ? await tabelle(z) : e === 'pptx' ? await folien(z) : /^od/.test(e) ? { t: text(xml(await z.lies('content.xml') || '')), info: 'OpenDocument' } : await archiv(z);
        if (!r.t.trim()) throw fehler('In dieser Datei steht kein Text.'); return fertig('datei', { texte: [{ name, text: r.t }], info: r.info });
      }
      if (/^(doc|xls|ppt)$/.test(e)) throw fehler('Das ist ein altes Office-Format. Speichere die Datei als DOCX, XLSX, PPTX oder PDF.');
      if (art.startsWith('image/') && e !== 'svg' || FOTO.test(e)) return fertig('bild', await foto(file));
      if (art.startsWith('audio/') || TON.test(e)) return fertig('ton', await tonDatei(file));
      if (art.startsWith('video/') && !SCHRIFT.test(e) || FILM.test(e)) { const r = await film(file, melde); return fertig(r.bilder ? 'video' : 'ton', r); }
      const r = await schrift(file); if (!r.t.trim()) throw fehler('In dieser Datei steht kein Text.'); return fertig('datei', { texte: [{ name, text: r.t }], info: r.info });
    } catch (f) { if (f.klar) throw f; console.error('[anhang]', f); throw fehler('Diese Datei ließ sich nicht lesen.'); }
  }
  return { ERLAUBT, lese };
})();
