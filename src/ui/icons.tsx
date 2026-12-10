/**
 * Eigenes Icon-Set (Vektor, 24er Raster, Linienstil) und App-Icons.
 * Alle Symbole sind selbst gezeichnet.
 */
import type { JSX } from 'preact';
import { appMeta } from '../config/apps';

const P: Record<string, string> = {
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M9 5l7 7-7 7',
  chevronDown: 'M5 9l7 7 7-7',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20',
  filter: 'M4 6h16M7 12h10M10 18h4',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13',
  reply: 'M10 7L5 12l5 5M5 12h9a5 5 0 0 1 5 5v1',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  inbox: 'M4 13l2.5-8h11l2.5 8v6H4zM4 13h5l1 2h4l1-2h5',
  sent: 'M4 12l16-7-6 16-3-7z M11 14l9-9',
  restore: 'M5 12a7 7 0 1 0 2-5M5 4v4h4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4',
  moon: 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 5l12 7-12 7z',
  fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  sound: 'M4 10h4l5-4v12l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  vibrate: 'M8 4h8v16H8zM4 8v8M20 8v8',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 20a8 8 0 0 1 16 0',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v6M12 7.5v.5',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 10l5-5 5 5M5 20h14',
  warning: 'M12 3l10 17H2zM12 10v4M12 17v.5',
  piggy: 'M5 11a7 6 0 0 1 12-2h2v3l-2 1v3h-2v2h-3v-2H9v2H6v-3a6 6 0 0 1-1-4zM15 9.5v.5M3 9l2 1',
  cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM6 10v4M18 10v4',
  transfer: 'M4 8h14l-3-3M20 16H6l3 3',
  repeat: 'M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3',
  gift: 'M4 10h16v4H4zM6 14h12v6H6zM12 10v10M12 10c-2-4-6-4-6-1s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z',
  invoice: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5',
  star: 'M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.2 7 19l1.2-5.6L4 9.6 9.6 9z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  bag: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  dot: 'M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  more: 'M5 12h.5M12 12h.5M19 12h.5',
  edit: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  return: 'M9 14l-4-4 4-4M5 10h10a4 4 0 0 1 0 8h-3',
  apps: 'M6 6h3v3H6zM15 6h3v3h-3zM6 15h3v3H6zM15 15h3v3h-3z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  eyeOff: 'M3 3l18 18M10.5 6.2A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.6 6.6A17 17 0 0 0 2 12s4 6 10 6a9.6 9.6 0 0 0 4.4-1',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3 2',
  globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
  palette: 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 4 0 5-1 2-3 2-4A9 9 0 0 0 12 3zM8 9.5v.5M12 7v.5M16 9.5v.5',
  sliders: 'M5 4v16M12 4v16M19 4v16M3 9h4M10 15h4M17 7h4',
  robot: 'M6 8h12v10H6zM12 4v4M9 12.5v.5M15 12.5v.5M9.5 15.5h5M4 12v3M20 12v3',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  comment: 'M5 5h14v10H10l-4 4v-4H5z',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5v.5',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5',
  hash: 'M9 4L7 20M17 4l-2 16M4 9h16M3.5 15h16',
  quote: 'M6 17c-1-3 0-7 4-9M14 17c-1-3 0-7 4-9',
  trend: 'M4 17l6-6 4 4 6-7M15 8h5v5',
  userPlus: 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6',
  text: 'M5 6h14M5 11h14M5 16h9',
  at: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm0 0v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-4 7.5',
};

export function Icon({ name, size = 22, stroke = 1.8, class: cls, style }: { name: string; size?: number; stroke?: number; class?: string; style?: JSX.CSSProperties }) {
  const d = P[name] ?? P.dot;
  return (
    <svg class={'ico ' + (cls ?? '')} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// ---------------------------------------------------------------- App-Symbole (weiß auf Farbe)
function gearPath(): string {
  const teeth = 8;
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = (Math.PI * 2 * i) / (teeth * 2);
    const r = i % 2 === 0 ? 9.2 : 7.4;
    const a1 = a - 0.16;
    const a2 = a + 0.16;
    pts.push(`${(12 + r * Math.cos(a1)).toFixed(2)},${(12 + r * Math.sin(a1)).toFixed(2)}`);
    pts.push(`${(12 + r * Math.cos(a2)).toFixed(2)},${(12 + r * Math.sin(a2)).toFixed(2)}`);
  }
  return 'M' + pts.join(' L') + 'Z';
}

const GLYPHS: Record<string, JSX.Element> = {
  plauder: (
    <g>
      <path d="M3.5 5.5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H8l-3.5 3v-3h-1a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" fill="#fff" />
      <path d="M17.5 9.5h1a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-.5v2.5l-3-2.5h-3.5a2 2 0 0 1-2-1.6h4.5a3 3 0 0 0 3-3z" fill="#fff" opacity=".7" />
    </g>
  ),
  postfach: (
    <g>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" fill="#fff" />
      <path d="M3.8 7l8.2 6 8.2-6" fill="none" stroke="var(--glyph-bg)" stroke-width="1.8" stroke-linejoin="round" />
    </g>
  ),
  funkel: (
    <g fill="#fff">
      <path d="M10 3.5l1.9 5.6 5.6 1.9-5.6 1.9L10 18.5l-1.9-5.6L2.5 11l5.6-1.9z" />
      <path d="M18 13.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" opacity=".8" />
    </g>
  ),
  kronbank: (
    <g>
      <path d="M3.5 8l4.2 3.3L12 5l4.3 6.3L20.5 8l-1.8 9.5H5.3z" fill="#f2c14e" />
      <rect x="5.3" y="18.5" width="13.4" height="2" rx="1" fill="#f2c14e" />
    </g>
  ),
  loge: (
    <g>
      <path d="M3 4h18v2.5c-2 0-3 1-3.5 3S15 13 12 13s-5-1.5-5.5-3.5S5 6.5 3 6.5z" fill="#fff" />
      <path d="M3 8c1.5 1 2.5 3 2.5 6v6H3zM21 8c-1.5 1-2.5 3-2.5 6v6H21z" fill="#fff" opacity=".85" />
      <circle cx="12" cy="17" r="2.2" fill="#f2c14e" />
    </g>
  ),
  kursfieber: (
    <g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 17l5-5 3.5 3 7.5-8" />
      <path d="M14.5 7h5v5" />
      <path d="M3.5 20.5h17" opacity=".6" />
    </g>
  ),
  werkbank: (
    <g>
      <rect x="3" y="9" width="18" height="11" rx="2" fill="#fff" />
      <path d="M8.5 9V6.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5V9" fill="none" stroke="#fff" stroke-width="2" />
      <rect x="3" y="13" width="18" height="2" fill="var(--glyph-bg)" opacity=".5" />
      <rect x="10.5" y="12" width="3" height="4" rx="1" fill="#f2c14e" />
    </g>
  ),
  aufstieg: (
    <g>
      <path d="M3 20.5v-4h4.5v-4H12v-4h4.5v-4H21v16z" fill="#fff" />
      <path d="M5 11l6-6M11 5H7.5M11 5v3.5" fill="none" stroke="#f2c14e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </g>
  ),
  einstellungen: (
    <g>
      <path d={gearPath()} fill="#fff" />
      <circle cx="12" cy="12" r="3.2" fill="var(--glyph-bg)" />
    </g>
  ),
};

export function AppIcon({ app, size = 58, badge = 0 }: { app: string; size?: number; badge?: number }) {
  const m = appMeta(app);
  const bg = m ? `linear-gradient(145deg, ${m.color2}, ${m.color})` : '#777';
  return (
    <span class="app-icon" style={{ width: size, height: size, background: bg, '--glyph-bg': m?.color ?? '#777', borderRadius: size * 0.27 } as JSX.CSSProperties}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" aria-hidden="true">
        {GLYPHS[app] ?? <circle cx="12" cy="12" r="6" fill="#fff" />}
      </svg>
      {badge > 0 && <span class="badge">{badge > 99 ? '99+' : badge}</span>}
    </span>
  );
}
