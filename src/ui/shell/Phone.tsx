/** Das simulierte Handy: Statusleiste, Homescreen, Apps, Navigation, Overlays */
import { useEffect, useRef } from 'preact/hooks';
import { useGame, useToast } from '../hooks';
import { host } from '../host';
import { nav, useNav } from '../nav';
import { exitApp, onBackButton, tap } from '../platform/device';
import { AppHost } from './AppHost';
import { HomeScreen } from './HomeScreen';
import { Banner, NotificationCenter } from './Notifications';
import { StatusBar } from './StatusBar';
import { Switcher } from './Switcher';

function NavBar() {
  const start = useRef<number | null>(null);
  return (
    <nav
      class="navbar"
      onPointerDown={(e) => (start.current = e.clientY)}
      onPointerUp={(e) => {
        // Home-Geste: vom unteren Rand nach oben wischen
        if (start.current !== null && start.current - e.clientY > 30) {
          tap();
          nav.goHome();
        }
        start.current = null;
      }}
    >
      <button class="nav-btn" aria-label="Zurück" onClick={() => { tap(); nav.back(); }}>
        <svg width="20" height="20" viewBox="0 0 20 20"><path d="M13 3L6 10l7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button class="nav-btn nav-home" aria-label="Home" onClick={() => { tap(); nav.goHome(); }}>
        <span class="home-pill" />
      </button>
      <button class="nav-btn" aria-label="Zuletzt benutzte Apps" onClick={() => { tap(); nav.setOverlay(nav.get().overlay === 'wechsler' ? 'keins' : 'wechsler'); }}>
        <svg width="18" height="18" viewBox="0 0 18 18"><rect x="3" y="3" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2" /></svg>
      </button>
    </nav>
  );
}

function Toast() {
  const t = useToast();
  return t ? <div class="toast" key={t.id}>{t.text}</div> : null;
}

function CatchUpOverlay() {
  useGame();
  const c = host.catchUp;
  if (!c) return null;
  const pct = Math.round((c.done / Math.max(1, c.total)) * 100);
  return (
    <div class="catchup">
      <div class="catchup-card">
        <div class="catchup-title">Während du weg warst …</div>
        <div class="catchup-text">Die Welt hat sich weitergedreht. {Math.round(c.total / 60)} Spielstunden werden nachgeholt.</div>
        <div class="progress"><div style={{ width: pct + '%' }} /></div>
      </div>
    </div>
  );
}

export function Phone() {
  const n = useNav();
  useGame();
  useEffect(
    () =>
      onBackButton(() => {
        if (!nav.back()) exitApp();
      }),
    [],
  );
  const appOpen = !!n.open;
  return (
    <div class={'phone' + (appOpen ? ' app-is-open' : '')}>
      <StatusBar light={!appOpen} />
      <div class="phone-body">
        <HomeScreen />
        <AppHost />
      </div>
      <NavBar />
      <Banner />
      <NotificationCenter />
      <Switcher />
      <CatchUpOverlay />
      <Toast />
    </div>
  );
}
