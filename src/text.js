'use strict';
/* Text aufbereiten: vereinheitlichen, in Wörter teilen, Merkmale fürs Netz bilden. */
const norm = s => String(s || '').toLowerCase().normalize('NFC')
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`]/g, '')
  .replace(/[^a-z0-9+#]+/g, ' ').trim();

/* Gleichbedeutende Wörter auf eine Form bringen */
const GLEICH = {};
for (const [ziel, liste] of Object.entries({
  englisch: 'englische englischen english', franzoesisch: 'franzoesische franzoesischen', spanisch: 'spanische spanischen', deutsch: 'deutsche deutschen german',
  heisst: 'uebersetze uebersetz uebersetzen uebersetzung heissen bedeutet bedeutung bedeuten', wlan: 'wifi wlans', einwohner: 'bevoelkerung einwohnerzahl leben menschen wohnen', mehrwertsteuer: 'mwst umsatzsteuer', hdd: 'festplatte', assistant: 'assistent', halsschmerzen: 'halsweh', gewerbe: 'gewerbes',
  hauptstadt: 'hauptstaedte', waehrung: 'geld waehrungen bezahlt', sprache: 'sprachen spricht amtssprache', flaeche: 'gross groesse quadratkilometer', nachbarlaender: 'nachbarstaaten nachbarn grenzen grenzt',
  vorwahl: 'laendervorwahl telefonvorwahl', artikel: 'geschlecht', kontinent: 'erdteil', geht: 'gehts', kochen: 'koche kocht', schreiben: 'schreibe schreibt schreib formuliere', ki: 'ai',
  unterschied: 'unterschiede vs', erklaeren: 'erklaere erklaer erklaert', abnehmen: 'abzunehmen', bewerbung: 'bewerbungsschreiben anschreiben', sparen: 'spare spart', kopfschmerzen: 'kopfweh', einschlafen: 'einzuschlafen', abnehmen: 'abzunehmen'
})) for (const w of liste.split(' ')) GLEICH[w] = ziel;

/* Füllwörter zählen beim Vergleichen kaum */
const FUELL = new Set(('der die das den dem des ein eine einen einem einer eines und oder ist sind war bin bist in im ins am an auf aus von vom zu zum zur mit fuer bei nach ueber unter ich du er sie es wir ihr mir dir mich dich mein meine meinen meiner dein deine ' +
  'was wie wer wo wann warum wieso welche welcher welches wieviel viel viele man kann kannst koennte koenntest soll sollte muss will moechte haette gern gerne bitte mal eben doch denn so auch noch nur sehr ganz einfach kurz sag sage sagen sagt nenne zeig gib gibt hat habe haben hast ' +
  'wird werden wurde tun mache mach machen macht eigentlich genau eigene eigenen am besten frage wissen weisst erklaeren heisst liegt land stadt lautet hey ok also wenn dann nicht kein keine wohl etwa heute schnell leute werde wirst unser unsere unseren euer eure hab immer ultra geworden abend morgen jetzt gerade richtig wirklich the what does mean is of').split(' '));
/* Allerweltswörter: zählen, aber wenig */
const HALB = new Set('funktioniert funktionieren tipps hoch gegen hilft helfen hilfe gibt lange kommt raus besser gut alt neu brauche brauchen handy ideen vorlage text rezept beispiel formel'.split(' '));
/* Diese Wörter legen fest, WORUM es geht. Stehen sie in der Frage, muss die Antwort dazu passen. */
const SCHLUESSEL = new Set('englisch franzoesisch spanisch deutsch hauptstadt einwohner waehrung sprache flaeche nachbarlaender vorwahl domain kontinent artikel css http symbol ordnungszahl'.split(' '));

const woerter = s => { const n = norm(s); return n ? n.split(' ').map(w => GLEICH[w] || w) : []; };

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* Merkmale: Wörter, Wortpaare und Buchstaben-Dreier (macht das Netz robust gegen Tippfehler) */
function merkmale(s, eimer) {
  const w = woerter(s).slice(0, 40), f = [];
  for (let i = 0; i < w.length; i++) {
    f.push(hash('w' + w[i]) % eimer);
    if (i) f.push(hash('p' + w[i - 1] + ' ' + w[i]) % eimer);
    const x = '<' + w[i] + '>';
    for (let j = 0; j + 3 <= x.length && j < 14; j++) f.push(hash('b' + x.slice(j, j + 3)) % eimer);
  }
  return f;
}
module.exports = { norm, woerter, merkmale, hash, FUELL, HALB, SCHLUESSEL };
