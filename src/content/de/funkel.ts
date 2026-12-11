/**
 * Funkel – Texte und Vorlagen (Block 3 ergänzt die Inhalte).
 */
import { funkelBotGrammar } from './funkelBots';
import { funkelMoneyGrammar } from './funkelGeld';
import type { Grammar } from '../../core/content/textgen';

/** Stimmungswörter (klein) und Zeichen für die einfache Stimmungserkennung */
export const MOOD_WORDS = {
  positiv: [
    'schön', 'toll', 'super', 'genial', 'liebe', 'lieben', 'glücklich', 'freue', 'freude', 'herrlich', 'wunderbar', 'perfekt', 'stolz',
    'lecker', 'gemütlich', 'endlich', 'danke', 'dankbar', 'traumhaft', 'großartig', 'klasse', 'mega', 'happy', 'spaß', 'lustig',
    'entspannt', 'sonnig', 'gewonnen', 'geschafft', 'beste', 'besten', 'yay', 'juhu', 'wow', 'grandios', 'zufrieden', 'cool',
  ],
  negativ: [
    'schlecht', 'mies', 'doof', 'blöd', 'traurig', 'ärger', 'ärgerlich', 'nervt', 'nervig', 'hasse', 'furchtbar', 'schrecklich',
    'enttäuscht', 'enttäuschend', 'müde', 'kaputt', 'verloren', 'regen', 'stress', 'krank', 'langweilig', 'teuer', 'leider',
    'sauer', 'wütend', 'katastrophe', 'peinlich', 'mist', 'chaos', 'pleite', 'schade', 'genervt', 'grau', 'frust',
  ],
  positivZeichen: ['😊', '😍', '🥰', '❤', '🎉', '☀', '😄', '😂', '👍', '✨', '💪', '🙌'],
  negativZeichen: ['😞', '😢', '😭', '😡', '👎', '💔', '😩', '🙄'],
};


/**
 * Trend-Themen (allgemeine Ereignisse, die Themen und Stimmung im Feed
 * verschieben). `kind` = Ereignisart, `topics` = Interessen/Motive,
 * `mood` = Grundstimmung. Text-Vorlagen: trend.<id> in der Grammatik.
 */
export const TREND_TOPICS: { id: string; kind: 'sport' | 'wetter' | 'feiertag' | 'skandal' | 'produkt' | 'promi'; tag: string; label: string; topics: string[]; mood: 'positiv' | 'neutral' | 'negativ'; company?: boolean; bot?: boolean }[] = [
  { id: 'stadtderby', kind: 'sport', tag: 'stadtderby', label: 'Stadtderby', topics: ['fussball', 'sport'], mood: 'positiv' },
  { id: 'halbmarathon', kind: 'sport', tag: 'hafenlauf', label: 'Hafenlauf', topics: ['fitness', 'sport', 'stadt'], mood: 'positiv' },
  { id: 'pokalaus', kind: 'sport', tag: 'pokalaus', label: 'Pokal-Aus', topics: ['fussball', 'sport'], mood: 'negativ' },
  { id: 'esportfinale', kind: 'sport', tag: 'pixelpokal', label: 'Pixel-Pokal', topics: ['gaming'], mood: 'positiv' },
  { id: 'hitzewelle', kind: 'wetter', tag: 'hitzewelle', label: 'Hitzewelle', topics: ['natur', 'reisen', 'alltag'], mood: 'neutral' },
  { id: 'dauerregen', kind: 'wetter', tag: 'dauerregen', label: 'Dauerregen', topics: ['alltag', 'stadt'], mood: 'negativ' },
  { id: 'ersterschnee', kind: 'wetter', tag: 'ersterschnee', label: 'Erster Schnee', topics: ['natur', 'wandern', 'fotografie'], mood: 'positiv' },
  { id: 'sturmtief', kind: 'wetter', tag: 'sturmtief', label: 'Sturmtief „Graupel“', topics: ['alltag', 'natur'], mood: 'negativ' },
  { id: 'lichterfest', kind: 'feiertag', tag: 'lichterfest', label: 'Lichterfest', topics: ['feier', 'kunst', 'stadt'], mood: 'positiv' },
  { id: 'erntetag', kind: 'feiertag', tag: 'erntetag', label: 'Erntetag', topics: ['garten', 'kochen', 'essen'], mood: 'positiv' },
  { id: 'brueckentag', kind: 'feiertag', tag: 'brueckentag', label: 'Brückentag', topics: ['reisen', 'alltag'], mood: 'positiv' },
  { id: 'hafenfest', kind: 'feiertag', tag: 'hafenfest', label: 'Hafenfest', topics: ['musik', 'feier', 'essen'], mood: 'positiv' },
  { id: 'datenpanne', kind: 'skandal', tag: 'datenpanne', label: 'Datenpanne', topics: ['technik', 'finanzen'], mood: 'negativ', company: true },
  { id: 'preisaerger', kind: 'skandal', tag: 'preisärger', label: 'Ärger über Preise', topics: ['finanzen', 'alltag'], mood: 'negativ', company: true },
  { id: 'rueckruf', kind: 'skandal', tag: 'rückruf', label: 'Rückrufaktion', topics: ['technik', 'autos'], mood: 'negativ', company: true },
  { id: 'neuesgeraet', kind: 'produkt', tag: 'neuheit', label: 'Neues Gerät', topics: ['technik', 'gaming'], mood: 'positiv', company: true },
  { id: 'kollektion', kind: 'produkt', tag: 'neuekollektion', label: 'Neue Kollektion', topics: ['mode'], mood: 'positiv', company: true },
  { id: 'elektroauto', kind: 'produkt', tag: 'stromer', label: 'Neues E-Auto', topics: ['autos', 'technik'], mood: 'neutral', company: true },
  { id: 'promipaar', kind: 'promi', tag: 'traumpaar', label: 'Promi-Gerücht', topics: ['film', 'musik', 'mode'], mood: 'neutral', bot: true },
  { id: 'promiband', kind: 'promi', tag: 'comeback', label: 'Überraschendes Comeback', topics: ['musik', 'feier'], mood: 'positiv', bot: true },
  { id: 'promistreit', kind: 'promi', tag: 'zoff', label: 'Zoff unter Stars', topics: ['film', 'musik'], mood: 'negativ', bot: true },
];

export const trendGrammar: Grammar = {
  'trend.stadtderby': ['Heute Abend steigt das Stadtderby – die halbe Stadt trägt Vereinsfarben.', 'Stadtderby: Ausverkauftes Stadion und Hupkonzerte bis spät in die Nacht.'],
  'trend.halbmarathon': ['Beim Hafenlauf sind heute über 4.000 Menschen gestartet.', 'Hafenlauf: Absperrungen in der Innenstadt, Jubel an der Strecke.'],
  'trend.pokalaus': ['Bittere Niederlage: Der Stadtverein ist im Pokal ausgeschieden.', 'Pokal-Aus in der Nachspielzeit – die Fans sind bedient.'],
  'trend.esportfinale': ['Das Finale des Pixel-Pokals läuft – das Turnier bricht Zuschauerrekorde.', 'Pixel-Pokal: Ein Team aus der Stadt steht im Endspiel.'],
  'trend.hitzewelle': ['Hitzewelle: Die Freibäder sind voll, die Eisdielen ausverkauft.', 'Über 34 Grad – die Stadt sucht Schatten.'],
  'trend.dauerregen': ['Seit drei Tagen Dauerregen – Keller laufen voll, Laune sinkt.', 'Dauerregen: Die Wetterdienste sehen noch kein Ende.'],
  'trend.ersterschnee': ['Der erste Schnee ist da! Parks und Dächer sind weiß.', 'Erster Schnee: Schneemänner auf jedem zweiten Balkon.'],
  'trend.sturmtief': ['Sturmtief „Graupel“ fegt über die Stadt, Bahnen fallen aus.', 'Sturmwarnung: „Graupel“ deckt Dächer ab.'],
  'trend.lichterfest': ['Das Lichterfest hat begonnen – die Altstadt leuchtet.', 'Lichterfest: Laternen, Musik und lange Schlangen an den Ständen.'],
  'trend.erntetag': ['Erntetag: Märkte voller Kürbisse, Äpfel und selbstgemachter Marmelade.', 'Zum Erntetag öffnen die Gemeinschaftsgärten ihre Tore.'],
  'trend.brueckentag': ['Brückentag! Viele nutzen das lange Wochenende für einen Ausflug.', 'Langes Wochenende: Die Autobahnen sind voll, die Büros leer.'],
  'trend.hafenfest': ['Hafenfest: Bühnen am Kai, Fischbrötchen und Feuerwerk.', 'Das Hafenfest lockt Tausende an die Uferpromenade.'],
  'trend.datenpanne': ['{firma.name} bestätigt eine Datenpanne – Kundschaft ist verunsichert.', 'Datenpanne bei {firma.name}: Passwörter sollen geändert werden.'],
  'trend.preisaerger': ['{firma.name} erhöht die Preise – und erntet einen Sturm der Entrüstung.', 'Wut über {firma.name}: Die neuen Preise sorgen für Ärger.'],
  'trend.rueckruf': ['{firma.name} ruft ein Produkt zurück – wegen eines Fehlers.', 'Rückrufaktion bei {firma.name}: Betroffene sollen sich melden.'],
  'trend.neuesgeraet': ['{firma.name} stellt ein neues Gerät vor – die Erwartungen sind hoch.', 'Neuheit von {firma.name}: Schlangen vor den Läden.'],
  'trend.kollektion': ['{firma.name} zeigt die neue Kollektion – mutige Farben, große Bühne.', 'Neue Kollektion von {firma.name}: Liebe oder Hass?'],
  'trend.elektroauto': ['{firma.name} präsentiert ein neues E-Auto mit großer Reichweite.', 'Neues E-Auto von {firma.name}: Probefahrten ausgebucht.'],
  'trend.promipaar': ['Gerücht: Sind {bot.name} und eine bekannte Sängerin ein Paar?', 'Alle reden über {bot.name} – angeblich gibt es eine neue Liebe.'],
  'trend.promiband': ['{bot.name} kündigt überraschend ein Comeback an.', 'Comeback! {bot.name} steht wieder auf der Bühne.'],
  'trend.promistreit': ['{bot.name} liefert sich einen öffentlichen Schlagabtausch mit einem Kollegen.', 'Zoff: {bot.name} teilt öffentlich aus.'],
};

export const funkelGrammar: Grammar = { ...trendGrammar, ...funkelBotGrammar, ...funkelMoneyGrammar };
