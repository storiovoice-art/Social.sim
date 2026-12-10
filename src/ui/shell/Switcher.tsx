import { useRef } from 'preact/hooks';
import { appMeta } from '../../config/apps';
import { AppIcon, Icon } from '../icons';
import { nav, useNav } from '../nav';
import { tap } from '../platform/device';

/** App-Wechsler: zuletzt benutzte Apps als Karten; nach oben wischen schließt */
export function Switcher() {
  const n = useNav();
  const open = n.overlay === 'wechsler';
  const startY = useRef<Record<string, number>>({});
  if (!open) return null;
  return (
    <div class="switcher" onClick={() => nav.setOverlay('keins')}>
      <div class="switcher-title">Zuletzt benutzt</div>
      {n.recents.length === 0 ? (
        <div class="switcher-empty">Keine geöffneten Apps</div>
      ) : (
        <div class="switcher-cards" onClick={(e) => e.stopPropagation()}>
          {n.recents.map((app) => {
            const m = appMeta(app)!;
            return (
              <div
                key={app}
                class="sw-card"
                onPointerDown={(e) => (startY.current[app] = e.clientY)}
                onPointerUp={(e) => {
                  const s = startY.current[app];
                  if (s !== undefined && s - e.clientY > 80) {
                    tap();
                    nav.closeRecent(app);
                  }
                  delete startY.current[app];
                }}
              >
                <div class="sw-head">
                  <AppIcon app={app} size={26} />
                  <span>{m.name}</span>
                  <button class="icon-btn small" aria-label="Schließen" onClick={(e) => { e.stopPropagation(); tap(); nav.closeRecent(app); }}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
                <button class="sw-preview" style={{ background: `linear-gradient(160deg, ${m.color2}, ${m.color})` }} onClick={() => { tap(); nav.openApp(app); }}>
                  <AppIcon app={app} size={64} />
                  <span class="sw-route">{n.stacks[app]?.length ?? 1} {(n.stacks[app]?.length ?? 1) === 1 ? 'Seite' : 'Seiten'} geöffnet</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {n.recents.length > 0 && (
        <button class="btn sekundaer switcher-clear" onClick={(e) => { e.stopPropagation(); tap(); n.recents.slice().forEach((a) => nav.closeRecent(a)); }}>
          Alle schließen
        </button>
      )}
    </div>
  );
}
