/**
 * Zeigt die geöffnete App. Alle zuletzt benutzten Apps bleiben gemountet
 * (versteckt), damit ihr Zustand – Scrollposition, Eingaben, Unterseiten –
 * beim Wechseln erhalten bleibt.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { appMeta } from '../../config/apps';
import { APP_UIS } from '../appRegistry';
import { ActiveContext } from '../hooks';
import { useNav, type Route } from '../nav';
import { Placeholder } from './Placeholder';

function Screens({ app, stack, active, direction }: { app: string; stack: Route[]; active: boolean; direction: 'vor' | 'zurueck' }) {
  const ui = APP_UIS[app];
  if (!ui) return <Placeholder app={app} />;
  return (
    <>
      {stack.map((route, i) => {
        const top = i === stack.length - 1;
        const Screen = ui.screens[route.name] ?? ui.screens[ui.root];
        return (
          <ActiveContext.Provider key={route.key} value={active && top}>
            <div class={'screen' + (top ? ' top ' + (i > 0 ? 'dir-' + direction : '') : ' hidden')}>
              <Screen app={app} route={route} />
            </div>
          </ActiveContext.Provider>
        );
      })}
    </>
  );
}

export function AppHost() {
  const n = useNav();
  const [closing, setClosing] = useState<string | null>(null);
  const prevOpen = useRef<string | null>(null);
  useEffect(() => {
    if (prevOpen.current && !n.open) {
      setClosing(prevOpen.current);
      const h = setTimeout(() => setClosing(null), 220);
      prevOpen.current = n.open;
      return () => clearTimeout(h);
    }
    prevOpen.current = n.open;
  }, [n.open]);
  const origin = n.origin ? `${n.origin.x}px ${n.origin.y}px` : '50% 50%';
  return (
    <>
      {n.recents.map((app) => {
        const isOpen = n.open === app;
        const isClosing = closing === app && !isOpen;
        const m = appMeta(app);
        return (
          <div
            key={app}
            class={'app-window app-' + app + (isOpen ? ' open' : isClosing ? ' closing' : ' hidden')}
            style={{ transformOrigin: origin, '--app': m?.color, '--app2': m?.color2 } as never}
          >
            <Screens app={app} stack={n.stacks[app] ?? []} active={isOpen} direction={n.direction} />
          </div>
        );
      })}
    </>
  );
}
