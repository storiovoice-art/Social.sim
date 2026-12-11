/** Funkel – Social-Media-App (Oberfläche) */
import type { ComponentType } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FUNKEL } from '../../../config/funkel';
import type { AppUi, ScreenProps } from '../../../ui/appRegistry';
import { Button, TextField } from '../../../ui/components/ui';
import { AppIcon, Icon } from '../../../ui/icons';
import { nav, useNav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { handleError, isPlayerAccount } from '../accounts';
import { ActivityTab } from './activity';
import { AccountPic, APP, EmbedView, go, run, useFunkel } from './common';
import { ComposeScreen } from './compose';
import { DiscoverTab, HashtagScreen } from './discover';
import { DonationScreen, NewDonationScreen, ProScreen } from './donations';
import { SettingsScreen } from './settings';
import { FeedTab } from './feed';
import { PostScreen } from './post';
import { AccountsScreen, EditProfileScreen, FollowListScreen, ProfileView, ProfileScreen, RequestsScreen } from './profile';
import './funkel.css';

type Tab = 'feed' | 'entdecken' | 'aktivitaet' | 'profil';

// Aktiver Tab bleibt beim Wechsel zwischen Apps erhalten
const tabStore = { tab: 'feed' as Tab, listeners: new Set<() => void>() };
export function setTab(t: Tab) {
  tabStore.tab = t;
  tabStore.listeners.forEach((f) => f());
}

function Brand() {
  return (
    <span class="fk-brand">
      <AppIcon app="funkel" size={26} />
      <span>funkel</span>
    </span>
  );
}

// ------------------------------------------------------------------ Anmeldung
function Signup() {
  const { state, sim, d } = useFunkel();
  const [handle, setHandle] = useState(() => state.player.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, FUNKEL.handleMax));
  const [name, setName] = useState(state.player.name);
  const [bio, setBio] = useState('');
  const err = handle ? handleError(d, handle) : null;
  return (
    <div class="scroll content fk-signup">
      <div class="fk-hero">
        <AppIcon app="funkel" size={72} />
        <h1>Willkommen bei Funkel</h1>
        <p>Teile Bilder und Gedanken, folge Leuten aus deiner Stadt und sieh, worüber alle reden.</p>
      </div>
      <TextField label="Benutzername" value={handle} onInput={(v) => setHandle(v.toLowerCase().replace(/^@/, ''))} maxLength={FUNKEL.handleMax} error={err} suffix={<span class="fk-sub">@</span>} />
      <TextField label="Anzeigename" value={name} onInput={setName} maxLength={FUNKEL.nameMax} />
      <TextField label="Bio (optional)" value={bio} onInput={setBio} maxLength={FUNKEL.bioMax} multiline placeholder="Ein Satz über dich" />
      <div class="fk-signup-mail"><Icon name="mail" size={16} /> Registrierung mit <b>{state.player.email}</b></div>
      <Button full disabled={!handle || !!err || !name.trim()} onClick={() => run(sim, 'registrieren', { handle, name, bio })}>Konto erstellen</Button>
    </div>
  );
}

function WaitConfirm() {
  const { state, sim, me } = useFunkel();
  return (
    <div class="scroll content fk-signup">
      <div class="fk-hero">
        <span class="fk-mail-ico"><Icon name="mail" size={40} /></span>
        <h1>Fast geschafft, @{me?.handle}!</h1>
        <p>Wir haben dir eine Mail an <b>{state.player.email}</b> geschickt. Tippe dort auf „Konto bestätigen“, um Funkel freizuschalten.</p>
      </div>
      <Button full icon="inbox" onClick={() => nav.openLink({ app: 'postfach', route: 'start' })}>Postfach öffnen</Button>
      <Button full kind="text" onClick={() => run(sim, 'bestaetigungErneut')}>Mail erneut senden</Button>
    </div>
  );
}

// ------------------------------------------------------------------ Hauptbildschirm
function Root() {
  const { state, sim, d, me } = useFunkel();
  const n = useNav();
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    tabStore.listeners.add(f);
    return () => {
      tabStore.listeners.delete(f);
    };
  }, []);
  // App geöffnet → Besuch merken (für „Neu seit deinem letzten Besuch“)
  const wasOpen = useRef(false);
  useEffect(() => {
    const open = n.open === APP;
    if (open && !wasOpen.current && me?.verified) sim.exec(APP, 'besuch', {});
    wasOpen.current = open;
  }, [n.open, me?.id, me?.verified]);
  const tab = tabStore.tab;
  // Tabs werden beim ersten Öffnen gezeichnet und bleiben dann erhalten
  const mountedRef = useRef(new Set<Tab>());
  mountedRef.current.add(tab);
  const mounted = mountedRef.current;

  if (!me) return <div class="app-screen fk"><header class="fk-top"><Brand /></header><Signup /></div>;
  if (!me.verified) return <div class="app-screen fk"><header class="fk-top"><Brand /></header><WaitConfirm /></div>;

  const actCount = d.activity.filter((a) => a.account === me.id && a.time > (d.lastSeen[me.id] ?? 0)).length + d.requests.filter((r) => r.to === me.id).length;
  const select = (t: Tab) => {
    tap();
    if (t === 'aktivitaet') sim.exec(APP, 'besuch', {});
    setTab(t);
  };
  const title: Record<Tab, any> = { feed: <Brand />, entdecken: 'Entdecken', aktivitaet: 'Aktivität', profil: '@' + me.handle };
  return (
    <div class="app-screen fk">
      <header class="fk-top">
        {typeof title[tab] === 'string' ? <span class="fk-top-title">{title[tab]}</span> : title[tab]}
        <span class="fk-top-actions">
          {tab === 'profil' && <button class="icon-btn" aria-label="Konten wechseln" onClick={() => nav.push(APP, 'konten')}><Icon name="user" /></button>}
          {tab === 'profil' && <button class="icon-btn" aria-label="Einstellungen" onClick={() => nav.push(APP, 'einstellungen')}><Icon name="sliders" /></button>}
        </span>
      </header>
      <div class="fk-tabbody">
        {mounted.has('feed') && <div class={'fk-pane' + (tab === 'feed' ? '' : ' hidden')}><FeedTab visible={tab === 'feed' && n.open === APP} /></div>}
        {mounted.has('entdecken') && <div class={'fk-pane' + (tab === 'entdecken' ? '' : ' hidden')}><DiscoverTab /></div>}
        {mounted.has('aktivitaet') && <div class={'fk-pane' + (tab === 'aktivitaet' ? '' : ' hidden')}><ActivityTab /></div>}
        {mounted.has('profil') && <div class={'fk-pane scroll fk-scroll' + (tab === 'profil' ? '' : ' hidden')}><ProfileView id={me.id} own /></div>}
      </div>
      <nav class="fk-bar">
        <button class={tab === 'feed' ? 'sel' : ''} onClick={() => select('feed')}><Icon name="home" /><span>Feed</span></button>
        <button class={tab === 'entdecken' ? 'sel' : ''} onClick={() => select('entdecken')}><Icon name="search" /><span>Entdecken</span></button>
        <button class="fk-bar-post" aria-label="Posten" onClick={() => { tap(); go.compose(); }}><span><Icon name="plus" stroke={2.4} /></span></button>
        <button class={tab === 'aktivitaet' ? 'sel' : ''} onClick={() => select('aktivitaet')}>
          <Icon name="heart" /><span>Aktivität</span>
          {actCount > 0 && tab !== 'aktivitaet' && <span class="fk-bar-badge">{actCount > 99 ? '99+' : actCount}</span>}
        </button>
        <button class={tab === 'profil' ? 'sel' : ''} onClick={() => select('profil')}>
          <span class="fk-bar-pic"><AccountPic state={state} acc={me} size={24} /></span><span>Profil</span>
        </button>
      </nav>
    </div>
  );
}

/** Deep-Links mit `konto`: zuerst auf das richtige Spielerkonto wechseln */
function withAccount(Screen: ComponentType<ScreenProps>): ComponentType<ScreenProps> {
  return function Wrapped(props: ScreenProps) {
    const { sim, d } = useFunkel();
    const konto = props.route.params?.konto;
    const needSwitch = !!konto && d.active !== konto && isPlayerAccount(d, konto);
    useLayoutEffect(() => {
      if (needSwitch) sim.exec(APP, 'wechseln', { id: konto });
    }, [konto]);
    if (needSwitch) return null;
    return <Screen {...props} />;
  };
}

function AktivitaetLink() {
  // Fallback-Ziel von Deep-Links: Aktivität-Tab
  useEffect(() => {
    setTab('aktivitaet');
    nav.pop(APP);
  }, []);
  return null;
}

export const funkelUi: AppUi = {
  id: APP,
  root: 'start',
  screens: {
    start: Root,
    beitrag: withAccount(PostScreen),
    profil: withAccount(ProfileScreen),
    hashtag: HashtagScreen,
    posten: ComposeScreen,
    folgeliste: FollowListScreen,
    anfragen: withAccount(RequestsScreen),
    profilBearbeiten: EditProfileScreen,
    konten: AccountsScreen,
    spende: withAccount(DonationScreen),
    spendeNeu: NewDonationScreen,
    pro: ProScreen,
    einstellungen: SettingsScreen,
    aktivitaet: withAccount(AktivitaetLink),
  },
  embed: EmbedView,
};
