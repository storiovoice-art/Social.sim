# social sim – Vision

## 1. Kernidee

Beim Öffnen landet man direkt auf dem **Homescreen eines simulierten Handys** mit Apps, Widgets und Benachrichtigungen.

- Alle Apps gehören zu **einer gemeinsamen Spielwelt**. Beispiel: Man schaut einen Stream, bekommt eine E-Mail, wechselt in die Bank-App und geht zurück in den Stream – und alles bleibt, wie es war.
- **Dieselben Bots** tauchen in allen Apps wieder auf (gleicher Name, gleicher Avatar, gleiche Persönlichkeit, gleiches Gedächtnis).
- Der Spieler bestimmt sein Leben selbst: **Streamer, Unternehmer, Politiker, Privatperson** oder eine Mischung.
- **Alles baut aufeinander auf**: Bekanntheit aus Social Media führt zu Sponsoring-Mails, Geld landet auf dem Konto, Geld fließt in Firmen, Investments oder Politik.

## 2. Technik-Grundsätze

| Grundsatz | Bedeutung |
|---|---|
| Komplett offline und lokal | Keine Server, keine Netzwerkfunktionen, keine KI-API, keine laufenden Kosten. |
| Bots handeln auch im Flugmodus | Die gesamte Simulation läuft auf dem Gerät. |
| Spielstand lokal | Gleiche Accounts, Kontakte, Firmen und Kontostände beim nächsten Start. |
| Texte aus Vorlagen | Texte entstehen aus Vorlagen und Grammatiken mit Tags (kein Sprachmodell). |
| Bilder aus Dateien | Bilder kommen aus vorab erstellten Dateien, beschrieben in einem Manifest. Fehlt eine Datei, wird ein Platzhalter erzeugt. |
| Sprache | Alle Texte auf Deutsch. |
| Eigene Erfindungen | Alle Namen, Logos, Texte und Grafiken sind erfunden. Keine echten Marken, Logos, Designs oder nachgebildeten Farbschemata. |
| Zentrale Konfiguration | Alle Spielwerte stehen in Konfigurationsdateien (`src/config/`). |
| Keine Käufe, keine Werbung | Kein Echtgeld, keine echte Werbung. Im Spiel gibt es nur Spielgeld. |

## 3. Einstellungen (getrennt regelbar)

Jeder Bereich hat eigene Regler, die unabhängig voneinander wirken:

- **Spielzeit-Tempo** (inklusive Pause)
- **Schwierigkeit beim Geldverdienen** (Einkommen, Preise, Startkapital)
- **Aktivität der Welt** (Menge an Feed-Inhalten und Chatnachrichten)
- **Bot-Verhalten** (Freundlichkeit, Kritik, Aufdringlichkeit)
- **Offline-Nachholen** (Aus, Begrenzt, Voll)

Beispiel: sehr aktiver Feed, aber schwere Sponsorensuche.

## 4. Apps (Zielbild)

### 4.1 Social Media – „Funkel“ (Mischung aus Kurznachrichten- und Bilder-Netzwerk)
- Bot-Profile mit Namen, Avataren, Interessen.
- Bilder, kurze und lange Beiträge; Folgen, Liken, Kommentieren, Antworten der Bots untereinander, Teilen, per DM weiterleiten.
- Eigene Bilder aus der Galerie posten und bearbeiten; Bilderkennung auf dem Gerät.
- Bot-Typen: Fans, Kritiker, stille Follower.
- Gekennzeichnete Werbung, darunter eigene Kampagnen.
- Mehrere Accounts (privat, Firma); Firmenaccount an Mitarbeiter übergebbar, mit oder ohne Freigabe.
- Pro-Abo ohne Werbung (nur Spielgeld). Spendenaufrufe mit Ziel.
- Man kann berühmt werden oder privat bleiben.
- Auch nach Tagen ohne Posten zeigt der Feed, was passiert ist.

### 4.2 Streaming – „Loge“
- Stream starten mit Kategorie und Unterkategorie; Standbild mit Live-Symbol, Zuschauerzahl, Live-Chat.
- Zuschauerzahl hängt von Followern, Thema und Verlauf ab.
- Nachrichten beantworten, anpinnen, Abstimmungen, Spenden mit Nachricht.
- Fremde Streams schauen, chatten, spenden.
- Zuschauer am Ende zu einem anderen Stream schicken. Spendenaufrufe.

### 4.3 E-Mail – „Postfach“
- Eigene Adresse mit fiktiver Endung; damit Anmeldung bei den Social-Apps.
- Sponsoring- und Kooperationsanfragen (Was, bis wann, wie viel Geld) mit Zusagen, Nachverhandeln, Ablehnen.
- Erfüllung bringt Geld auf das richtige Konto. Firmenadresse möglich.

### 4.4 Messenger und Telefon – „Plauder“
- Eigene fiktive Nummer; private Chats mit Bots und Mitarbeitern.
- Wird die Nummer öffentlich, kommen Fans, Hater und Spam-Anrufe.
- Anrufe annehmen, ablehnen, Nummern blockieren.

### 4.5 Bank – „Kronbank“
- Privat- und Firmenkonten (getrennt); Umsätze, Suche, Details.
- Überweisen, Zurücklegen, Abheben, auf das Geschäftskonto einzahlen.
- Jede Spende, jedes Abo und jeder Kauf taucht **centgenau** auf dem richtigen Konto auf.
- Klare, deutsche Banking-Optik mit eigenem Namen, eigenem Logo und eigenen Farben.

### 4.6 Investment und Besitz – „Kursfieber“
- Aktien fiktiver Firmen (Kurse steigen und fallen; Einstiegskurs, Gewinn, Verlust).
- Immobilien, Yachten, Schiffe, Flugzeuge, Fahrzeuge, Kleidung und Accessoires; Modelle sehen sichtbar unterschiedlich aus.
- Firmen können Anschaffungen vom Geschäftskonto kaufen.

### 4.7 Avatare für Spieler und Bots
- Viele kombinierbare Teile (Frisuren, Gesicht, Kleidung, Brillen, Schmuck).
- Gekauftes erscheint auf dem Profil, bei Kommentaren und im Stream.

### 4.8 Unternehmen und Arbeit – „Werkbank“
- Firma gründen mit Name, Angebot, Einnahmequelle; Branchenvorlagen (Steuerkanzlei, Restaurant, Hotel, Beratung, IT) mit echtem Spielunterschied.
- Mitarbeiter einstellen, eigene Stellen ausschreiben, Bewerber ansehen, befördern, Löhne anpassen, kündigen.
- Mitarbeiter melden sich von selbst (Gehalt, Konflikte). Verluste möglich.
- Werbung mit Beitrag, Zielgruppe, Budget, Laufzeit.
- Shitstorms und Cancel-Ereignisse mit Spielerentscheidung (antworten, stoppen, intern ändern, aussitzen), abhängig vom Ruf.
- Kontakte können später Mitarbeiter werden.

### 4.9 Karriere und Politik – „Aufstieg“
- Bewerbungen, später Parteien, eigene Partei, Wahlkampf, Aufstieg bis Kanzler oder Präsident.
- Die Arbeits-App passt sich der Rolle an.

### 4.10 Einstellungen
- Alle Regler aus Abschnitt 3, Darstellung, Töne, Benachrichtigungen pro App, Spielstand-Verwaltung.

## 5. Querschnittsthemen

- **Zentrales Geld-Ledger**: jede Bewegung ist eine Buchung in ganzen Cent, Summen gehen immer auf.
- **Abos**: generisches Abo-System für alle Apps (Pro-Abo, Handytarif, Kanal-Abos …).
- **Vorschaukarten und Embeds** für geteilte Inhalte; Tippen führt zum Original.
- **Ruf und Bekanntheit** als Kennzahlen für Spieler, Bots und Firmen.
- **Weltereignisse**, die die Apps miteinander verbinden.
- **Wiederkehrende Bots** mit Gedächtnis.
