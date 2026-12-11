/** Funkel – Profile, Follower-Listen, Anfragen, Konten */
import { useMemo, useState } from 'preact/hooks';
import { FUNKEL } from '../../../config/funkel';
import { INTEREST_LABELS } from '../../../content/de/names';
import type { ScreenProps } from '../../../ui/appRegistry';
import { Button, Confirm, Empty, Header, IconButton, Img, Sheet, TextField, Toggle } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { canSeeAccount, followerCount, followersOf, followingCount, follows, handleError, isBlocked, isMuted, isPlayerAccount, mutuals, playerAccounts } from '../accounts';
import { profilePosts } from '../feed';
import type { FAccount, Post } from '../types';
import { AccountName, AccountPic, APP, count, go, PostCard, run, useFunkel, usePostSheets, usePostImage } from './common';

function GridTile({ post }: { post: Post }) {
  const { d } = useFunkel();
  const shown = post.kind === 'weiterposten' ? d.posts.find((p) => p.id === post.ref) ?? post : post;
  const src = usePostImage(d, shown.image, false);
  return (
    <button class="fk-tile" onClick={() => { tap(); go.post(post.id); }}>
      {src && d.prefs.imagePreview ? <Img src={src} alt="" /> : <span class="fk-tile-text">{shown.title ?? shown.text.slice(0, 80)}</span>}
      {post.kind === 'weiterposten' && <span class="fk-tile-badge"><Icon name="repeat" size={12} /></span>}
    </button>
  );
}

function FollowButton({ target }: { target: string }) {
  const { sim, d, me } = useFunkel();
  if (!me || target === me.id || isPlayerAccount(d, target)) return null;
  if (isBlocked(d, me.id, target)) return <Button small kind="sekundaer" onClick={() => run(sim, 'entblocken', { target })}>Entblocken</Button>;
  if (follows(d, me.id, target)) return <Button small kind="sekundaer" onClick={() => run(sim, 'entfolgen', { target }, true)}>Gefolgt</Button>;
  if (d.requests.some((r) => r.from === me.id && r.to === target)) return <Button small kind="sekundaer" onClick={() => run(sim, 'entfolgen', { target }, true)}>Angefragt</Button>;
  return <Button small onClick={() => run(sim, 'folgen', { target })}>{follows(d, target, me.id) ? 'Zurückfolgen' : 'Folgen'}</Button>;
}

export function ProfileView({ id, own }: { id: string; own?: boolean }) {
  const { state, sim, d, me } = useFunkel();
  const acc = d.accounts[id];
  const [view, setView] = useState<'raster' | 'liste'>('raster');
  const [menu, setMenu] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const { onShare, onMenu, sheets } = usePostSheets();
  const posts = useMemo(() => (acc ? profilePosts(d, me?.id ?? null, id) : []), [id, me?.id, d.posts.length, sim.version >> 4]);
  if (!acc) return <Empty icon="user" title="Profil nicht gefunden" />;
  const visible = canSeeAccount(d, me?.id ?? null, id);
  const blocked = !!me && isBlocked(d, me.id, id);
  const bot = acc.botId ? state.world.bots.find((b) => b.id === acc.botId) : undefined;
  const company = acc.companyId ? state.world.companies.find((c) => c.id === acc.companyId) : undefined;
  const mutual = me && !own ? mutuals(d, me.id, id).slice(0, 3) : [];
  const muted = !!me && isMuted(d, me.id, id);
  const mine = isPlayerAccount(d, id);
  return (
    <>
      <div class="fk-profile">
        <div class="fk-profile-top">
          <AccountPic state={state} acc={acc} size={84} />
          <div class="fk-stats">
            <div><b>{count(posts.length)}</b><span>Beiträge</span></div>
            <button onClick={() => visible && nav.push(APP, 'folgeliste', { id, art: 'follower' })}><b>{count(followerCount(d, id))}</b><span>Follower</span></button>
            <button onClick={() => visible && nav.push(APP, 'folgeliste', { id, art: 'folgt' })}><b>{count(followingCount(d, id))}</b><span>Folgt</span></button>
          </div>
        </div>
        <div class="fk-profile-name"><AccountName acc={acc} handle={false} /></div>
        <div class="fk-handle">@{acc.handle}{mine && acc.kind === 'zweit' ? ' · Zweitkonto' : ''}</div>
        {acc.bio && !(bot && acc.bio.startsWith(bot.job)) && <p class="fk-bio">{acc.bio}</p>}
        {bot && (
          <div class="fk-facts">
            <span><Icon name="work" size={14} /> {bot.job}</span>
            <div class="chips wrap">{bot.interests.map((i) => <span key={i} class="fk-interest">{INTEREST_LABELS[i] ?? i}</span>)}</div>
          </div>
        )}
        {company && <div class="fk-facts"><span><Icon name="work" size={14} /> Firmenkonto</span></div>}
        {mutual.length > 0 && (
          <div class="fk-mutual">
            <span class="fk-mutual-pics">{mutual.map((m) => <AccountPic key={m} state={state} acc={d.accounts[m]} size={20} />)}</span>
            Gefolgt von {mutual.map((m) => d.accounts[m]?.name.split(' ')[0]).join(', ')}
          </div>
        )}
        <div class="fk-profile-actions">
          {own || mine ? (
            <>
              <Button small kind="sekundaer" icon="edit" onClick={() => nav.push(APP, 'profilBearbeiten')}>Profil bearbeiten</Button>
              <Button small kind="sekundaer" icon="user" onClick={() => nav.push(APP, 'konten')}>Konten</Button>
            </>
          ) : (
            <>
              <FollowButton target={id} />
              <IconButton icon="more" label="Mehr" onClick={() => setMenu(true)} />
            </>
          )}
        </div>
      </div>
      {blocked ? (
        <Empty icon="close" title="Blockiert" text="Du hast dieses Konto blockiert." />
      ) : !visible ? (
        <Empty icon="lock" title="Dieses Konto ist privat" text="Folge dem Konto, um Beiträge zu sehen. Die Anfrage muss bestätigt werden." />
      ) : posts.length === 0 ? (
        <Empty icon="image" title="Noch keine Beiträge" />
      ) : (
        <>
          <div class="fk-view-switch">
            <button class={view === 'raster' ? 'sel' : ''} aria-label="Raster" onClick={() => setView('raster')}><Icon name="grid" /></button>
            <button class={view === 'liste' ? 'sel' : ''} aria-label="Liste" onClick={() => setView('liste')}><Icon name="list" /></button>
          </div>
          {view === 'raster' ? (
            <div class="fk-grid">{posts.slice(0, 300).map((p) => <GridTile key={p.id} post={p} />)}</div>
          ) : (
            <div class="fk-plist">{posts.slice(0, 60).map((p) => <PostCard key={p.id} post={p} onShare={onShare} onMenu={onMenu} />)}</div>
          )}
        </>
      )}
      {sheets}
      <Sheet open={menu} onClose={() => setMenu(false)} title={'@' + acc.handle}>
        <div class="fk-share">
          <button class="fk-share-opt" onClick={() => { tap(); run(sim, 'stumm', { target: id, on: !muted }); setMenu(false); }}>
            <Icon name="eyeOff" /> <span><b>{muted ? 'Stummschaltung aufheben' : 'Stummschalten'}</b><small>Beiträge nicht im Feed zeigen</small></span>
          </button>
          {me && follows(d, id, me.id) && (
            <button class="fk-share-opt" onClick={() => { tap(); run(sim, 'followerEntfernen', { target: id }); setMenu(false); }}>
              <Icon name="close" /> <span><b>Als Follower entfernen</b><small>Folgt dir danach nicht mehr</small></span>
            </button>
          )}
          <button class="fk-share-opt danger" onClick={() => { tap(); setMenu(false); blocked ? run(sim, 'entblocken', { target: id }) : setConfirmBlock(true); }}>
            <Icon name="close" /> <span><b>{blocked ? 'Entblocken' : 'Blockieren'}</b><small>{blocked ? 'Ihr könnt euch wieder sehen' : 'Ihr seht euch gegenseitig nicht mehr'}</small></span>
          </button>
        </div>
      </Sheet>
      <Confirm open={confirmBlock} danger title={`@${acc.handle} blockieren?`} text="Ihr folgt euch danach nicht mehr und seht keine Beiträge voneinander." confirm="Blockieren" onClose={() => setConfirmBlock(false)} onConfirm={() => run(sim, 'blockieren', { target: id })} />
    </>
  );
}

export function ProfileScreen({ route }: ScreenProps) {
  const { d } = useFunkel();
  const id = route.params?.id ?? d.active ?? '';
  const acc = d.accounts[id];
  return (
    <div class="app-screen fk">
      <Header title={acc ? '@' + acc.handle : 'Profil'} onBack={go.back} variant="hell" />
      <div class="scroll fk-scroll">
        <ProfileView id={id} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Follower / Folgt
export function FollowListScreen({ route }: ScreenProps) {
  const { state, sim, d, me } = useFunkel();
  const id = route.params?.id ?? '';
  const art = route.params?.art === 'folgt' ? 'folgt' : 'follower';
  const [shown, setShown] = useState(100);
  const acc = d.accounts[id];
  const ids = art === 'follower' ? followersOf(d, id) : d.following[id] ?? [];
  const extra = art === 'follower' ? Math.max(0, followerCount(d, id) - ids.length) : 0;
  return (
    <div class="app-screen fk">
      <Header title={art === 'follower' ? 'Follower' : 'Folgt'} sub={acc ? '@' + acc.handle : undefined} onBack={go.back} variant="hell" />
      <div class="scroll fk-scroll">
        {ids.slice(0, shown).map((f) => {
          const a = d.accounts[f];
          if (!a) return null;
          return (
            <div key={f} class="fk-person">
              <button class="fk-person-main" onClick={() => go.profile(f)}>
                <AccountPic state={state} acc={a} size={44} />
                <AccountName acc={a} />
              </button>
              {me && id === me.id && art === 'follower' ? <Button small kind="sekundaer" onClick={() => run(sim, 'followerEntfernen', { target: f })}>Entfernen</Button> : <FollowButton target={f} />}
            </div>
          );
        })}
        {ids.length > shown && <button class="fk-more-btn" onClick={() => setShown((s) => s + 100)}>Mehr anzeigen</button>}
        {extra > 0 && <p class="fk-hint">… und {count(extra)} weitere Follower, die still mitlesen.</p>}
        {ids.length === 0 && extra === 0 && <Empty icon="user" title={art === 'follower' ? 'Noch keine Follower' : 'Folgt noch niemandem'} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Anfragen
export function RequestsScreen() {
  const { state, sim, d, me } = useFunkel();
  const list = me ? d.requests.filter((r) => r.to === me.id) : [];
  return (
    <div class="app-screen fk">
      <Header title="Folgeanfragen" onBack={go.back} variant="hell" />
      <div class="scroll fk-scroll">
        {list.length === 0 && <Empty icon="userPlus" title="Keine offenen Anfragen" text={me?.private ? 'Neue Anfragen erscheinen hier.' : 'Dein Konto ist öffentlich – alle können dir direkt folgen.'} />}
        {list.map((r) => {
          const a = d.accounts[r.from];
          return (
            <div key={r.from} class="fk-person">
              <button class="fk-person-main" onClick={() => go.profile(r.from)}>
                <AccountPic state={state} acc={a} size={44} />
                <AccountName acc={a} />
              </button>
              <Button small onClick={() => run(sim, 'anfrageAnnehmen', { from: r.from })}>Bestätigen</Button>
              <Button small kind="sekundaer" onClick={() => run(sim, 'anfrageAblehnen', { from: r.from })}>Ablehnen</Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Profil bearbeiten
export function EditProfileScreen() {
  const { sim, d, me } = useFunkel();
  const [name, setName] = useState(me?.name ?? '');
  const [handle, setHandle] = useState(me?.handle ?? '');
  const [bio, setBio] = useState(me?.bio ?? '');
  if (!me) return null;
  const hErr = handle !== me.handle ? handleError(d, handle.trim().toLowerCase(), me.id) : null;
  return (
    <div class="app-screen fk">
      <Header title="Profil bearbeiten" onBack={go.back} variant="hell" />
      <div class="scroll content fk-form">
        <TextField label="Anzeigename" value={name} onInput={setName} maxLength={FUNKEL.nameMax} />
        <TextField label="Benutzername" value={handle} onInput={(v) => setHandle(v.toLowerCase().replace(/^@/, ''))} maxLength={FUNKEL.handleMax} error={hErr} />
        <TextField label="Bio" value={bio} onInput={setBio} maxLength={FUNKEL.bioMax} multiline />
        <div class="fk-row-toggle">
          <span>
            <b>Privates Konto</b>
            <small>Neue Follower müssen bestätigt werden; Beiträge sehen nur Follower.</small>
          </span>
          <Toggle value={me.private} onChange={(v) => run(sim, 'privat', { value: v })} label="Privates Konto" />
        </div>
        <Button full disabled={!!hErr} icon="check" onClick={() => { const r = run(sim, 'profil', { name, handle, bio }); if (r.ok) go.back(); }}>Speichern</Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Konten
export function AccountsScreen() {
  const { state, sim, d, me } = useFunkel();
  const [creating, setCreating] = useState(false);
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const mine = playerAccounts(d).filter((a) => a.kind !== 'firma');
  const err = handle ? handleError(d, handle) : null;
  const pending = (a: FAccount) => d.activity.filter((x) => x.account === a.id && x.time > (d.lastSeen[a.id] ?? 0)).length;
  return (
    <div class="app-screen fk">
      <Header title="Konten" onBack={go.back} variant="hell" />
      <div class="scroll content fk-form">
        {mine.map((a) => (
          <button key={a.id} class={'fk-account' + (a.id === me?.id ? ' sel' : '')} onClick={() => { tap(); if (a.id !== me?.id) { run(sim, 'wechseln', { id: a.id }); sim.exec(APP, 'besuch', {}); } go.back(); }}>
            <AccountPic state={state} acc={a} size={44} />
            <span class="fk-account-main">
              <AccountName acc={a} />
              <span class="fk-sub">{a.kind === 'zweit' ? 'Zweitkonto' : 'Hauptkonto'} · {count(followerCount(d, a.id))} Follower</span>
            </span>
            {a.id === me?.id ? <Icon name="check" /> : pending(a) > 0 ? <span class="fk-dot-count">{pending(a)}</span> : null}
          </button>
        ))}
        {mine.length < FUNKEL.maxPlayerAccounts && (
          <Button full kind="sekundaer" icon="plus" onClick={() => setCreating(true)}>Zweitkonto anlegen</Button>
        )}
        <Button full kind="sekundaer" icon="star" onClick={() => nav.push(APP, 'pro')}>{FUNKEL.pro.name}</Button>
        <p class="fk-hint">Jedes Konto hat eigene Follower, einen eigenen Feed und eigene Beiträge. Höchstens {FUNKEL.maxPlayerAccounts} Konten.</p>
      </div>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Zweitkonto anlegen">
        <TextField label="Benutzername" value={handle} onInput={(v) => setHandle(v.toLowerCase().replace(/^@/, ''))} maxLength={FUNKEL.handleMax} error={err} placeholder="z. B. kim.privat" />
        <TextField label="Anzeigename" value={name} onInput={setName} maxLength={FUNKEL.nameMax} />
        <Button full disabled={!handle || !!err || !name.trim()} onClick={() => { const r = run(sim, 'zweitkonto', { handle, name }); if (r.ok) { setCreating(false); setHandle(''); setName(''); } }}>Anlegen</Button>
      </Sheet>
    </div>
  );
}
