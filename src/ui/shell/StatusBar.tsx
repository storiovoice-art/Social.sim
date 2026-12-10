import { useRef } from 'preact/hooks';
import { formatClock, formatDateShort, formatWeekdayShort } from '../../core/time';
import { Icon } from '../icons';
import { useGame } from '../hooks';
import { nav } from '../nav';

/** Statusleiste: Spieluhrzeit, Datum; Signal und Akku sind Dekoration. Nach unten ziehen öffnet die Zentrale. */
export function StatusBar({ light }: { light?: boolean }) {
  const { state } = useGame();
  const start = useRef<number | null>(null);
  const paused = state.settings.speed === 'pause';
  const unread = state.notifications.filter((n) => !n.read).length;
  return (
    <div
      class={'statusbar' + (light ? ' on-dark' : '')}
      onPointerDown={(e) => {
        start.current = e.clientY;
      }}
      onPointerMove={(e) => {
        if (start.current !== null && e.clientY - start.current > 24) {
          start.current = null;
          nav.setOverlay('zentrale');
        }
      }}
      onPointerUp={() => {
        if (start.current !== null) nav.setOverlay('zentrale');
        start.current = null;
      }}
    >
      <span class="sb-time">{formatClock(state.now)}</span>
      <span class="sb-date">
        {formatWeekdayShort(state.now)} {formatDateShort(state.now)}
      </span>
      {unread > 0 && <span class="sb-dot" title="Neue Benachrichtigungen" />}
      <span class="sb-fill" />
      {paused && (
        <span class="sb-pause" title="Pausiert">
          <Icon name="pause" size={14} stroke={2.6} />
        </span>
      )}
      <svg class="sb-signal" width="17" height="12" viewBox="0 0 17 12" aria-hidden="true">
        <rect x="0" y="8" width="3" height="4" rx="1" />
        <rect x="4.5" y="5.5" width="3" height="6.5" rx="1" />
        <rect x="9" y="3" width="3" height="9" rx="1" />
        <rect x="13.5" y="0" width="3" height="12" rx="1" opacity=".35" />
      </svg>
      <svg class="sb-battery" width="25" height="12" viewBox="0 0 25 12" aria-hidden="true">
        <rect x="0.75" y="0.75" width="21" height="10.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".6" />
        <rect x="2.5" y="2.5" width="14" height="7" rx="1.6" />
        <rect x="22.8" y="4" width="1.8" height="4" rx=".9" opacity=".6" />
      </svg>
    </div>
  );
}
