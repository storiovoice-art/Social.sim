/** Postfach – E-Mail-App (voll) */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { imageUrl } from '../../core/content/images';
import { dayLabel, dayIndex, formatClock, formatDateTime, shortStamp } from '../../core/time';
import type { EmbedRef, GameState } from '../../core/types';
import { APP_UIS } from '../../ui/appRegistry';
import type { AppUi, ScreenProps } from '../../ui/appRegistry';
import { Avatar, Button, Confirm, Empty, Header, IconButton, Img, Sheet, TextField, VirtualList } from '../../ui/components/ui';
import { toast, useGame } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { nav } from '../../ui/nav';
import { tap } from '../../ui/platform/device';
import { QUICK_REPLIES } from '../../content/de/mail';
import { MAIL_ID, type Folder, type Mail, type MailData, type MailResult } from './core';

const APP = MAIL_ID;
const FOLDERS: { id: Folder; label: string; icon: string }[] = [
  { id: 'eingang', label: 'Posteingang', icon: 'inbox' },
  { id: 'gesendet', label: 'Gesendet', icon: 'sent' },
  { id: 'papierkorb', label: 'Papierkorb', icon: 'trash' },
];

const mailsOf = (state: GameState) => (state.modules[APP].data as MailData).mails;

function Sender({ state, mail, size = 42 }: { state: GameState; mail: Mail; size?: number }) {
  const botId = mail.folder === 'gesendet' || mail.kind === 'gesendet' ? null : mail.botId;
  if (botId) {
    const b = state.world.bots.find((x) => x.id === botId);
    if (b) return <Avatar avatar={b.avatar} size={size} />;
  }
  if (mail.kind === 'gesendet') return <Avatar avatar={state.player.avatar} size={size} />;
  if (mail.companyId) {
    const c = state.world.companies.find((x) => x.id === mail.companyId);
    if (c) return <Img class="logo-img" src={imageUrl(c.logo, { label: c.name[0] })} alt="" style={{ width: size, height: size }} />;
  }
  return (
    <span class="pf-letter" style={{ width: size, height: size }}>
      <Icon name="mail" size={size * 0.48} />
    </span>
  );
}

function displayName(state: GameState, m: Mail): string {
  if (m.kind === 'gesendet') {
    const b = m.botId ? state.world.bots.find((x) => x.id === m.botId) : null;
    return 'An ' + (b ? `${b.firstName} ${b.lastName}` : m.toAddress);
  }
  return m.fromName;
}

function preview(body: string): string {
  return body.replace(/\s+/g, ' ').trim().slice(0, 110);
}

// ------------------------------------------------------------------ Ordner/Liste
function Liste({ route }: ScreenProps) {
  const { state, sim } = useGame();
  const [folder, setFolder] = useState<Folder>((route.params?.ordner as Folder) ?? 'eingang');
  const [query, setQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [emptyTrash, setEmptyTrash] = useState(false);
  const mails = mailsOf(state);
  const counts = { eingang: 0, gesendet: 0, papierkorb: 0 } as Record<Folder, number>;
  let unread = 0;
  for (const m of mails) {
    counts[m.folder]++;
    if (m.folder === 'eingang' && !m.read) unread++;
  }
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mails
      .filter((m) => m.folder === folder && (!onlyUnread || !m.read))
      .filter((m) => !q || m.subject.toLowerCase().includes(q) || m.fromName.toLowerCase().includes(q) || m.body.toLowerCase().includes(q))
      .sort((a, b) => b.time - a.time || (b.id > a.id ? 1 : -1));
  }, [mails.length, sim.version, folder, query, onlyUnread]);
  return (
    <div class="app-screen pf">
      <header class="pf-header">
        <div class="pf-brand">
          <span class="pf-logo"><Icon name="mail" size={20} stroke={2.2} /></span>
          <div>
            <div class="pf-title">Postfach</div>
            <div class="pf-addr ellipsis">{state.player.email}</div>
          </div>
        </div>
        <div class="header-actions">
          {folder === 'eingang' && unread > 0 && <IconButton icon="check" label="Alle als gelesen markieren" onClick={() => toast(sim.exec<MailResult>(APP, 'alleGelesen').message)} />}
          {folder === 'papierkorb' && counts.papierkorb > 0 && <IconButton icon="trash" label="Papierkorb leeren" onClick={() => setEmptyTrash(true)} />}
        </div>
      </header>
      <div class="pf-tabs">
        {FOLDERS.map((f) => (
          <button key={f.id} class={folder === f.id ? 'sel' : ''} onClick={() => { tap(); setFolder(f.id); }}>
            <Icon name={f.icon} size={18} />
            <span>{f.label}</span>
            {f.id === 'eingang' && unread > 0 && <span class="pf-count">{unread}</span>}
          </button>
        ))}
      </div>
      <VirtualList
        items={items}
        keyOf={(m) => m.id}
        height={() => 84}
        header={
          <div class="pf-tools">
            <div class="search">
              <Icon name="search" size={18} />
              <input value={query} placeholder="In Mails suchen" onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
              {query && <button onClick={() => setQuery('')} aria-label="Suche leeren"><Icon name="close" size={16} /></button>}
            </div>
            {folder === 'eingang' && (
              <div class="chips">
                <button class={'chip' + (!onlyUnread ? ' sel' : '')} onClick={() => setOnlyUnread(false)}>Alle</button>
                <button class={'chip' + (onlyUnread ? ' sel' : '')} onClick={() => setOnlyUnread(true)}>Ungelesen ({unread})</button>
              </div>
            )}
            {folder === 'papierkorb' && <div class="kb-count">Mails im Papierkorb werden nach 30 Tagen endgültig gelöscht.</div>}
          </div>
        }
        render={(m) => (
          <button class={'mail-row' + (m.read ? '' : ' unread')} onClick={() => { tap(); nav.push(APP, 'mail', { id: m.id }); }}>
            <Sender state={state} mail={m} />
            <span class="mail-main">
              <span class="mail-top">
                <span class="mail-from ellipsis">{displayName(state, m)}</span>
                <span class="mail-time">{shortStamp(m.time, state.now)}</span>
              </span>
              <span class="mail-subject ellipsis">
                {m.actions?.length ? <Icon name={m.actionDone ? 'check' : 'star'} size={13} class={m.actionDone ? 'ico-erledigt' : 'ico-aktion'} /> : null}
                {m.answered && <Icon name="reply" size={13} />}
                {m.subject}
              </span>
              <span class="mail-preview ellipsis">{preview(m.body)}</span>
            </span>
            {!m.read && <span class="unread-dot" />}
          </button>
        )}
      />
      {items.length === 0 && (
        <div class="kb-empty-overlay">
          <Empty icon={FOLDERS.find((f) => f.id === folder)!.icon} title={query ? 'Nichts gefunden' : folder === 'eingang' ? (onlyUnread ? 'Alles gelesen' : 'Keine Mails') : folder === 'gesendet' ? 'Noch nichts gesendet' : 'Papierkorb ist leer'} />
        </div>
      )}
      <Confirm open={emptyTrash} danger title="Papierkorb leeren?" text={`${counts.papierkorb} Mails werden endgültig gelöscht.`} confirm="Leeren" onClose={() => setEmptyTrash(false)} onConfirm={() => toast(sim.exec<MailResult>(APP, 'papierkorbLeeren').message)} />
    </div>
  );
}

/** Eingebetteter Inhalt einer anderen App (z. B. geteilter Funkel-Beitrag) */
function MailEmbed({ embed }: { embed: EmbedRef }) {
  const E = APP_UIS[embed.app]?.embed;
  return E ? <div class="pf-embed"><E embed={embed} /></div> : null;
}

// ------------------------------------------------------------------ Lesen
function Lesen({ route }: ScreenProps) {
  const { state, sim } = useGame();
  const id = route.params?.id;
  const mails = mailsOf(state);
  const m = mails.find((x) => x.id === id);
  const [replyOpen, setReplyOpen] = useState(false);
  const [text, setText] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    if (m && !m.read) sim.exec(APP, 'lesen', { id: m.id });
  }, [id]);
  if (!m) {
    return (
      <div class="app-screen pf">
        <Header title="Mail" onBack={() => nav.pop(APP)} variant="hell" />
        <Empty icon="mail" title="Mail nicht mehr vorhanden" text="Sie wurde gelöscht oder archiviert." />
      </div>
    );
  }
  const thread = mails.filter((x) => x.threadId === m.threadId && x.id !== m.id).sort((a, b) => a.time - b.time);
  const canReply = m.folder !== 'papierkorb' && m.kind !== 'gesendet' && !!m.botId;
  const replies = m.quickReplies?.length ? m.quickReplies : [...QUICK_REPLIES[m.tone ?? 'neutral']];
  const send = (t: string) => {
    const r = sim.exec<MailResult>(APP, 'antworten', { id: m.id, text: t });
    toast(r.message);
    if (r.ok) {
      setText('');
      setReplyOpen(false);
    }
  };
  const del = () => {
    const r = sim.exec<MailResult>(APP, 'loeschen', { id: m.id });
    toast(r.message);
    nav.pop(APP);
  };
  return (
    <div class="app-screen pf">
      <Header
        title=""
        variant="hell"
        onBack={() => nav.pop(APP)}
        actions={
          <>
            {m.folder === 'eingang' && <IconButton icon="eyeOff" label="Als ungelesen markieren" onClick={() => { sim.exec(APP, 'lesen', { id: m.id, read: false }); nav.pop(APP); }} />}
            {m.folder === 'papierkorb' && <IconButton icon="restore" label="Wiederherstellen" onClick={() => { toast(sim.exec<MailResult>(APP, 'wiederherstellen', { id: m.id }).message); nav.pop(APP); }} />}
            <IconButton icon="trash" label="Löschen" onClick={() => (m.folder === 'papierkorb' ? setConfirmDel(true) : del())} />
          </>
        }
      />
      <div class="scroll content pf-read">
        <h1 class="pf-subject">{m.subject}</h1>
        <div class="pf-meta">
          <Sender state={state} mail={m} size={44} />
          <div class="pf-meta-main">
            <div class="pf-from">{m.kind === 'gesendet' ? state.player.name : m.fromName}</div>
            <div class="muted small ellipsis">{m.kind === 'gesendet' ? `an ${m.toAddress}` : m.fromAddress}</div>
          </div>
          <div class="muted small">{dayIndex(m.time) === dayIndex(state.now) ? formatClock(m.time) : formatDateTime(m.time)}</div>
        </div>
        <div class="pf-body">{m.body}</div>
        {m.embed && <MailEmbed embed={m.embed} />}
        {m.actions && m.actions.length > 0 && (
          <div class="pf-actions">
            {m.actionDone ? (
              <div class="pf-done">
                <Icon name="check" size={18} />
                <span>{m.actionDone.message}</span>
              </div>
            ) : (
              m.actions.map((a) => (
                <Button
                  key={a.id}
                  kind={a.style}
                  onClick={() => {
                    const r = sim.exec<MailResult>(APP, 'aktion', { id: m.id, actionId: a.id });
                    toast(r.message);
                  }}
                >
                  {a.label}
                </Button>
              ))
            )}
          </div>
        )}
        {thread.length > 0 && (
          <div class="pf-thread">
            <div class="section-title">Verlauf</div>
            {thread.map((t) => (
              <button key={t.id} class="pf-thread-item" onClick={() => nav.push(APP, 'mail', { id: t.id })}>
                <span class="pf-thread-head">
                  <b>{t.kind === 'gesendet' ? 'Du' : t.fromName}</b>
                  <span class="muted small">{dayLabel(t.time, state.now)}, {formatClock(t.time)}</span>
                </span>
                <span class="muted small ellipsis">{preview(t.body)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {canReply && (
        <div class="pf-reply-bar">
          <div class="pf-reply-chips">
            {replies.slice(0, 3).map((r) => (
              <button key={r} class="chip" onClick={() => { tap(); send(r); }}>{r}</button>
            ))}
          </div>
          <Button small icon="reply" onClick={() => setReplyOpen(true)}>Antworten</Button>
        </div>
      )}
      <Sheet open={replyOpen} onClose={() => setReplyOpen(false)} title={`Antwort an ${m.fromName}`}>
        {replies.length > 0 && (
          <div class="chips wrap">
            {replies.map((r) => (
              <button key={r} class="chip" onClick={() => setText(r)}>{r}</button>
            ))}
          </div>
        )}
        <TextField label="Deine Nachricht" value={text} onInput={setText} multiline maxLength={1000} placeholder="Schreibe etwas …" autoFocus />
        <Button full icon="sent" disabled={!text.trim()} onClick={() => send(text)}>Senden</Button>
      </Sheet>
      <Confirm open={confirmDel} danger title="Endgültig löschen?" text="Diese Mail kann danach nicht wiederhergestellt werden." confirm="Löschen" onClose={() => setConfirmDel(false)} onConfirm={del} />
    </div>
  );
}

export const postfachUi: AppUi = {
  id: APP,
  root: 'start',
  screens: { start: Liste, mail: Lesen },
};
