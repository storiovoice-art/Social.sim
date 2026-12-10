/** Funkel – Entdecken (Suche, Trends, Hashtags) und Hashtag-Seite */
import { useMemo, useState } from 'preact/hooks';
import type { ScreenProps } from '../../../ui/appRegistry';
import { MeasuredList } from '../../../ui/components/MeasuredList';
import { Empty, Header } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { tap } from '../../../ui/platform/device';
import { follows, isBlocked } from '../accounts';
import { followerCounts, hashtagPosts, search, topTags } from '../feed';
import { activeTrends } from '../trends';
import { AccountName, AccountPic, count, estimatePost, go, PostCard, useFunkel, usePostSheets } from './common';

export function DiscoverTab() {
  const { state, sim, d, me } = useFunkel();
  const [q, setQ] = useState('');
  const { onShare, onMenu, sheets } = usePostSheets();
  const query = q.trim();
  const res = useMemo(() => (query.length >= 2 ? search(d, me?.id ?? null, query) : null), [query, me?.id, sim.version >> 6]);
  const trends = activeTrends(d, state.now).sort((a, b) => b.posts - a.posts);
  const tags = useMemo(() => topTags(d, state.now), [Math.floor(state.now / 30)]);
  const suggestions = useMemo(() => {
    if (!me) return [];
    const fc = followerCounts(d);
    return Object.values(d.accounts)
      .filter((a) => a.id !== me.id && (a.botId || a.companyId) && !follows(d, me.id, a.id) && !isBlocked(d, me.id, a.id))
      .sort((a, b) => (fc.get(b.id) ?? 0) + b.audience - ((fc.get(a.id) ?? 0) + a.audience))
      .slice(0, 8);
  }, [me?.id, Math.floor(state.now / 60)]);

  return (
    <div class="fk-discover">
      <div class="fk-search">
        <Icon name="search" size={18} />
        <input value={q} placeholder="Konten, #Hashtags, Beiträge suchen" onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        {q && <button aria-label="Suche leeren" onClick={() => setQ('')}><Icon name="close" size={16} /></button>}
      </div>
      <div class="scroll fk-scroll">
        {res ? (
          <>
            {res.accounts.length > 0 && <div class="fk-sec-title">Konten</div>}
            {res.accounts.map((a) => (
              <button key={a.id} class="fk-person fk-person-main" onClick={() => go.profile(a.id)}>
                <AccountPic state={state} acc={a} size={40} />
                <AccountName acc={a} />
              </button>
            ))}
            {res.tags.length > 0 && <div class="fk-sec-title">Hashtags</div>}
            <div class="chips wrap fk-pad">
              {res.tags.map((t) => <button key={t.tag} class="chip" onClick={() => go.tag(t.tag)}>#{t.tag} <span class="fk-sub">{t.count}</span></button>)}
            </div>
            {res.posts.length > 0 && <div class="fk-sec-title">Beiträge</div>}
            {res.posts.slice(0, 30).map((p) => <PostCard key={p.id} post={p} onShare={onShare} onMenu={onMenu} />)}
            {res.accounts.length + res.tags.length + res.posts.length === 0 && <Empty icon="search" title="Nichts gefunden" text="Versuche einen anderen Begriff." />}
          </>
        ) : (
          <>
            <div class="fk-sec-title"><Icon name="trend" size={18} /> Trends</div>
            {trends.length === 0 && <p class="fk-hint">Gerade ist es ruhig. Trends entstehen aus Ereignissen in der Welt.</p>}
            <div class="fk-trends">
              {trends.map((t, i) => (
                <button key={t.id} class="fk-trend" onClick={() => { tap(); go.tag(t.tag); }}>
                  <span class="fk-trend-rank">{i + 1}</span>
                  <span class="fk-trend-main">
                    <b>#{t.tag}</b>
                    <span class="fk-sub fk-clamp2">{t.label}</span>
                  </span>
                  <span class="fk-sub">{count(t.posts)} Beiträge</span>
                </button>
              ))}
            </div>
            {tags.length > 0 && (
              <>
                <div class="fk-sec-title"><Icon name="hash" size={18} /> Beliebte Hashtags</div>
                <div class="chips wrap fk-pad">
                  {tags.map((t) => <button key={t.tag} class="chip" onClick={() => go.tag(t.tag)}>#{t.tag}</button>)}
                </div>
              </>
            )}
            {suggestions.length > 0 && (
              <>
                <div class="fk-sec-title"><Icon name="userPlus" size={18} /> Vorschläge für dich</div>
                <div class="fk-suggest">
                  {suggestions.map((a) => (
                    <button key={a.id} class="fk-suggest-card" onClick={() => go.profile(a.id)}>
                      <AccountPic state={state} acc={a} size={56} />
                      <b class="ellipsis">{a.name}</b>
                      <span class="fk-sub ellipsis">@{a.handle}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
      {sheets}
    </div>
  );
}

export function HashtagScreen({ route }: ScreenProps) {
  const { d, me, sim } = useFunkel();
  const tag = (route.params?.tag ?? '').toLowerCase();
  const { onShare, onMenu, sheets } = usePostSheets();
  const posts = useMemo(() => hashtagPosts(d, me?.id ?? null, tag), [tag, me?.id, sim.version >> 6]);
  const trend = d.trends.find((t) => t.tag === tag);
  return (
    <div class="app-screen fk">
      <Header title={'#' + tag} sub={`${count(posts.length)} Beiträge`} onBack={go.back} variant="hell" />
      <MeasuredList
        items={posts}
        keyOf={(p) => p.id}
        estimate={estimatePost}
        header={trend ? <div class="fk-trend-head"><Icon name="trend" size={18} /> {trend.label}</div> : null}
        render={(p) => <PostCard post={p} onShare={onShare} onMenu={onMenu} />}
      />
      {posts.length === 0 && (
        <div class="kb-empty-overlay">
          <Empty icon="hash" title="Noch keine Beiträge" text={me?.verified ? 'Sei die erste Person mit diesem Hashtag.' : undefined} />
        </div>
      )}
      {sheets}
    </div>
  );
}
