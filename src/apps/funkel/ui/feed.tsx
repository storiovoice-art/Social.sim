/** Funkel – Feed („Für dich“ / „Folge ich“) */
import { useMemo, useRef, useState } from 'preact/hooks';
import { MeasuredList, type MeasuredListHandle } from '../../../ui/components/MeasuredList';
import { Empty } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { tap } from '../../../ui/platform/device';
import { canSeePost, isMuted } from '../accounts';
import { summarySince } from '../activity';
import { buildFollowing, buildForYou, newerCount, type FeedItem } from '../feed';
import { proActive } from '../money';
import { postById } from '../posts';
import { AdCard } from './ads';
import { estimatePost, PostCard, useFunkel, usePostSheets } from './common';

type Tab = 'fuerdich' | 'folgeich';

export function FeedTab({ visible }: { visible: boolean }) {
  const { state, d, me } = useFunkel();
  const [tab, setTab] = useState<Tab>('fuerdich');
  const [stamp, setStamp] = useState(state.now);
  const [hideSummary, setHideSummary] = useState<number | null>(null);
  const list = useRef<MeasuredListHandle | null>(null);
  const { onShare, onMenu, sheets } = usePostSheets();
  const viewer = me!.id;
  const pro = proActive(state);
  // Der Feed ist eine Momentaufnahme; neue Beiträge kommen über die Pille dazu
  const items = useMemo<FeedItem[]>(
    () => (tab === 'fuerdich' ? buildForYou(state, d, viewer, { ads: !pro }) : buildFollowing(state, d, viewer)),
    [tab, stamp, viewer, pro],
  );
  const since = d.prevSeen[viewer] ?? 0;
  const summary = summarySince(d, viewer, since);
  const hasSummary = hideSummary !== since && summary.followers + summary.likes + summary.comments + summary.mentions + summary.donations + summary.requests > 0;
  const fresh = visible ? newerCount(d, viewer, stamp, tab) : 0;
  // Trennlinie „Ab hier warst du schon“ (chronologischer Feed)
  const markerAt = tab === 'folgeich' ? items.findIndex((it) => it.kind === 'post' && (postById(d, it.id)?.time ?? 0) <= since) : -1;

  const refresh = () => {
    tap();
    setStamp(state.now);
    list.current?.toTop();
  };
  const switchTab = (t: Tab) => {
    if (t === tab) return refresh();
    tap();
    setTab(t);
    setStamp(state.now);
    list.current?.toTop();
  };

  return (
    <div class="fk-feed">
      <div class="fk-tabs">
        <button class={tab === 'fuerdich' ? 'sel' : ''} onClick={() => switchTab('fuerdich')}>Für dich</button>
        <button class={tab === 'folgeich' ? 'sel' : ''} onClick={() => switchTab('folgeich')}>Folge ich</button>
      </div>
      {fresh > 0 && (
        <button class="fk-pill" onClick={refresh}>
          <Icon name="chevron" size={14} style={{ transform: 'rotate(-90deg)' }} /> {fresh === 1 ? '1 neuer Beitrag' : `${fresh > 99 ? '99+' : fresh} neue Beiträge`}
        </button>
      )}
      <MeasuredList
        key={tab}
        handle={(h) => (list.current = h)}
        items={items}
        keyOf={(it) => it.kind + it.id}
        estimate={(it) => estimatePost(postById(d, it.kind === 'ad' ? it.post : it.id))}
        header={
          hasSummary ? (
            <div class="fk-summary">
              <div class="fk-summary-head">
                <b>Neu seit deinem letzten Besuch</b>
                <button class="icon-btn" aria-label="Ausblenden" onClick={() => setHideSummary(since)}><Icon name="close" size={18} /></button>
              </div>
              <div class="fk-summary-grid">
                {summary.followers > 0 && <span><b>{summary.followers}</b> neue Follower</span>}
                {summary.likes > 0 && <span><b>{summary.likes}</b> Likes</span>}
                {summary.comments > 0 && <span><b>{summary.comments}</b> Kommentare</span>}
                {summary.mentions > 0 && <span><b>{summary.mentions}</b> Erwähnungen</span>}
                {summary.requests > 0 && <span><b>{summary.requests}</b> Anfragen</span>}
                {summary.donations > 0 && <span><b>{summary.donations}</b> Spenden</span>}
              </div>
            </div>
          ) : null
        }
        render={(it, i) => {
          if (it.kind === 'ad') return <AdCard adId={it.id} />;
          const p = postById(d, it.id);
          if (!p || !canSeePost(d, viewer, p) || isMuted(d, viewer, p.author)) return null;
          const isNew = p.time > since && p.author !== viewer;
          return (
            <>
              {i === markerAt && i > 0 && <div class="fk-seen-marker"><span>Ab hier kennst du alles</span></div>}
              <div class={'fk-fade' + (isNew ? ' fk-is-new' : '')}>
                <PostCard post={p} onShare={onShare} onMenu={onMenu} />
              </div>
            </>
          );
        }}
      />
      {items.length === 0 && (
        <div class="kb-empty-overlay">
          <Empty icon={tab === 'folgeich' ? 'userPlus' : 'star'} title={tab === 'folgeich' ? 'Noch niemandem gefolgt' : 'Noch keine Beiträge'} text={tab === 'folgeich' ? 'Folge Leuten unter „Entdecken“, dann erscheinen ihre Beiträge hier.' : 'Schau gleich noch einmal vorbei.'} />
        </div>
      )}
      {sheets}
    </div>
  );
}
