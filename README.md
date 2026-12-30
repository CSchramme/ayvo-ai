# Ayvo KI

Eigene, selbst trainierbare KI im Ayvo-Design: Chat, Admin-Panel (Steuerzentrale) und API.

## Ohne API-Schlüssel (neu)

- **Internet:** Wikipedia, tagesschau, Wetter (Open-Meteo, CC BY 4.0), Wechselkurse (Frankfurter), DuckDuckGo-Kurzantworten und Links aus der Frage (`src/websuche.js`). Tavily bleibt freiwillig.
- **Bilder:** Pollinations (`src/bild.js`). Der Wunsch geht an deren Dienst. Die freie Nutzung ist dort nicht zugesichert und kann jederzeit wegfallen. Cloudflare bleibt freiwillig.
- **Selbstlernen:** stündlich aus Wikipedia, offene Fragen und Unterthemen (`src/dauer.js`).
- Open-Meteo und tagesschau sind nur für nicht-kommerzielle Nutzung frei.
- Alles lässt sich im Admin-Panel unter „Funktionen“ abschalten.
- Erste Einrichtung auf Vercel: `node scripts/vercel-einrichten.js`, dann `vercel deploy --prod`.

## Vorlesen mit ElevenLabs

Im Admin-Panel unter „Sprache“ den API-Schlüssel von elevenlabs.io eintragen (Rechte „Text to Speech“ und „Voices lesen“), dann Haupt- und Zweitstimme wählen. Unter jeder Antwort erscheint ein Knopf je Stimme. Die Tagesgrenze schützt das Guthaben. Der vorgelesene Text geht an ElevenLabs.

## So denkt Ayvo
1. **Eigenes Wissen:** Antworten, die du im KI-Labor trainiert hast, kommen immer zuerst.
2. **Rechner:** Mathe, Prozente, Einheiten und Datum werden ausgerechnet.
3. **Startwissen:** über 126.000 verschiedene Antworten. Ein selbst gebautes neuronales Netz (rund 1 Million Gewichte) erkennt, worum es geht, ein Suchindex findet die passende Antwort.
4. **Internet:** Weiß Ayvo etwas nicht, sucht er in Wikipedia. Im Chat stehen keine Quellen, bei Wikipedia-Texten liegt die Angabe hinter dem kleinen i, weil die Lizenz (CC BY-SA) sie verlangt. Über die API kommt sie im Text mit.
5. **Großes Modell (optional, aus):** für freie Texte, über jede Adresse mit `/chat/completions`, zum Beispiel Ollama auf dem eigenen Server.

Ayvo ist **kein** großes Sprachmodell wie ChatGPT. Er schreibt keine freien Texte, sondern gibt gelernte Antworten.

## Woher das Startwissen kommt
191 Antworten sind von Hand geschrieben (`wissen/kern.txt`), der Rest kommt aus offenen Daten: Wörterbücher (Wiktionary über Langle, CC BY-SA 4.0), Städte (GeoNames, CC BY 4.0), Länder (mledoze/countries, ODbL), CSS (MDN, CC0).

## Trainieren
Admin-Panel, KI-Labor, **Schnell trainieren**: Frage, Antwort und wenn du magst Stichwörter eintragen. Enter springt weiter, im letzten Feld speichert Enter. Der Eintrag ist sofort übernommen, gespeichert wird gebündelt nebenher.

- Ohne Antwort sucht Ayvo selbst in Wikipedia und übernimmt den Fund mit Quelle, ohne Rückfrage. Findet er nichts, steht die Frage unter „Dein Wissen“ ganz oben.
- „Viele auf einmal“: eine Zeile je Eintrag, `Frage ; Antwort # Stichwort, Stichwort`, drei Spalten aus einer Tabelle oder die JSON-Datei aus „Eigenes Wissen sichern“.
- Suchen und Lernen starten, sobald du ein paar Sekunden Pause machst. Dafür muss die Seite offen sein. Sonst geht es beim nächsten Öffnen weiter.
- Mit „Aus dem Internet lernen“ prüfst du jeden Fund selbst, bevor er übernommen wird. **Training starten** geht weiter auch von Hand.

## API
Schlüssel im Admin-Panel anlegen. Er gehört auf einen Server, nie in eine öffentliche Website.
```
curl https://DEINE-ADRESSE/api/v1/frage -H "Authorization: Bearer ayvo_sk_..." -H "Content-Type: application/json" -d '{"frage":"Was ist Ayvo?"}'
```
Jeder Schlüssel lässt sich im Admin-Panel wieder ansehen und nachträglich einstellen: Name, Anfragen pro Minute und am Tag, ob er das große Modell benutzen darf, ob er trotz Sperre geht, aktiv oder pausiert. Darunter steht die Verwendung. Gespeichert ist er zum Prüfen als Hash und zum Ansehen verschlüsselt (AES-256-GCM). Schlüssel von vor 1.8 gelten weiter, lassen sich aber nicht mehr anzeigen. Änderungen gelten nach höchstens zwei Minuten überall. Das Tageslimit kann etwas überschritten werden, weil jede Server-Instanz ihre Zahlen nur alle fünf Minuten speichert.

Dazu passend zu OpenAI-Programmen: Adresse `https://DEINE-ADRESSE/api/v1`, Modell `ayvo-1` (Mittel), `ayvo-schnell` oder `ayvo-nachdenken` (ohne Streaming). Bei `/api/v1/frage` geht zusätzlich `"modus": "schnell"`, `"mittel"` oder `"denken"`. Bilder gibt es über die API nicht.

## Auf dem eigenen Server
```
npm install --ignore-scripts && npm run build
node scripts/passwort.js "dein-passwort"     # Ausgabe als ADMIN_PASSWORD_HASH setzen
ADMIN_PASSWORD_HASH='scrypt$...' npm start   # http://localhost:3000
```
Hinter einem Proxy mit HTTPS zusätzlich `TRUST_PROXY=1`. Ordner `data/` sichern, darin liegen Wissen und Schlüssel (verschlüsselt). Umzug von Vercel: im KI-Labor „Eigenes Wissen sichern“ und auf dem Server unter „Viele auf einmal“ als Datei wählen.

| Variable | Zweck |
| --- | --- |
| `ADMIN_PASSWORD_HASH` | Hash des Admin-Passworts (Pflicht) |
| `APP_SECRET` | Schlüssel für Daten und Anmeldung, nie ändern (auf Vercel Pflicht) |
| `BLOB_READ_WRITE_TOKEN` | Speicher auf Vercel, setzt Vercel selbst |
| `AYVO_PANEL_KEY` | Öffentlicher Schlüssel vom Ayvo Panel (freiwillig, mehrere mit Komma, leer = aus) |

Neu in 1.9.1: Sperre und Ankündigung lassen sich auch über das zentrale Ayvo Panel (https://ayvo-panel.vercel.app) steuern. Was es darf, steht fest in `src/zentral.js`.

## Prüfen
`npm test` und `npm run check`. Die Trefferquote misst `test/wissen.test.js` mit 286 von Hand geschriebenen Fragen.

## Grenzen
Anfrage-Bremse und Zähler gelten je Server-Instanz und beginnen nach einem Neustart neu.

## Suche, Bilder und Anhänge (seit 2.0)

- **Ganzes Internet:** `src/websuche.js` sucht über Tavily (KI-Labor, eigener Schlüssel, 1.000 Suchen im Monat gratis). Los geht es bei aktuellen Themen, bei „Such im Internet nach …“ und wenn Wikipedia nichts hat. E-Mail-Adressen und Telefonnummern werden vorher aus der Suche entfernt. Ohne Schlüssel bleibt es bei Wikipedia. Quellen stehen nur hinter dem kleinen i.
- **Bilder ohne Modus:** „Mal mir einen Fuchs“ reicht.
- **Anhänge:** Der Browser liest die Datei selbst (`web/anhang.js`) und schickt nur kleine Bilder und Text. Fotos, Videos (zwölf Standbilder und die ersten vier Minuten Ton), Aufnahmen, PDF, Word, Excel, PowerPoint, OpenDocument, ZIP, Text und Code. Höchstens drei Bilder je Frage, ein Video zählt wie zwei. Lange Dateien gehen in Ausschnitten ans Modell.
- **Speicherung:** Der Server speichert Anhänge nicht. Bilder, Text und Ton gehen zum Ansehen an Groq in den USA.
- **PDF-Leser:** `scripts/pdf-holen.js` legt pdf.js beim Bauen nach `web/`. Lokal einmal `npm run build` ausführen.

## Dateien im Chat

„Erstelle eine Webseite für mein Café als ZIP“ reicht. Das große Modell schreibt den Inhalt, `web/dateien.js` macht im Browser daraus Karten zum Öffnen und Herunterladen. Ohne großes Modell gibt es keine Dateien.

- Geht: HTML, CSS, JS, JSON, SVG, Markdown, Text, CSV, XML, YAML, Python, TypeScript, SQL, Kalender (ICS), Word, Excel, PDF und ZIP. Geht nicht: PowerPoint, Fotos, Musik, Video, Programme (EXE).
- Word und PDF entstehen aus Markdown (Überschriften, Listen, Tabellen, fett), Excel aus CSV mit einem Blatt.
- Vorschau: `/vorschau` läuft in einem abgeschotteten Rahmen (CSP `sandbox`, ohne eigene Herkunft). Fremdes HTML kommt nicht an Anmeldung, Chats oder Schnittstellen und lädt nichts aus dem Internet.
- Dateien liegen nur im Browser, im jeweiligen Chat. Andere Endungen werden als `.txt` gespeichert.
- Länge: Bei Groq gratis passen Frage und Antwort zusammen in 8.000 Token je Minute. Ist eine Datei länger, kommt der Knopf „Weiterschreiben“, notfalls eine Minute warten.

## Großes Modell (35 Milliarden Parameter)

Tempo (seit 1.5): Die Antwort erscheint Wort für Wort. Auf Wikipedia wartet das Modell höchstens 0,7 Sekunden, bei Schreibaufträgen gar nicht. Gespeichert wird erst nach der Antwort. Bei OpenRouter kommen die schnellsten Anbieter zuerst dran. Im Vercel-Protokoll steht je Frage eine Zeile `[tempo]` in Millisekunden (vorher = eigene Arbeit, erstes = erstes Wort, fertig = ganze Antwort), ohne Inhalt der Frage.

Im KI-Labor unter „Großes Modell“ lässt sich ein Sprachmodell anschließen, zum Beispiel Qwen4-35B-A3B (35 Milliarden Parameter, davon rund 3 Milliarden je Wort aktiv, Lizenz Apache 2.0). Es bekommt bei jeder Frage bis zu sechs passende eigene Einträge und den Wikipedia-Fund mit. Eigene Antworten, Rechner und Regeln antworten weiter direkt. Fällt das Modell aus, antwortet Ayvo wie bisher.

- Kostenlos: Knopf „Qwen, 27 Milliarden, gratis“ oder „GPT-OSS, 120 Milliarden, gratis“. Schlüssel von console.groq.com eintragen, speichern, Verbindung testen, einschalten. Rund 100 Anfragen am Tag je Modell (Stand Dezember 2026). Laut Vertrag trainiert Groq nicht mit den Eingaben. Kontoinhaber müssen mindestens 18 sein, die Server stehen in den USA.
- Bezahlt: Knopf „Qwen, 35 Milliarden, bezahlt“ über OpenRouter.
- Eigener Server: Ollama installieren, `ollama pull qwen4:35b-a3b` (37 GB), dann Knopf „Qwen, 35 Milliarden, eigener Server“. Der Knopf erscheint nur außerhalb von Vercel.

**Schnell, Mittel, Nachdenken (seit 1.9):** Die Auswahl steht unter dem Eingabefeld und bleibt im Browser gemerkt. Bei Groq nimmt Schnell GPT-OSS 20B, Mittel das eingestellte Modell und Nachdenken GPT-OSS 120B mit langem Nachdenken (bis zu zweieinhalb Minuten). Jedes hat sein eigenes Limit. Bei anderen Anbietern denkt dasselbe Modell kürzer oder länger. Das Auto-Training benutzt keins davon, es hat eigene Modelle bei OpenRouter.

**Bilder (seit 1.9):** FLUX.2 klein über Cloudflare Workers AI, bei einem Fehler FLUX.1 schnell. Ein kostenloses Cloudflare-Konto reicht: Konto-ID und ein API-Token mit dem Recht „Workers AI“ im KI-Labor unter „Bilder“ eintragen, Testbild malen, einschalten. Gratis sind 10.000 Neuronen am Tag, ein Bild kostet rund 104, also etwa 96 Bilder. Neu gezählt wird um 0 Uhr UTC. Vorher macht das schnelle Modell aus dem Wunsch eine englische Beschreibung und lehnt Unpassendes ab, dazu prüft der Server eine Wortliste. Ganz dicht ist kein Filter. Besucher: 4 Bilder je Minute, 15 am Tag. Bilder liegen nur im Browser (IndexedDB, höchstens 80), nie auf dem Server.

**Ersatzmodell (seit 1.7):** Bei Groq gratis zählt das Limit je Modell. Ist das von Qwen leer, antwortet GPT-OSS mit demselben Schlüssel und umgekehrt, ohne dass man etwas merkt. Ein leeres Modell wird übersprungen, bis Groq es wieder freigibt. Sind beide leer, versucht Ayvo es mit Wikipedia und sagt sonst, wie lange es dauert. „Höchstens Anfragen am Tag“ gilt je Modell. Abschalten im KI-Labor.

**Mitlernen (seit 1.7):** Als Admin steht unter jeder passenden Antwort des großen Modells „Ins Wissen“. Ein Klick übernimmt Frage und Antwort, danach antwortet Ayvo darauf selbst. Besucher sehen den Knopf nicht, und der Server lehnt sie ab. Nicht angeboten wird er bei Dateien, abgeschnittenen Antworten, mehr als 4.000 Zeichen und bei Modellen von Anthropic, OpenAI, Google und xAI (GPT-OSS ist frei).

## Mit deinen Daten nachtrainieren

`training/ayvo-training.ipynb` bei Kaggle hochladen und der Anleitung im Notebook folgen. Es trainiert auf den Gratis-Grafikkarten mit deiner Datei `ayvo-wissen.json`. Zur Wahl stehen `klein` (Qwen3, 4 Milliarden, für PCs mit 16 GB), `gross_pc` und `gross_server` (Qwen4, 35 Milliarden).

## Lernen rund um die Uhr (seit 2.0)

Jede Stunde ruft Vercel die private Funktion `api/lernen.js` auf (Zeitplan in `vercel.json`, Vercel Schedules, Beta, im Gratis-Plan enthalten), auch wenn keine Seite offen ist. Sie hat keine Adresse, von außen kommt niemand dran.

1. Ein kleines Modell schreibt etwa 20 Fragen und Antworten zum nächsten Unterthema.
2. Ein größeres, anderes Modell prüft sie. Nur was besteht, kommt ins Wissen. Ist mehr als die Hälfte falsch, fliegt alles raus.
3. Eigene Einträge und Einträge über die API lernt Ayvo gleich, Auto-Einträge gesammelt höchstens alle sechs Stunden.

- Schlüssel: kostenlos auf openrouter.ai, Konto ab 18. Im KI-Labor unter „Lernen rund um die Uhr“ eintragen. Der Schlüssel der Chat-KI wird dafür nie benutzt.
- Kette: Nemotron 3.5 Lightning, Gemma 4 und Nemotron Super schreiben, Nemotron 3 Ultra, GLM 5.3 und INTELLECT-4 prüfen. Ist eins leer oder weg, kommt das nächste. Fallen alle weg, sucht Ayvo andere offene Gratis-Modelle. Jede Anfrage verlangt von OpenRouter Modelle, deren Anbieter das Training mit ihren Texten erlauben (`enforce_distillable_text`).
- Limit: Gratis sind 50 Anfragen am Tag, eingestellt sind 48. Wer einmal 10 Dollar Guthaben kauft, bekommt 1.000. Ab 96 macht Ayvo mehrere Durchgänge je Stunde, höchstens acht. Neu gezählt wird um 0 Uhr UTC.
- Verschickt werden nur Themen und Auto-Einträge, keine Fragen von Besuchern. Gratis-Modelle dürfen mitlesen und damit trainieren.
- Bei 10.000 Auto-Einträgen ist Schluss, dann alte löschen. Auch geprüfte Einträge können falsch sein.
- Auf einem eigenen Server ohne Vercel: stündlich `node -e "require('./src/dauer').lauf()"` per Cron.

## Lernen über die API (seit 2.0)

`POST /api/v1/lernen` mit `{"eintraege":[{"frage":"…","antwort":"…","stichworte":["…"]}]}`, statt `frage` geht auch `fragen` als Liste. Ohne Antwort sucht Ayvo selbst in Wikipedia. `GET /api/v1/lernen` zeigt, wie viele Einträge des Schlüssels schon gelernt sind.

- Der Schlüssel braucht das Recht „Darf Ayvo Neues beibringen“. Es ist überall aus, auch bei allen bestehenden Schlüsseln.
- Höchstens 500 Einträge und 1 MB je Aufruf, 10 Aufrufe in der Minute, 40 am Tag.
- Ein Programm ändert nur, was es selbst eingetragen hat (oder Auto-Einträge). Deine eigenen Antworten bleiben unangetastet.

## Auto-Training

Im KI-Labor schreibt ein starkes Modell Fragen und Antworten zu deinen Themen, solange die Seite offen ist. Danach lernt Ayvo sie von selbst.

- Gratis: offene Modelle über OpenRouter, dieselbe Kette und derselbe Schlüssel wie beim Lernen rund um die Uhr (siehe oben). Das Limit der Chat-KI bleibt unberührt. Gratis sind 50 Anfragen am Tag, beide teilen sie sich.
- Volle Kraft: Qwen 35B über OpenRouter, mit Kostengrenze. Setz zusätzlich beim Schlüssel auf openrouter.ai ein Limit und lösch ihn danach dort.
- Der eingetippte Schlüssel wird nicht gespeichert und nicht protokolliert.
- Einträge tragen die Marke „Auto“, überschreiben nie eigene Antworten und lassen sich unter „Dein Wissen“ zusammen löschen. Höchstens 10.000.
- Aussortiert wird, was Ayvo erwähnt, Links enthält, ein Schaltbefehl ist oder schon beantwortet werden kann. Inhaltlich kann sich das Modell trotzdem irren.
- Claude, GPT und Gemini sind absichtlich nicht dabei. Anthropic erlaubt zum Beispiel nicht, mit Claude-Texten eine andere Chat-KI zu trainieren: https://support.claude.com/en/articles/12326764-can-i-use-my-outputs-to-train-an-ai-model
