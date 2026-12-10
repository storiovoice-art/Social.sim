/**
 * Vorlagen für E-Mails. Tags:
 *   Ton:        freundlich | neutral | kritisch
 *   Beziehung:  familie | freund | kollege | bekannt
 *   Inhalt:     ereignis (es gibt ein Weltereignis zum Erwähnen), i:<interesse>
 * Variablen: {spieler.vorname}, {bot.vorname}, {bot.name}, {thema},
 *   {ereignis.text}, {betrag}, {firma.name}, {faellig}, {titel}, {nummer}
 */
import type { Grammar } from '../../core/content/textgen';

export const mailGrammar: Grammar = {
  // ------------------------------------------------------------ Kontaktmails
  'k.betreff': [
    { t: 'Na, wie geht’s?', tags: ['freundlich'] },
    { t: 'Kurzes Lebenszeichen', not: ['kritisch'] },
    { t: 'Hab an dich gedacht', tags: ['freundlich'] },
    { t: 'Neuigkeiten', not: ['kritisch'] },
    { t: 'Hast du das mitbekommen?', tags: ['ereignis'] },
    { t: 'Kurze Frage', tags: ['neutral'] },
    { t: 'Mal wieder was von dir hören?', tags: ['kritisch'] },
    { t: 'Ehrlich gesagt …', tags: ['kritisch'] },
    { t: 'Grüße aus dem Alltag' },
    { t: 'Familienkram', tags: ['familie'] },
    { t: 'Wegen {thema}', not: ['kritisch'] },
  ],
  'k.anrede': [
    { t: 'Hallo {spieler.vorname},' },
    { t: 'Hi {spieler.vorname}!', not: ['kritisch'] },
    { t: 'Liebe Grüße erst mal, {spieler.vorname}!', tags: ['freundlich'] },
    { t: 'Hey {spieler.vorname},', tags: ['freund'] },
    { t: 'Moin {spieler.vorname},', not: ['kritisch'] },
    { t: '{spieler.vorname},', tags: ['kritisch'] },
    { t: 'Mein Schatz,', tags: ['familie', 'freundlich'] },
  ],
  'k.einstieg': [
    { t: 'ich hoffe, bei dir ist alles gut.', not: ['kritisch'] },
    { t: 'lange nichts gehört!', tags: ['freundlich'] },
    { t: 'kurz zwischendurch, weil mir gerade danach war.', not: ['kritisch'] },
    { t: 'du warst in letzter Zeit ziemlich still.', tags: ['kritisch'] },
    { t: 'ich wollte mich mal wieder melden.' },
    { t: 'hier ist bei uns alles beim Alten.', tags: ['familie'] },
    { t: 'endlich komme ich dazu, dir zu schreiben.', tags: ['neutral'] },
  ],
  'k.inhalt': [
    { t: 'Hast du schon gehört? {ereignis.text}', tags: ['ereignis'], w: 2 },
    { t: 'Kennst du das schon: {ereignis.text} Ich musste sofort an dich denken.', tags: ['ereignis', 'freundlich'], w: 2 },
    { t: 'Ich hab gelesen: {ereignis.text} Ganz ehrlich, ich weiß nicht, was ich davon halten soll.', tags: ['ereignis', 'kritisch'], w: 2 },
    { t: 'Ich stecke gerade bis zum Hals in {thema} und habe sogar richtig Spaß daran.', not: ['kritisch'] },
    { t: 'Bei mir dreht sich gerade fast alles um {thema}. Erzähl ich dir bei Gelegenheit.' },
    { t: 'Neulich hatte ich wieder Zeit für {thema}. Das tut richtig gut.', tags: ['freundlich'] },
    { t: 'Mit {thema} komme ich gerade nicht so recht weiter. Nervt ein bisschen.', tags: ['kritisch'] },
    { t: 'Die Arbeit als {bot.beruf} ist im Moment ziemlich anstrengend, aber es geht voran.' },
    { t: 'Bei der Arbeit ist gerade viel los – als {bot.beruf} kennt man das ja.', tags: ['neutral'] },
    { t: 'Die ganze Familie fragt ständig, was du so machst.', tags: ['familie'] },
    { t: 'Wir sollten echt mal wieder was zusammen unternehmen, vielleicht etwas mit {thema}?', tags: ['freund'] },
    { t: 'Ich finde, du könntest dich ruhig öfter melden. Nur so als Hinweis.', tags: ['kritisch'] },
  ],
  'k.frage': [
    { t: 'Was machst du gerade so?' },
    { t: 'Wie läuft es bei dir?', not: ['kritisch'] },
    { t: 'Erzähl mal, was es bei dir Neues gibt!', tags: ['freundlich'] },
    { t: 'Meldest du dich mal?', tags: ['kritisch'] },
    { t: 'Hast du am Wochenende Zeit?', tags: ['freund'] },
    { t: 'Kommst du bald mal wieder vorbei?', tags: ['familie'] },
    { t: 'Schreib einfach, wenn du Zeit hast.', tags: ['neutral'] },
  ],
  'k.gruss': [
    { t: 'Liebe Grüße', not: ['kritisch'] },
    { t: 'Viele Grüße' },
    { t: 'Bis bald', not: ['kritisch'] },
    { t: 'Drück dich', tags: ['freundlich'] },
    { t: 'Gruß', tags: ['kritisch'] },
    { t: 'Alles Liebe', tags: ['familie'] },
    { t: 'Mach’s gut', tags: ['neutral'] },
  ],
  'k.text': ['[k.anrede]\n\n[k.einstieg] [k.inhalt]\n\n[k.frage]\n\n[k.gruss]\n{bot.vorname}'],

  // ------------------------------------------------------------ Antworten der Bots auf Spieler-Mails
  'a.betreff': ['Re: {betreff}'],
  'a.inhalt': [
    { t: 'danke für deine Antwort! Hat mich echt gefreut.', tags: ['freundlich'] },
    { t: 'schön, von dir zu hören. Dann bis bald!', not: ['kritisch'] },
    { t: 'alles klar, danke dir.', tags: ['neutral'] },
    { t: 'okay. Hätte mir ehrlich gesagt etwas mehr erhofft, aber gut.', tags: ['kritisch'] },
    { t: 'na endlich eine Antwort! War doch gar nicht so schwer.', tags: ['kritisch'] },
    { t: 'super, dann machen wir das so.', not: ['kritisch'] },
    { t: 'freut mich, dass du dich meldest. Ich erzähl dir bald mehr.', tags: ['freundlich'] },
  ],
  'a.text': ['[k.anrede]\n\n[a.inhalt]\n\n[k.gruss]\n{bot.vorname}'],

  // ------------------------------------------------------------ Geschenk (Aktionsmail)
  'g.betreff': [
    { t: 'Eine Kleinigkeit für dich', not: ['kritisch'] },
    { t: 'Für dich 🎁', tags: ['freundlich'] },
    { t: 'Kleine Überraschung' },
  ],
  'g.text': [
    '[k.anrede]\n\nich möchte dir {betrag} schenken. [g.grund]\n\nWenn du es annimmst, überweise ich es dir sofort.\n\n[k.gruss]\n{bot.vorname}',
  ],
  'g.grund': [
    { t: 'Einfach so – weil du es verdienst.', tags: ['freundlich'] },
    { t: 'Ich hatte einen guten Monat und will etwas abgeben.' },
    { t: 'Für deinen Neustart, damit es leichter losgeht.', tags: ['start'] },
    { t: 'Nimm es als Dankeschön für das letzte Mal.', not: ['start'] },
    { t: 'Kauf dir was Schönes davon.', tags: ['familie'] },
  ],
  'g.abgelehnt': [
    { t: 'Schade, dass du mein Geschenk nicht willst. Das Angebot steht trotzdem irgendwann wieder.', not: ['kritisch'] },
    { t: 'Okay, verstanden. Dann eben nicht.', tags: ['kritisch'] },
  ],

  // ------------------------------------------------------------ Überweisungszwecke
  'zweck.rueckzahlung': ['Geld zurück, danke fürs Auslegen', 'Rückzahlung – wie besprochen', 'Hier dein Geld zurück', 'Für das Essen neulich'],
  'zweck.geschenk': ['Kleines Geschenk', 'Einfach so 💛', 'Für dich', 'Gönn dir was'],
  'dank.text': [
    { t: '[k.anrede]\n\ndanke für die Überweisung über {betrag}! Ist angekommen.\n\n[k.gruss]\n{bot.vorname}', not: ['kritisch'] },
    { t: '[k.anrede]\n\nhab die {betrag} bekommen. Danke.\n\n[k.gruss]\n{bot.vorname}', tags: ['kritisch'] },
  ],

  // ------------------------------------------------------------ Rechnung
  'r.betreff': ['Ihre Rechnung {nummer}: {titel}'],
  'r.text': [
    'Guten Tag {spieler.name},\n\nanbei erhalten Sie die Rechnung {nummer} für „{titel}“.\n\nBetrag: {betrag}\nZahlbar bis: {faellig}\n\nSie können die Rechnung direkt hier bezahlen. Der Betrag wird von Ihrem Girokonto abgebucht.\n\nMit freundlichen Grüßen\nIhr Team von {firma.name}',
  ],
  'r.erinnerung': [
    'Guten Tag {spieler.name},\n\nleider ist die Rechnung {nummer} über {betrag} noch offen. Bitte begleichen Sie den Betrag zeitnah.\n\nMit freundlichen Grüßen\nIhr Team von {firma.name}',
  ],
};

/** Vorgefertigte Antworten (Schnellantworten) */
export const QUICK_REPLIES = {
  freundlich: ['Danke dir, das freut mich! 😊', 'Wie schön, ich melde mich bald ausführlich.', 'Lass uns bald mal telefonieren!'],
  neutral: ['Danke für deine Nachricht.', 'Alles klar, bis bald!', 'Klingt gut, ich melde mich.'],
  kritisch: ['Sorry, war viel los bei mir.', 'Du hast recht, ich melde mich öfter.', 'Danke für die ehrlichen Worte.'],
} as const;

export const WELCOME_MAIL = {
  fromName: 'Postfach-Team',
  fromAddress: 'team@postfach.sim',
  subject: 'Willkommen in deinem neuen Postfach',
  body:
    'Hallo {vorname},\n\n' +
    'schön, dass du da bist! Deine neue Adresse lautet:\n\n{adresse}\n\n' +
    'Mit dieser Adresse meldest du dich später bei Funkel, Loge und allen anderen Apps an.\n\n' +
    'Ein paar Tipps zum Start:\n' +
    '• Manche Mails enthalten Knöpfe, z. B. „Annehmen“ oder „Bezahlen“. Sie wirken sofort und nur einmal.\n' +
    '• In der Kronbank siehst du jede Buchung centgenau.\n' +
    '• In den Einstellungen regelst du Tempo, Geld-Schwierigkeit, Weltaktivität und Bot-Verhalten.\n\n' +
    'Viel Spaß in deinem neuen Leben!\nDein Postfach-Team',
};
