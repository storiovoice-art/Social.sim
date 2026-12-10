/** Avatar-Editor mit Live-Vorschau (Startablauf und Profil) */
import { useState } from 'preact/hooks';
import { BACKGROUND_COLORS, HAIR_COLORS, OUTFIT_COLORS, SLOT_LABELS, itemsForSlot, type AvatarSlot } from '../../config/avatarCatalog';
import type { AvatarConfig } from '../../core/types';
import { Avatar } from './ui';
import { tap } from '../platform/device';

type Tab = { id: string; label: string };
const TABS: Tab[] = [
  { id: 'haut', label: SLOT_LABELS.haut },
  { id: 'gesicht', label: SLOT_LABELS.gesicht },
  { id: 'frisur', label: SLOT_LABELS.frisur },
  { id: 'haarfarbe', label: 'Haarfarbe' },
  { id: 'kleidung', label: SLOT_LABELS.kleidung },
  { id: 'kleidfarbe', label: 'Farbe' },
  { id: 'brille', label: SLOT_LABELS.brille },
  { id: 'schmuck', label: SLOT_LABELS.schmuck },
  { id: 'hintergrund', label: 'Hintergrund' },
];

const slotKey: Record<AvatarSlot, keyof AvatarConfig> = {
  haut: 'skin',
  gesicht: 'face',
  frisur: 'hair',
  kleidung: 'outfit',
  brille: 'glasses',
  schmuck: 'accessory',
};

export function AvatarEditor({ value, onChange, inventory }: { value: AvatarConfig; onChange: (a: AvatarConfig) => void; inventory?: string[] }) {
  const [tab, setTab] = useState('haut');
  const set = (patch: Partial<AvatarConfig>) => {
    tap();
    onChange({ ...value, ...patch });
  };
  let options: { key: string; label: string; preview: AvatarConfig; selected: boolean; onPick: () => void; swatch?: string }[] = [];
  if (tab === 'haarfarbe' || tab === 'kleidfarbe' || tab === 'hintergrund') {
    const list = tab === 'haarfarbe' ? HAIR_COLORS : tab === 'kleidfarbe' ? OUTFIT_COLORS : BACKGROUND_COLORS;
    const field: keyof AvatarConfig = tab === 'haarfarbe' ? 'hairColor' : tab === 'kleidfarbe' ? 'outfitColor' : 'background';
    options = list.map((c) => ({ key: c.id, label: c.name, preview: { ...value, [field]: c.id }, selected: value[field] === c.id, onPick: () => set({ [field]: c.id } as Partial<AvatarConfig>), swatch: c.hex }));
  } else {
    const slot = tab as AvatarSlot;
    const field = slotKey[slot];
    const items = itemsForSlot(slot).filter((i) => !inventory || inventory.includes(i.id));
    options = items.map((i) => ({ key: i.id, label: i.name, preview: { ...value, [field]: i.id }, selected: value[field] === i.id, onPick: () => set({ [field]: i.id } as Partial<AvatarConfig>) }));
    if (slot === 'brille' || slot === 'schmuck') {
      options.unshift({ key: 'ohne', label: 'Ohne', preview: { ...value, [field]: null }, selected: value[field] === null, onPick: () => set({ [field]: null } as Partial<AvatarConfig>) });
    }
  }
  return (
    <div class="avatar-editor">
      <div class="ae-preview">
        <Avatar avatar={value} size={132} />
      </div>
      <div class="ae-tabs">
        {TABS.map((t) => (
          <button key={t.id} class={'chip' + (t.id === tab ? ' sel' : '')} onClick={() => { tap(); setTab(t.id); }}>
            {t.label}
          </button>
        ))}
      </div>
      <div class="ae-grid">
        {options.map((o) => (
          <button key={o.key} class={'ae-opt' + (o.selected ? ' sel' : '')} onClick={o.onPick} aria-label={o.label}>
            {o.swatch ? <span class="ae-swatch" style={{ background: o.swatch }} /> : <Avatar avatar={o.preview} size={58} />}
            <span class="ae-label">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
