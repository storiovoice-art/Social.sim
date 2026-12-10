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
  apps/          Eine Mappe pro App: core.ts (Kernmodul) + ui/ (Screens)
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

Jede App = **Kernmodul** (`apps/<id>/core.ts`, `CoreModule`) + **UI-Modul** (`apps/<id>/ui`, `AppUi`) + **Metadaten** (`config/apps.ts`: ID, Name, Icon, Farben, Etappe, Platz). Das UI-Modul kennt den Kern, der Kern nie die UI.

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

**Neue App in späterer Etappe:** `apps/<id>/core.ts` + `apps/<id>/ui/` anlegen, Kernmodul in `apps/registry.ts` anhängen, UI in `ui/appRegistry.ts` eintragen. Der Platzhalter verschwindet automatisch, sobald ein UI-Modul existiert. Kein Kernumbau nötig.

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

## 8. Inhalte

- Text-Generator (`core/content/textgen.ts`): `[symbol]` und `{variable}`, Varianten mit `tags`/`not`/`w`, Wiederholungsschutz über `state.textMemory`, unbefüllte Variablen werfen einen Fehler.
- Bild-Manifest: `public/assets/images/manifest.json` + Ordner je Kategorie. Fehlt eine Datei, erzeugt `core/content/images.ts` einen Platzhalter (Verlauf + Symbol) aus der Bild-ID.

## 9. Einstellungen

`state.settings` (Teil des Spielstands). Faktoren werden in jedem Tick über `effectiveFactors()` neu gelesen ⇒ jeder Regler wirkt sofort und unabhängig. Presets setzen nur Geld und Bot-Verhalten.
