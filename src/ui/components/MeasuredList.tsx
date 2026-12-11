/**
 * Virtualisierte Liste mit unterschiedlich hohen Zeilen (z. B. Beitragskarten).
 * Zeilen starten mit einer Schätzhöhe und werden nach dem Zeichnen gemessen.
 * Ändert sich eine Zeile oberhalb des sichtbaren Bereichs, wird die
 * Scrollposition ausgeglichen, damit nichts springt.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface MeasuredListHandle {
  el: HTMLDivElement | null;
  toTop(): void;
}

function MeasuredRow({ id, top, onSize, children }: { id: string; top: number; onSize: (id: string, h: number) => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    onSize(id, el.offsetHeight);
    const ro = new ResizeObserver(() => onSize(id, el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [id]);
  return (
    <div ref={ref} class="mrow" style={{ position: 'absolute', left: 0, right: 0, top }}>
      {children}
    </div>
  );
}

export function MeasuredList<T>({ items, keyOf, estimate, render, header, footer, overscan = 900, handle, onScroll, class: cls }: {
  items: T[];
  keyOf: (item: T) => string;
  estimate: (item: T) => number;
  render: (item: T, index: number) => ComponentChildren;
  header?: ComponentChildren;
  footer?: ComponentChildren;
  overscan?: number;
  handle?: (h: MeasuredListHandle) => void;
  onScroll?: (top: number) => void;
  class?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const heights = useRef(new Map<string, number>());
  const [, setVer] = useState(0);
  const [scroll, setScroll] = useState(0);
  const [viewH, setViewH] = useState(800);
  const [headerH, setHeaderH] = useState(0);
  const pending = useRef(0);
  const offsetsRef = useRef<{ keys: string[]; offsets: number[] }>({ keys: [], offsets: [] });

  // Versatz jeder Zeile (gemessen oder geschätzt)
  const n = items.length;
  const offsets = new Array<number>(n + 1);
  const keys = new Array<string>(n);
  offsets[0] = 0;
  for (let i = 0; i < n; i++) {
    const k = keyOf(items[i]);
    keys[i] = k;
    offsets[i + 1] = offsets[i] + (heights.current.get(k) ?? estimate(items[i]));
  }
  offsetsRef.current = { keys, offsets };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      setViewH(el.clientHeight || 800);
      setHeaderH(headerRef.current?.offsetHeight ?? 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (headerRef.current) ro.observe(headerRef.current);
    handle?.({
      el,
      toTop: () => {
        el.scrollTop = 0;
        setScroll(0);
      },
    });
    return () => ro.disconnect();
  }, []);

  const onSize = (id: string, h: number) => {
    // Unsichtbare Zeilen (z. B. in einem ausgeblendeten Tab) messen 0 – dann bei der Schätzung bleiben
    if (h <= 0) return;
    const old = heights.current.get(id);
    if (old === h) return;
    heights.current.set(id, h);
    const el = ref.current;
    const { keys: ks, offsets: os } = offsetsRef.current;
    const idx = ks.indexOf(id);
    if (el && idx >= 0) {
      const delta = h - (old ?? os[idx + 1] - os[idx]);
      // Zeile liegt komplett über dem sichtbaren Bereich → Position halten
      if (delta && headerH + os[idx + 1] <= el.scrollTop) el.scrollTop += delta;
    }
    if (!pending.current) {
      pending.current = requestAnimationFrame(() => {
        pending.current = 0;
        setVer((v) => v + 1);
      });
    }
  };

  const top = Math.max(0, scroll - headerH - overscan);
  const bottom = scroll - headerH + viewH + overscan;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (offsets[mid + 1] <= top) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < n && offsets[end] < bottom) end++;
  const rows = [];
  for (let i = lo; i < end; i++) {
    rows.push(
      <MeasuredRow key={keys[i]} id={keys[i]} top={offsets[i]} onSize={onSize}>
        {render(items[i], i)}
      </MeasuredRow>,
    );
  }
  return (
    <div
      class={'vlist scroll ' + (cls ?? '')}
      ref={ref}
      onScroll={(e) => {
        const t = (e.target as HTMLDivElement).scrollTop;
        setScroll(t);
        onScroll?.(t);
      }}
    >
      {header && <div ref={headerRef}>{header}</div>}
      <div style={{ height: offsets[n], position: 'relative' }}>{rows}</div>
      {footer}
    </div>
  );
}
