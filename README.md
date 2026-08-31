# Sitesmith

Ein Agent, der aus einem Briefing fertige Kundenwebsites baut – mit Dashboard zum
Verwalten, Ansehen, Versionieren und Exportieren.

Das Ergebnis jedes Laufs ist ein Ordner mit reinem HTML, CSS und JavaScript:
keine Datenbank, kein Framework, keine externen Requests zur Laufzeit. Diesen
Ordner kann man unverändert auf jeden Webspace legen.

## Schnellstart

```bash
npm install
npx tsx src/index.ts seed     # zwei Beispielkunden anlegen
npm start                     # Dashboard auf http://127.0.0.1:4000
```

Im Dashboard: **Projekte → Öffnen → Website generieren**. Der Lauf ist nach
wenigen Sekunden fertig, danach stehen Vorschau, Qualitätsbericht, Versionen und
ZIP-Export bereit.

### Mit oder ohne Claude

Ohne `ANTHROPIC_API_KEY` läuft alles – die Texte entstehen dann aus
deterministischen Bausteinen, die sich eng an das Briefing halten. Mit Key
schreibt Claude die Texte:

```bash
cp .env.example .env
# ANTHROPIC_API_KEY=sk-ant-… eintragen
```

Welche Quelle verwendet wurde, steht am Build (`Texte: Claude` bzw. `Bausteine`)
und links unten im Dashboard. Fällt der Modellaufruf aus – kein Key, Zeitüber­
schreitung, Rate-Limit, Ablehnung –, wechselt der Agent still auf die Bausteine
und vermerkt das im Lauf-Protokoll. Ein Lauf schlägt deswegen nie fehl.

## Was der Agent tut

Ein Lauf besteht aus acht protokollierten Schritten (im Dashboard live mitlesbar,
Reiter **Agent-Lauf**):

| Schritt | Modul | Aufgabe |
|---|---|---|
| Briefing | `src/agent/brief.ts` | prüfen, Listen aus Zeilen lesen, Vorgaben ergänzen |
| Planung | `src/agent/planner.ts` | Sektionsfolge und Navigation festlegen |
| Design | `src/agent/themes.ts` | Theme zur Branche wählen, Kundenfarbe lesbar machen |
| Texte | `src/agent/copywriter.ts` | Claude fragen, sonst Bausteine (`offline.ts`) |
| SEO | `src/agent/seo.ts` | Titel und Beschreibung auf brauchbare Längen bringen |
| Rechtstexte | `src/render/legal.ts` | Impressum und Datenschutz aus den Stammdaten |
| Rendern | `src/render/` | HTML, CSS, JS, Favicon, robots.txt, sitemap.xml |
| Prüfung | `src/agent/quality.ts` | Befunde und Bewertung von 0 bis 100 |

Zwei Entscheidungen, die bewusst so getroffen sind:

* **Keine erfundenen Fakten.** Weder Modell noch Bausteine erfinden Jahreszahlen,
  Zertifikate oder Referenzkunden. Kundenstimmen werden als sichtbare Platzhalter
  angelegt, fehlende Pflichtangaben im Impressum als `Bitte ergänzen: …` markiert
  statt weggelassen.
* **Kontrast vor Wunschfarbe.** Eine zu helle Markenfarbe wird so weit abgedunkelt,
  bis sie auf Weiß 4,5:1 erreicht. Das Briefing gibt den Farbton vor, die Lesbarkeit
  hat Vorrang.

## Was erzeugt wird

```
sites/<slug>/v<n>/
├── index.html          Startseite mit den gewählten Sektionen
├── impressum.html
├── datenschutz.html
├── assets/style.css    ein Stylesheet aus den Theme-Token, hell und dunkel
├── assets/main.js      mobiles Menü und Formularprüfung, sonst nichts
├── favicon.svg
├── robots.txt
└── sitemap.xml
```

Die Startseite besteht aus bis zu elf Sektionen, im Briefing auswählbar:
Startbereich, Vertrauensleiste, Leistungen, Über uns, Ablauf, Galerie,
Kundenstimmen, Preise, Häufige Fragen, Handlungsaufruf, Kontakt.

Das Kontaktformular kommt ohne Server aus: es prüft die Eingaben und öffnet dann
das E-Mail-Programm mit einer vorbereiteten Nachricht. Deshalb kann die
Datenschutzerklärung wahrheitsgemäß sagen, dass keine Daten an Dritte gehen.

> Die erzeugten Rechtstexte sind eine Vorlage, keine Rechtsberatung. Vor der
> Veröffentlichung gehören sie geprüft; der Hinweis steht auch auf den Seiten selbst.

## Dashboard

* **Übersicht** – Kennzahlen und die letzten Läufe
* **Kunden** – anlegen, bearbeiten, löschen (mitsamt ihren Projekten)
* **Projekt → Briefing** – das vollständige Formular, jederzeit änderbar
* **Projekt → Agent-Lauf** – Protokoll aller Schritte, während des Laufs live
* **Projekt → Vorschau** – eingebettete Seite, umschaltbar Desktop/Tablet/Mobil,
  darunter der Qualitätsbericht mit allen Befunden
* **Projekt → Versionen** – jede Generierung ist eine eigene Version; ansehen,
  aktivieren (Rollback) oder als ZIP herunterladen

Veröffentlichte Projekte liefert der Server unter `/s/<slug>/` aus, jede
einzelne Version unter `/preview/<buildId>/`.

## Kommandozeile

```bash
npx tsx src/index.ts serve                  # wie npm start
npx tsx src/index.ts seed                   # Beispieldaten
npx tsx src/index.ts list                   # Kunden und Projekte
npx tsx src/index.ts generate <id|slug>     # Website erzeugen
```

`generate` schreibt dieselben Daten wie der Server. Beide sollten nicht
gleichzeitig laufen – der Server hält seinen Stand im Speicher und würde die
Änderungen der Kommandozeile beim nächsten Speichern überschreiben.

## REST-Schnittstelle

| Methode | Pfad | Zweck |
|---|---|---|
| `GET` | `/api/meta` | Sektionen, Tonalitäten, Themes, LLM-Status |
| `GET` | `/api/stats` | Kennzahlen für die Übersicht |
| `GET/POST` | `/api/customers` | Kunden lesen und anlegen |
| `PATCH/DELETE` | `/api/customers/:id` | ändern, löschen |
| `GET/POST` | `/api/projects` | Projekte lesen und anlegen |
| `GET` | `/api/projects/:id` | Projekt samt aktivem Build und Versionen |
| `PATCH/DELETE` | `/api/projects/:id` | Briefing ändern, Projekt löschen |
| `POST` | `/api/projects/:id/generate` | Lauf starten, liefert `runId` |
| `GET` | `/api/runs/:id` | Status und Protokoll eines Laufs |
| `GET` | `/api/projects/:id/builds` | alle Versionen |
| `POST` | `/api/projects/:id/rollback/:buildId` | Version aktivieren |
| `POST` | `/api/projects/:id/publish` | veröffentlichen oder zurückziehen |
| `GET` | `/api/projects/:id/download` | ZIP der aktiven Version (`?buildId=` für eine andere) |

Fehler kommen einheitlich als `{ "fehler": "…", "details": … }`.

## Konfiguration

Alles über Umgebungsvariablen oder `.env` (siehe `.env.example`):

| Variable | Vorgabe | Bedeutung |
|---|---|---|
| `ANTHROPIC_API_KEY` | – | ohne Key: Offline-Modus |
| `SITESMITH_MODEL` | `claude-opus-5` | Modell für die Texte |
| `PORT` / `HOST` | `4000` / `127.0.0.1` | Server |
| `SITESMITH_DATA_DIR` | `data` | Ablage von `db.json` |
| `SITESMITH_SITES_DIR` | `sites` | Ablage der erzeugten Websites |

## Aufbau

```
src/
├── index.ts            Kommandozeile
├── server.ts           Express: Dashboard, API, Vorschau, Auslieferung
├── config.ts           Umgebung und .env
├── types.ts            Domänenmodell
├── agent/              Briefing, Planung, Themes, Texte, SEO, Prüfung, Pipeline
├── render/             HTML-Blöcke, Seitenrahmen, CSS, JS, Rechtstexte
├── api/routes.ts       REST-Schnittstelle
├── store/db.ts         JSON-Ablage mit atomarem Schreiben
├── util/               Ids, Farben, HTML-Escaping, ZIP-Writer
└── public/             Dashboard (ES-Module, kein Build-Schritt)
```

Die Daten liegen in `data/db.json` – lesbar, sicherbar, jederzeit inspizierbar.
Der ZIP-Export ist selbst geschrieben (`src/util/zip.ts`), damit für den Export
keine weitere Abhängigkeit nötig ist.

## Tests

```bash
npm test         # node:test
npm run typecheck
```

Abgedeckt sind unter anderem: Slug-Vergabe mit Umlauten, die Kontrastkorrektur,
das ZIP-Format (gegen die Python-`zipfile`-Bibliothek geprüft), die Sektionsfolge
des Planers, die Determiniertheit der Offline-Texte, das Escaping von
Briefing-Eingaben im erzeugten HTML sowie ein vollständiger Durchlauf über die
API: anlegen → generieren → Vorschau → veröffentlichen → zweite Version →
Rollback → ZIP, inklusive Abwehr von Pfad-Ausbrüchen bei der Auslieferung.
