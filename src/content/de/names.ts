/**
 * Namenslisten für den Weltgenerator. Alle Kombinationen sind fiktiv;
 * Übereinstimmungen mit realen Personen wären zufällig.
 */
export const FIRST_NAMES = [
  'Anna', 'Ben', 'Clara', 'David', 'Elif', 'Finn', 'Greta', 'Hannes', 'Ida', 'Jonas',
  'Kira', 'Lukas', 'Mila', 'Noah', 'Olga', 'Paul', 'Rosa', 'Samuel', 'Tilda', 'Umut',
  'Vera', 'Wim', 'Yara', 'Zeno', 'Amelie', 'Bruno', 'Carla', 'Deniz', 'Emil', 'Frieda',
  'Gustav', 'Hanna', 'Ilias', 'Jule', 'Karl', 'Lene', 'Matteo', 'Nora', 'Oskar', 'Pia',
  'Quirin', 'Ronja', 'Sami', 'Thea', 'Ugo', 'Valentina', 'Wanda', 'Xaver', 'Yusuf', 'Zoe',
  'Aylin', 'Bastian', 'Charlotte', 'Dario', 'Edda', 'Fabian', 'Gina', 'Henrik', 'Inga', 'Jannik',
  'Katja', 'Leon', 'Marlene', 'Nils', 'Ophelia', 'Philipp', 'Rieke', 'Sven', 'Tamara', 'Ulla',
  'Vincent', 'Wilma', 'Anouk', 'Benedikt', 'Cem', 'Doris', 'Ella', 'Ferdinand', 'Gesa', 'Hugo',
  'Irina', 'Jakob', 'Kemal', 'Luise', 'Moritz', 'Nele', 'Ole', 'Paula', 'Rafael', 'Selma',
];

export const LAST_NAMES = [
  'Ahrendt', 'Bäumler', 'Cordes', 'Dietrichs', 'Eberlein', 'Falkner', 'Grunwald', 'Hagedorn', 'Isensee', 'Jansen',
  'Kessler', 'Lindqvist', 'Mahler', 'Nordmann', 'Oberholz', 'Pfeiffer', 'Quast', 'Riedel', 'Sander', 'Thiel',
  'Ulbrich', 'Vogt', 'Wendland', 'Yilmazer', 'Zander', 'Albers', 'Brinkmann', 'Claasen', 'Dornbusch', 'Eilers',
  'Fröhlich', 'Gerdes', 'Hollmann', 'Imhoff', 'Jessen', 'Kranz', 'Lüders', 'Meinke', 'Nolte', 'Ostermann',
  'Petersen', 'Rademacher', 'Schuster', 'Tiedemann', 'Unger', 'Voss', 'Wegener', 'Ziegler', 'Aksoy', 'Bertram',
  'Conrad', 'Demir', 'Ebeling', 'Fuchs', 'Gärtner', 'Heinemann', 'Iversen', 'Jürgens', 'Kowalski', 'Lorenz',
  'Möller', 'Neumeier', 'Olsen', 'Pohl', 'Reuter', 'Seidel', 'Teuber', 'Uhland', 'Vollmer', 'Winkler',
  'Brandt', 'Hoffmeister', 'Kaya', 'Lehnert', 'Marquardt', 'Novak', 'Rosenthal', 'Stark', 'Wolter', 'Zimmer',
];

export const JOBS = [
  'Steuerberaterin', 'Koch', 'Hotelfachfrau', 'Unternehmensberater', 'Softwareentwicklerin', 'Lehrer', 'Pflegefachkraft',
  'Grafikdesignerin', 'Elektriker', 'Journalistin', 'Fotograf', 'Studentin', 'Rentner', 'Busfahrerin', 'Bäcker',
  'Architektin', 'Tischler', 'Ärztin', 'Verkäufer', 'Musikerin', 'Gärtner', 'Bankkauffrau', 'Polizist', 'Friseurin',
  'Sportlehrer', 'Influencerin', 'Streamer', 'Politikerin', 'Anwalt', 'Barista', 'Mechanikerin', 'Erzieher',
  'Datenanalystin', 'Schauspieler', 'Projektmanagerin', 'Kurierfahrer', 'Tierärztin', 'Bibliothekar', 'Startup-Gründerin',
];

/** Interessen-Tags (auch für Texte und spätere Feeds) */
export const INTERESTS = [
  'fussball', 'kochen', 'reisen', 'gaming', 'musik', 'mode', 'technik', 'politik', 'garten', 'kunst',
  'fitness', 'buecher', 'film', 'tiere', 'finanzen', 'autos', 'wandern', 'fotografie', 'kaffee', 'wissenschaft',
];

export const INTEREST_LABELS: Record<string, string> = {
  fussball: 'Fußball', kochen: 'Kochen', reisen: 'Reisen', gaming: 'Gaming', musik: 'Musik', mode: 'Mode',
  technik: 'Technik', politik: 'Politik', garten: 'Garten', kunst: 'Kunst', fitness: 'Fitness', buecher: 'Bücher',
  film: 'Filme', tiere: 'Tiere', finanzen: 'Finanzen', autos: 'Autos', wandern: 'Wandern', fotografie: 'Fotografie',
  kaffee: 'Kaffee', wissenschaft: 'Wissenschaft',
};

/** Branchen fiktiver Firmen (Branchenvorlagen aus Etappe 7 nutzen dieselben IDs) */
export const INDUSTRIES: { id: string; label: string; suffixes: string[] }[] = [
  { id: 'steuer', label: 'Steuerkanzlei', suffixes: ['Steuerberatung', 'Steuerkanzlei', '& Partner'] },
  { id: 'gastro', label: 'Restaurant', suffixes: ['Wirtshaus', 'Bistro', 'Küche', 'Speisehaus'] },
  { id: 'hotel', label: 'Hotel', suffixes: ['Hotel', 'Herberge', 'Residenz'] },
  { id: 'beratung', label: 'Beratung', suffixes: ['Consulting', 'Beratung', 'Strategie'] },
  { id: 'it', label: 'IT', suffixes: ['Software', 'Systems', 'Digital', 'Labs'] },
  { id: 'handel', label: 'Handel', suffixes: ['Markt', 'Kontor', 'Warenhaus'] },
  { id: 'medien', label: 'Medien', suffixes: ['Medien', 'Verlag', 'Studios'] },
  { id: 'telekom', label: 'Telekommunikation', suffixes: ['Mobil', 'Netz', 'Funk'] },
  { id: 'mode', label: 'Mode', suffixes: ['Atelier', 'Moden', 'Kollektiv'] },
  { id: 'energie', label: 'Energie', suffixes: ['Energie', 'Stadtwerke', 'Strom'] },
];

export const COMPANY_WORDS = [
  'Nordlicht', 'Brückenstein', 'Kiefernhain', 'Sonnwend', 'Blauwal', 'Eichenhof', 'Funkturm', 'Glasperle', 'Hafenkran',
  'Kupferkessel', 'Lindenblatt', 'Mondschein', 'Nebelhorn', 'Ostwind', 'Pappelweg', 'Quellgrund', 'Rotfuchs', 'Silberfisch',
  'Taubenschlag', 'Uferweg', 'Wolkenbruch', 'Zinnober', 'Ahornblatt', 'Bernstein', 'Dachsbau', 'Elbsand', 'Fichtenzweig',
  'Graupel', 'Heidekraut', 'Inselblick', 'Kranich', 'Leuchtfeuer', 'Mühlstein', 'Nussknacker', 'Ochsenauge', 'Pfefferkorn',
  'Regenbogen', 'Seestern', 'Tannenzapfen', 'Wiesengrund', 'Zaunkönig', 'Abendrot', 'Birkenhain', 'Dünenweg',
];
