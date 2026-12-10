/** Funkel – Aktivität (Likes, Kommentare, Follower … des aktiven Kontos), gruppiert */
import { useMemo } from 'preact/hooks';
import { formatCents } from '../../../core/format';
import { dayIndex } from '../../../core/time';
import { Empty } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { linkFor } from '../activity';
import { postById, preview } from '../posts';
import type { Activity } from '../types';
import { AccountPic, APP, count, timeAgo, useFunkel } from './common';

interface Group {
  key: string;
  type: Activity['type'];
  items: Activity[];
  actors: string[];
}

const ICON: Record<Activity['type'], string> = {
  like: 'heart',
  weiterposten: 'repeat',
  kommentar: 'comment',
  antwort: 'reply',
  erwaehnung: 'at',
  follower: 'userPlus',
  anfrage: 'userPlus',
  spende: 'gift',
  meilenstein: 'star',
};

/** Likes/Weiterposts pro Beitrag und Tag, Follower pro Tag zusammenfassen */
export function groupActivities(list: Activity[]): Group[] {
  const out: Group[] = [];
  const byKey = new Map<string, Group>();
  for (const a of list) {
    const groupable = a.type === 'like' || a.type === 'weiterposten' || a.type === 'follower';
    const key = groupable ? `${a.type}:${a.comment ?? a.post ?? ''}:${dayIndex(a.time)}` : a.id;
    let g = byKey.get(key);
    if (!g) {
      g = { key, type: a.type, items: [], actors: [] };
      byKey.set(key, g);
      out.push(g);
    }
    g.items.push(a);
    if (a.actor && !g.actors.includes(a.actor)) g.actors.push(a.actor);
  }
  return out;
}

function title(g: Group, name: (id: string) => string): string {
  const first = g.actors[0] ? name(g.actors[0]) : 'Jemand';
  const n = g.actors.length || g.items.length;
  const others = n > 1 ? `${first} und ${n - 1} ${n - 1 === 1 ? 'weitere Person' : 'weitere'}` : first;
  const a = g.items[0];
  switch (g.type) {
    case 'like':
      return n > 1 ? `${others} gefällt dein ${a.comment ? 'Kommentar' : 'Beitrag'}` : `${first} gefällt dein ${a.comment ? 'Kommentar' : 'Beitrag'}`;
    case 'weiterposten':
      return `${others} ${n > 1 ? 'haben' : 'hat'} deinen Beitrag weitergepostet`;
    case 'follower':
      return n > 1 ? `${others} folgen dir jetzt` : `${first} folgt dir jetzt`;
    case 'kommentar':
      return `${first} hat kommentiert: ${a.text ?? ''}`;
    case 'antwort':
      return `${first} hat geantwortet: ${a.text ?? ''}`;
    case 'erwaehnung':
      return `${first} hat dich erwähnt`;
    case 'anfrage':
      return `${first} möchte dir folgen`;
    case 'spende':
      return `${first} hat ${formatCents(a.amount ?? 0)} gespendet${a.text ? ': „' + a.text + '“' : ''}`;
    case 'meilenstein':
      return `${(a.value ?? 0).toLocaleString('de-DE')} Follower erreicht!`;
  }
}

export function ActivityTab() {
  const { state, d, me, sim } = useFunkel();
  const list = useMemo(() => (me ? d.activity.filter((a) => a.account === me.id).reverse() : []), [me?.id, d.activity.length, sim.version >> 3]);
  const groups = useMemo(() => groupActivities(list).slice(0, 200), [list]);
  const requests = me ? d.requests.filter((r) => r.to === me.id).length : 0;
  const seen = me ? d.prevSeen[me.id] ?? 0 : 0;
  const name = (id: string) => d.accounts[id]?.name ?? 'Jemand';
  return (
    <div class="scroll fk-scroll fk-activity">
      {requests > 0 && (
        <button class="fk-requests" onClick={() => { tap(); nav.push(APP, 'anfragen'); }}>
          <Icon name="userPlus" />
          <span><b>Folgeanfragen</b><small>{requests} offen</small></span>
          <Icon name="chevron" size={18} />
        </button>
      )}
      {groups.length === 0 && requests === 0 && <Empty icon="bell" title="Noch keine Aktivität" text="Likes, Kommentare und neue Follower erscheinen hier." />}
      {groups.map((g) => {
        const a = g.items[0];
        const post = a.post ? postById(d, a.post) : undefined;
        const link = linkFor(a);
        return (
          <button key={g.key} class={'fk-act-row' + (a.time > seen ? ' new' : '')} onClick={() => { tap(); nav.push(APP, link.route ?? 'start', link.params); }}>
            <span class="fk-act-pics">
              {g.actors.slice(0, 2).map((x) => <AccountPic key={x} state={state} acc={d.accounts[x]} size={g.actors.length > 1 ? 30 : 40} />)}
              <span class={'fk-act-ico t-' + g.type}><Icon name={ICON[g.type]} size={12} /></span>
            </span>
            <span class="fk-act-main">
              <span class="fk-act-title fk-clamp2">{title(g, name)}</span>
              <span class="fk-sub">{timeAgo(a.time, state.now)}{post && g.type !== 'kommentar' && g.type !== 'antwort' ? ' · ' + preview(post, 40) : ''}{g.items.length > 1 && g.actors.length !== g.items.length ? ` · ${count(g.items.length)}×` : ''}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
