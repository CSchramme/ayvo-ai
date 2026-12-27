'use strict';
/* Baut das Startwissen aus dem Kernwissen und offenen Daten. Jede Zeile: { q: [Fragen], a: Antwort, k: Thema } */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const pfad = (p, f) => { for (const d of [root, path.join(root, '..')]) { const x = path.join(d, 'node_modules', p, f); if (fs.existsSync(x)) return x; } throw new Error('Paket fehlt: ' + p); };
const J = (p, f) => JSON.parse(fs.readFileSync(pfad(p, f), 'utf8'));
const buch = p => Object.assign({}, ...J(p, 'index.json').shards.map(s => J(p, s.file)));
const gross = s => s.charAt(0).toUpperCase() + s.slice(1);
const zahl = n => Number(n).toLocaleString('de-DE');
const SPERR = /\b(vulgar|offensive|slur|derogatory|cunt|nigg\w*|fag\w*|whore|slut|penis|vagina|fuck\w*|rape\w*|porn\w*|cock|dick|tits?|wank\w*|kike|tranny|retard\w*|anus|ejaculat\w*|masturbat\w*|negro)\b/i;

const LAENDER_VON = { CHE: 'der Schweiz', TUR: 'der Türkei', UKR: 'der Ukraine', SVK: 'der Slowakei', MNG: 'der Mongolei', NLD: 'den Niederlanden', USA: 'den USA', ARE: 'den Vereinigten Arabischen Emiraten', PHL: 'den Philippinen', VAT: 'der Vatikanstadt', DOM: 'der Dominikanischen Republik', CAF: 'der Zentralafrikanischen Republik', COD: 'der Demokratischen Republik Kongo', COG: 'der Republik Kongo', IRN: 'dem Iran', IRQ: 'dem Irak', SDN: 'dem Sudan', SSD: 'dem Südsudan', LBN: 'dem Libanon', TCD: 'dem Tschad', CIV: 'der Elfenbeinküste', MDV: 'den Malediven', BHS: 'den Bahamas', SYC: 'den Seychellen', SLB: 'den Salomonen', MHL: 'den Marshallinseln', COM: 'den Komoren', YEM: 'dem Jemen', GBR: 'dem Vereinigten Königreich', FRO: 'den Färöern' };
const LAENDER_AUCH = { USA: ['USA', 'Amerika'], GBR: ['Großbritannien', 'England'], CZE: ['Tschechien'], CIV: ['Elfenbeinküste'], BLR: ['Belarus', 'Weißrussland'], MMR: ['Myanmar'], VAT: ['Vatikan'], COD: ['DR Kongo'], NLD: ['Holland'] };
const EINWOHNER = 'DEU 84 Millionen,AUT 9,2 Millionen,CHE 9 Millionen,FRA 68 Millionen,ITA 59 Millionen,ESP 49 Millionen,GBR 69 Millionen,POL 37,5 Millionen,NLD 18 Millionen,BEL 11,8 Millionen,USA 340 Millionen,CHN 1,41 Milliarden,IND 1,45 Milliarden,JPN 124 Millionen,BRA 212 Millionen,RUS 144 Millionen,TUR 85 Millionen,GRC 10,4 Millionen,PRT 10,7 Millionen,SWE 10,6 Millionen,CAN 41 Millionen,AUS 27 Millionen,MEX 130 Millionen,IDN 283 Millionen';
const HAUPTSTADT = { ITA: 'Rom', AUT: 'Wien', DNK: 'Kopenhagen', GRC: 'Athen', POL: 'Warschau', CZE: 'Prag', PRT: 'Lissabon', BEL: 'Brüssel', RUS: 'Moskau', ROU: 'Bukarest', SRB: 'Belgrad', CHN: 'Peking', EGY: 'Kairo', CUB: 'Havanna', LUX: 'Luxemburg', IND: 'Neu-Delhi', SYR: 'Damaskus', IRN: 'Teheran', IRQ: 'Bagdad', KOR: 'Seoul', PRK: 'Pjöngjang', DZA: 'Algier', TUN: 'Tunis', LBY: 'Tripolis', ETH: 'Addis Abeba', KEN: 'Nairobi', VAT: 'Vatikanstadt', MCO: 'Monaco', ISL: 'Reykjavík', MEX: 'Mexiko-Stadt', NPL: 'Kathmandu', MNG: 'Ulaanbaatar', ARM: 'Jerewan', AZE: 'Baku', GEO: 'Tiflis', UKR: 'Kyjiw (Kiew)', MDA: 'Chişinău', CYP: 'Nikosia', LBN: 'Beirut', SAU: 'Riad', OMN: 'Maskat', YEM: 'Sanaa', KWT: 'Kuwait-Stadt', UZB: 'Taschkent', TKM: 'Aşgabat', TJK: 'Duschanbe', KGZ: 'Bischkek', KAZ: 'Astana', SDN: 'Khartum', SOM: 'Mogadischu', DJI: 'Dschibuti', GTM: 'Guatemala-Stadt', PAN: 'Panama-Stadt', SGP: 'Singapur', NLD: 'Amsterdam (Regierungssitz: Den Haag)', CHE: 'Bern (Bundesstadt)', BOL: 'Sucre (Regierungssitz: La Paz)', ZAF: 'Pretoria, Kapstadt und Bloemfontein', LKA: 'Sri Jayewardenepura Kotte', MMR: 'Naypyidaw', IDN: 'Jakarta (der Umzug nach Nusantara läuft)' };
const KONTINENT = { Africa: 'Afrika', Americas: 'Amerika', Asia: 'Asien', Europe: 'Europa', Oceania: 'Australien und Ozeanien', Antarctic: 'der Antarktis' };
const ELEMENTE = 'H Wasserstoff,He Helium,Li Lithium,Be Beryllium,B Bor,C Kohlenstoff,N Stickstoff,O Sauerstoff,F Fluor,Ne Neon,Na Natrium,Mg Magnesium,Al Aluminium,Si Silicium,P Phosphor,S Schwefel,Cl Chlor,Ar Argon,K Kalium,Ca Calcium,Sc Scandium,Ti Titan,V Vanadium,Cr Chrom,Mn Mangan,Fe Eisen,Co Cobalt,Ni Nickel,Cu Kupfer,Zn Zink,Ga Gallium,Ge Germanium,As Arsen,Se Selen,Br Brom,Kr Krypton,Rb Rubidium,Sr Strontium,Y Yttrium,Zr Zirconium,Nb Niob,Mo Molybdän,Tc Technetium,Ru Ruthenium,Rh Rhodium,Pd Palladium,Ag Silber,Cd Cadmium,In Indium,Sn Zinn,Sb Antimon,Te Tellur,I Iod,Xe Xenon,Cs Caesium,Ba Barium,La Lanthan,Ce Cer,Pr Praseodym,Nd Neodym,Pm Promethium,Sm Samarium,Eu Europium,Gd Gadolinium,Tb Terbium,Dy Dysprosium,Ho Holmium,Er Erbium,Tm Thulium,Yb Ytterbium,Lu Lutetium,Hf Hafnium,Ta Tantal,W Wolfram,Re Rhenium,Os Osmium,Ir Iridium,Pt Platin,Au Gold,Hg Quecksilber,Tl Thallium,Pb Blei,Bi Bismut,Po Polonium,At Astat,Rn Radon,Fr Francium,Ra Radium,Ac Actinium,Th Thorium,Pa Protactinium,U Uran,Np Neptunium,Pu Plutonium,Am Americium,Cm Curium,Bk Berkelium,Cf Californium,Es Einsteinium,Fm Fermium,Md Mendelevium,No Nobelium,Lr Lawrencium,Rf Rutherfordium,Db Dubnium,Sg Seaborgium,Bh Bohrium,Hs Hassium,Mt Meitnerium,Ds Darmstadtium,Rg Roentgenium,Cn Copernicium,Nh Nihonium,Fl Flerovium,Mc Moscovium,Lv Livermorium,Ts Tenness,Og Oganesson';

function kern() {
  let k = ''; const out = [];
  for (const z of fs.readFileSync(path.join(root, 'wissen', 'kern.txt'), 'utf8').split('\n')) {
    if (z.startsWith('@')) k = z.slice(1).trim();
    else if (z[0] !== '#' && z.includes(' => ')) { const i = z.indexOf(' => '); out.push({ q: z.slice(0, i).split(' | ').map(s => s.trim()), a: z.slice(i + 4).replace(/\\n/g, '\n').trim(), k, kern: true }); }
  }
  return out;
}

function sprachen() {
  const out = [], freq = J('@langle/de', 'freq.json'), pos = J('@langle/de', 'pos.json'), gen = J('@langle/de', 'gender.json');
  const rang = new Map(freq.map((w, i) => [w, i])), de = buch('@langle/de-en'), en = buch('@langle/en-de');
  const art = {}; for (const g of ['m', 'f', 'n']) for (const w of gen[g]) art[w] = g;
  const doppelt = {}; for (const g in gen) if (g.length > 1) for (const w of gen[g]) if (!art[w]) { art[w] = g[0]; doppelt[w] = g; }
  const nomen = w => (pos[w] || [])[0] === 'noun' || !!art[w] && !(pos[w] || []).some(p => p !== 'noun');
  const zeig = w => nomen(w) ? gross(w) : w;
  const boese = new Set(Object.keys(de).filter(w => de[w].some(s => SPERR.test(s[1]))));
  const gut = w => /^[a-zäöüß][a-zäöüß -]+$/.test(w) && !boese.has(w);
  const zeilen = (w, liste) => { const t = [...new Set(liste)].slice(0, 4); return t.length > 1 ? '\n' + t.map(x => '- ' + x).join('\n') : ' ' + t[0]; };
  for (const w of freq) {
    if (!gut(w) || !de[w]) continue;
    out.push({ q: [`Was heißt ${w} auf Englisch`], a: `**${zeig(w)}** heißt auf Englisch:${zeilen(w, de[w].map(s => s[1]))}`, k: 'englisch' });
  }
  for (const [p, name, k] of [['@langle/de-fr', 'Französisch', 'franzoesisch'], ['@langle/de-es', 'Spanisch', 'spanisch']]) {
    const b = buch(p);
    for (const w of freq) { if (!gut(w) || !b[w] || SPERR.test(JSON.stringify(b[w]))) continue; out.push({ q: [`Was heißt ${w} auf ${name}`], a: `**${zeig(w)}** heißt auf ${name}:${zeilen(w, b[w][0].map(s => s[2] ? `${s[1]} (${s[2]})` : s[1]))}`, k }); }
  }
  const ers = Object.keys(en).filter(w => /^[a-z][a-z -]+$/.test(w) && en[w][1] === 0 && !SPERR.test(w + JSON.stringify(en[w]))).map(w => {
    const t = en[w][0][0][1].split(',')[0].trim().toLowerCase(); return [w, rang.has(t) && gut(t) ? rang.get(t) : 1e9];
  }).filter(x => x[1] < 1e9).sort((a, b) => a[1] - b[1]).slice(0, 20000);
  for (const [w] of ers) out.push({ q: [`Was heißt ${w} auf Deutsch`], a: `**${w}** heißt auf Deutsch:${zeilen(w, en[w][0].map(s => s[2] ? `${s[1]} (${s[2]})` : s[1]))}`, k: 'deutsch' });
  const A = { m: 'der', f: 'die', n: 'das' }, G = { m: 'männlich', f: 'weiblich', n: 'sächlich' };
  for (const w of freq) if (gut(w) && art[w] && nomen(w)) out.push({ q: [`Heißt es der die oder das ${w} artikel`], a: doppelt[w] ? `Beides kommt vor: ${[...doppelt[w]].map(g => `**${A[g]} ${gross(w)}**`).join(', ')}. Manchmal ändert sich damit die Bedeutung.` : `Es heißt **${A[art[w]]} ${gross(w)}** (${G[art[w]]}).`, k: 'artikel' });
  return out;
}

function welt() {
  const out = [], C = J('world-countries', 'countries.json'), nm = c => ({ USA: 'USA', CIV: 'Elfenbeinküste' })[c.cca3] || c.translations.deu.common, by = Object.fromEntries(C.map(c => [c.cca3, c]));
  const spr = new Intl.DisplayNames('de', { type: 'language' }), geld = new Intl.DisplayNames('de', { type: 'currency' });
  const roh = f => { const s = fs.readFileSync(pfad('i18n-cities', f), 'utf8'); return JSON.parse(s.slice(s.indexOf("'") + 1, s.lastIndexOf("'")).replace(/\\'/g, "'").replace(/\\\\/g, '\\')); };
  const S = roh('dist/data/cities-10000.js'), D = roh('dist/data/locales/de.js'), ew = Object.fromEntries(EINWOHNER.split(/,(?=[A-Z]{3} )/).map(x => [x.slice(0, 3), x.slice(4)]));
  const deStadt = {}; for (const s of S.cities) if (D.cities[s[0]]) deStadt[s[4] + s[1]] = D.cities[s[0]];
  for (const c of C) {
    const n = nm(c), von = LAENDER_VON[c.cca3] || n, namen = [...new Set([n, ...(LAENDER_AUCH[c.cca3] || [])])], f = t => namen.map(x => t.replace('#', x));
    const cap = HAUPTSTADT[c.cca3] || (c.capital || []).map(x => deStadt[c.cca2 + x] || x).join(', ');
    const V = 'von ' + von;
    if (cap) out.push({ q: f('Was ist die Hauptstadt von #'), a: `Die Hauptstadt ${V} ist **${cap}**.`, k: 'hauptstadt' });
    const w = Object.keys(c.currencies || {}).map(x => `${geld.of(x)} (${x})`);
    if (w.length) out.push({ q: f('Welche Währung hat #'), a: `In ${von} bezahlt man mit: **${w.join(', ')}**.`, k: 'waehrung' });
    const l = Object.entries(c.languages || {}).map(([x, e]) => { try { const y = spr.of(x); return y === x ? e : y; } catch { return e; } });
    if (l.length) out.push({ q: f('Welche Sprache spricht man in #'), a: `Amtssprachen in ${von}: **${[...new Set(l)].join(', ')}**.`, k: 'sprache' });
    if (c.area > 0) out.push({ q: f('Wie groß ist die Fläche von #'), a: `Die Fläche ${V} beträgt rund **${zahl(c.area)} km²**.`, k: 'flaeche' });
    const nb = (c.borders || []).map(b => by[b] && nm(by[b])).filter(Boolean);
    out.push({ q: f('Welche Nachbarländer hat #'), a: nb.length ? `Nachbarländer ${V}: **${nb.join(', ')}**.` : `Das Gebiet ${V} hat keine Landgrenze zu einem anderen Staat.`, k: 'nachbarlaender' });
    const vw = c.idd.root ? c.idd.root + (c.idd.suffixes.length === 1 ? c.idd.suffixes[0] : '') : '';
    if (vw) out.push({ q: f('Welche Vorwahl hat #'), a: `Die internationale Vorwahl ${V} ist **${vw}**.`, k: 'vorwahl' });
    if (c.tld && c.tld[0]) out.push({ q: f('Welche Domain hat #'), a: `Die Internet-Endung ${V} ist **${c.tld[0]}**.`, k: 'domain' });
    out.push({ q: f('Auf welchem Kontinent liegt #'), a: `Geografisch wird das Gebiet ${V} meist ${KONTINENT[c.region] ? 'zu **' + KONTINENT[c.region] + '**' : 'keinem Kontinent'} gezählt.`, k: 'kontinent' });
    if (ew[c.cca3]) out.push({ q: f('Wie viele Einwohner hat #'), a: `In ${von} leben rund **${ew[c.cca3]}** Menschen (Stand etwa 2024).`, k: 'einwohner' });
  }
  const da = new Set(C.map(c => nm(c).toLowerCase()));
  for (const s of S.cities) {
    const [id, en, , , cc, reg, pop] = s, n = D.cities[id] || en, key = n.toLowerCase();
    if (da.has(key) || !(pop >= 100000 || 'DE AT CH'.includes(cc) && pop >= 10000)) continue; da.add(key);
    const land = D.countries[cc] || S.countries[cc], r = D.regions[cc + '.' + reg] || S.regions[cc + '.' + reg];
    out.push({ q: [`Wo liegt ${n}`, `Wie viele Einwohner hat ${n}`, `In welchem Land liegt ${n}`], a: `**${n}** liegt in ${r && r !== n ? r + ', ' : ''}${land} und hat rund ${zahl(pop)} Einwohner (laut GeoNames).`, k: 'stadt' });
  }
  return out;
}

function schule() {
  const out = [];
  ELEMENTE.split(',').forEach((x, i) => { const [s, n] = x.split(' '); out.push({ q: [`Welches Symbol hat ${n}`, `Welche Ordnungszahl hat ${n}`, `Element ${n}`, `Chemisches Element ${s}`], a: `**${n}** hat das Symbol **${s}** und die Ordnungszahl **${i + 1}**.`, k: 'element' }); });
  const css = J('mdn-data', 'css/properties.json');
  for (const [n, p] of Object.entries(css)) if (!n.startsWith('-') && p.status === 'standard') out.push({ q: [`Was macht die CSS Eigenschaft ${n}`, `CSS ${n}`], a: `**${n}** ist eine CSS-Eigenschaft.\n- Erlaubte Werte: \`${p.syntax}\`\n- Startwert: ${Array.isArray(p.initial) ? 'aus den Einzelwerten' : '`' + p.initial + '`'}\n- Wird vererbt: ${p.inherited ? 'ja' : 'nein'}\n\nMehr: ${p.mdn_url || 'developer.mozilla.org'}`, k: 'css' });
  const G = { 1: 'Zwischenmeldung', 2: 'Erfolg', 3: 'Weiterleitung', 4: 'Fehler bei der Anfrage', 5: 'Fehler auf dem Server' };
  for (const [c, t] of Object.entries(require('http').STATUS_CODES)) out.push({ q: [`Was bedeutet HTTP ${c}`, `Fehler ${c}`, `HTTP Status ${c}`], a: `HTTP **${c}** heißt „${t}“ und gehört zur Gruppe: ${G[c[0]]}.`, k: 'http' });
  return out;
}

module.exports = function () {
  const gesehen = new Set(), out = [];
  for (const e of [...kern(), ...welt(), ...schule(), ...sprachen()]) { if (gesehen.has(e.a)) continue; gesehen.add(e.a); out.push(e); }
  return out;
};
if (require.main === module) {
  const w = module.exports(), z = {}; for (const e of w) (z[e.k] = z[e.k] || []).push(e);
  for (const k in z) console.log(k, z[k].length, '|', z[k][Math.floor(z[k].length / 3)].a.replace(/\n/g, ' / ').slice(0, 200)); console.log('gesamt', w.length);
}
