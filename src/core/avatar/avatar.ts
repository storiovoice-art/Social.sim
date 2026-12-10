/**
 * Avatar-System: schichtbasierter, datengetriebener Vektor-Renderer.
 * Reihenfolge der Schichten: Hintergrund → Haare hinten → Hals → Kleidung →
 * Schmuck (Hals) → Kopf → Gesicht → Haare vorn → Brille → Schmuck.
 * Liefert reinen SVG-Text (ohne DOM), damit Spieler und Bots überall gleich
 * aussehen und der Renderer testbar bleibt.
 */
import {
  AVATAR_ITEMS,
  BACKGROUND_COLORS,
  HAIR_COLORS,
  OUTFIT_COLORS,
  itemById,
  itemsForSlot,
  type ArtPart,
  type AvatarItem,
} from '../../config/avatarCatalog';
import type { Rng } from '../rng';
import type { AvatarConfig } from '../types';

export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))));
  r = f(r);
  g = f(g);
  b = f(b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

const colorHex = (list: { id: string; hex: string }[], id: string) => (list.find((c) => c.id === id) ?? list[0]).hex;

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: 'haut-2',
  face: 'gesicht-freundlich',
  hair: 'frisur-kurz',
  hairColor: 'braun',
  outfit: 'kleidung-shirt',
  outfitColor: 'nachtblau',
  glasses: null,
  accessory: null,
  background: 'himmel',
};

export function randomAvatar(rng: Rng, opts: { age?: number } = {}): AvatarConfig {
  const pickId = (slot: Parameters<typeof itemsForSlot>[0]) => rng.pick(itemsForSlot(slot)).id;
  const old = (opts.age ?? 30) > 58;
  return {
    skin: pickId('haut'),
    face: pickId('gesicht'),
    hair: pickId('frisur'),
    hairColor: old && rng.chance(0.7) ? 'grau' : rng.weighted(HAIR_COLORS, (c) => (c.id === 'blau' || c.id === 'rosa' ? 0.25 : c.id === 'grau' ? 0.2 : 1))!.id,
    outfit: pickId('kleidung'),
    outfitColor: rng.pick(OUTFIT_COLORS).id,
    glasses: rng.chance(old ? 0.55 : 0.25) ? pickId('brille') : null,
    accessory: rng.chance(0.25) ? pickId('schmuck') : null,
    background: rng.pick(BACKGROUND_COLORS).id,
  };
}

/** Repariert unbekannte IDs (z. B. aus alten Spielständen) */
export function sanitizeAvatar(a: Partial<AvatarConfig> | undefined): AvatarConfig {
  const out = { ...DEFAULT_AVATAR, ...(a ?? {}) };
  const ok = (id: string | null, slot: string) => id === null || AVATAR_ITEMS.some((i) => i.id === id && i.slot === slot);
  if (!ok(out.skin, 'haut')) out.skin = DEFAULT_AVATAR.skin;
  if (!ok(out.face, 'gesicht')) out.face = DEFAULT_AVATAR.face;
  if (!ok(out.hair, 'frisur')) out.hair = DEFAULT_AVATAR.hair;
  if (!ok(out.outfit, 'kleidung')) out.outfit = DEFAULT_AVATAR.outfit;
  if (!ok(out.glasses, 'brille')) out.glasses = null;
  if (!ok(out.accessory, 'schmuck')) out.accessory = null;
  return out;
}

interface Palette {
  skin: string;
  skinShade: string;
  hair: string;
  hairDark: string;
  base: string;
  dark: string;
  light: string;
}

function resolve(color: string | undefined, p: Palette): string {
  if (!color) return 'none';
  if (color.startsWith('#')) return color;
  return (p as unknown as Record<string, string>)[color] ?? color;
}

function partsSvg(parts: ArtPart[] | undefined, p: Palette): string {
  if (!parts) return '';
  return parts
    .map((part) => {
      const fill = part.fill ? resolve(part.fill, p) : 'none';
      const stroke = part.stroke ? ` stroke="${resolve(part.stroke, p)}" stroke-width="${part.width ?? 1}" stroke-linecap="round" stroke-linejoin="round"` : '';
      const op = part.opacity !== undefined ? ` opacity="${part.opacity}"` : '';
      return `<path d="${part.d}" fill="${fill}"${stroke}${op}/>`;
    })
    .join('');
}

const cache = new Map<string, string>();

export function avatarKey(a: AvatarConfig): string {
  return [a.skin, a.face, a.hair, a.hairColor, a.outfit, a.outfitColor, a.glasses ?? '-', a.accessory ?? '-', a.background].join('|');
}

/** SVG-Markup des Avatars (viewBox 0 0 100 100) */
export function renderAvatarSvg(avatar: AvatarConfig, opts: { round?: boolean; bg?: boolean } = {}): string {
  const a = sanitizeAvatar(avatar);
  const key = avatarKey(a) + (opts.round === false ? 'q' : 'r') + (opts.bg === false ? 'n' : 'b');
  const hit = cache.get(key);
  if (hit) return hit;
  const skin = itemById(a.skin)!.skin!;
  const hair = colorHex(HAIR_COLORS, a.hairColor);
  const outfit = colorHex(OUTFIT_COLORS, a.outfitColor);
  const p: Palette = {
    skin: skin.base,
    skinShade: skin.shade,
    hair,
    hairDark: shade(hair, -0.35),
    base: outfit,
    dark: shade(outfit, -0.28),
    light: shade(outfit, 0.45),
  };
  const hairItem = itemById(a.hair);
  const outfitItem = itemById(a.outfit);
  const face = itemById(a.face);
  const glasses = itemById(a.glasses);
  const acc = itemById(a.accessory);
  const bg = colorHex(BACKGROUND_COLORS, a.background);
  const clipId = 'c' + (key.length + key.charCodeAt(3));
  const round = opts.round !== false;
  const layers: string[] = [];
  if (opts.bg !== false) layers.push(round ? `<circle cx="50" cy="50" r="50" fill="${bg}"/>` : `<rect width="100" height="100" fill="${bg}"/>`);
  layers.push(partsSvg(hairItem?.back, p));
  // Hals
  layers.push(`<path d="M43.5 58 L56.5 58 L57 76 L43 76 Z" fill="${p.skinShade}"/>`);
  layers.push(partsSvg(outfitItem?.front, p));
  if (acc?.id === 'schmuck-kette') layers.push(partsSvg(acc.front, p));
  // Ohren und Kopf
  layers.push(`<ellipse cx="31.5" cy="46" rx="3.6" ry="5" fill="${p.skinShade}"/><ellipse cx="68.5" cy="46" rx="3.6" ry="5" fill="${p.skinShade}"/>`);
  layers.push(`<ellipse cx="50" cy="44" rx="18.5" ry="21.5" fill="${p.skin}"/>`);
  layers.push(`<path d="M50 46 Q48 51 50.5 51.5" fill="none" stroke="${p.skinShade}" stroke-width="1.4" stroke-linecap="round"/>`);
  layers.push(partsSvg(face?.front, p));
  layers.push(partsSvg(hairItem?.front, p));
  layers.push(partsSvg(glasses?.front, p));
  if (acc && acc.id !== 'schmuck-kette') layers.push(partsSvg(acc.front, p));
  const body = layers.join('');
  const svg = round
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="${clipId}"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#${clipId})">${body}</g></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
  if (cache.size > 800) cache.clear();
  cache.set(key, svg);
  return svg;
}

export function starterInventory(): string[] {
  return AVATAR_ITEMS.filter((i: AvatarItem) => i.starter).map((i) => i.id);
}
