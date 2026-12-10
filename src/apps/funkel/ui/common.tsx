/** Funkel – gemeinsame Bausteine der Oberfläche */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { FUNKEL, MOTIFS } from '../../../config/funkel';
import { imageUrl } from '../../../core/content/images';
import { formatDateShort } from '../../../core/time';
import type { EmbedRef, GameState } from '../../../core/types';
import type { Simulation } from '../../../core/sim';
import { Avatar, Button, Confirm, Img, Sheet } from '../../../ui/components/ui';
import { host } from '../../../ui/host';
import { toast, useGame } from '../../../ui/hooks';
import { AppIcon, Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { canSeePost, FUNKEL_ID, funkelData, isPlayerAccount, isMuted } from '../accounts';
import type { FunkelResult } from '../core';
import { postById } from '../posts';
import type { FAccount, FunkelData, Post } from '../types';

export const APP = FUNKEL_ID;

export function useFunkel() {
  const { state, sim } = useGame();
  const d = funkelData(state);
  const me = d.active ? d.accounts[d.active] ?? null : null;
  return { state, sim, d, me };
}

/** Befehl ausführen und Ergebnis kurz anzeigen */
export function run(sim: Simulation, cmd: string, payload: unknown = {}, quiet = false): FunkelResult {
  const r = sim.exec<FunkelResult>(APP, cmd, payload);
  if (r?.message && (!quiet || !r.ok)) toast(r.message);
  return r;
}

// ------------------------------------------------------------------ Navigation
export const go = {
  profile: (id: string) => nav.push(APP, 'profil', { id }),
  post: (id: string, kommentar?: string) => nav.push(APP, 'beitrag', kommentar ? { id, kommentar } : { id }),
  tag: (tag: string) => nav.push(APP, 'hashtag', { tag }),
  compose: (params: Record<string, string> = {}) => nav.push(APP, 'posten', params),
  back: () => nav.pop(APP),
};

// ------------------------------------------------------------------ Format
const compact = new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 });
export function count(n: number): string {
  return n < 10000 ? n.toLocaleString('de-DE') : compact.format(n);
}

export function timeAgo(t: number, now: number): string {
  const m = Math.max(0, now - t);
  if (m < 1) return 'jetzt';
  if (m < 60) return `${m} Min.`;
  if (m < 1440) return `${Math.floor(m / 60)} Std.`;
  if (m < 7 * 1440) return `${Math.floor(m / 1440)} T.`;
  return formatDateShort(t);
}

export const motifLabel = (id: string) => MOTIFS.find((m) => m.id === id)?.label ?? id;

// ------------------------------------------------------------------ Konten
export function AccountPic({ state, acc, size = 40 }: { state: GameState; acc: FAccount | undefined; size?: number }) {
  if (!acc) return <span class="fk-pic-empty" style={{ width: size, height: size }} />;
  if (acc.botId) {
    const b = state.world.bots.find((x) => x.id === acc.botId);
    if (b) return <Avatar avatar={b.avatar} size={size} />;
  }
  if (acc.companyId) {
    const c = state.world.companies.find((x) => x.id === acc.companyId);
    if (c) return <Img class="fk-logo" src={imageUrl(c.logo, { label: c.name[0] })} alt="" style={{ width: size, height: size }} />;
  }
  return <Avatar avatar={acc.avatar ?? state.player.avatar} size={size} />;
}

export function AccountName({ acc, handle = true }: { acc: FAccount | undefined; handle?: boolean }) {
  if (!acc) return <span class="fk-name">Unbekannt</span>;
  return (
    <span class="fk-namebox">
      <span class="fk-name ellipsis">{acc.name}</span>
      {acc.kind === 'firma' || acc.companyId ? <span class="fk-firm-tag">Firma</span> : null}
      {acc.private && <Icon name="lock" size={13} class="fk-lock" />}
      {handle && <span class="fk-handle ellipsis">@{acc.handle}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ Text mit #Tags und @Erwähnungen
const TOKEN_RE = /(#[\p{L}\p{N}_]{2,40}|@[a-z0-9_.]{3,20})/giu;

export function RichText({ text, d, class: cls }: { text: string; d: FunkelData; class?: string }) {
  const parts = useMemo(() => text.split(TOKEN_RE), [text]);
  return (
    <span class={cls}>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        if (p.startsWith('#')) {
          const tag = p.slice(1).toLowerCase();
          return <button key={i} class="fk-link" onClick={(e) => { e.stopPropagation(); tap(); go.tag(tag); }}>{p}</button>;
        }
        const h = p.slice(1).toLowerCase().replace(/[._]+$/, '');
        const acc = Object.values(d.accounts).find((a) => a.handle === h);
        if (!acc) return p;
        return <button key={i} class="fk-link" onClick={(e) => { e.stopPropagation(); tap(); go.profile(acc.id); }}>{p}</button>;
      })}
    </span>
  );
}

// ------------------------------------------------------------------ Bilder
const fullCache = new Map<string, string>();

/** Bild-URL eines Beitrags: Manifest/Platzhalter oder eigenes Bild (Vorschau oder volle Größe) */
export function usePostImage(d: FunkelData, image: string | undefined, full: boolean): string | null {
  const own = image?.startsWith('eigen:') ? image.slice(6) : null;
  const meta = own ? d.images.find((i) => i.id === own) : null;
  const [src, setSrc] = useState<string | null>(own && full ? fullCache.get(own) ?? null : null);
  useEffect(() => {
    if (!own || !full || fullCache.has(own)) return;
    let alive = true;
    host.loadImage(own).then((u) => {
      if (!u) return;
      if (fullCache.size > 30) fullCache.clear();
      fullCache.set(own, u);
      if (alive) setSrc(u);
    });
    return () => {
      alive = false;
    };
  }, [own, full]);
  if (!image) return null;
  if (!own) return imageUrl(image);
  if (full) return src ?? fullCache.get(own) ?? meta?.thumb ?? null;
  return meta?.thumb ?? null;
}

export function PostImage({ d, post, full }: { d: FunkelData; post: Post; full?: boolean }) {
  const [reveal, setReveal] = useState(false);
  const hidden = !d.prefs.imagePreview && !reveal;
  const src = usePostImage(d, post.image, !!full && !d.prefs.dataSaver || reveal);
  const own = post.image?.startsWith('eigen:') ? d.images.find((i) => 'eigen:' + i.id === post.image) : null;
  const ratio = own ? Math.max(0.6, Math.min(1.6, own.w / own.h)) : 1;
  if (hidden) {
    return (
      <button class="fk-img fk-img-hidden" style={{ aspectRatio: String(ratio) }} onClick={(e) => { e.stopPropagation(); setReveal(true); }}>
        <Icon name="image" size={28} />
        <span>Bild anzeigen</span>
      </button>
    );
  }
  return (
    <div class="fk-img" style={{ aspectRatio: String(ratio) }}>
      {src ? <Img src={src} alt={post.motifs.map(motifLabel).join(', ')} /> : <span class="fk-img-missing"><Icon name="image" size={28} /></span>}
    </div>
  );
}

// ------------------------------------------------------------------ Beitragskarte
export function PostHeader({ state, d, post, menu, label }: { state: GameState; d: FunkelData; post: Post; menu?: () => void; label?: ComponentChildren }) {
  const acc = d.accounts[post.author];
  return (
    <div class="fk-post-head">
      <button class="fk-post-who" onClick={(e) => { e.stopPropagation(); tap(); go.profile(post.author); }}>
        <AccountPic state={state} acc={acc} size={40} />
        <span class="fk-post-meta">
          <AccountName acc={acc} handle={false} />
          <span class="fk-sub ellipsis">
            {label ?? <>@{acc?.handle}</>} · {timeAgo(post.time, state.now)}
            {post.edited ? ' · bearbeitet' : ''}
          </span>
        </span>
      </button>
      {menu && (
        <button class="icon-btn fk-more" aria-label="Mehr" onClick={(e) => { e.stopPropagation(); tap(); menu(); }}>
          <Icon name="more" />
        </button>
      )}
    </div>
  );
}

function LikeButton({ liked, n, onToggle }: { liked: boolean; n: number; onToggle: () => void }) {
  const [pop, setPop] = useState(0);
  return (
    <button
      class={'fk-act' + (liked ? ' liked' : '')}
      aria-label={liked ? 'Gefällt mir nicht mehr' : 'Gefällt mir'}
      onClick={(e) => {
        e.stopPropagation();
        tap();
        if (!liked) setPop((x) => x + 1);
        onToggle();
      }}
    >
      <span key={pop} class={'fk-heart' + (pop ? ' pop' : '')}><Icon name="heart" size={21} stroke={liked ? 0 : 1.8} style={liked ? { fill: 'currentColor' } : undefined} /></span>
      <span>{n > 0 ? count(n) : ''}</span>
    </button>
  );
}

/** Kleine Vorschau eines Beitrags (in Zitaten, Weiterposts, Embeds) */
export function MiniPost({ state, d, post, onOpen }: { state: GameState; d: FunkelData; post: Post | undefined; onOpen?: () => void }) {
  if (!post) return <div class="fk-mini fk-mini-gone">Dieser Beitrag ist nicht mehr verfügbar.</div>;
  const viewer = d.active;
  if (!canSeePost(d, viewer, post)) return <div class="fk-mini fk-mini-gone"><Icon name="lock" size={14} /> Nur für Follower sichtbar.</div>;
  const acc = d.accounts[post.author];
  return (
    <button class="fk-mini" onClick={(e) => { e.stopPropagation(); tap(); if (onOpen) onOpen(); else go.post(post.id); }}>
      <span class="fk-mini-head">
        <AccountPic state={state} acc={acc} size={22} />
        <b class="ellipsis">{acc?.name}</b>
        <span class="fk-sub">· {timeAgo(post.time, state.now)}</span>
      </span>
      {post.title && <span class="fk-mini-title">{post.title}</span>}
      {post.text && <span class="fk-mini-text">{post.text}</span>}
      {post.image && <PostImage d={d} post={post} />}
    </button>
  );
}

export function PostBody({ state, d, post, full }: { state: GameState; d: FunkelData; post: Post; full?: boolean }) {
  const [more, setMore] = useState(false);
  const long = post.kind === 'lang';
  const text = long && !full && !more && post.text.length > 280 ? post.text.slice(0, 260).trimEnd() + ' …' : post.text;
  return (
    <div class="fk-post-body">
      {post.kind === 'antwort' && post.ref && (
        <div class="fk-replying">
          <Icon name="reply" size={14} /> Antwort an @{d.accounts[postById(d, post.ref)?.author ?? '']?.handle ?? '…'}
        </div>
      )}
      {long && post.title && <h3 class="fk-long-title">{post.title}</h3>}
      {post.image && <PostImage d={d} post={post} full={full} />}
      {text && <p class={'fk-text' + (post.kind === 'kurz' && text.length < 90 ? ' big' : '')}><RichText text={text} d={d} /></p>}
      {long && !full && !more && post.text.length > 280 && (
        <button class="fk-link fk-readmore" onClick={(e) => { e.stopPropagation(); setMore(true); }}>Weiterlesen</button>
      )}
      {post.image && post.motifs.length > 0 && (
        <div class="fk-motifs">{post.motifs.map((m) => <span key={m} class="fk-motif">{motifLabel(m)}</span>)}</div>
      )}
      {post.kind === 'zitat' && <MiniPost state={state} d={d} post={postById(d, post.ref)} />}
      {post.embed && <EmbedView embed={post.embed} compact />}
    </div>
  );
}

export function PostCard({ post, full, onShare, onMenu }: { post: Post; full?: boolean; onShare: (p: Post) => void; onMenu?: (p: Post) => void }) {
  const { state, sim, d, me } = useFunkel();
  // Weiterposten: Karte des Originals mit Hinweis
  if (post.kind === 'weiterposten') {
    const orig = postById(d, post.ref);
    const who = d.accounts[post.author];
    return (
      <article class="fk-card">
        <button class="fk-repost-line" onClick={() => go.profile(post.author)}>
          <Icon name="repeat" size={14} /> {post.author === me?.id ? 'Du hast' : `${who?.name ?? 'Jemand'} hat`} weitergepostet · {timeAgo(post.time, state.now)}
        </button>
        {orig && canSeePost(d, me?.id ?? null, orig) ? <PostCard post={orig} onShare={onShare} onMenu={onMenu} /> : <MiniPost state={state} d={d} post={orig} />}
      </article>
    );
  }
  const liked = !!me && post.likedBy.includes(me.id);
  const likes = post.likes;
  return (
    <article class={'fk-card' + (post.image ? ' has-img' : ' text-only') + (post.kind === 'lang' ? ' long' : '')} onClick={full ? undefined : () => { tap(); go.post(post.id); }}>
      <PostHeader state={state} d={d} post={post} menu={onMenu ? () => onMenu(post) : undefined} />
      <PostBody state={state} d={d} post={post} full={full} />
      <div class="fk-actions">
        <LikeButton liked={liked} n={likes} onToggle={() => (me ? run(sim, 'liken', { id: post.id }, true) : toast('Melde dich zuerst an.'))} />
        <button class="fk-act" aria-label="Kommentieren" onClick={(e) => { e.stopPropagation(); tap(); go.post(post.id); }}>
          <Icon name="comment" size={21} />
          <span>{post.comments > 0 ? count(post.comments) : ''}</span>
        </button>
        <button class="fk-act" aria-label="Teilen" onClick={(e) => { e.stopPropagation(); tap(); onShare(post); }}>
          <Icon name="repeat" size={21} />
          <span>{post.reposts > 0 ? count(post.reposts) : ''}</span>
        </button>
        <span class="fk-act-spacer" />
        <button class="fk-act" aria-label="Teilen-Menü" onClick={(e) => { e.stopPropagation(); tap(); onShare(post); }}>
          <Icon name="share" size={21} />
        </button>
      </div>
    </article>
  );
}

// ------------------------------------------------------------------ Embeds
/** Eingebetteter Inhalt (Beitrag, Profil, Spendenaufruf) – auch in anderen Apps nutzbar */
export function EmbedView({ embed, compact }: { embed: EmbedRef; compact?: boolean }) {
  const { state } = useGame();
  const d = funkelData(state);
  if (embed.app !== APP) return null;
  const open = () => {
    tap();
    const route = embed.type === 'beitrag' ? 'beitrag' : embed.type === 'profil' ? 'profil' : 'spende';
    if (nav.get().open === APP) nav.push(APP, route, { id: embed.id });
    else nav.openLink({ app: APP, route, params: { id: embed.id } });
  };
  if (embed.type === 'beitrag') {
    const post = postById(d, embed.id);
    return (
      <div class={'fk-embed' + (compact ? ' compact' : '')} onClick={(e) => { e.stopPropagation(); open(); }}>
        <div class="fk-embed-brand"><AppIcon app="funkel" size={16} /> Funkel-Beitrag</div>
        <MiniPost state={state} d={d} post={post} onOpen={open} />
      </div>
    );
  }
  if (embed.type === 'profil') {
    const acc = d.accounts[embed.id];
    return (
      <button class={'fk-embed fk-embed-profile' + (compact ? ' compact' : '')} onClick={(e) => { e.stopPropagation(); open(); }}>
        <div class="fk-embed-brand"><AppIcon app="funkel" size={16} /> Funkel-Profil</div>
        <span class="fk-embed-row">
          <AccountPic state={state} acc={acc} size={44} />
          <span class="fk-embed-main">
            <AccountName acc={acc} />
            {acc?.bio && <span class="fk-sub fk-clamp2">{acc.bio}</span>}
          </span>
        </span>
      </button>
    );
  }
  return <DonationEmbed id={embed.id} compact={compact} onOpen={open} />;
}

/** Platz für die Spendenkarte (Inhalt kommt mit den Spendenaufrufen) */
export let DonationEmbed: (p: { id: string; compact?: boolean; onOpen: () => void }) => any = ({ onOpen }) => (
  <button class="fk-embed" onClick={(e) => { e.stopPropagation(); onOpen(); }}>
    <div class="fk-embed-brand"><Icon name="gift" size={14} /> Spendenaufruf</div>
  </button>
);
export function setDonationEmbed(c: typeof DonationEmbed) {
  DonationEmbed = c;
}

// ------------------------------------------------------------------ Teilen
export function ShareSheet({ post, onClose }: { post: Post | null; onClose: () => void }) {
  const { state, sim, me } = useFunkel();
  const [mail, setMail] = useState(false);
  useEffect(() => setMail(false), [post?.id]);
  const target = post && post.kind === 'weiterposten' ? post.ref ?? post.id : post?.id;
  const contacts = useMemo(() => {
    const ids = state.player.contacts.map((c) => c.botId);
    return ids.map((id) => state.world.bots.find((b) => b.id === id)).filter(Boolean) as GameState['world']['bots'];
  }, [state.player.contacts.length]);
  if (!post || !target) return null;
  const close = () => {
    setMail(false);
    onClose();
  };
  const embed: EmbedRef = { app: APP, type: 'beitrag', id: target };
  return (
    <Sheet open={!!post} onClose={close} title={mail ? 'Per E-Mail teilen' : 'Teilen'}>
      {!mail ? (
        <div class="fk-share">
          <button class="fk-share-opt" disabled={!me?.verified} onClick={() => { tap(); const r = run(sim, 'posten', { kind: 'weiterposten', ref: target }); if (r.ok) close(); }}>
            <Icon name="repeat" /> <span><b>Weiterposten</b><small>Sofort in deinem Profil teilen</small></span>
          </button>
          <button class="fk-share-opt" disabled={!me?.verified} onClick={() => { tap(); close(); go.compose({ art: 'zitat', ref: target }); }}>
            <Icon name="quote" /> <span><b>Zitieren</b><small>Mit eigenem Kommentar teilen</small></span>
          </button>
          <button class="fk-share-opt" onClick={() => { tap(); setMail(true); }}>
            <Icon name="mail" /> <span><b>Per E-Mail</b><small>Als Karte im Postfach verschicken</small></span>
          </button>
          <button class="fk-share-opt" disabled>
            <Icon name="comment" /> <span><b>Per Nachricht</b><small>Kommt mit der Nachrichten-App</small></span>
          </button>
        </div>
      ) : (
        <div class="fk-share-mail">
          {contacts.length === 0 && <p class="muted">Du hast noch keine Kontakte.</p>}
          {contacts.map((b) => (
            <button
              key={b.id}
              class="fk-share-contact"
              onClick={() => {
                tap();
                const author = funkelData(state).accounts[postById(funkelData(state), target)?.author ?? ''];
                const r = sim.exec<FunkelResult>('postfach', 'senden', {
                  botId: b.id,
                  subject: `Schau mal: Beitrag von ${author?.name ?? 'Funkel'}`,
                  body: 'Das habe ich auf Funkel gesehen und dachte an dich.',
                  embed,
                });
                toast(r.message);
                if (r.ok) close();
              }}
            >
              <Avatar avatar={b.avatar} size={36} />
              <span class="ellipsis">{b.firstName} {b.lastName}</span>
              <Icon name="sent" size={18} />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------ Beitragsmenü
export function PostMenu({ post, onClose }: { post: Post | null; onClose: () => void }) {
  const { sim, d, me } = useFunkel();
  const [confirm, setConfirm] = useState<'loeschen' | 'blockieren' | null>(null);
  const [edit, setEdit] = useState(false);
  if (!post && !confirm) return null;
  const own = !!post && isPlayerAccount(d, post.author);
  const author = post ? d.accounts[post.author] : undefined;
  const muted = !!post && !!me && isMuted(d, me.id, post.author);
  return (
    <>
      <Sheet open={!!post && !confirm && !edit} onClose={onClose} title="Beitrag">
        <div class="fk-share">
          {own && post && post.kind !== 'weiterposten' && (
            <button class="fk-share-opt" onClick={() => { tap(); setEdit(true); }}>
              <Icon name="edit" /> <span><b>Bearbeiten</b><small>Text ändern; wird als „bearbeitet“ markiert</small></span>
            </button>
          )}
          {own && (
            <button class="fk-share-opt danger" onClick={() => { tap(); setConfirm('loeschen'); }}>
              <Icon name="trash" /> <span><b>Löschen</b><small>Mit allen Kommentaren</small></span>
            </button>
          )}
          {!own && post && me && (
            <>
              <button class="fk-share-opt" onClick={() => { tap(); run(sim, 'stumm', { target: post.author, on: !muted }); onClose(); }}>
                <Icon name="eyeOff" /> <span><b>{muted ? 'Stummschaltung aufheben' : `@${author?.handle} stummschalten`}</b><small>Beiträge nicht mehr im Feed zeigen</small></span>
              </button>
              <button class="fk-share-opt danger" onClick={() => { tap(); setConfirm('blockieren'); }}>
                <Icon name="close" /> <span><b>@{author?.handle} blockieren</b><small>Ihr seht euch gegenseitig nicht mehr</small></span>
              </button>
            </>
          )}
        </div>
      </Sheet>
      {edit && post && <EditSheet post={post} onClose={() => { setEdit(false); onClose(); }} />}
      <Confirm
        open={confirm === 'loeschen'}
        danger
        title="Beitrag löschen?"
        text="Der Beitrag und alle Kommentare darunter werden gelöscht."
        confirm="Löschen"
        onClose={() => { setConfirm(null); onClose(); }}
        onConfirm={() => { if (post) { const r = run(sim, 'loeschen', { id: post.id }); if (r.ok && nav.get().stacks[APP]?.slice(-1)[0]?.params?.id === post.id) nav.pop(APP); } }}
      />
      <Confirm
        open={confirm === 'blockieren'}
        danger
        title={`@${author?.handle} blockieren?`}
        text="Ihr folgt euch danach nicht mehr und seht keine Beiträge voneinander."
        confirm="Blockieren"
        onClose={() => { setConfirm(null); onClose(); }}
        onConfirm={() => post && run(sim, 'blockieren', { target: post.author })}
      />
    </>
  );
}

function EditSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const { sim } = useFunkel();
  const [text, setText] = useState(post.text);
  const [title, setTitle] = useState(post.title ?? '');
  const max = post.kind === 'bild' ? FUNKEL.captionMax : post.kind === 'lang' ? FUNKEL.longMax : FUNKEL.shortMax;
  return (
    <Sheet open onClose={onClose} title="Beitrag bearbeiten">
      {post.kind === 'lang' && (
        <label class="field">
          <span class="field-label">Titel</span>
          <span class="field-box"><input value={title} maxLength={FUNKEL.longTitleMax} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></span>
        </label>
      )}
      <label class="field">
        <span class="field-label">{post.kind === 'bild' ? 'Bildunterschrift' : 'Text'}</span>
        <span class="field-box"><textarea rows={5} value={text} maxLength={max} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} /></span>
        <span class="fk-counter">{text.length}/{max}</span>
      </label>
      <Button full icon="check" onClick={() => { const r = run(sim, 'bearbeiten', { id: post.id, text, ...(post.kind === 'lang' ? { title } : {}) }); if (r.ok) onClose(); }}>Speichern</Button>
    </Sheet>
  );
}

/** Zustand für Teilen-/Menü-Sheets eines Screens */
export function usePostSheets() {
  const [share, setShare] = useState<Post | null>(null);
  const [menu, setMenu] = useState<Post | null>(null);
  const sheets = (
    <>
      <ShareSheet post={share} onClose={() => setShare(null)} />
      <PostMenu post={menu} onClose={() => setMenu(null)} />
    </>
  );
  return { onShare: setShare, onMenu: setMenu, sheets };
}

/** Schätzhöhe einer Karte für die virtuelle Liste */
export function estimatePost(p: Post | undefined): number {
  if (!p) return 120;
  let h = 110;
  if (p.image) h += 360;
  h += Math.min(8, Math.ceil(p.text.length / 42)) * 21;
  if (p.title) h += 30;
  if (p.kind === 'zitat' || p.kind === 'weiterposten' || p.embed) h += 140;
  return h;
}
