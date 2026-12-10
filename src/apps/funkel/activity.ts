/**
 * Funkel – Aktivitäten (Likes, Kommentare, Follower …) der Spielerkonten und
 * die zugehörigen Benachrichtigungen. Jede Aktivität erzeugt genau eine
 * Benachrichtigung oder aktualisiert eine gruppierte („23 Personen …“).
 */
import { FUNKEL } from '../../config/funkel';
import { formatCents } from '../../core/format';
import type { Ctx } from '../../core/sim';
import type { DeepLink } from '../../core/types';
import { FUNKEL_ID } from './accounts';
import type { Activity, FunkelData } from './types';

export function linkFor(a: Pick<Activity, 'type' | 'account' | 'post' | 'comment' | 'actor' | 'donation'>): DeepLink {
  const konto = a.account;
  if (a.type === 'follower' && a.actor) return { app: FUNKEL_ID, route: 'profil', params: { id: a.actor, konto } };
  if (a.type === 'anfrage') return { app: FUNKEL_ID, route: 'anfragen', params: { konto } };
  if (a.type === 'spende' && a.donation) return { app: FUNKEL_ID, route: 'spende', params: { id: a.donation, konto } };
  if (a.type === 'meilenstein') return { app: FUNKEL_ID, route: 'profil', params: { id: konto, konto } };
  if (a.post) {
    const params: Record<string, string> = { id: a.post, konto };
    if (a.comment) params.kommentar = a.comment;
    return { app: FUNKEL_ID, route: 'beitrag', params };
  }
  return { app: FUNKEL_ID, route: 'aktivitaet', params: { konto } };
}

function nameOf(d: FunkelData, id?: string): string {
  if (!id) return 'Jemand';
  return d.accounts[id]?.name ?? 'Jemand';
}

/** Gruppen: Likes und Weiterposten pro Beitrag, Follower pro Konto */
function groupKey(a: Activity): string | undefined {
  if (a.type === 'like') return `funkel:like:${a.account}:${a.comment ?? a.post}`;
  if (a.type === 'weiterposten') return `funkel:repost:${a.account}:${a.post}`;
  if (a.type === 'follower') return `funkel:follower:${a.account}`;
  return undefined;
}

function texts(d: FunkelData, a: Activity, count: number): { title: string; body: string } {
  const who = nameOf(d, a.actor);
  const acc = d.accounts[a.account];
  const forAcc = acc ? ` · @${acc.handle}` : '';
  const others = count > 1 ? `${who} und ${count - 1} ${count - 1 === 1 ? 'weitere Person' : 'weitere Personen'}` : who;
  switch (a.type) {
    case 'like':
      return { title: count > 1 ? `${count} Personen gefällt dein ${a.comment ? 'Kommentar' : 'Beitrag'}` : `${who} gefällt dein ${a.comment ? 'Kommentar' : 'Beitrag'}`, body: (a.text ?? '') + forAcc };
    case 'weiterposten':
      return { title: `${others} ${count > 1 ? 'haben' : 'hat'} deinen Beitrag weitergepostet`, body: (a.text ?? '') + forAcc };
    case 'kommentar':
      return { title: `${who} hat kommentiert`, body: a.text ?? '' };
    case 'antwort':
      return { title: `${who} hat dir geantwortet`, body: a.text ?? '' };
    case 'erwaehnung':
      return { title: `${who} hat dich erwähnt`, body: a.text ?? '' };
    case 'follower':
      return { title: count > 1 ? `${count} neue Follower` : `${who} folgt dir jetzt`, body: count > 1 ? `Zuletzt: ${who}${forAcc}` : `@${d.accounts[a.actor ?? '']?.handle ?? ''}${forAcc}` };
    case 'anfrage':
      return { title: 'Neue Folgeanfrage', body: `${who} möchte dir folgen${forAcc}` };
    case 'spende':
      return { title: `Spende: ${formatCents(a.amount ?? 0)}`, body: `${who}: ${a.text ?? ''}` };
    case 'meilenstein':
      return { title: `${(a.value ?? 0).toLocaleString('de-DE')} Follower!`, body: `Glückwunsch, @${acc?.handle ?? ''}` };
  }
}

/** Aktivität speichern und benachrichtigen (genau einmal) */
export function addActivity(ctx: Ctx, d: FunkelData, input: Omit<Activity, 'id' | 'time'>): Activity {
  const a: Activity = { id: ctx.nextId('fa'), time: ctx.now, ...input };
  d.activity.push(a);
  // je Spielerkonto begrenzen (älteste zuerst)
  let count = 0;
  for (let i = d.activity.length - 1; i >= 0; i--) {
    if (d.activity[i].account !== a.account) continue;
    if (++count > FUNKEL.maxActivity) {
      d.activity.splice(i, 1);
    }
  }
  const group = groupKey(a);
  const existing = group ? ctx.state.notifications.find((n) => n.group === group && !n.read) : undefined;
  const n = (existing?.count ?? (existing ? 1 : 0)) + 1;
  const t = texts(d, a, n);
  ctx.notify({ app: FUNKEL_ID, kind: a.type === 'weiterposten' ? 'like' : a.type, group, title: t.title, body: t.body, link: linkFor(a) });
  ctx.emit('funkel.aktivitaet', { id: a.id, type: a.type, account: a.account });
  return a;
}

export interface Summary {
  since: number;
  followers: number;
  likes: number;
  comments: number;
  mentions: number;
  donations: number;
  requests: number;
}

/** Zusammenfassung „Neu seit deinem letzten Besuch“ */
export function summarySince(d: FunkelData, account: string, since: number): Summary {
  const s: Summary = { since, followers: 0, likes: 0, comments: 0, mentions: 0, donations: 0, requests: 0 };
  for (const a of d.activity) {
    if (a.account !== account || a.time <= since) continue;
    if (a.type === 'follower') s.followers++;
    else if (a.type === 'like') s.likes++;
    else if (a.type === 'kommentar' || a.type === 'antwort') s.comments++;
    else if (a.type === 'erwaehnung') s.mentions++;
    else if (a.type === 'spende') s.donations++;
    else if (a.type === 'anfrage') s.requests++;
  }
  return s;
}
