/**
 * Vorlagen für Weltereignisse. Tags: Ereignistyp, Interessen (i:<tag>),
 * Tonalität. Variablen: {bot.name}, {bot.vorname}, {firma.name}, {thema}, {ort}.
 */
import type { Grammar } from '../../core/content/textgen';

export const WORLD_EVENT_TYPES = [
  { id: 'erfolg', weight: 3, critical: false },
  { id: 'hobby', weight: 4, critical: false },
  { id: 'umzug', weight: 1.5, critical: false },
  { id: 'veranstaltung', weight: 2.5, critical: false },
  { id: 'firma_waechst', weight: 2, critical: false, company: true },
  { id: 'firma_neu', weight: 1.2, critical: false, company: true },
  { id: 'firma_kritik', weight: 1.5, critical: true, company: true },
  { id: 'streit', weight: 1.2, critical: true },
] as const;

export const PLACES = ['am Hafen', 'in der Altstadt', 'im Kiez', 'am Stadtpark', 'im Neubauviertel', 'an der Uferpromenade', 'im Gewerbegebiet', 'am Marktplatz'];

export const worldEventGrammar: Grammar = {
  'welt.erfolg': [
    '{bot.name} hat [erfolg.was] im Bereich {thema} gewonnen.',
    '{bot.name} feiert einen Erfolg: [erfolg.was] beim Thema {thema}.',
    'Glückwunsch an {bot.name}! [erfolg.was] – und das mit {bot.alter} Jahren.',
  ],
  'erfolg.was': ['den ersten Preis', 'einen Wettbewerb', 'eine Auszeichnung', 'einen Publikumspreis', 'eine Stadtmeisterschaft'],
  'welt.hobby': [
    '{bot.name} hat ein neues Hobby: {thema}. [hobby.kommentar]',
    '{bot.name} verbringt gerade jede freie Minute mit {thema}.',
    '{bot.name} startet einen Kurs zum Thema {thema} {ort}.',
  ],
  'hobby.kommentar': ['Die ersten Versuche sollen „ausbaufähig“ sein.', 'Freunde sind begeistert.', 'Es bleibt spannend.', 'Mal sehen, wie lange es hält.'],
  'welt.umzug': ['{bot.name} ist umgezogen – jetzt wohnt {bot.vorname} {ort}.', '{bot.name} hat eine neue Wohnung {ort} gefunden.'],
  'welt.veranstaltung': [
    '{ort} findet am Wochenende ein Fest zum Thema {thema} statt. {bot.name} hilft bei der Organisation.',
    '{bot.name} lädt zu einem offenen Treffen über {thema} ein, {ort}.',
    'Volles Haus {ort}: {bot.name} hat einen Abend rund um {thema} veranstaltet.',
  ],
  'welt.firma_waechst': [
    '{firma.name} sucht neue Leute und eröffnet einen Standort {ort}.',
    '{firma.name} meldet ein starkes Quartal. {bot.name} ist mit dabei.',
    'Bei {firma.name} läuft es: Die Firma stellt ein.',
  ],
  'welt.firma_neu': ['{firma.name} startet ein neues Angebot rund um {thema}.', '{firma.name} stellt sich neu auf und setzt auf {thema}.'],
  'welt.firma_kritik': [
    'Kundschaft beschwert sich über {firma.name}: [kritik.grund].',
    '{bot.name} kritisiert {firma.name} öffentlich: [kritik.grund].',
    'Ärger um {firma.name} – [kritik.grund].',
  ],
  'kritik.grund': ['zu lange Wartezeiten', 'gestiegene Preise', 'ein missglückter Werbespruch', 'schlechter Service', 'eine verspätete Lieferung'],
  'welt.streit': [
    '{bot.name} und {bot2.name} streiten öffentlich über {thema}.',
    'Zwischen {bot.name} und {bot2.name} hängt der Haussegen schief – es geht um {thema}.',
  ],
};
