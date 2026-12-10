/**
 * Avatar-Katalog als Daten. Jedes Teil hat ID, Slot, Name, Preis (Cent,
 * Kauf ab Etappe 6) und Grafik (Vektorpfade im Koordinatensystem 0–100).
 * Neue Teile werden einfach hier ergänzt; der Renderer ist datengetrieben.
 *
 * Farb-Platzhalter in Teilen:
 *   'skin' / 'skinShade'  → Hautton
 *   'hair' / 'hairDark'   → Haarfarbe
 *   'base' / 'dark' / 'light' → Kleidungsfarbe (und Abstufungen)
 *   '#rrggbb'             → feste Farbe
 */
import type { Cents } from '../core/types';

export type AvatarSlot = 'haut' | 'gesicht' | 'frisur' | 'kleidung' | 'brille' | 'schmuck';

export interface ArtPart {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  opacity?: number;
}

export interface AvatarItem {
  id: string;
  slot: AvatarSlot;
  name: string;
  price: Cents;
  /** Gehört zur Grundauswahl (kostenlos, im Inventar ab Start) */
  starter: boolean;
  /** Ebenen hinter dem Körper (z. B. lange Haare) */
  back?: ArtPart[];
  /** Ebenen vor dem Kopf */
  front?: ArtPart[];
  /** Nur für Haut: Farben */
  skin?: { base: string; shade: string };
}

export interface ColorOption {
  id: string;
  name: string;
  hex: string;
}

/** Kreis als Pfad (für datengetriebene Formen) */
export const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

export const HAIR_COLORS: ColorOption[] = [
  { id: 'schwarz', name: 'Schwarz', hex: '#221c1a' },
  { id: 'dunkelbraun', name: 'Dunkelbraun', hex: '#4a2f22' },
  { id: 'braun', name: 'Braun', hex: '#7d4c2b' },
  { id: 'blond', name: 'Blond', hex: '#d8b064' },
  { id: 'rot', name: 'Rot', hex: '#a9452a' },
  { id: 'grau', name: 'Grau', hex: '#a2a2a2' },
  { id: 'blau', name: 'Blau', hex: '#3d68c9' },
  { id: 'rosa', name: 'Rosa', hex: '#d56c9e' },
];

export const OUTFIT_COLORS: ColorOption[] = [
  { id: 'nachtblau', name: 'Nachtblau', hex: '#263a5e' },
  { id: 'tanne', name: 'Tanne', hex: '#2f6b4f' },
  { id: 'ziegel', name: 'Ziegel', hex: '#b8553a' },
  { id: 'senf', name: 'Senf', hex: '#d1a23a' },
  { id: 'flieder', name: 'Flieder', hex: '#8a6cc4' },
  { id: 'grau', name: 'Grau', hex: '#6f7682' },
  { id: 'weiss', name: 'Weiß', hex: '#e9e6e0' },
  { id: 'schwarz', name: 'Schwarz', hex: '#26272b' },
];

export const BACKGROUND_COLORS: ColorOption[] = [
  { id: 'himmel', name: 'Himmel', hex: '#bcd7f2' },
  { id: 'minze', name: 'Minze', hex: '#bfe6d3' },
  { id: 'pfirsich', name: 'Pfirsich', hex: '#f6d2bd' },
  { id: 'lavendel', name: 'Lavendel', hex: '#d9cff2' },
  { id: 'sonne', name: 'Sonne', hex: '#f7e3a1' },
  { id: 'rose', name: 'Rosé', hex: '#f2c6d3' },
  { id: 'salbei', name: 'Salbei', hex: '#cfd9c3' },
  { id: 'stein', name: 'Stein', hex: '#d6d6dc' },
];

const SKINS: AvatarItem[] = [
  { id: 'haut-1', slot: 'haut', name: 'Hell', price: 0, starter: true, skin: { base: '#f5d3b5', shade: '#e3b896' } },
  { id: 'haut-2', slot: 'haut', name: 'Mittel', price: 0, starter: true, skin: { base: '#dfa97f', shade: '#c98f66' } },
  { id: 'haut-3', slot: 'haut', name: 'Bronze', price: 0, starter: true, skin: { base: '#b57749', shade: '#9a6038' } },
  { id: 'haut-4', slot: 'haut', name: 'Dunkel', price: 0, starter: true, skin: { base: '#76472a', shade: '#5f3820' } },
];

const ink = '#2a2220';
const FACES: AvatarItem[] = [
  {
    id: 'gesicht-freundlich', slot: 'gesicht', name: 'Freundlich', price: 0, starter: true,
    front: [
      { d: circle(43, 44, 2.2), fill: ink },
      { d: circle(57, 44, 2.2), fill: ink },
      { d: 'M39 38.5 Q43 36.5 47 38.5', stroke: 'hairDark', width: 1.6 },
      { d: 'M53 38.5 Q57 36.5 61 38.5', stroke: 'hairDark', width: 1.6 },
      { d: 'M44 54 Q50 59 56 54', stroke: ink, width: 1.8 },
    ],
  },
  {
    id: 'gesicht-froh', slot: 'gesicht', name: 'Fröhlich', price: 0, starter: true,
    front: [
      { d: 'M40 45 Q43 41.5 46 45', stroke: ink, width: 1.8 },
      { d: 'M54 45 Q57 41.5 60 45', stroke: ink, width: 1.8 },
      { d: 'M39 37.5 Q43 35 47 37.5', stroke: 'hairDark', width: 1.6 },
      { d: 'M53 37.5 Q57 35 61 37.5', stroke: 'hairDark', width: 1.6 },
      { d: 'M43 52 Q50 61 57 52 Z', fill: '#7a2e2e' },
      { d: circle(39, 50, 2.6), fill: '#e98b8b', opacity: 0.35 },
      { d: circle(61, 50, 2.6), fill: '#e98b8b', opacity: 0.35 },
    ],
  },
  {
    id: 'gesicht-ruhig', slot: 'gesicht', name: 'Gelassen', price: 0, starter: true,
    front: [
      { d: 'M40.5 44.5 Q43 43 45.5 44.5 Q43 46.2 40.5 44.5 Z', fill: ink },
      { d: 'M54.5 44.5 Q57 43 59.5 44.5 Q57 46.2 54.5 44.5 Z', fill: ink },
      { d: 'M39 39 L47 38.4', stroke: 'hairDark', width: 1.7 },
      { d: 'M53 38.4 L61 39', stroke: 'hairDark', width: 1.7 },
      { d: 'M45 55 L55 55', stroke: ink, width: 1.8 },
    ],
  },
  {
    id: 'gesicht-verschmitzt', slot: 'gesicht', name: 'Verschmitzt', price: 0, starter: true,
    front: [
      { d: circle(43, 44.5, 2.4), fill: ink },
      { d: circle(57, 44.5, 2.4), fill: ink },
      { d: circle(43.8, 43.7, 0.8), fill: '#ffffff' },
      { d: circle(57.8, 43.7, 0.8), fill: '#ffffff' },
      { d: 'M39 38 Q43 37 47 39', stroke: 'hairDark', width: 1.6 },
      { d: 'M53 37 Q57 35.5 61 37', stroke: 'hairDark', width: 1.6 },
      { d: 'M44 54.5 Q50 56.5 56.5 52.5', stroke: ink, width: 1.8 },
    ],
  },
];

const HAIRS: AvatarItem[] = [
  {
    id: 'frisur-kurz', slot: 'frisur', name: 'Kurzhaar', price: 1500, starter: true,
    front: [{ d: 'M31 42 C29.5 25 39 18 50 18 C61 18 70.5 25 69 42 C67 34 61 29.5 50 29.5 C39 29.5 33 34 31 42 Z', fill: 'hair' }],
  },
  {
    id: 'frisur-scheitel', slot: 'frisur', name: 'Seitenscheitel', price: 1800, starter: true,
    front: [{ d: 'M30.5 45 C28 24 41 16.5 52 17 C63 17.5 72 25 69.5 44 C68 36 65 31 60 28.5 C52 33 41 33.5 33 36 C31.5 39 31 42 30.5 45 Z', fill: 'hair' }],
  },
  {
    id: 'frisur-lang', slot: 'frisur', name: 'Lang und glatt', price: 2400, starter: true,
    back: [{ d: 'M27.5 44 C27.5 22 39 15 50 15 C61 15 72.5 22 72.5 44 L75 84 L25 84 Z', fill: 'hair' }],
    front: [{ d: 'M30.5 46 C29.5 25 39.5 18 50 18 C60.5 18 70.5 25 69.5 46 C65 33 57 27.5 47 29.5 C40 31 34 37 30.5 46 Z', fill: 'hair' }],
  },
  {
    id: 'frisur-locken', slot: 'frisur', name: 'Locken', price: 2600, starter: true,
    back: [{ d: `${circle(33, 40, 7)} ${circle(67, 40, 7)} ${circle(31, 50, 6)} ${circle(69, 50, 6)}`, fill: 'hair' }],
    front: [
      {
        d: `${circle(36, 31, 7.5)} ${circle(45, 25, 8)} ${circle(55, 25, 8)} ${circle(64, 31, 7.5)} ${circle(50, 22, 7)} ${circle(32, 39, 5.5)} ${circle(68, 39, 5.5)}`,
        fill: 'hair',
      },
    ],
  },
  {
    id: 'frisur-dutt', slot: 'frisur', name: 'Dutt', price: 2000, starter: true,
    back: [{ d: circle(50, 15, 8.5), fill: 'hair' }],
    front: [{ d: 'M31 43 C29.5 24 40 19 50 19 C60 19 70.5 24 69 43 C66 32 59 27 50 27 C41 27 34 32 31 43 Z', fill: 'hair' }],
  },
  {
    id: 'frisur-stoppel', slot: 'frisur', name: 'Stoppeln', price: 900, starter: true,
    front: [{ d: 'M32 38 C32 26 40 21.5 50 21.5 C60 21.5 68 26 68 38 C64 31 58 28 50 28 C42 28 36 31 32 38 Z', fill: 'hair', opacity: 0.75 }],
  },
  {
    id: 'frisur-zopf', slot: 'frisur', name: 'Pferdeschwanz', price: 2200, starter: true,
    back: [{ d: 'M62 26 C78 26 80 46 76 62 C74 70 70 72 68 70 C72 58 72 42 64 34 Z', fill: 'hair' }],
    front: [{ d: 'M31 44 C29.5 24 40 18.5 50 18.5 C60 18.5 70.5 24 69 44 C67 33 61 28 50 28 C41 28 34 33 31 44 Z', fill: 'hair' }],
  },
  {
    id: 'frisur-bob', slot: 'frisur', name: 'Bob', price: 2300, starter: true,
    back: [{ d: 'M28.5 44 C28.5 21 39.5 16 50 16 C60.5 16 71.5 21 71.5 44 L72 63 C68 65 64 64 62 63 L38 63 C36 64 32 65 28 63 Z', fill: 'hair' }],
    front: [{ d: 'M30.5 47 C29 25 39 18.5 50 18.5 C61 18.5 71 25 69.5 47 C68 38 66 33 63 31 C55 34 45 34 37 31 C34 33 32 38 30.5 47 Z', fill: 'hair' }],
  },
];

const shoulders = 'M18 100 C18 82 31 73.5 50 73.5 C69 73.5 82 82 82 100 Z';
const OUTFITS: AvatarItem[] = [
  {
    id: 'kleidung-shirt', slot: 'kleidung', name: 'T-Shirt', price: 1900, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M42.5 73.8 Q50 81 57.5 73.8 Z', fill: 'skin' },
    ],
  },
  {
    id: 'kleidung-hoodie', slot: 'kleidung', name: 'Kapuzenpulli', price: 3900, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M36 75 C40 84 60 84 64 75 C60 79 40 79 36 75 Z', fill: 'dark' },
      { d: 'M46.5 80 L46 90 M53.5 80 L54 90', stroke: 'light', width: 1.3 },
    ],
  },
  {
    id: 'kleidung-hemd', slot: 'kleidung', name: 'Hemd', price: 3400, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M43 73.5 L50 82 L45 85 L40 75.5 Z M57 73.5 L50 82 L55 85 L60 75.5 Z', fill: 'light' },
      { d: 'M50 82 L50 100', stroke: 'dark', width: 0.9 },
      { d: `${circle(50, 88, 0.8)} ${circle(50, 95, 0.8)}`, fill: 'dark' },
    ],
  },
  {
    id: 'kleidung-blazer', slot: 'kleidung', name: 'Blazer', price: 7900, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M43 74 L50 92 L57 74 Q50 77 43 74 Z', fill: '#f1efe9' },
      { d: 'M41.5 74.5 L50 93 L44 100 L36 76.5 Z M58.5 74.5 L50 93 L56 100 L64 76.5 Z', fill: 'dark' },
    ],
  },
  {
    id: 'kleidung-rollkragen', slot: 'kleidung', name: 'Rollkragen', price: 4400, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M42 66 L58 66 L59 76 Q50 79 41 76 Z', fill: 'dark' },
    ],
  },
  {
    id: 'kleidung-sportjacke', slot: 'kleidung', name: 'Sportjacke', price: 4900, starter: true,
    front: [
      { d: shoulders, fill: 'base' },
      { d: 'M43 73.5 Q50 78 57 73.5 L56 77 Q50 80 44 77 Z', fill: 'light' },
      { d: 'M50 78 L50 100', stroke: 'light', width: 1.4 },
      { d: 'M24 90 L30 79 M76 90 L70 79', stroke: 'light', width: 2.2 },
    ],
  },
];

const GLASSES: AvatarItem[] = [
  {
    id: 'brille-rund', slot: 'brille', name: 'Runde Brille', price: 2900, starter: true,
    front: [{ d: `${circle(43, 44.5, 5)} ${circle(57, 44.5, 5)} M48 44.2 Q50 43 52 44.2 M38 44 L33 42.5 M62 44 L67 42.5`, stroke: '#2c2c30', width: 1.3 }],
  },
  {
    id: 'brille-eckig', slot: 'brille', name: 'Eckige Brille', price: 2900, starter: true,
    front: [{ d: 'M37 40.5 H48 V48.5 H37 Z M52 40.5 H63 V48.5 H52 Z M48 43.5 H52 M37 42 L33 41 M63 42 L67 41', stroke: '#2c2c30', width: 1.5 }],
  },
  {
    id: 'brille-sonne', slot: 'brille', name: 'Sonnenbrille', price: 3900, starter: true,
    front: [{ d: 'M36.5 41 H48.5 Q48.5 49.5 42.5 49.5 Q36.5 49.5 36.5 41 Z M51.5 41 H63.5 Q63.5 49.5 57.5 49.5 Q51.5 49.5 51.5 41 Z M48.5 42.5 H51.5', fill: '#23262d', stroke: '#23262d', width: 1.1 }],
  },
];

const JEWELRY: AvatarItem[] = [
  {
    id: 'schmuck-ohrringe', slot: 'schmuck', name: 'Creolen', price: 4900, starter: true,
    front: [{ d: `${circle(31.5, 53, 2.4)} ${circle(68.5, 53, 2.4)}`, stroke: '#d4a93a', width: 1.2 }],
  },
  {
    id: 'schmuck-kette', slot: 'schmuck', name: 'Halskette', price: 5900, starter: true,
    front: [
      { d: 'M41 75 Q50 86 59 75', stroke: '#d4a93a', width: 1.1 },
      { d: circle(50, 82.6, 1.7), fill: '#d4a93a' },
    ],
  },
  {
    id: 'schmuck-stirnband', slot: 'schmuck', name: 'Stirnband', price: 1900, starter: true,
    front: [{ d: 'M31 33 Q50 23 69 33 L68.5 37 Q50 27.5 31.5 37 Z', fill: '#e2574c' }],
  },
];

export const AVATAR_ITEMS: AvatarItem[] = [...SKINS, ...FACES, ...HAIRS, ...OUTFITS, ...GLASSES, ...JEWELRY];

export const SLOT_LABELS: Record<AvatarSlot, string> = {
  haut: 'Hautton',
  gesicht: 'Gesicht',
  frisur: 'Frisur',
  kleidung: 'Kleidung',
  brille: 'Brille',
  schmuck: 'Schmuck',
};

export function itemsForSlot(slot: AvatarSlot): AvatarItem[] {
  return AVATAR_ITEMS.filter((i) => i.slot === slot);
}

export function itemById(id: string | null | undefined): AvatarItem | undefined {
  return id ? AVATAR_ITEMS.find((i) => i.id === id) : undefined;
}
