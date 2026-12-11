# social sim – Architektur

Dieses Dokument beschreibt die Architekturentscheidungen. Es wird mit jeder Etappe ergänzt. **Vor jeder Änderung lesen.**

## 1. Stack

| Bereich | Wahl | Grund |
|---|---|---|
| Sprache | TypeScript (strict) | Typsicherheit über Kern und UI |
| UI | Preact 10 (+ Hooks) | sehr klein (~4 kB), schneller Start, React-ähnlich |
| Build | Vite 6 | schnell, einfach |
| Tests | Vitest 3 | gleiche Toolchain wie Vite |
| Android-Hülle | Capacitor 7 (`de.taschenwelt.socialsim`) | Web-App als echte APK, ohne Server |
| Plugins | `@capacitor/app` (Zurück-Taste, Pause/Resume), `@capacitor/haptics`, `@capacitor/filesystem` + `@capacitor/share` (Export) | nur lokal, keine Netzwerkfunktionen |
| Speicher | IndexedDB (über eigenen KV-Adapter) | in der Android-WebView dauerhaft, transaktional |

Hochformat und Vollbild (immersiv) werden nativ in `android/app/src/main/AndroidManifest.xml` und `MainActivity.java` gesetzt.

## 2. Ordnerstruktur

```
src/
  config/        Alle Spielwerte (Zeit, Wirtschaft, Welt, Einstellungen, Apps, Avatar-Katalog)
  content/de/    Texte: Namenslisten, Grammatiken für Mails und Weltereignisse
  core/          Simulationskern – reines TypeScript, KEINE Imports aus ui/ oder DOM
    sim.ts         Simulation, Ctx, Registry (Tick, Befehle, Ereignisbus)
    module.ts      Schnittstelle CoreModule (Modulsystem, Kernseite)
    ledger.ts      Geld-Ledger
    subscriptions.ts  Abo-System
    clock.ts       Echtzeit → Ticks, Offline-Nachholen
    time.ts        Kalender/Formatierung der Spielzeit
    rng.ts         Seed-Zufall
    newGame.ts     Neues Spiel anlegen
    format.ts      Geldformatierung
    persistence/   KV-Schnittstelle, SaveManager (Doppel-Slot), Migrationen
    content/       Text-Generator, Bild-Manifest/Platzhalter
    world/         Weltgenerator, Bot-Verhalten, Modul „welt“ (Weltereignisse)
    avatar/        Avatar-Renderer (SVG-Text)
  apps/          Eine Mappe pro App: core.ts (Kernmodul) + ui.tsx (Screens)
    registry.ts    Liste der Kernmodule (hier neue Apps anhängen)
  ui/            Darstellung (Preact): Shell (Homescreen, Navigation, Benachrichtigungen), Bausteine, Plattform
public/assets/images/  Bild-Manifest und (später) echte Bilddateien
tests/           Vitest-Tests
docs/            Vision, Roadmap, Architektur
```

## 3. Simulationskern

- **Zustand**: ein einziges JSON-Objekt `GameState` (`core/types.ts`). Alles ist serialisierbar.
- **Zeit**: `state.now` = ganze Spielminuten seit `GAME.startDateUtc` (1. März 2027, 07:30). Ein Tick = `GAME.tickMinutes` (1 Minute). Kalender über UTC, unabhängig von der Gerätezeitzone.
- **Tick-Reihenfolge** (`Simulation.tick`): Zeit +1 → fällige Jobs → Abos → Tageswechsel (`onDay`) und Archivierung (`archive`) → `onTick` der Module → Bots → Ereignisbus leeren.
- **Determinismus**: Jeder Zufall kommt aus `ctx.rng(strom)`, abgeleitet aus *(Welt-Seed, Strom-Name, Spielzeit, Kontext-Salz, Aufrufzähler)*. Module beeinflussen sich so nicht gegenseitig; gleiche Eingaben ⇒ gleiches Ergebnis. Kein `Math.random()` und kein `Date.now()` im Kern (Ausnahme: `newGame` bekommt die Echtzeit als Parameter).
- **Framerate-Unabhängigkeit**: `TimeDriver` rechnet echte Zeit in ganzzahligen Einheiten in Ticks um. Die Simulation hängt nur von der Zahl der Ticks ab, nicht von deren Aufteilung auf Frames.
- **Befehle**: Die UI verändert den Zustand nur über `sim.exec(modulId, befehl, daten)` (oder `sim.mutate` für Einstellungen). Danach werden Ereignisse verteilt und die UI benachrichtigt.
- **Ereignisbus**: `ctx.emit(typ, daten)` reiht Ereignisse ein; nach jedem Tick/Befehl werden sie in fester Reihenfolge an `CoreModule.on[typ]` aller Module und an UI-Abonnenten (`sim.on`) verteilt. Wichtige Typen: `ledger.buchung`, `welt.ereignis`, `benachrichtigung`, `mail.empfangen`, `mail.gesendet`, `aktion.ausgefuehrt`, `rechnung.erstellt|erinnerung|bezahlt`, `abo.erstellt|abgebucht|fehlgeschlagen|pausiert|gekuendigt`, `bot.aktion`, `kronbank.ueberweisungGesendet`.
- **Weltereignisse**: `ctx.worldEvent({type, tags, actors, text})` – persistiertes Log (`state.events`, begrenzt) mit Zeitpunkt, Tags und Beteiligten. Grundlage für Feed (Etappe 2) und Erwähnungen in Mails/Chats.
- **Jobs**: `ctx.schedule(zeit, typ, daten)` – zeitgesteuerte Aufgaben (z. B. Bot-Antwort in 2 Stunden), persistiert in `state.jobs`, Handler in `CoreModule.jobs`.
- **Benachrichtigungen**: `ctx.notify({app, title, body, link})`. `link` ist ein Deep-Link `{app, route, params}`. Pro App abschaltbar. Beim Nachholen entstehen sie „still“ (kein Banner).

## 4. Modulsystem

Jede App = **Kernmodul** (`apps/<id>/core.ts`, `CoreModule`) + **UI-Modul** (`apps/<id>/ui.tsx`, `AppUi`) + **Metadaten** (`config/apps.ts`: ID, Name, Icon, Farben, Etappe, Platz). Das UI-Modul kennt den Kern, der Kern nie die UI.

`CoreModule` (siehe `core/module.ts`):

| Feld | Zweck |
|---|---|
| `id`, `schemaVersion` | Speicherschema der Moduldaten in `state.modules[id] = {v, data}` |
| `init(ctx)` | Startdaten (neues Spiel ODER Modul kommt zu altem Spielstand dazu) |
| `migrations` | `{alteVersion: (data) => neueDaten}` |
| `onNewGame` | Start-Inhalte (z. B. Willkommensmail) |
| `on` | Ereignis-Handler |
| `onTick`, `onDay`, `archive` | Zeitgesteuerte Logik, Archivierung |
| `commands` | Befehle für die UI |
| `jobs` | Handler für geplante Jobs |
| `effects` | Effekte für Aktionsmails/Buttons (`rechnung.bezahlen`, `geschenk.annehmen` …) |
| `botActions` | zusätzliche Bot-Aktionen |
| `grammar` | Textvorlagen |
| `badge(state)` | Zahl am App-Icon |

**Neue App in späterer Etappe:** `apps/<id>/core.ts` + `apps/<id>/ui.tsx` anlegen, Kernmodul in `apps/registry.ts` anhängen, UI in `ui/appRegistry.ts` eintragen. Der Platzhalter verschwindet automatisch, sobald ein UI-Modul existiert. Kein Kernumbau nötig.

## 5. Speichern

- `SaveManager` (`core/persistence/saveManager.ts`) über eine `KV`-Schnittstelle (App: IndexedDB, Tests: Arbeitsspeicher).
- **Doppel-Slot**: Speichern schreibt immer in den Slot, der nicht den letzten gültigen Stand enthält. Kopfzeile `SSIM|format|folgenummer|länge|prüfsumme`. Laden nimmt den gültigen Slot mit der höchsten Folgenummer ⇒ ein abgebrochener Schreibvorgang verliert höchstens den letzten Autosave. IndexedDB schreibt Slot und Zeiger zusätzlich in einer Transaktion.
- **Versionen**: `GAME.saveVersion` (global) + `schemaVersion` je Modul. Migrationen laufen schrittweise. Vor jeder Migration wird eine Sicherung `save:backup:v<x>-<seq>` abgelegt. Unbekannte Felder/Module bleiben erhalten; fehlende Felder werden mit Standardwerten ergänzt (`normalizeState`). Spielstände aus neueren Versionen werden abgelehnt, nicht überschrieben.
- **Autosave**: alle `GAME.autosaveIntervalMs` bei Änderungen, sofort bei App-Pause/Verlassen und nach wichtigen Aktionen.
- **Export/Import**: dieselbe Kopfzeilen-Datei (`.ssim`). Import prüft Prüfsumme und migriert.

## 6. Geld

- Alle Beträge sind **ganze Cent**. Einziger Weg, Kontostände zu ändern: `ctx.transfer` (→ `ledger.transfer`).
- Buchung: ID, Zeit, Von, Nach, Betrag, Zweck, Kategorie, Quelle `{kind, ref, app}` (führt zum Ursprung, z. B. Mail-ID) und Kontostände danach.
- Systemkonto `sys:welt` darf negativ sein und bringt Geld in die Welt ⇒ **Summe aller Konten ist immer 0** (`verifyLedger`).
- Keine Überziehung (Standard, `ECONOMY.allowOverdraft`).
- Archivierung: alte Buchungen werden zu Monatssummen je Konto (`ledger.archive`), Kontostände bleiben erklärbar.
- Abos/Daueraufträge (`core/subscriptions.ts`): Preis, Intervall (Tag/Woche/Monat/Jahr, Ankertag), nächste Abbuchung, Fehlversuche (→ Wiederholung, nach 3 Pause), Kündigung.
- Konten des Spielers: `p:giro` (Girokonto), `p:bar` (Bargeld), `p:sparN` (Sparfächer); Geschäftskonten folgen in Etappe 7 (`player.accounts.business`, Befehl `kronbank.geschaeftEinzahlen` ist vorbereitet).

## 7. Welt und Bots

- `generateWorld(seed)`: Bots `b001…` und Firmen `f001…` (Firma `f001` = Mobilfunkanbieter des Spielers). Eindeutige Namen, Nummern (`+99 7…`, fiktive Ländervorwahl), Mailadressen (`.sim`). Bekanntheit `100·u^4` (wenige Berühmtheiten). Beziehungen: Familie (gleicher Nachname), Kollegen (gleiche Firma), Freunde (bevorzugt gemeinsame Interessen).
- Bot-Gedächtnis: Beziehung zum Spieler (−100…100), kennt Spieler, letzter Kontakt/Geldfluss, zuletzt Erlebtes.
- Bot-Verhalten (`core/world/bots.ts`): Poisson-verteilte Aktivierungen pro Tick (Tageskurve), Budget `BOTS.maxActionsPerTick`, Bot-Auswahl nach Aktivität (Kontakte bevorzugt), Wachzeiten. Der Bot wählt gewichtet aus allen `botActions` oder „nichts tun“. Gewichte hängen von Persönlichkeit und Reglern ab.
- Aktionen Etappe 1: `weltereignis` (welt), `kontaktMail` und `geschenkMail` (postfach), `ueberweisung` (kronbank).
- Funkel (Etappe 2) bringt einen eigenen Bot-Takt im `onTick` des Moduls mit (eigenes Budget `FUNKEL.bots.maxActionsPerTick`), damit das Verhalten aus Etappe 1 unverändert bleibt.

## 8. Inhalte

- Text-Generator (`core/content/textgen.ts`): `[symbol]` und `{variable}`, Varianten mit `tags`/`not`/`w`, Wiederholungsschutz über `state.textMemory`, unbefüllte Variablen werfen einen Fehler.
- Bild-Manifest: `public/assets/images/manifest.json` + Ordner je Kategorie. Fehlt eine Datei, erzeugt `core/content/images.ts` einen Platzhalter (Verlauf + Symbol) aus der Bild-ID. Bot-Bilder für Funkel: Kategorie `beitrag`, IDs `beitrag/<motiv>-<n>` mit Tags (Anleitung in `docs/BILDER.md`).
- Eigene Bilder des Spielers liegen nicht im Spielstand, sondern im Bildspeicher (`core/persistence/imageStore.ts`, Schlüssel `save:bild:<id>`); im Spielstand stehen nur Maße und ein kleines Vorschaubild. Der Export hängt die Bilder hinter `#SSIM-BILDER#` an die `.ssim`-Datei an.

## 9. Einstellungen

`state.settings` (Teil des Spielstands). Faktoren werden in jedem Tick über `effectiveFactors()` neu gelesen ⇒ jeder Regler wirkt sofort und unabhängig. Presets setzen nur Geld und Bot-Verhalten.

## 10. Darstellung (UI-Schicht)

- `ui/host.ts` (`GameHost`): lädt/legt das Spiel an, treibt die Schleife (`TimeDriver`, höchstens `GAME.maxTicksPerFrame` Ticks je Frame), Autosave, Nachholen in Blöcken (`CATCH_UP_CHUNK_TICKS`, mit Fortschrittsanzeige und Zusammenfassung), Export/Import, Zurücksetzen.
- `ui/hooks.ts`: `useGame()` liefert Zustand + Simulation. Änderungen werden höchstens einmal pro Frame gemeldet; Apps im Hintergrund zeichnen nicht neu (`ActiveContext`).
- `ui/components/MeasuredList.tsx`: virtualisierte Liste mit unterschiedlich hohen, gemessenen Zeilen (Funkel-Feed).
- `ui/nav.ts`: Navigation als kleiner Store. Jede geöffnete App behält ihren Screen-Stapel (App-Wechsler, Zurück, Home). Deep-Links `{app, route, params}` öffnen einen Screen direkt (Benachrichtigungen, Buchung → Mail).
- Shell (`ui/shell/`): Statusleiste, Homescreen (Seiten, Dock, Widgets, Badges), Banner und Benachrichtigungszentrum, App-Fenster mit Animation, Wechsler, Navigationsleiste mit Wischgeste.
- Bausteine (`ui/components/`): Header, Zeilen, Regler, Sheet, Dialog, Textfeld, `VirtualList` (zeichnet nur sichtbare Zeilen; Umsätze und Mails).
- Farbwelt: jede App setzt `--app`/`--app2` aus `config/apps.ts`; Hell/Dunkel über `data-theme`.
- Startablauf (`ui/onboarding/`): erzeugt die Welt zum gewählten Seed vorab, damit die Mailadresse gegen alle Bots und Firmen geprüft werden kann (`core/mailAddress.ts`), und legt dann mit demselben Seed das Spiel an.

## 11. Bank und Postfach (Etappe 1)

- **Kronbank**: Übersicht, Umsätze (Suche, Filter nach Zeitraum, Richtung, Kategorie, Betrag; nach Tagen gruppiert), Detail mit Quelle, Überweisung an Kontakte (mit Prüfschritt, optional als Dauerauftrag), Sparfächer, Bargeld, Abos/Daueraufträge. Der Bankname ist eine Einstellung (`settings.bankName`).
- **Postfach**: Ordner Eingang/Gesendet/Papierkorb (nach `LIMITS.mailTrashDays` endgültig gelöscht), Antworten (Vorschläge passend zum Ton der Mail oder frei), Aktionsmails. Aktionen laufen über `ctx.runEffect` und wirken genau einmal (`actionDone`); doppelte Gutschriften verhindert zusätzlich die Ledger-Quelle.

## 12. Funkel (Etappe 2)

Modul `apps/funkel/` – Kern in mehreren Dateien, UI in `apps/funkel/ui/`, alle Werte in `config/funkel.ts`, Texte in `content/de/funkel*.ts`.

| Datei | Inhalt |
|---|---|
| `types.ts` | Datenmodell (`state.modules.funkel`): Konten, Folge-Graph, Anfragen, Blockieren/Stumm, Beiträge, Kommentare (Baum mit Tiefenlimit), Aktivitäten, Trends, Anzeigen, Spendenaufrufe, eigene Bilder, Archiv, Meilensteine, Pro-Abo |
| `accounts.ts` | Konten, Handles (eindeutig gegen Bots/Firmen), Folgen, Sichtbarkeit (privat, blockiert, stumm), Indizes |
| `posts.ts` | Beiträge, Kommentare, Likes, Bearbeiten/Löschen, Hashtags/Erwähnungen, Handynummer-Erkennung (Weltereignis „Nummer öffentlich“ genau einmal) |
| `feed.ts` | „Für dich“ (Interesse, Beziehung, Aktualität, Bekanntheit, Trends, Anzeigen), „Folge ich“, Suche, Hashtags |
| `bots.ts` | Bot-Beiträge, Reaktionsarten (Fan, Kritiker, still, neugierig), Antworten unter Bots, Reaktionen auf Spielerbeiträge, Wiederholungsschutz, Budget je Tick |
| `trends.ts` | Trends aus Weltereignissen, Archivierung alter Beiträge (Monatssummen) und Kürzung alter Kommentare |
| `fame.ts` | Reichweite (`reach` im Modul → Reichweiten-Dienst), Wachstum/Abbau der Bekanntheit, Meilensteine (Mail + Weltereignis + Glückwünsche, je einmal) |
| `money.ts` | Anzeigen (`createAd`, allgemeines Format für Etappe 7), Funkel Pro (Abo-System, Betreiberkonto `x:funkel`), Spendenaufrufe (jede Spende ist eine Ledger-Buchung mit Quelle `spende`) |
| `activity.ts` | Aktivitäten der Spielerkonten → Benachrichtigungen (gruppiert über `group`, Art über `kind`, abschaltbar als `funkel:<art>`), Zusammenfassung seit dem letzten Besuch |
| `motifs.ts` | `MotifProvider`: Motiv-Stichwörter heute manuell, ab Etappe 9 Bilderkennung über dieselbe Schnittstelle |

- **Embeds**: `{app, type, id}`; jede App kann über `AppUi.embed` eine Vorschaukarte liefern (z. B. in Mails).
- **Benachrichtigungen**: `ctx.notify` kennt `kind` (Art) und `group` (Gruppierung, Zähler `count`). Gruppen-Updates melden `update: true` und lösen keinen zweiten Ton/Banner aus.
- **Leistung**: Feed-Listen sind virtualisiert (`ui/components/MeasuredList.tsx`, misst echte Höhen), höchstens `FUNKEL.maxPosts` aktive Beiträge, ältere werden archiviert; Bildgrößen und Gesamtspeicher eigener Bilder sind begrenzt.

## 13. Leistung

Gemessen mit `npm run perf` (Node, Entwicklungsrechner, mit Funkel): neues Spiel ≈ 60 ms, 2 Tage nachholen ≈ 50 ms, ein Spieljahr ≈ 6 s, Spielstand nach einem Jahr ≈ 3,5 MB (Beiträge, Kommentare, Weltereignisse und Mails sind begrenzt, Buchungen werden archiviert). Feed, Profil und Suche mit 5.000 Beiträgen brauchen jeweils deutlich unter 250 ms (`tests/funkel-notify.test.ts`). Das JS-Paket ist ≈ 360 kB (≈ 123 kB gzip).

## 14. Build und Verteilung

- `npm run build` (Typprüfung + Vite) → `dist/`; `npx cap sync android` kopiert es in das Android-Projekt.
- GitHub Actions (`.github/workflows/android.yml`): bei jedem Push Tests, Build und `assembleDebug`. Die APK ist mit dem eingecheckten Debug-Schlüssel (`android/app/debug.keystore`) signiert, damit Updates sich über ältere Versionen installieren lassen. Sie liegt als Artefakt am Lauf und für `main` zusätzlich im Release „neueste-apk“.
- App-Icons und Startbild erzeugt `scripts/generate-icons.mjs` (eigene Vektorgrafik).
