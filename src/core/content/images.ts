/**
 * Bild-Manifest und Platzhalter. Jedes Bild hat eine ID („kategorie/name“)
 * und Tags. Liegt eine Datei vor, wird sie genutzt; sonst erzeugt
 * placeholderSvg() aus derselben ID immer denselben Platzhalter (Verlauf +
 * Symbol). Echte Bilder lassen sich so später einfach einlegen.
 */
import manifestJson from '../../../public/assets/images/manifest.json';
import { hash32 } from '../rng';

export interface ImageEntry {
  id: string;
  category: string;
  tags: string[];
  file: string | null;
  /** Farbton des Platzhalters (optional) */
  hue?: number;
}

export interface ImageManifest {
  version: number;
  images: ImageEntry[];
}

export const MANIFEST = manifestJson as unknown as ImageManifest;

export function imageEntry(id: string): ImageEntry | undefined {
  return MANIFEST.images.find((i) => i.id === id);
}

export function imagesByCategory(category: string): ImageEntry[] {
  return MANIFEST.images.filter((i) => i.category === category);
}

/** Bilder mit möglichst vielen passenden Tags (für spätere Inhalte) */
export function imagesByTags(category: string, tags: string[]): ImageEntry[] {
  const list = imagesByCategory(category);
  const score = (e: ImageEntry) => e.tags.filter((t) => tags.includes(t)).length;
  return list.slice().sort((a, b) => score(b) - score(a));
}

const hsl = (h: number, s: number, l: number) => `hsl(${Math.round(h) % 360},${s}%,${l}%)`;

const SYMBOLS: Record<string, string> = {
  // einfache, eigene Symbole (24er Raster)
  beitrag: 'M4 18l5-6 4 4 3-3 4 5z M15 8a2 2 0 1 0 .01 0',
  ereignis: 'M12 3l2.5 5.5 6 .6-4.5 4 1.3 5.9L12 16l-5.3 3 1.3-5.9-4.5-4 6-.6z',
  firma: 'M5 20V8l7-4 7 4v12z M10 20v-5h4v5',
};

/** Einfache Motiv-Symbole für Beitragsbilder („beitrag/<motiv>-<n>“) */
const MOTIF_SYMBOLS: Record<string, string> = {
  natur: 'M12 3l6 9h-3l4 6H5l4-6H6z M11 18h2v3h-2z',
  essen: 'M4 12h16a8 8 0 0 1-16 0z M9 4c-1 2 1 3 0 5M13 4c-1 2 1 3 0 5',
  reisen: 'M21 15l-8-3V5.5a1.5 1.5 0 0 0-3 0V12l-7 3v2l7-1.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-3.5l8 1.5z',
  sport: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 4l-3.5 2.5 1.3 4h4.4l1.3-4z',
  haustiere: 'M12 12c3 0 6 3 6 6s-3 3-6 3-6 0-6-3 3-6 6-6zM6 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm12 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  gaming: 'M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.6a2 2 0 0 1-3.4.8L15 15H9l-2.4 2.8a2 2 0 0 1-3.4-.8l-1-3.6A5 5 0 0 1 7 7zm0 3v1.5H5.5v1H7V14h1v-1.5h1.5v-1H8V10zm9 .5a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  mode: 'M8 3l4 2 4-2 5 4-3 3-1-1v12H7V9L6 10 3 7z',
  auto: 'M5 11l2-5h10l2 5h1v6h-2a2 2 0 0 1-4 0h-4a2 2 0 0 1-4 0H4v-6z',
  kunst: 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 4 0 5-1 2-3 2-4a9 9 0 0 0-9-8zM8 8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm5-2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  alltag: 'M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 9h2a2.5 2.5 0 0 1 0 5h-2z M8 3c-1 1.5 1 2 0 3.5M12 3c-1 1.5 1 2 0 3.5',
  arbeit: 'M4 8h16v11H4zM9 8V5h6v3h-2V6.5h-2V8z',
  stadt: 'M3 21V10h5V4h6v7h3V8h4v13z',
  musik: 'M9 18V5l11-2v13a3 3 0 1 1-2-2.8V7l-7 1.3V18a3 3 0 1 1-2-2.8z',
  technik: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h10V5zm4 14.5v1h2v-1z',
  buecher: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z',
  feier: 'M4 21l4-13 9 9zM14 3l1 3M19 5l-2 2M21 10l-3 1M11 5l1 1',
  selfie: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 4-7 8-7s8 3 8 7z',
};

/** Erzeugt einen Platzhalter als SVG-Text (deterministisch aus der ID) */
export function placeholderSvg(id: string, opts: { label?: string; w?: number; h?: number } = {}): string {
  const h = hash32('bild', id);
  const hue = imageEntry(id)?.hue ?? h % 360;
  const category = id.split('/')[0];
  // Hintergründe: harmonische Nachbarfarben, sonst etwas mehr Kontrast
  const hue2 = (hue + (category === 'hintergrund' ? 25 + ((h >>> 9) % 35) : 40 + ((h >>> 9) % 80))) % 360;
  const w = opts.w ?? (category === 'hintergrund' ? 540 : 256);
  const ht = opts.h ?? (category === 'hintergrund' ? 1080 : 256);
  const gid = 'g' + h.toString(36);
  let inner = '';
  if (category === 'hintergrund') {
    const blobs = [0, 1, 2, 3]
      .map((i) => {
        const hh = hash32(id, i);
        const cx = (hh % 100) / 100 * w;
        const cy = ((hh >>> 8) % 100) / 100 * ht;
        const r = 120 + ((hh >>> 16) % 200);
        return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${r}" fill="${hsl(hue + i * 12, 70, 62)}" opacity="0.22"/>`;
      })
      .join('');
    inner = `<rect width="${w}" height="${ht}" fill="url(#${gid})"/>${blobs}`;
  } else {
    const motif = category === 'beitrag' ? id.split('/')[1]?.split('-')[0] ?? '' : '';
    const sym = MOTIF_SYMBOLS[motif] ?? SYMBOLS[category] ?? SYMBOLS.beitrag;
    const label = opts.label
      ? `<text x="${w / 2}" y="${ht / 2 + w * 0.11}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${w * 0.32}" fill="rgba(255,255,255,.92)">${escapeXml(opts.label)}</text>`
      : `<g transform="translate(${w / 2 - w * 0.2} ${ht / 2 - w * 0.2}) scale(${(w * 0.4) / 24})"><path d="${sym}" fill="rgba(255,255,255,.85)"/></g>`;
    inner = `<rect width="${w}" height="${ht}" rx="${category === 'firma' ? w * 0.22 : 0}" fill="url(#${gid})"/>${label}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hsl(hue, category === 'hintergrund' ? 52 : 62, category === 'hintergrund' ? 52 : 48)}"/><stop offset="1" stop-color="${hsl(hue2, category === 'hintergrund' ? 58 : 68, category === 'hintergrund' ? 26 : 32)}"/></linearGradient></defs>${inner}</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function svgDataUrl(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** URL für ein Bild: Datei aus dem Manifest oder Platzhalter */
export function imageUrl(id: string, opts: { label?: string; base?: string } = {}): string {
  const e = imageEntry(id);
  if (e?.file) return `${opts.base ?? './assets/images/'}${e.file}`;
  return svgDataUrl(placeholderSvg(id, { label: opts.label }));
}
