# social sim – Roadmap

Jede Etappe ist eine eigene Session im selben Repository. Neue Apps werden **nur als neues Modul** angehängt (siehe `docs/ARCHITEKTUR.md`), der Kern wird nicht umgebaut. Vor jeder Etappe: `docs/VISION.md`, diese Datei und `docs/ARCHITEKTUR.md` lesen.

Status: ✅ fertig · 🔜 nächste Etappe · ⏳ geplant

## Etappe 1 – Fundament ✅
- Technik: Capacitor + TypeScript + Preact, Simulationskern (deterministisch, tickbasiert) strikt getrennt von der UI, Modulsystem mit Manifest, Ereignisbus, Weltereignisse.
- Speichern (IndexedDB, Versionsnummer, Migrationen, atomare Doppel-Slots, Export/Import), Spielzeit mit Tempo und Pause, Offline-Nachholen.
- Geld-Ledger (Cent, keine Überziehung, Summen gehen auf), generisches Abo-System, Text-Generator, Bild-Manifest mit Platzhaltern.
- Homescreen (Seiten, Dock, Widgets, Badges), Benachrichtigungen mit Deep-Links, Navigation (Zurück, Home, App-Wechsler), Hell/Dunkel.
- Voll: Einstellungen, Kronbank (Bank), Postfach (E-Mail mit Aktionsmails), Startablauf mit Avatar-Editor.
- Welt: 150 Bots mit Gedächtnis, fiktive Firmen, Bot-Aktionen (Mail, Überweisung, Weltereignis).

## Etappe 2 – Social Media („Funkel“) ✅
- Modul `funkel`: Konten (Privat, Zweitkonto, Firma als Datenmodell), Anmeldung mit der Postfach-Adresse und Bestätigungsmail, eindeutige Benutzernamen, Profile mit Avatar, Bio, Beiträgen (Raster/Liste), Followern; privat/öffentlich mit Folgeanfragen; Folgen, Blockieren, Stummschalten, Kontowechsel.
- Feed „Für dich“/„Folge ich“, Beitragsarten Bild, Kurz, Lang, Antwort, Weiterposten, Zitat; antippbare #Hashtags und @Erwähnungen, Suche, Trends; Likes, Kommentare mit Antwortbaum, Teilen (Weiterposten, Zitieren, per E-Mail); eigene Bilder aus der Galerie (verkleinert, mit Vorschaubild); Bearbeiten/Löschen; Motiv-Stichwörter als austauschbare Schnittstelle; allgemeine Embeds.
- Bots posten nach Interessen, Tageszeit und Weltaktivität, reagieren als Fans, Kritiker, Stille oder Neugierige, antworten einander, erwähnen Geld und Mails des Spielers; Trends aus Weltereignissen; Bekanntheit wächst und schrumpft, Meilensteine; Nachholen mit „Neu seit deinem letzten Besuch“.
- Gekennzeichnete Werbung von Firmen der Welt, „Funkel Pro“ über das Abo-System (in der Bank kündbar), Spendenaufrufe mit Ziel über das Ledger; Spenden an Aufrufe von Bots.
- Benachrichtigungen (gruppiert, Deep-Links, je Art abschaltbar), eigene Farbwelt mit Hell/Dunkel, Funkel-Einstellungen, virtualisierte Listen und Archivierung.
- „Per Nachricht teilen“ und „Nummer öffentlich“ als Weltereignis sind vorbereitet; die Auswirkungen folgen mit Plauder (Etappe 3).

## Etappe 3 – Messenger und Telefon („Plauder“) 🔜
- Eigene fiktive Nummer, Kontakte (dieselben Bots), Einzel- und Gruppenchats mit Vorlagen-Texten.
- Anrufe (eingehend/ausgehend) mit Annehmen, Ablehnen, Blockieren; Spam-Anrufe.
- „Nummer öffentlich“-Zustand mit Fans, Hatern und Spam (abhängig von Bekanntheit und Bot-Verhalten).
- Weiterleiten von Funkel-Inhalten per DM (Embeds), Chat-Menge über die Weltaktivität geregelt.

## Etappe 4 – Streaming („Loge“) ⏳
- Stream starten (Kategorie, Unterkategorie), Standbild mit Live-Symbol, Zuschauerzahl aus Followern, Thema und Verlauf.
- Live-Chat der Bots, Antworten, Anpinnen, Abstimmungen.
- Spenden mit Nachricht (Ledger, Quelle „Spende“), Kanal-Abos über das Abo-System.
- Fremde Streams schauen, chatten, spenden; Zuschauer am Ende weiterschicken; Spendenaufrufe.

## Etappe 5 – Sponsoring und Verträge ⏳
- Sponsoring- und Kooperationsanfragen als Aktionsmails (Was, bis wann, wie viel) auf Basis des Aktionsmail-Gerüsts.
- Zusagen, Nachverhandeln (Gegenangebot, Bot-Reaktion), Ablehnen.
- Vertragsobjekte mit Fristen und Erfüllungsprüfung (z. B. Beitrag in Funkel, Stream in Loge); Zahlung über das Ledger aufs richtige Konto.
- Ruf-Folgen bei Nichterfüllung; Sponsorensuche über die Geld-Schwierigkeit regelbar.

## Etappe 6 – Investment, Besitz und Avatar-Kleidung („Kursfieber“) ⏳
- Aktien der fiktiven Firmen (Kursmodell im Kern, Einstiegskurs, Gewinn/Verlust).
- Besitz: Immobilien, Fahrzeuge, Yachten, Schiffe, Flugzeuge mit sichtbar unterschiedlichen Modellen (Bild-Manifest).
- Shop für Kleidung und Accessoires; Kauf erweitert das Avatar-Inventar (Katalog ist bereits vorbereitet).
- Laufende Kosten als Abos; Firmen können vom Geschäftskonto kaufen (ab Etappe 7 aktiv).

## Etappe 7 – Unternehmen („Werkbank“) ⏳
- Firma gründen mit Branchenvorlagen (Steuerkanzlei, Restaurant, Hotel, Beratung, IT) und echtem Spielunterschied; Geschäftskonto im Ledger, Firmen-E-Mail.
- Stellen ausschreiben, Bewerber (Bots/Kontakte) ansehen, einstellen, befördern, Löhne anpassen, kündigen; Löhne als Daueraufträge.
- Mitarbeiter melden sich selbst (Gehalt, Konflikte); Gewinne und Verluste.
- Werbekampagnen (Beitrag, Zielgruppe, Budget, Laufzeit) in Funkel.
- Shitstorms/Cancel-Ereignisse mit Entscheidungen, abhängig vom Ruf; Firmenaccounts an Mitarbeiter übergeben.

## Etappe 8 – Karriere und Politik („Aufstieg“) ⏳
- Bewerbungen und Anstellungen; die Arbeits-App passt sich der Rolle an.
- Parteien beitreten oder gründen, Wahlkampf (verknüpft mit Funkel, Loge, Spenden).
- Wahlen als Weltereignisse; Aufstieg bis Kanzler oder Präsident.
- Politische Entscheidungen mit Auswirkungen auf Welt, Firmen und Ruf.

## Etappe 9 – Bilderkennung, Balance und Feinschliff ⏳
- Bilderkennung auf dem Gerät (offline) für eigene Bilder aus der Galerie (Tags für Bot-Reaktionen).
- Echte Bilddateien in `public/assets/images/` einlegen (Manifest), Avatar-Teile erweitern.
- Balance aller Regler und Presets mit Langzeit-Simulationen.
- Leistung (Archivierung, Speichergröße), Barrierefreiheit, Feinschliff der Animationen.
