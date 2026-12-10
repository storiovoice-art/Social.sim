# social sim

Ein Handy in deiner Hosentasche – mit einer eigenen kleinen Welt darin. **social sim** ist ein 2D-Einzelspieler-Spiel für Android, das komplett offline läuft: Du bekommst Mails, verwaltest dein Geld und lernst 150 erfundene Menschen kennen, die ihr eigenes Leben führen. Keine Werbung, keine Käufe mit echtem Geld, keine Netzwerkfunktionen.

## APK herunterladen

- **Neueste Version:** [social-sim.apk](https://github.com/storiovoice-art/Social.sim/releases/download/neueste-apk/social-sim.apk) (Release „neueste-apk“, wird bei jedem Push auf `main` erneuert)
- Jeder Build liegt außerdem als Artefakt unter **Actions → „APK bauen“ → Lauf → Artifacts**.

Zum Installieren auf dem Handy „Installation aus unbekannten Quellen“ für den Browser bzw. Dateimanager erlauben.

## Stand (Etappe 1 von 9)

Fundament: Homescreen mit allen App-Symbolen, Benachrichtigungen, App-Wechsler, Einstellungen, Avatar-Editor, Welt mit Bots und Firmen, die Bank **Kronbank** und die Mail-App **Postfach**. Alle anderen Apps zeigen „Kommt in einem späteren Update“. Details: [docs/ROADMAP.md](docs/ROADMAP.md).

## Entwickeln

```bash
npm install
npm run dev        # im Browser (Hochformat-Fenster empfohlen)
npm test           # alle Tests
npm run perf       # Leistungsprüfung
npm run build      # Typprüfung + Web-Build nach dist/
npx cap sync android && cd android && ./gradlew assembleDebug   # APK (Android SDK nötig)
```

Dokumente: [Vision](docs/VISION.md) · [Roadmap](docs/ROADMAP.md) · [Architektur](docs/ARCHITEKTUR.md)

Alle Namen, Marken, Texte und Grafiken im Spiel sind frei erfunden.
