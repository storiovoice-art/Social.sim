# Bilder für social sim

Alle Bilder im Spiel kommen aus Dateien, die in einem **Manifest** beschrieben
sind. Fehlt zu einem Eintrag die Datei, zeichnet das Spiel aus der Bild-ID
immer denselben **Platzhalter** (Farbverlauf + Symbol). Du kannst also
jederzeit echte Bilder einlegen, ohne Code zu ändern; Spielstände bleiben gültig,
weil Beiträge nur die Bild-ID speichern.

## Wo liegen die Bilder?

```
public/assets/images/
├── manifest.json        ← Liste aller Bilder (ID, Kategorie, Tags, Datei)
├── beitrag/             ← Bilder für Bot-Beiträge in Funkel
├── hintergrund/         ← Homescreen-Hintergründe
├── firma/               ← Firmenlogos
└── ereignis/            ← Bilder zu Weltereignissen (später)
```

Die Ordner `beitrag/`, `firma/` usw. legst du einfach an, wenn du das erste
Bild hineinlegst.

## Kategorien, Ordner und Größen

| Kategorie     | Ordner         | Format / empfohlene Größe              | Dateigröße        | IDs                                   |
|---------------|----------------|----------------------------------------|-------------------|---------------------------------------|
| `beitrag`     | `beitrag/`     | quadratisch, 1080 × 1080 px, JPEG/WebP | höchstens 250 KB  | `beitrag/<motiv>-<nummer>` (1 … 6)    |
| `hintergrund` | `hintergrund/` | Hochformat, ca. 1080 × 2160 px         | höchstens 400 KB  | `hintergrund/<name>`                  |
| `firma`       | `firma/`       | quadratisch, 256 × 256 px, PNG/WebP    | höchstens 60 KB   | `firma/<Firmen-ID>`                   |
| `ereignis`    | `ereignis/`    | 16 : 9, 1280 × 720 px                  | höchstens 250 KB  | `ereignis/<name>`                     |

Größere Dateien funktionieren auch, machen die APK aber unnötig groß und das
Scrollen langsamer. Bilder im Feed werden in voller Breite (etwa 400 px
Bildschirmbreite × Pixeldichte) angezeigt – 1080 px reichen für jedes Handy.

## Motive für Bot-Beiträge

Bots posten Bilder passend zu ihren Interessen. Jedes Bild gehört zu genau
einem Motiv (erster Tag im Manifest). Es gibt diese 17 Motive mit je 6
Bildplätzen:

`natur`, `essen`, `reisen`, `sport`, `haustiere`, `gaming`, `mode`, `auto`,
`kunst`, `alltag`, `arbeit`, `stadt`, `musik`, `technik`, `buecher`, `feier`,
`selfie`

Die Bild-IDs lauten also z. B. `beitrag/natur-1` … `beitrag/natur-6`,
`beitrag/essen-1` … usw. Die Motive sind in `src/config/funkel.ts` (`MOTIFS`)
festgelegt; welche Interessen zu welchen Motiven passen, steht dort in
`INTEREST_MOTIFS`.

## So legst du eigene Bilder für die Bots ein

1. Bild vorbereiten: quadratisch zuschneiden, auf 1080 × 1080 px verkleinern,
   als JPEG (Qualität ca. 80 %) speichern. Nur eigene oder frei verwendbare
   Bilder benutzen, keine echten Marken oder Logos.
2. Datei in den passenden Ordner legen, z. B.
   `public/assets/images/beitrag/natur-1.jpg`.
3. In `public/assets/images/manifest.json` beim Eintrag mit derselben ID den
   Dateipfad (relativ zu `assets/images/`) eintragen:

   ```json
   {
     "id": "beitrag/natur-1",
     "category": "beitrag",
     "tags": ["natur", "wald"],
     "file": "beitrag/natur-1.jpg",
     "hue": 129
   }
   ```

4. APK neu bauen (der GitHub-Workflow macht das bei jedem Push automatisch).
   Ab dann zeigt jeder Beitrag mit dieser Bild-ID das echte Foto – auch ältere
   Beiträge in bestehenden Spielständen.

Mehr Bilder pro Motiv: neue Einträge `beitrag/natur-7`, `beitrag/natur-8` …
im Manifest anlegen. Bots verwenden derzeit die Nummern 1 bis 6
(`makeBotPost` in `src/apps/funkel/bots.ts`); für mehr Abwechslung dort die
Obergrenze anpassen.

## Manifest-Format

```json
{
  "version": 2,
  "hinweis": "…",
  "categories": { "beitrag": "Beschreibung …", "…": "…" },
  "images": [
    { "id": "beitrag/natur-1", "category": "beitrag", "tags": ["natur", "wald"], "file": null, "hue": 129 }
  ]
}
```

| Feld       | Bedeutung                                                                     |
|------------|-------------------------------------------------------------------------------|
| `id`       | eindeutige Bild-ID `<kategorie>/<name>`; wird im Spielstand gespeichert        |
| `category` | Kategorie (= Ordnername)                                                      |
| `tags`     | Stichwörter; bei `beitrag` ist der erste Tag das Motiv                         |
| `file`     | Pfad relativ zu `assets/images/` oder `null` (dann Platzhalter)                |
| `hue`      | optional, Farbton 0–360 des Platzhalters                                       |

## Eigene Bilder der Spielerin/des Spielers

Bilder, die man im Spiel über „Posten → Bild aus der Galerie wählen“ hochlädt,
liegen **nicht** im Manifest. Sie werden auf dem Gerät verkleinert (längste
Seite 1280 px, JPEG, höchstens ca. 900 KB, dazu ein Vorschaubild mit 320 px)
und getrennt vom Spielstand gespeichert (Schlüssel `save:bild:<id>`). Grenzen:
höchstens 200 Bilder und 40 MB insgesamt (`FUNKEL.image` in
`src/config/funkel.ts`). Export/Import des Spielstands nimmt diese Bilder mit.
