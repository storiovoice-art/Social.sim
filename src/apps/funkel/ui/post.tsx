/** Funkel – Beitrag mit Kommentarbaum */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FUNKEL } from '../../../config/funkel';
import type { ScreenProps } from '../../../ui/appRegistry';
import { Confirm, Empty, Header } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { tap } from '../../../ui/platform/device';
import { canSeePost, isPlayerAccount } from '../accounts';
import { commentsOf, postById } from '../posts';
import type { Comment } from '../types';
import { AccountPic, count, go, PostCard, RichText, run, timeAgo, useFunkel, usePostSheets } from './common';

interface Node {
  c: Comment;
  children: Node[];
}

function buildTree(list: Comment[]): Node[] {
  const byId = new Map<string, Node>();
  const roots: Node[] = [];
  for (const c of list) byId.set(c.id, { c, children: [] });
  for (const c of list) {
    const n = byId.get(c.id)!;
    const parent = c.parent ? byId.get(c.parent) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  const sort = (ns: Node[]) => {
    ns.sort((a, b) => a.c.time - b.c.time || (a.c.id < b.c.id ? -1 : 1));
    ns.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}

export function PostScreen({ route }: ScreenProps) {
  const { state, sim, d, me } = useFunkel();
  const post = postById(d, route.params?.id);
  const target = route.params?.kommentar;
  const { onShare, onMenu, sheets } = usePostSheets();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [editing, setEditing] = useState<Comment | null>(null);
  const [del, setDel] = useState<Comment | null>(null);
  const [shown, setShown] = useState(60);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const comments = post ? commentsOf(d, post.id) : [];
  const tree = useMemo(() => buildTree(comments), [comments.length, sim.version]);

  useEffect(() => {
    if (!target) return;
    const h = setTimeout(() => document.getElementById('fkc-' + target)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
    return () => clearTimeout(h);
  }, [target]);

  if (!post || !canSeePost(d, me?.id ?? null, post)) {
    return (
      <div class="app-screen fk">
        <Header title="Beitrag" onBack={go.back} variant="hell" />
        <Empty icon={post ? 'lock' : 'trash'} title={post ? 'Nur für Follower sichtbar' : 'Beitrag nicht mehr verfügbar'} text={post ? 'Folge dem Konto, um diesen Beitrag zu sehen.' : 'Er wurde gelöscht oder archiviert.'} />
      </div>
    );
  }
  const ownPost = isPlayerAccount(d, post.author);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    const r = editing
      ? run(sim, 'kommentarBearbeiten', { post: post.id, id: editing.id, text: t })
      : run(sim, 'kommentieren', { post: post.id, parent: replyTo?.id, text: t }, true);
    if (r.ok) {
      setText('');
      setReplyTo(null);
      setEditing(null);
    }
  };

  const renderNode = (n: Node): preact.JSX.Element => {
    const c = n.c;
    const acc = d.accounts[c.author];
    const mine = isPlayerAccount(d, c.author);
    const liked = !!me && c.likedBy.includes(me.id);
    return (
      <div key={c.id} class={'fk-comment depth-' + c.depth + (c.id === target ? ' highlight' : '')} id={'fkc-' + c.id}>
        {c.deleted ? (
          <div class="fk-comment-deleted">Kommentar gelöscht</div>
        ) : (
          <div class="fk-comment-row">
            <button class="fk-comment-pic" onClick={() => go.profile(c.author)}><AccountPic state={state} acc={acc} size={c.depth ? 28 : 34} /></button>
            <div class="fk-comment-main">
              <div class="fk-comment-bubble">
                <button class="fk-comment-name" onClick={() => go.profile(c.author)}>{acc?.name ?? 'Unbekannt'} <span class="fk-handle">@{acc?.handle}</span></button>
                <div class="fk-comment-text"><RichText text={c.text} d={d} /></div>
              </div>
              <div class="fk-comment-tools">
                <span>{timeAgo(c.time, state.now)}{c.edited ? ' · bearbeitet' : ''}</span>
                {me?.verified && <button onClick={() => { tap(); setEditing(null); setReplyTo(c); setText(`@${acc?.handle ?? ''} `); inputRef.current?.focus(); }}>Antworten</button>}
                {mine && <button onClick={() => { tap(); setReplyTo(null); setEditing(c); setText(c.text); inputRef.current?.focus(); }}>Bearbeiten</button>}
                {(mine || ownPost) && <button onClick={() => { tap(); setDel(c); }}>Löschen</button>}
              </div>
            </div>
            <button class={'fk-comment-like' + (liked ? ' liked' : '')} aria-label="Gefällt mir" onClick={() => me && run(sim, 'kommentarLiken', { post: post.id, id: c.id }, true)}>
              <Icon name="heart" size={16} style={liked ? { fill: 'currentColor' } : undefined} />
              {c.likes > 0 && <span>{count(c.likes)}</span>}
            </button>
          </div>
        )}
        {n.children.length > 0 && <div class="fk-comment-children">{n.children.map(renderNode)}</div>}
      </div>
    );
  };

  return (
    <div class="app-screen fk">
      <Header title="Beitrag" onBack={go.back} variant="hell" />
      <div class="scroll fk-detail">
        <PostCard post={post} full onShare={onShare} onMenu={onMenu} />
        <div class="fk-comments">
          <div class="fk-comments-title">{post.comments === 1 ? '1 Kommentar' : `${count(post.comments)} Kommentare`}</div>
          {tree.length === 0 && <div class="fk-comments-empty">Noch keine Kommentare. Schreib den ersten!</div>}
          {tree.slice(0, shown).map(renderNode)}
          {tree.length > shown && <button class="fk-more-btn" onClick={() => setShown((s) => s + 60)}>Weitere Kommentare laden</button>}
          {post.comments > comments.filter((c) => !c.deleted).length && <p class="fk-hint">Ältere Kommentare sind archiviert.</p>}
        </div>
      </div>
      {me?.verified ? (
        <div class="fk-comment-bar">
          {(replyTo || editing) && (
            <div class="fk-replying-to">
              {editing ? 'Kommentar bearbeiten' : `Antwort an ${d.accounts[replyTo!.author]?.name}`}
              {replyTo && replyTo.depth >= FUNKEL.commentMaxDepth && <span class="fk-sub"> (im selben Strang)</span>}
              <button aria-label="Abbrechen" onClick={() => { setReplyTo(null); setEditing(null); setText(''); }}><Icon name="close" size={14} /></button>
            </div>
          )}
          <div class="fk-comment-input">
            <AccountPic state={state} acc={me} size={30} />
            <textarea ref={inputRef} rows={1} value={text} maxLength={FUNKEL.commentMax} placeholder="Kommentieren …" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
            <button class="fk-send" disabled={!text.trim()} aria-label="Senden" onClick={() => { tap(); send(); }}><Icon name="sent" size={20} /></button>
          </div>
        </div>
      ) : null}
      <Confirm open={!!del} danger title="Kommentar löschen?" text="Antworten darauf bleiben sichtbar." confirm="Löschen" onClose={() => setDel(null)} onConfirm={() => del && run(sim, 'kommentarLoeschen', { post: post.id, id: del.id })} />
      {sheets}
    </div>
  );
}
