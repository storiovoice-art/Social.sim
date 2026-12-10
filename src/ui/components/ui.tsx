/** Gemeinsame UI-Bausteine */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { renderAvatarSvg } from '../../core/avatar/avatar';
import { formatCents } from '../../core/format';
import type { AvatarConfig, Cents } from '../../core/types';
import { Icon } from '../icons';
import { useBackHandler } from '../nav';
import { tap } from '../platform/device';

export function Avatar({ avatar, size = 40, ring }: { avatar: AvatarConfig; size?: number; ring?: string }) {
  const svg = useMemo(() => renderAvatarSvg(avatar), [avatar.skin, avatar.face, avatar.hair, avatar.hairColor, avatar.outfit, avatar.outfitColor, avatar.glasses, avatar.accessory, avatar.background]);
  return <span class="avatar" style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Header({ title, onBack, actions, sub, variant = 'farbig' }: { title: ComponentChildren; onBack?: () => void; actions?: ComponentChildren; sub?: ComponentChildren; variant?: 'farbig' | 'hell' }) {
  return (
    <header class={'app-header ' + variant}>
      {onBack ? (
        <button class="icon-btn" onClick={() => { tap(); onBack(); }} aria-label="Zurück">
          <Icon name="back" />
        </button>
      ) : (
        <span class="header-spacer" />
      )}
      <div class="header-title">
        <div class="t">{title}</div>
        {sub && <div class="s">{sub}</div>}
      </div>
      <div class="header-actions">{actions}</div>
    </header>
  );
}

export function Button({ children, onClick, kind = 'primaer', disabled, full, small, icon }: { children: ComponentChildren; onClick?: () => void; kind?: 'primaer' | 'sekundaer' | 'gefahr' | 'text'; disabled?: boolean; full?: boolean; small?: boolean; icon?: string }) {
  return (
    <button class={`btn ${kind}${full ? ' full' : ''}${small ? ' small' : ''}`} disabled={disabled} onClick={() => { if (!disabled) { tap(); onClick?.(); } }}>
      {icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
    </button>
  );
}

export function IconButton({ icon, onClick, label, badge }: { icon: string; onClick: () => void; label: string; badge?: number }) {
  return (
    <button class="icon-btn" onClick={() => { tap(); onClick(); }} aria-label={label} title={label}>
      <Icon name={icon} />
      {badge ? <span class="mini-badge">{badge}</span> : null}
    </button>
  );
}

export function Section({ title, children, hint }: { title?: string; children: ComponentChildren; hint?: ComponentChildren }) {
  return (
    <section class="section">
      {title && <h3 class="section-title">{title}</h3>}
      <div class="card">{children}</div>
      {hint && <p class="section-hint">{hint}</p>}
    </section>
  );
}

export function Row({ icon, iconColor, title, sub, right, onClick, chevron, lead }: { icon?: string; iconColor?: string; title: ComponentChildren; sub?: ComponentChildren; right?: ComponentChildren; onClick?: () => void; chevron?: boolean; lead?: ComponentChildren }) {
  const El = onClick ? 'button' : 'div';
  return (
    <El class={'row' + (onClick ? ' clickable' : '')} onClick={onClick ? () => { tap(); onClick(); } : undefined}>
      {lead}
      {icon && (
        <span class="row-icon" style={iconColor ? { background: iconColor, color: '#fff' } : undefined}>
          <Icon name={icon} size={18} />
        </span>
      )}
      <span class="row-main">
        <span class="row-title">{title}</span>
        {sub && <span class="row-sub">{sub}</span>}
      </span>
      {right !== undefined && <span class="row-right">{right}</span>}
      {chevron && <Icon name="chevron" size={18} class="row-chev" />}
    </El>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button class={'toggle' + (value ? ' on' : '')} role="switch" aria-checked={value} aria-label={label} onClick={(e) => { e.stopPropagation(); tap(); onChange(!value); }}>
      <span class="knob" />
    </button>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div class="segmented">
      {options.map((o) => (
        <button key={o.id} class={o.id === value ? 'sel' : ''} onClick={() => { tap(); onChange(o.id); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Fünfstufiger Regler mit Beschriftung */
export function LevelSlider({ value, onChange, labels }: { value: number; onChange: (v: number) => void; labels: readonly string[] }) {
  return (
    <div class="level">
      <div class="level-track">
        {labels.map((_, i) => (
          <button key={i} class={'level-step' + (i + 1 <= value ? ' fill' : '') + (i + 1 === value ? ' cur' : '')} aria-label={labels[i]} onClick={() => { tap(); onChange(i + 1); }} />
        ))}
      </div>
      <div class="level-label">{labels[value - 1]}</div>
    </div>
  );
}

export function Money({ cents, sign, class: cls }: { cents: Cents; sign?: boolean; class?: string }) {
  return <span class={'money ' + (cents < 0 ? 'neg ' : sign && cents > 0 ? 'pos ' : '') + (cls ?? '')}>{formatCents(cents, { sign })}</span>;
}

export function Empty({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <span class="empty-icon"><Icon name={icon} size={30} /></span>
      <div class="empty-title">{title}</div>
      {text && <div class="empty-text">{text}</div>}
      {children}
    </div>
  );
}

/** Untere Schublade (Sheet). Zurück-Taste schließt sie. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ComponentChildren }) {
  useBackHandler(open, onClose);
  if (!open) return null;
  return (
    <div class="sheet-layer" onClick={onClose}>
      <div class="sheet" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-grip" />
        {title && <div class="sheet-title">{title}</div>}
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({ open, title, text, confirm, danger, onConfirm, onClose }: { open: boolean; title: string; text: ComponentChildren; confirm: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  useBackHandler(open, onClose);
  if (!open) return null;
  return (
    <div class="dialog-layer" onClick={onClose}>
      <div class="dialog" onClick={(e) => e.stopPropagation()} role="dialog">
        <div class="dialog-title">{title}</div>
        <div class="dialog-text">{text}</div>
        <div class="dialog-actions">
          <Button kind="text" onClick={onClose}>Abbrechen</Button>
          <Button kind={danger ? 'gefahr' : 'primaer'} onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
        </div>
      </div>
    </div>
  );
}

export function TextField({ label, value, onInput, placeholder, type = 'text', inputMode, maxLength, suffix, error, autoFocus, multiline }: { label?: string; value: string; onInput: (v: string) => void; placeholder?: string; type?: string; inputMode?: JSX.HTMLAttributes['inputMode']; maxLength?: number; suffix?: ComponentChildren; error?: string | null; autoFocus?: boolean; multiline?: boolean }) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) setTimeout(() => ref.current?.focus(), 250);
  }, []);
  return (
    <label class={'field' + (error ? ' has-error' : '')}>
      {label && <span class="field-label">{label}</span>}
      <span class="field-box">
        {multiline ? (
          <textarea ref={ref} value={value} placeholder={placeholder} maxLength={maxLength} rows={5} onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)} />
        ) : (
          <input ref={ref} type={type} value={value} placeholder={placeholder} inputMode={inputMode} maxLength={maxLength} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
        )}
        {suffix && <span class="field-suffix">{suffix}</span>}
      </span>
      {error && <span class="field-error">{error}</span>}
    </label>
  );
}

/**
 * Virtualisierte Liste: zeichnet nur sichtbare Zeilen. Zeilen haben feste
 * Höhen je Art (z. B. Kopfzeile 36 px, Eintrag 68 px).
 */
export function VirtualList<T>({ items, height, render, keyOf, overscan = 6, header }: { items: T[]; height: (item: T) => number; render: (item: T) => ComponentChildren; keyOf: (item: T) => string; overscan?: number; header?: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0);
  const [viewH, setViewH] = useState(800);
  const offsets = useMemo(() => {
    const o = new Array<number>(items.length + 1);
    o[0] = 0;
    for (let i = 0; i < items.length; i++) o[i + 1] = o[i] + height(items[i]);
    return o;
  }, [items]);
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setViewH(el.clientHeight || 800);
    setHeaderH(headerRef.current?.offsetHeight ?? 0);
    const ro = new ResizeObserver(() => {
      setViewH(el.clientHeight || 800);
      setHeaderH(headerRef.current?.offsetHeight ?? 0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const top = Math.max(0, scroll - headerH);
  let start = 0;
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (offsets[mid + 1] <= top) lo = mid + 1;
    else hi = mid;
  }
  start = Math.max(0, lo - overscan);
  let end = lo;
  while (end < items.length && offsets[end] < top + viewH) end++;
  end = Math.min(items.length, end + overscan);
  const total = offsets[items.length];
  return (
    <div class="vlist scroll" ref={ref} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)}>
      {header && <div ref={headerRef}>{header}</div>}
      <div style={{ height: total, position: 'relative' }}>
        {items.slice(start, end).map((it, i) => (
          <div key={keyOf(it)} class="vrow" style={{ position: 'absolute', left: 0, right: 0, top: offsets[start + i], height: height(it) }}>
            {render(it)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Platzhalter-/Manifest-Bild */
export function Img({ src, alt, class: cls, style }: { src: string; alt: string; class?: string; style?: JSX.CSSProperties }) {
  return <img class={cls} style={style} src={src} alt={alt} loading="lazy" decoding="async" draggable={false} />;
}
