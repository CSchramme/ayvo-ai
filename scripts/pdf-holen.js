'use strict';
/* Legt den PDF-Leser (pdf.js von Mozilla, Apache 2.0) aus node_modules nach web/, damit der Browser ihn von der eigenen Adresse lädt.
   Die Lizenztexte stehen am Anfang der Dateien. Die Dateien selbst liegen nicht im Quellcode. */
const fs = require('fs'), path = require('path'), VON = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist'), NACH = path.join(__dirname, '..', 'web');
const lies = f => fs.readFileSync(path.join(VON, f), 'utf8'), lizenz = (...l) => '/*\n' + l.map(lies).join('\n----\n').replace(/\*\//g, '* /') + '\n*/\n';
const PLAN = {
  'pdf.mjs': () => lies('legacy/build/pdf.min.mjs'),
  /* Die Helfer für gescannte Bilder (JBIG2, JPEG 2000) heißen hier kürzer, darum die neuen Namen */
  'pdf.worker.mjs': () => { let s = lies('legacy/build/pdf.worker.min.mjs'); for (const n of ['jbig2', 'openjpeg']) { const alt = `"${n}_nowasm_fallback.js"`; if (s.split(alt).length !== 2) throw new Error('pdf.js hat sich geändert: ' + alt); s = s.replace(alt, `"pdf.${n}.mjs"`); } return s; },
  'pdf.jbig2.mjs': () => lizenz('wasm/LICENSE_PDFJS_JBIG2', 'wasm/LICENSE_JBIG2') + lies('wasm/jbig2_nowasm_fallback.js'),
  'pdf.openjpeg.mjs': () => lizenz('wasm/LICENSE_PDFJS_OPENJPEG', 'wasm/LICENSE_OPENJPEG') + lies('wasm/openjpeg_nowasm_fallback.js')
};
for (const [f, text] of Object.entries(PLAN)) fs.writeFileSync(path.join(NACH, f), text().replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
console.log('PDF-Leser liegt in web/');
