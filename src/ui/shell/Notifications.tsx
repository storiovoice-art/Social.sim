import { useEffect, useRef, useState } from 'preact/hooks';
import { appMeta } from '../../config/apps';
import { SPEEDS } from '../../config/time';
import { formatClock, shortStamp, formatDateLong } from '../../core/time';
import type { Notification } from '../../core/types';
import { useGame } from '../hooks';
import { AppIcon, Icon } from '../icons';
import { host } from '../host';
import { nav, useNav } from '../nav';
import { tap } from '../platform/device';

function openNotification(n: Notification) {
  host.sim?.mutate(() => {
    n.read = true;
  });
  if (n.link) nav.openLink(n.link);
  else nav.openApp(n.app);
}

/** Banner oben bei neuen Ereignissen */
export function Banner() {
  const [items, setItems] = useState<Notification[]>([]);
  const startY = useRef<number | null>(null);
  useEffect(
    () =>
      host.onNotification((n) => {
        setItems((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 3));
      }),
    [],
  );
  const current = items[0];
  useEffect(() => {
    if (!current) return;
    const h = setTimeout(() => setItems((l) => l.slice(1)), 4200);
    return () => clearTimeout(h);
  }, [current?.id]);
  if (!current) return null;
  const m = appMeta(current.app);
  return (
    <div
      class="banner"
      key={current.id}
      onPointerDown={(e) => (startY.current = e.clientY)}
      onPointerMove={(e) => {
        if (startY.current !== null && startY.current - e.clientY > 20) {
          startY.current = null;
          setItems((l) => l.slice(1));
        }
      }}
      onClick={() => {
        tap();
        setItems((l) => l.slice(1));
        openNotification(current);
      }}
    >
      <AppIcon app={current.app} size={36} />
      <div class="banner-main">
        <div class="banner-top">
          <span>{m?.name}</span>
          <span>{formatClock(current.time)}</span>
        </div>
        <div class="banner-title ellipsis">{current.title}</div>
        <div class="banner-body ellipsis">{current.body}</div>
      </div>
    </div>
  );
}

/** Ausziehbare Benachrichtigungszentrale mit Schnelleinstellungen */
export function NotificationCenter() {
  const n = useNav();
  const { state, sim } = useGame();
  const open = n.overlay === 'zentrale';
  const startY = useRef<number | null>(null);
  const list = state.notifications;
  const speedIdx = SPEEDS.findIndex((s) => s.id === state.settings.speed);
  const paused = state.settings.speed === 'pause';
  const lastSpeed = useRef(state.settings.speed === 'pause' ? 'normal' : state.settings.speed);
  if (!paused) lastSpeed.current = state.settings.speed;
  const setSpeed = (id: string) => sim.mutate((c) => (c.state.settings.speed = id));
  const dark = state.settings.theme === 'dunkel';
  return (
    <div class={'center-layer' + (open ? ' open' : '')} onClick={() => nav.setOverlay('keins')}>
      <div
        class="center"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => (startY.current = e.clientY)}
        onPointerMove={(e) => {
          if (startY.current !== null && startY.current - e.clientY > 60) {
            startY.current = null;
            nav.setOverlay('keins');
          }
        }}
        onPointerUp={() => (startY.current = null)}
      >
        <div class="center-head">
          <div class="center-clock">{formatClock(state.now)}</div>
          <div class="center-date">{formatDateLong(state.now)}</div>
        </div>
        <div class="tiles">
          <button class={'tile' + (paused ? ' on' : '')} onClick={() => { tap(); setSpeed(paused ? lastSpeed.current : 'pause'); }}>
            <Icon name={paused ? 'play' : 'pause'} />
            <span>{paused ? 'Weiter' : 'Pause'}</span>
          </button>
          <button
            class="tile"
            onClick={() => {
              tap();
              const next = SPEEDS[Math.max(1, (speedIdx + 1) % SPEEDS.length)];
              setSpeed(next.id);
            }}
          >
            <Icon name="fast" />
            <span>{paused ? 'Tempo' : SPEEDS[speedIdx]?.label}</span>
          </button>
          <button class={'tile' + (dark ? ' on' : '')} onClick={() => { tap(); sim.mutate((c) => (c.state.settings.theme = dark ? 'hell' : 'dunkel')); }}>
            <Icon name={dark ? 'moon' : 'sun'} />
            <span>{dark ? 'Dunkel' : 'Hell'}</span>
          </button>
          <button
            class={'tile' + (state.settings.sound ? ' on' : '')}
            onClick={() => {
              tap();
              sim.mutate((c) => (c.state.settings.sound = !c.state.settings.sound));
              host.applyFeedbackSettings();
            }}
          >
            <Icon name="sound" />
            <span>Töne</span>
          </button>
        </div>
        <div class="center-list-head">
          <span>Benachrichtigungen</span>
          {list.length > 0 && (
            <button
              class="link-btn"
              onClick={() => {
                tap();
                sim.mutate((c) => {
                  c.state.notifications = [];
                });
              }}
            >
              Alle löschen
            </button>
          )}
        </div>
        <div class="center-list scroll">
          {list.length === 0 && <div class="center-empty">Keine Benachrichtigungen</div>}
          {list.slice(0, 60).map((x) => (
            <button
              key={x.id}
              class={'note' + (x.read ? ' read' : '')}
              onClick={() => {
                tap();
                openNotification(x);
              }}
            >
              <AppIcon app={x.app} size={34} />
              <div class="note-main">
                <div class="note-top">
                  <span class="note-app">{appMeta(x.app)?.name}</span>
                  <span class="note-time">{shortStamp(x.time, state.now)}</span>
                </div>
                <div class="note-title ellipsis">{x.title}</div>
                <div class="note-body ellipsis">{x.body}</div>
              </div>
            </button>
          ))}
        </div>
        <div class="center-grip" onClick={() => nav.setOverlay('keins')} />
      </div>
    </div>
  );
}
