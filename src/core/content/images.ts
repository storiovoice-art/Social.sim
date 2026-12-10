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
    const sym = SYMBOLS[category] ?? SYMBOLS.beitrag;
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
