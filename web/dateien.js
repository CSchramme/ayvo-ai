'use strict';
/* Dateien aus dem Chat: Karten, Vorschau, Herunterladen, ZIP. Word, Excel und PDF entstehen hier im Browser aus dem Text des Modells.
   Fremdes HTML läuft nur in /vorschau, einem abgeschotteten Rahmen ohne Zugriff auf Anmeldung, Chats oder Internet. */
const Dateien = (() => {
  /* Endung: [Name für Menschen, Dateityp]. Andere Endungen werden als .txt gespeichert, ausführbare Dateien gibt es so nie. */
  const ART = { html: ['Webseite', 'text/html'], css: ['Gestaltung', 'text/css'], js: ['JavaScript', 'text/javascript'], json: ['JSON', 'application/json'], svg: ['Bild (SVG)', 'image/svg+xml'], md: ['Markdown', 'text/markdown'], txt: ['Text', 'text/plain'], csv: ['Tabelle (CSV)', 'text/csv'], xml: ['XML', 'application/xml'], yaml: ['YAML', 'text/yaml'], yml: ['YAML', 'text/yaml'], py: ['Python', 'text/x-python'], ts: ['TypeScript', 'text/plain'], sql: ['SQL', 'text/plain'], ics: ['Kalender', 'text/calendar'], docx: ['Word-Dokument', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], xlsx: ['Excel-Tabelle', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], pdf: ['PDF-Dokument', 'application/pdf'] };
  const SPRACHE = { javascript: 'js', python: 'py', markdown: 'md', text: 'txt', typescript: 'ts', excel: 'xlsx', word: 'docx' };
  const endung = n => (/\.(\w+)$/.exec(n) || [])[1]?.toLowerCase() || '';
  function sauber(n, art) {
    n = n.replace(/\\/g, '/').split('/').map(t => t.replace(/[^\wäöüÄÖÜß .()-]/g, '').replace(/^[.\s]+|[.\s]+$/g, '')).filter(Boolean).slice(-4).join('/').slice(-90) || 'datei';
    if (/\.htm$/i.test(n)) n += 'l'; if (ART[endung(n)]) return n; const e = SPRACHE[art] || art; return n + (!endung(n) && ART[e] ? '.' + e : '.txt');
  }
  /* Antwort in Text und Codeblöcke teilen. Ein Block mit Dateiname wird zur Datei. */
  function zerlege(text) {
    const teile = []; let t = [], b = null, tief = 0; const raus = () => { if (t.join('').trim()) teile.push({ text: t.join('\n') }); t = []; };
    const zu = fertig => { const inhalt = b.z.join('\n'); let name = b.name; if (!name && b.art === 'html' && /^\s*<(!doctype|html)/i.test(inhalt)) name = 'seite.html'; if (!name && b.art === 'svg' && /^\s*<svg/i.test(inhalt)) name = 'bild.svg'; teile.push({ code: inhalt, fertig, ...(name && { name: sauber(name, b.art) }) }); b = null; };
    for (const z of text.split('\n')) {
      const f = /^\s{0,3}(`{3,})([^`]*)$/.exec(z), info = f && f[2].trim();
      if (!b) { if (!f) { t.push(z); continue; } raus(); const m = /(?:datei|file|filename|title)\s*=\s*(?:"([^"]+)"|(\S+))/i.exec(info), w = info.split(/\s+/); b = { n: f[1].length, art: /^[\w+#]+$/.test(w[0]) ? w[0].toLowerCase() : '', name: m ? m[1] || m[2] : w.find(x => ART[endung(x)]) || '', z: [] }; tief = 0; continue; }
      if (f && info && /^(md|markdown|docx|word|pdf)$/.test(b.art)) tief++; else if (f && !info && tief) tief--; else if (f && !info && f[1].length >= b.n) { zu(true); continue; }
      b.z.push(z);
    }
    if (b) zu(false); raus(); return teile;
  }
  const dateienIn = text => { const m = new Map(); for (const t of zerlege(text)) if (t.name) m.set(t.name, { name: t.name, text: t.code, fertig: t.fertig }); return [...m.values()]; };

  /* Einfaches Markdown in Bausteine: Überschriften, Absätze, Listen, Tabellen, Code */
  function bausteine(md) {
    const o = [], z = md.split('\n'), felder = s => s.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim()); let abs = null;
    for (let i = 0; i < z.length; i++) {
      const s = z[i]; let m;
      if (!s.trim()) { abs = null; continue; }
      if ((m = /^\s{0,3}(`{3,})/.exec(s))) { const c = []; while (++i < z.length && !z[i].trim().startsWith(m[1])) c.push(z[i]); o.push({ code: c.join('\n') }); abs = null; continue; }
      if ((m = /^\s{0,3}(#{1,6})\s+(.*)/.exec(s))) { o.push({ kopf: Math.min(m[1].length, 4), text: m[2].replace(/\s#+$/, '') }); abs = null; continue; }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(s)) { o.push({ strich: true }); abs = null; continue; }
      if (s.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(z[i + 1] || '') && z[i + 1].includes('|')) { const r = [felder(s)]; i++; while (z[i + 1]?.includes('|')) r.push(felder(z[++i])); o.push({ tabelle: r.slice(0, 500) }); abs = null; continue; }
      if ((m = /^(\s*)(?:([-*•])|(\d{1,3})[.)])\s+(.*)/.exec(s))) { const l = o.at(-1), nr = !!m[3], p = { text: m[4], tief: Math.min(m[1].length >> 1, 3) }; if (l && l.liste && l.nr === nr) l.liste.push(p); else o.push({ liste: [p], nr, ab: +m[3] || 1 }); abs = null; continue; }
      if (abs) abs.text += '\n' + s.trim(); else o.push(abs = { text: s.trim().replace(/^>\s?/, '') });
    }
    return o;
  }
  const inhalt = t => t.split('\n').flatMap((x, i) => i ? [el('br'), ...zeile(x)] : zeile(x));
  const tabelle = r => el('div.tab', { tabIndex: 0 }, el('table', {}, el('thead', {}, el('tr', {}, r[0].map(x => el('th', {}, zeile(x))))), el('tbody', {}, r.slice(1).map(y => el('tr', {}, y.map(x => el('td', {}, zeile(x))))))));
  const zeigeText = md => bausteine(md).map(b => b.kopf ? el('h' + (b.kopf + 1), {}, zeile(b.text)) : b.strich ? el('hr') : b.tabelle ? tabelle(b.tabelle) : b.code !== undefined ? el('pre', { tabIndex: 0 }, el('code', {}, b.code)) : b.liste ? el(b.nr ? 'ol' : 'ul', b.nr ? { start: b.ab } : {}, b.liste.map(p => el(p.tief ? 'li.tief' : 'li', {}, zeile(p.text)))) : el('p', {}, inhalt(b.text)));

  /* ---------- Formate bauen ---------- */
  const utf = s => new TextEncoder().encode(s), X = s => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
  const crc = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
  function zip(liste) {
    const d = new Date(), zeit = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, tag = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(), vorn = [], hinten = []; let ort = 0;
    const kopf = (n, felder) => { const b = new Uint8Array(n), v = new DataView(b.buffer); let i = 0; for (const [g, x] of felder) { g === 4 ? v.setUint32(i, x, true) : v.setUint16(i, x, true); i += g; } return b; };
    for (const [name, daten] of liste) {
      const n = utf(name), b = typeof daten === 'string' ? utf(daten) : daten, gemein = [[2, 20], [2, 0x800], [2, 0], [2, zeit], [2, tag], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
      vorn.push(kopf(30, [[4, 0x04034b50], ...gemein]), n, b); hinten.push(kopf(46, [[4, 0x02014b50], [2, 20], ...gemein, [2, 0], [2, 0], [2, 0], [4, 0], [4, ort]]), n); ort += 30 + n.length + b.length;
    }
    const lang = hinten.reduce((s, x) => s + x.length, 0); return zusammen([...vorn, ...hinten, kopf(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, liste.length], [2, liste.length], [4, lang], [4, ort], [2, 0]])]);
  }
  const zusammen = t => { const o = new Uint8Array(t.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of t) { o.set(x, i); i += x.length; } return o; };
  /* Fett und Code im Fließtext: [Text, fett, Code] */
  const laeufe = s => s.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).filter(Boolean).map(t => t.startsWith('**') && t.length > 4 ? [t.slice(2, -2), true, false] : t[0] === '`' && t.length > 2 ? [t.slice(1, -1), false, true] : [t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)'), false, false]);
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', PAKET = 'http://schemas.openxmlformats.org/package/2006/', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const verweise = l => XML + `<Relationships xmlns="${PAKET}relationships">${l.map(([t, z], i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/${t}" Target="${z}"/>`).join('')}</Relationships>`;
  const typen = l => XML + `<Types xmlns="${PAKET}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${l.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`;
  function docx(md) {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', lauf = (s, fett) => laeufe(s).map(([t, f, c]) => `<w:r>${f || fett || c ? `<w:rPr>${c ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : ''}${f || fett ? '<w:b/>' : ''}</w:rPr>` : ''}${t.split('\n').map((x, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${X(x)}</w:t>`).join('')}</w:r>`).join('');
    const p = (s, stil, mehr = '') => `<w:p><w:pPr>${stil ? `<w:pStyle w:val="${stil}"/>` : ''}${mehr}</w:pPr>${s}</w:p>`; let listen = 1; const nummern = [];
    const koerper = bausteine(md).map((b, i) => {
      if (b.kopf) return p(lauf(b.text), i === 0 && b.kopf === 1 ? 'Title' : 'Heading' + Math.min(b.kopf, 3)); if (b.strich) return p('', '', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="C9CDD3"/></w:pBdr>');
      if (b.code !== undefined) return p(`<w:r>${b.code.split('\n').map((x, j) => (j ? '<w:br/>' : '') + `<w:t xml:space="preserve">${X(x)}</w:t>`).join('')}</w:r>`, 'Code');
      if (b.liste) { let nr = 1; if (b.nr) { nr = ++listen; nummern.push([nr, b.ab]); } return b.liste.map(x => p(lauf(x.text), 'ListParagraph', `<w:numPr><w:ilvl w:val="${x.tief}"/><w:numId w:val="${nr}"/></w:numPr>`)).join(''); }
      if (b.tabelle) { const n = Math.max(...b.tabelle.map(r => r.length)), br = Math.floor(9070 / n); return `<w:tbl><w:tblPr><w:tblW w:w="9070" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="C9CDD3"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${br}"/>`.repeat(n)}</w:tblGrid>${b.tabelle.map((r, k) => `<w:tr>${k ? '' : '<w:trPr><w:tblHeader/></w:trPr>'}${Array.from({ length: n }, (_, c) => `<w:tc><w:tcPr><w:tcW w:w="${br}" w:type="dxa"/>${k ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="EEF1F5"/>'}</w:tcPr>${p(lauf(r[c] || '', !k), '', '<w:spacing w:before="50" w:after="50"/>')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${p('')}`; }
      return p(lauf(b.text));
    }).join('');
    const stil = (id, name, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`, kopf = (n, vor, gr) => stil('Heading' + n, 'heading ' + n, `<w:keepNext/><w:spacing w:before="${vor}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/>`, `<w:b/><w:color w:val="1F2937"/><w:sz w:val="${gr}"/>`);
    const ebene = (n, art, text) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${art}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${425 * (n + 1)}" w:hanging="340"/></w:pPr></w:lvl>`;
    return zip([['[Content_Types].xml', typen([['/word/document.xml', 'wordprocessingml.document.main'], ['/word/styles.xml', 'wordprocessingml.styles'], ['/word/numbering.xml', 'wordprocessingml.numbering']])], ['_rels/.rels', verweise([['officeDocument', 'word/document.xml']])], ['word/_rels/document.xml.rels', verweise([['styles', 'styles.xml'], ['numbering', 'numbering.xml']])],
      ['word/document.xml', XML + `<w:document ${W}><w:body>${koerper}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1418" w:bottom="1304" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`],
      ['word/styles.xml', XML + `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${stil('Title', 'Title', '<w:spacing w:after="200"/>', '<w:b/><w:color w:val="111827"/><w:sz w:val="48"/>')}${kopf(1, 340, 32)}${kopf(2, 280, 27)}${kopf(3, 220, 24)}${stil('ListParagraph', 'List Paragraph', '<w:spacing w:after="70"/>', '')}${stil('Code', 'Code', '<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:spacing w:line="250" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/>')}</w:styles>`],
      ['word/numbering.xml', XML + `<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2, 3].map(n => ebene(n, 'bullet', n % 2 ? '–' : '•')).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2, 3].map(n => ebene(n, 'decimal', `%${n + 1}.`)).join('')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nummern.map(([n, ab]) => `<w:num w:numId="${n}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="${ab}"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`]]);
  }
  function csv(s) {
    s = s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim(); const erste = s.split('\n')[0], trenn = [';', '\t', ','].map(t => [t, erste.split(t).length]).sort((a, b) => b[1] - a[1])[0][0], r = [[]]; let f = '', q = false;
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { f += c; i++; } else q = false; } else f += c; } else if (c === '"' && !f) q = true; else if (c === trenn) { r.at(-1).push(f.trim()); f = ''; } else if (c === '\n') { r.at(-1).push(f.trim()); f = ''; r.push([]); } else f += c; }
    r.at(-1).push(f.trim()); return r.slice(0, 5000).map(z => z.slice(0, 100));
  }
  const reihen = s => { const t = /^\s*\|/.test(s) && bausteine(s).find(b => b.tabelle); return t ? t.tabelle : csv(s); };
  const zahl = s => /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(s) && !/^-?[1-9]\d{0,2}\.\d{3}$/.test(s) ? s : /^-?(0|[1-9]\d{0,2}(\.\d{3})+|[1-9]\d{0,14})(,\d+)?$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : null;
  /* Formeln nur aus dieser Liste, alles andere bleibt Text */
  const FORMEL = /^=(?:(?:SUM|AVERAGE|MIN|MAX|COUNT|ROUND)(?=\()|\$?[A-Z]{1,2}\$?\d{1,5}|\d+(?:\.\d+)?|[-+*/():, ])+$/;
  function xlsx(s) {
    const r = reihen(s), spalte = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26), n = Math.max(...r.map(z => z.length)), NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const zelle = (v, i, k) => { const o = `r="${spalte(i)}${k + 1}"`; if (!k) return `<c ${o} s="1" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`; if (v === '') return `<c ${o} s="2"/>`; const z = zahl(v); if (z !== null) return `<c ${o} s="${/\./.test(z) ? 3 : 2}"><v>${z}</v></c>`; if (FORMEL.test(v)) return `<c ${o} s="2"><f>${X(v.slice(1))}</f></c>`; return `<c ${o} s="2" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`; };
    const rand = ['left', 'right', 'top', 'bottom'].map(k => `<${k} style="thin"><color rgb="FFD5D9DF"/></${k}>`).join('');
    return zip([['[Content_Types].xml', typen([['/xl/workbook.xml', 'spreadsheetml.sheet.main'], ['/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet'], ['/xl/styles.xml', 'spreadsheetml.styles']])], ['_rels/.rels', verweise([['officeDocument', 'xl/workbook.xml']])], ['xl/_rels/workbook.xml.rels', verweise([['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml']])],
      ['xl/workbook.xml', XML + `<workbook ${NS} xmlns:r="${OFFICE}"><sheets><sheet name="Tabelle1" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/styles.xml', XML + `<styleSheet ${NS}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F2937"/></patternFill></fill></fills><borders count="2"><border/><border>${rand}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/><xf borderId="1" applyBorder="1"/><xf numFmtId="4" borderId="1" applyNumberFormat="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', XML + `<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${Array.from({ length: n }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(Math.max(...r.map(z => FORMEL.test(z[i]) ? 0 : (z[i] || '').length), 8) + 3, 60)}" customWidth="1"/>`).join('')}</cols><sheetData>${r.map((z, k) => `<row r="${k + 1}">${z.map((v, i) => zelle(v, i, k)).join('')}</row>`).join('')}</sheetData>${r.length > 1 ? `<autoFilter ref="A1:${spalte(n - 1)}${r.length}"/>` : ''}</worksheet>`]]);
  }
  /* PDF mit den eingebauten Schriften Helvetica und Courier. Zeichenbreiten aus den Adobe-Tabellen (32 bis 126). */
  const B0 = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
  const B1 = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
  const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 }, WB = { '€': 556, '‚': 222, '„': 333, '…': 1000, '‘': 222, '’': 222, '“': 333, '”': 333, '•': 350, '–': 556, '—': 1000, '™': 1000, 'ß': 611, '°': 400, '·': 278, '§': 556 };
  function pdf(md) {
    const byte = c => { const n = c.codePointAt(0); return n < 127 || n > 159 && n < 256 ? n : WIN[c] || 63; }, breite = (s, gr, f) => { if (f === 'M') return [...s].length * 0.6 * gr; let w = 0; for (const c of s) { const g = c.normalize('NFD').charCodeAt(0); w += WB[c] || (f === 'F' ? B1 : B0)[g - 32] || 556; } return w * gr / 1000; };
    const L = 62, BR = 595 - 2 * L, UNTEN = 62; const seiten = []; let s, y; const neu = () => { seiten.push(s = []); y = 842 - 62; }; neu();
    const n2 = x => Math.round(x * 100) / 100, schreib = (x, yy, t, gr, f, farbe) => s.push(`BT /${f} ${gr} Tf ${farbe || '0.13 0.16 0.21'} rg ${n2(x)} ${n2(yy)} Td (${[...t].map(c => { const b = byte(c); return b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b > 126 ? '\\' + b.toString(8).padStart(3, '0') : b < 32 ? ' ' : String.fromCharCode(b); }).join('')}) Tj ET`);
    /* Text in Zeilen aus [Wort, Schrift] brechen */
    const umbrich = (text, gr, br, fett) => { const zl = [[]]; let w = 0; for (const [i, abs] of text.split('\n').entries()) { if (i) { zl.push([]); w = 0; } for (const [t, f, c] of laeufe(abs)) for (let wort of t.split(/(?<= )/)) { const F = c ? 'M' : f || fett ? 'F' : 'N'; for (;;) { const b = breite(wort.trimEnd(), gr, F); if (w + b <= br) break; if (zl.at(-1).length) { zl.push([]); w = 0; continue; } let k = wort.length; while (k > 1 && breite(wort.slice(0, k), gr, F) > br) k--; if (k >= wort.length) break; zl.at(-1).push([wort.slice(0, k), F]); wort = wort.slice(k); zl.push([]); } zl.at(-1).push([wort, F]); w += breite(wort, gr, F); } } return zl; };
    const male = (z, x, yy, gr, farbe) => { for (const [t, f] of z) { schreib(x, yy, t, gr, f, farbe); x += breite(t, gr, f); } }, platz = h => { if (y - h < UNTEN) neu(); };
    const absatz = (text, gr, { x = 0, fett, vor = 0, nach = 7, zh = 1.45, marke, farbe } = {}) => { const zl = umbrich(text, gr, BR - x, fett); if (y < 780) y -= vor; if (fett && y - gr * 4 < UNTEN) neu(); zl.forEach((z, i) => { platz(gr * zh); y -= gr * zh; if (marke && !i) schreib(L + x - breite(marke, gr, 'N') - 6, y, marke, gr, 'N'); male(z, L + x, y, gr, farbe); }); y -= nach; };
    bausteine(md).forEach((b, i) => {
      if (b.kopf) return absatz(b.text, i === 0 && b.kopf === 1 ? 23 : [18, 14.5, 12.5, 11.5][b.kopf - 1], { fett: true, vor: i ? 11 : 0, nach: i ? 5 : 11, zh: 1.25, farbe: '0.07 0.09 0.15' });
      if (b.strich) { platz(16); y -= 8; s.push(`0.8 0.82 0.85 RG 0.7 w ${L} ${n2(y)} m ${L + BR} ${n2(y)} l S`); y -= 8; return; }
      if (b.liste) { b.liste.forEach((p, k) => absatz(p.text, 10.5, { x: 20 + p.tief * 16, nach: 3, marke: b.nr ? b.ab + k + '.' : '•' })); y -= 5; return; }
      if (b.code !== undefined) { for (const z of b.code.split('\n').flatMap(z => z.match(/.{1,86}/g) || [''])) { platz(13); y -= 12.5; s.push(`0.95 0.96 0.97 rg ${L} ${n2(y - 3.5)} ${BR} 12.8 re f`); schreib(L + 6, y, z, 8.8, 'M'); } y -= 12; return; }
      if (b.tabelle) { const n = Math.max(...b.tabelle.map(r => r.length)), br = BR / n; y -= 3; b.tabelle.forEach((r, k) => { const z = Array.from({ length: n }, (_, c) => umbrich(r[c] || '', 9.5, br - 12, !k)), h = Math.min(Math.max(...z.map(q => q.length)), 45) * 13 + 9; platz(h); if (!k) s.push(`0.93 0.945 0.96 rg ${L} ${n2(y - h)} ${BR} ${n2(h)} re f`); z.forEach((q, c) => q.slice(0, 45).forEach((t, j) => male(t, L + c * br + 6, y - 14 - j * 13, 9.5))); y -= h; s.push(`0.8 0.82 0.85 RG 0.6 w ${L} ${n2(y)} m ${L + BR} ${n2(y)} l S`); }); y -= 12; return; }
      absatz(b.text, 10.5);
    });
    seiten.forEach((q, i) => { s = q; if (seiten.length > 1) { const t = `Seite ${i + 1} von ${seiten.length}`; schreib(L + BR - breite(t, 8.5, 'N'), 34, t, 8.5, 'N', '0.5 0.53 0.58'); } });
    const obj = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${seiten.length} /Kids [${seiten.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}] >>`, ...['Helvetica', 'Helvetica-Bold', 'Courier'].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
    seiten.forEach((q, i) => { const t = q.join('\n'); obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /N 3 0 R /F 4 0 R /M 5 0 R >> >> /Contents ${7 + 2 * i} 0 R >>`, `<< /Length ${t.length} >>\nstream\n${t}\nendstream`); });
    let o = '%PDF-1.4\n'; const ab = obj.map((x, i) => { const p = o.length; o += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), x = o.length;
    return utf(o + `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${ab.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
  }

  const daten = f => { const e = endung(f.name); return e === 'docx' ? docx(f.text) : e === 'xlsx' ? xlsx(f.text) : e === 'pdf' ? pdf(f.text) : e === 'csv' ? utf('\uFEFF' + f.text) : utf(f.text); };
  function lade(name, bytes) { const u = URL.createObjectURL(new Blob([bytes], { type: name.endsWith('.zip') ? 'application/zip' : ART[endung(name)]?.[1] || 'text/plain' })), a = el('a', { href: u, download: name.split('/').pop(), hidden: true }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
  const versuch = fn => { try { fn(); } catch (e) { console.error(e); hinweis('Diese Datei ließ sich nicht bauen. Bitte lass sie noch einmal schreiben.'); } };
  /* Eine einzelne Webseite nimmt CSS und JavaScript gleich mit, damit sie nach dem Herunterladen sofort richtig aussieht */
  const ladeDatei = (f, alle) => versuch(() => lade(f.name, endung(f.name) === 'html' ? utf(einsetzen(f, alle).html) : daten(f))), ladeZip = (l, name) => versuch(() => lade(name, zip(l.map(f => [f.name, daten(f)]))));
  const groesse = f => { const n = utf(f.text).length; return n < 1000 ? n + ' Byte' : (n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' KB'; };

  /* ---------- Vorschau ---------- */
  /* Gehören CSS und JavaScript in eigene Dateien, werden sie für die Vorschau eingesetzt */
  function einsetzen(f, alle) {
    const ordner = f.name.split('/').slice(0, -1), suche = p => { if (/^(\w+:|\/\/|#)/.test(p)) return null; const w = p[0] === '/' ? [] : [...ordner]; for (const t of p.split(/[?#]/)[0].split('/')) t === '..' ? w.pop() : t && t !== '.' && w.push(t); return alle.find(x => x.name === w.join('/')); };
    const attr = (t, n) => (new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(t) || []).slice(1).find(Boolean) || '';
    const html = f.text.replace(/<link\b[^>]*>/gi, t => { const d = /stylesheet/i.test(attr(t, 'rel')) && suche(attr(t, 'href')); return d ? `<style>${d.text.replace(/<\/style/gi, '<\\/style')}</style>` : t; })
      .replace(/<script\b[^>]*\ssrc\s*=[^>]*>\s*<\/script>/gi, t => { const d = suche(attr(t, 'src')); if (!d) return t; const js = d.text.replace(/<\/script/gi, '<\\/script'); return /\s(defer|type\s*=\s*["']?module)/i.test(t) ? `<script type="module">${js}</script>` : `<script type="text/javascript">${js}</script>`; })
      .replace(/<img\b[^>]*>/gi, t => { const p = attr(t, 'src'), d = p && endung(p) === 'svg' && suche(p); return d ? t.replace(p, 'data:image/svg+xml,' + encodeURIComponent(d.text)) : t; });
    return { html, suche };
  }
  let horcht = null;
  function rahmen(f, alle, wechsle) {
    const r = el('iframe', { title: 'Vorschau: ' + f.name, src: '/vorschau', sandbox: 'allow-scripts allow-forms allow-modals', referrerPolicy: 'no-referrer' }), { html, suche } = einsetzen(f, alle); let da = false;
    if (horcht) removeEventListener('message', horcht);
    horcht = e => { if (e.source !== r.contentWindow || !e.data) return; if (e.data.bereit === 1 && !da) { da = true; r.contentWindow.postMessage({ html }, '*'); } else if (typeof e.data.link === 'string') { const z = suche(e.data.link); if (z && endung(z.name) === 'html') wechsle(z); else hinweis('Links nach außen sind in der Vorschau aus.'); } };
    addEventListener('message', horcht); return r;
  }
  function flaeche(f, alle, code, wechsle) {
    const e = endung(f.name); if (code || !/^(html|svg|md|docx|pdf|csv|xlsx)$/.test(e)) return el('pre.quelltext', { tabIndex: 0 }, el('code', {}, f.text));
    if (e === 'html') return rahmen(f, alle, wechsle);
    if (e === 'svg') return el('div.bildflaeche', {}, el('img', { src: 'data:image/svg+xml,' + encodeURIComponent(f.text), alt: f.name }));
    return el('div.papier', { tabIndex: 0 }, e === 'csv' || e === 'xlsx' ? tabelle(reihen(f.text).slice(0, 300)) : zeigeText(f.text));
  }
  function schliesse() { if (horcht) removeEventListener('message', horcht); horcht = null; $('#ansicht').hidden = true; $('#ansicht').replaceChildren(); document.body.classList.remove('geteilt'); }
  /* Datei neben dem Chat zeigen, auf dem Handy über die ganze Fläche */
  function oeffne(f, alle, adresse, code = false) {
    const a = $('#ansicht'), e = endung(f.name), beides = /^(html|svg|md|csv)$/.test(e), z = (g, c) => oeffne(g, alle, adresse, c), knopf = (t, c) => el('button', { ariaPressed: String(code === c), onclick: () => z(f, c) }, t);
    const link = adresse && e === 'html' && f.fertig ? el('a.knopf', { href: adresse(alle.indexOf(f)), target: '_blank', rel: 'noopener' }, 'Neuer Tab') : null;
    a.replaceChildren(el('div.leiste', {}, el('b', { title: f.name }, f.name), beides && el('div.wahl', { role: 'group', ariaLabel: 'Ansicht' }, knopf('Vorschau', false), knopf('Code', true)), link, el('button.knopf.gold', { onclick: () => ladeDatei(f, alle) }, bild('laden'), 'Herunterladen'), el('button.nackt', { ariaLabel: 'Ansicht schließen', onclick: schliesse }, bild('weg'))),
      ...(alle.length > 1 ? [el('div.namen', {}, alle.map(g => el('button', { ariaPressed: String(g === f), onclick: () => z(g, false) }, g.name)))] : []), flaeche(f, alle, code, g => z(g, false)));
    a.hidden = false; document.body.classList.add('geteilt');
  }
  function karte(f, alle, adresse, laeuft) {
    const e = endung(f.name), zustand = f.fertig ? `${ART[e][0]} · ${groesse(f)}` : laeuft ? `Wird geschrieben, ${f.text.split('\n').length} Zeilen` : `${ART[e][0]} · noch nicht vollständig`;
    return el(laeuft && !f.fertig ? 'div.datei.entsteht' : 'div.datei', {}, el('i', { ariaHidden: 'true' }, e.toUpperCase()), el('span', {}, el('b', {}, f.name), el('small', {}, zustand)), !(laeuft && !f.fertig) && [el('button.knopf', { onclick: () => oeffne(f, alle, adresse) }, 'Öffnen'), el('button.nackt', { ariaLabel: f.name + ' herunterladen', title: 'Herunterladen', onclick: () => ladeDatei(f, alle) }, bild('laden'))]);
  }
  /* Ganze Nachricht: Text, Codeblöcke und Dateikarten. Ab zwei Dateien oder wenn eine ZIP gewünscht war, gibt es alles als ZIP. */
  function schoen(text, { adresse, laeuft, zip: willZip } = {}) {
    const alle = dateienIn(text), da = new Set(), o = zerlege(text).flatMap(t => { if (t.text !== undefined) return zeigeText(t.text); if (!t.name) return el('pre', { tabIndex: 0 }, el('code', {}, t.code)); if (da.has(t.name)) return []; da.add(t.name); return karte(alle.find(f => f.name === t.name), alle, adresse, laeuft); });
    if (!laeuft && alle.length && (willZip || alle.length > 1)) { const name = (alle.length === 1 ? alle[0].name.split('/').pop().replace(/\.\w+$/, '') : 'projekt') + '.zip'; o.push(el('div.datei', {}, el('i', { ariaHidden: 'true' }, 'ZIP'), el('span', {}, el('b', {}, name), el('small', {}, alle.length === 1 ? '1 Datei gepackt' : `Alle ${alle.length} Dateien zusammen`)), el('button.knopf', { onclick: () => ladeZip(alle, name) }, bild('laden'), 'Herunterladen'))); }
    return o;
  }
  /* Eigener Tab: Die Vorschau füllt das Fenster, oben bleibt eine schmale Leiste */
  function voll(text, nr) {
    const alle = text ? dateienIn(text) : [], f = alle[nr], m = $('#inhalt'); document.body.classList.add('voll');
    if (!f) return m.replaceChildren(el('div.gesperrt', {}, el('h1', {}, 'Diese Datei gibt es hier nicht mehr.'), el('p', {}, 'Dateien liegen nur in dem Browser, in dem der Chat war.')));
    const zeige = g => { document.title = g.name + ' · Ayvo KI'; m.replaceChildren(el('div.leiste', {}, el('img', { src: '/geist.svg', alt: '', width: 22, height: 20 }), el('b', {}, g.name), el('button.knopf.gold', { onclick: () => ladeDatei(g, alle) }, bild('laden'), 'Herunterladen')), flaeche(g, alle, false, zeige)); }; zeige(f);
  }
  return { schoen, dateienIn, zerlege, voll, schliesse, zip, docx, xlsx, pdf };
})();
