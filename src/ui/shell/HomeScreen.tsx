import { useMemo, useRef, useState } from 'preact/hooks';
import { APPS, type AppMeta } from '../../config/apps';
import { imageUrl } from '../../core/content/images';
import { formatClock, formatDateLong } from '../../core/time';
import type { MailData } from '../../apps/postfach/core';
import { Money } from '../components/ui';
import { useGame } from '../hooks';
import { AppIcon, Icon } from '../icons';
import { nav } from '../nav';
import { tap } from '../platform/device';
import { host } from '../host';

function badgeFor(app: string): number {
  const sim = host.sim;
  const mod = sim?.registry.module(app);
  return sim && mod?.badge ? mod.badge(sim.state) : 0;
}

function openFrom(app: string, el: EventTarget | null) {
  tap();
  const r = (el as HTMLElement | null)?.getBoundingClientRect();
  nav.openApp(app, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined);
}

function AppTile({ app }: { app: AppMeta }) {
  return (
    <button class="home-app" onClick={(e) => openFrom(app.id, e.currentTarget)} aria-label={app.name}>
      <AppIcon app={app.id} badge={badgeFor(app.id)} />
      <span class="home-app-name">{app.name}</span>
    </button>
  );
}

function ClockWidget() {
  const { state } = useGame();
  return (
    <div class="widget w-clock">
      <div class="w-clock-time">{formatClock(state.now)}</div>
      <div class="w-clock-date">{formatDateLong(state.now)}</div>
    </div>
  );
}

function BalanceWidget() {
  const { state } = useGame();
  const acc = state.ledger.accounts;
  const giro = acc[state.player.accounts.giro]?.balance ?? 0;
  const saved = Object.values(acc).filter((a) => a.owner === 'player' && a.kind === 'sparen' && !a.closed).reduce((s, a) => s + a.balance, 0);
  return (
    <button class="widget w-bank" onClick={(e) => openFrom('kronbank', e.currentTarget)}>
      <div class="w-head">
        <AppIcon app="kronbank" size={22} />
        <span>{state.settings.bankName}</span>
      </div>
      <div class="w-label">Girokonto</div>
      <Money cents={giro} class="w-big" />
      {saved > 0 && (
        <div class="w-small">
          Gespart: <Money cents={saved} />
        </div>
      )}
    </button>
  );
}

function MessagesWidget() {
  const { state } = useGame();
  const mails = (state.modules['postfach']?.data as MailData | undefined)?.mails ?? [];
  const unread = mails.filter((m) => m.folder === 'eingang' && !m.read);
  const latest = unread.length ? unread.reduce((a, b) => (b.time > a.time ? b : a)) : null;
  return (
    <button class="widget w-msg" onClick={(e) => openFrom('postfach', e.currentTarget)}>
      <div class="w-head">
        <Icon name="mail" size={18} />
        <span>Ungelesen</span>
      </div>
      <div class="w-count">{unread.length}</div>
      <div class="w-small ellipsis">{latest ? `${latest.fromName}: ${latest.subject}` : 'Alles gelesen'}</div>
    </button>
  );
}

export function HomeScreen() {
  const { state } = useGame();
  const [page, setPage] = useState(0);
  const pagesRef = useRef<HTMLDivElement>(null);
  const dock = APPS.filter((a) => a.place === 'dock').sort((a, b) => a.order - b.order);
  const pageCount = Math.max(...APPS.map((a) => (typeof a.place === 'number' ? a.place : 0))) + 1;
  const pages = Array.from({ length: pageCount }, (_, i) => APPS.filter((a) => a.place === i).sort((a, b) => a.order - b.order));
  const dark = state.settings.theme === 'dunkel' || (state.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const wallpaper = useMemo(() => imageUrl(dark ? 'hintergrund/nachtlicht' : 'hintergrund/morgentau'), [dark]);
  return (
    <div class="home" style={{ backgroundImage: `url("${wallpaper}")` }}>
      <div
        class="home-pages"
        ref={pagesRef}
        onScroll={(e) => {
          const el = e.target as HTMLDivElement;
          setPage(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {pages.map((apps, i) => (
          <div class="home-page" key={i}>
            {i === 0 && (
              <div class="widgets">
                <ClockWidget />
                <div class="widget-row">
                  <BalanceWidget />
                  <MessagesWidget />
                </div>
              </div>
            )}
            <div class="home-grid">
              {apps.map((a) => (
                <AppTile key={a.id} app={a} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div class="page-dots">
        {pages.map((_, i) => (
          <button
            key={i}
            class={'dot' + (i === page ? ' cur' : '')}
            aria-label={`Seite ${i + 1}`}
            onClick={() => pagesRef.current?.scrollTo({ left: i * pagesRef.current.clientWidth, behavior: 'smooth' })}
          />
        ))}
      </div>
      <div class="dock">
        {dock.map((a) => (
          <button key={a.id} class="home-app" onClick={(e) => openFrom(a.id, e.currentTarget)} aria-label={a.name}>
            <AppIcon app={a.id} badge={badgeFor(a.id)} />
          </button>
        ))}
      </div>
    </div>
  );
}
