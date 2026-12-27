'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const D = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/dateien.js'), 'utf8') + ';Dateien', { TextEncoder, TextDecoder, console }), text = b => Buffer.from(b).toString('utf8');
const Z = '```';
test('Dateien werden aus der Antwort erkannt', () => {
  const l = D.dateienIn(`Hallo\n${Z}html datei=index.html\n<h1>Hi</h1>\n${Z}\nund\n${Z}css datei="css/mein stil.css"\nb{}\n${Z}\n${Z}js\nnurCode()\n${Z}\n${Z}html\n<!DOCTYPE html><p>\n${Z}\n${Z}md datei=a.md\n# A\n${Z}js\nx\n${Z}\nEnde\n${Z}\n${Z}py datei=lang.py\nprint(`);
  assert.deepEqual([...l].map(f => [f.name, f.fertig]), [['index.html', true], ['css/mein stil.css', true], ['seite.html', true], ['a.md', true], ['lang.py', false]]); assert.match(l[3].text, /Ende$/);
});
test('Dateinamen können nicht ausbrechen und keine ausführbaren Endungen haben', () => {
  const n = x => D.dateienIn(`${Z}txt datei="${x}"\nx\n${Z}`)[0].name; assert.equal(n('../../etc/passwd'), 'etc/passwd.txt'); assert.equal(n('C:\\Windows\\a.bat'), 'C/Windows/a.bat.txt'); assert.equal(n('x.exe'), 'x.exe.txt'); assert.equal(n('<img onerror=1>.html'), 'img onerror1.html');
});
test('Word, Excel, PDF und ZIP haben den richtigen Aufbau', () => {
  const w = text(D.docx('# Titel & <mehr>\n\n**fett** normal\n\n1. eins\n2. zwei\n\n| A | B |\n|---|---|\n| 1 | 2 |')); assert.ok(w.startsWith('PK')); assert.match(w, /Titel &amp; &lt;mehr&gt;/); assert.match(w, /<w:tbl>/);
  const x = text(D.xlsx('Name;Preis;Summe\nÄpfel;1.234,50;=SUM(B2:B2)\n=HYPERLINK("http://x");007;=cmd|\'/c calc\'!A1')); assert.match(x, /<v>1234\.50<\/v>/); assert.match(x, /<f>SUM\(B2:B2\)<\/f>/); assert.equal(x.match(/<f>/g).length, 1); assert.match(x, />007</);
  const p = text(D.pdf('# Größe\n\nEin (Text) mit 5 €')); assert.match(p, /^%PDF-1\.4/); assert.match(p, /Gr\\366\\337e/); assert.match(p, /\\200/);
});
