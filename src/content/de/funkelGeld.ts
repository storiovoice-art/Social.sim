/**
 * Funkel – Texte für Anzeigen und Spendenaufrufe (alle Firmen und Zwecke erfunden).
 *
 * Tags:
 *   branche:<id>   Branche der werbenden Firma (steuer, gastro, hotel, beratung, it,
 *                  handel, medien, telekom, mode, energie)
 *   i:<interesse>  Interesse des Bots, der einen Spendenaufruf startet
 * Variablen:
 *   {firma}        Name der Firma
 *   {zweck}        Zweck eines Spendenaufrufs
 *   {betrag}       Gesammelter Betrag (formatiert)
 *   {anzahl}       Anzahl der Spenden
 *   {autor.vorname} Vorname des Kontos, das sammelt
 */
import type { Grammar, Variant } from '../../core/content/textgen';

const b = (branche: string, ...texts: string[]): Variant[] => texts.map((t) => ({ t, tags: ['branche:' + branche] }));
const i = (interest: string, ...texts: string[]): Variant[] => texts.map((t) => ({ t, tags: ['i:' + interest] }));

export const funkelMoneyGrammar: Grammar = {
  // ================================================================ Anzeigen
  'fk.anzeige': [
    '{firma} – weil gute Ideen nicht warten. Schau vorbei!',
    'Neu bei {firma}: Jetzt entdecken und überraschen lassen. ✨',
    'Nur diese Woche: {firma} hat etwas Besonderes für dich vorbereitet.',
    ...b('steuer',
      'Belege-Chaos? {firma} sortiert das für dich. Termin heute noch vereinbaren.',
      'Die Steuererklärung schreibt sich nicht von allein – {firma} hilft dir dabei.',
      'Mehr zurück vom Finanzamt? Frag {firma}. 📑'),
    ...b('gastro',
      'Heute schon gut gegessen? {firma} kocht frisch und regional. 🍝',
      'Mittagstisch bei {firma}: schnell, lecker und mit Liebe gemacht.',
      'Neue Karte bei {firma}! Komm vorbei und probier dich durch.'),
    ...b('hotel',
      'Kurz mal raus? {firma} wartet mit Frühstück und Ausblick auf dich. 🏨',
      'Wochenende zu zweit: {firma} hat noch Zimmer frei.',
      'Ankommen, durchatmen, wohlfühlen – {firma}.'),
    ...b('beratung',
      'Dein Projekt steckt fest? {firma} bringt wieder Schwung rein.',
      'Klare Strategie statt Bauchgefühl: {firma} berät dich.',
      '{firma}: Wir hören zu, bevor wir Ratschläge geben.'),
    ...b('it',
      'Dein Rechner ist langsam? {firma} macht ihn wieder flott. 💻',
      'Apps, Webseiten, Netzwerke – {firma} kümmert sich darum.',
      'Neues Update, neue Möglichkeiten. Entdecke {firma}.'),
    ...b('handel',
      'Frische Angebote bei {firma}: Vorbeischauen lohnt sich! 🛒',
      'Alles für den Alltag, alles an einem Ort: {firma}.',
      'Neue Woche, neue Schnäppchen bei {firma}.'),
    ...b('medien',
      'Gute Geschichten verdienen eine Bühne. {firma} – jetzt reinschauen. 🎬',
      'Die neue Ausgabe von {firma} ist da!',
      'Hör rein, lies rein, schau rein: {firma}.'),
    ...b('telekom',
      'Mehr Netz, weniger Sorgen: {firma}. 📶',
      'Neuer Tarif bei {firma} – mehr Daten für dein Geld.',
      'Wechseln war noch nie so leicht. {firma} macht es dir einfach.'),
    ...b('mode',
      'Die neue Kollektion von {firma} ist da. Welches Teil ist deins? 👗',
      'Lieblingsstücke für jeden Tag – {firma}.',
      'Stil ist, was du draus machst. {firma} hilft dabei.'),
    ...b('energie',
      'Strom von hier, für hier: {firma}. ⚡',
      'Energie sparen beginnt mit dem richtigen Tarif. Frag {firma}.',
      'Warm durch den Winter mit {firma}.'),
  ],

  // ================================================================ Spendenaufrufe der Bots
  'fk.spende.zweck': [
    'Neue Spielgeräte für den Kindergarten um die Ecke',
    'Eine warme Mahlzeit für Menschen ohne Zuhause',
    'Reparatur des Nachbarschaftsgartens',
    'Ein Lastenrad für die Tafel im Viertel',
    'Bücher für die kleine Stadtteilbibliothek',
    ...i('tiere', 'Futter und Decken für das Tierheim', 'Tierarztkosten für eine gerettete Katze'),
    ...i('fussball', 'Neue Trikots für die Jugendmannschaft', 'Ein Kleinbus für die Auswärtsfahrten der Jugend'),
    ...i('musik', 'Instrumente für die Musikschule im Viertel', 'Ein Benefizkonzert im Park'),
    ...i('garten', 'Obstbäume für die Streuobstwiese', 'Hochbeete für die Grundschule'),
    ...i('kunst', 'Farben und Leinwände für den Malkurs im Jugendtreff', 'Ein Wandbild für die graue Unterführung'),
    ...i('wandern', 'Neue Wegweiser für den Höhenweg', 'Aufräumaktion am Waldrand'),
    ...i('buecher', 'Ein offener Bücherschrank für den Marktplatz', 'Vorlesestunden im Seniorenheim'),
    ...i('kochen', 'Eine Kochgruppe für Kinder', 'Neue Töpfe für die Suppenküche'),
    ...i('gaming', 'Ein Spieleabend-Treff für Jugendliche', 'Rechner für den Computerkurs im Jugendhaus'),
    ...i('fitness', 'Ein Spendenlauf für die Kinderklinik', 'Neue Matten für den Sportverein'),
    ...i('technik', 'Laptops für Schülerinnen und Schüler', 'Ein Reparaturcafé im Stadtteil'),
    ...i('reisen', 'Eine Ferienfreizeit für Kinder aus dem Viertel'),
    ...i('fotografie', 'Kameras für einen Fotokurs im Jugendtreff'),
  ],
  'fk.spende.aufruf': [
    'Ich sammle für: {zweck}. Jeder Euro hilft! 🙏',
    'Mein Herzensprojekt: {zweck}. Teilt das gern weiter! ❤️',
    'Kleine Beträge, große Wirkung: {zweck}. Danke an alle, die mitmachen!',
    'Wir brauchen eure Hilfe: {zweck}. Ich zähle auf euch! 💪',
  ],
  'fk.spende.nachricht': [
    'Tolle Sache, viel Erfolg!',
    'Gern geschehen! ❤️',
    'Ich bin dabei.',
    'Für den guten Zweck!',
    'Hoffentlich klappt es!',
    'Danke, dass du das machst.',
    'Ein kleiner Beitrag von mir.',
    'Weiter so!',
    'Großartige Idee!',
    'Alles Gute für das Projekt!',
    'Von Herzen.',
    'Das unterstütze ich gern.',
    'Viel Glück beim Sammeln!',
    'Ich drücke die Daumen! 🤞',
    'Wir schaffen das!',
    'Super Aktion!',
    'Bin stolz auf dich!',
    'Gute Sache, gerne!',
    'Hab es auch weitergeteilt.',
    'Für ein schöneres Viertel!',
  ],
  'fk.spende.ziel': [
    'Ziel erreicht! Glückwunsch, {autor.vorname}! 🎉',
    'Wahnsinn, ihr habt es geschafft! 👏',
    'So schön, dass das Ziel erreicht ist! ❤️',
    'Geschafft! Danke an alle, die gespendet haben.',
    'Ich wusste, dass das klappt! 🥳',
    'Was für eine Gemeinschaft – Glückwunsch!',
  ],
  'fk.spende.danke': [
    'Danke an alle {anzahl} Spenderinnen und Spender! Zusammen sind {betrag} für „{zweck}“ zusammengekommen. ❤️',
    'Ihr seid großartig! {anzahl} Spenden, {betrag} für „{zweck}“. Danke von Herzen! 🙏',
    'Wow – {betrag} für „{zweck}“! Danke an alle {anzahl}, die mitgemacht haben. 🎉',
  ],
};
