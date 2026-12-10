/** Kronbank – Bank-App (voll) */
import { useMemo, useState } from 'preact/hooks';
import { CATEGORIES, type CategoryId } from '../../config/economy';
import { imageUrl } from '../../core/content/images';
import { formatCents, parseCents } from '../../core/format';
import { PLAYER_CASH, PLAYER_GIRO } from '../../core/newGame';
import { MIN_PER_DAY, dayIndex, dayLabel, formatDate, formatDateTime, intervalLabel } from '../../core/time';
import type { Account, Bot, GameState, Txn } from '../../core/types';
import type { AppUi, ScreenProps } from '../../ui/appRegistry';
import { Avatar, Button, Confirm, Empty, Header, IconButton, Img, Money, Row, Section, Segmented, Sheet, TextField, Toggle, VirtualList } from '../../ui/components/ui';
import { toast, useGame } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { nav } from '../../ui/nav';
import { tap } from '../../ui/platform/device';
import type { BankData, BankResult } from './core';
import { accountParty, categoryIcon, categoryLabel, counterparty, signedAmount, sourceLabel, type Party } from './labels';

const APP = 'kronbank';
const go = (name: string, params?: Record<string, string>) => nav.push(APP, name, params);
const back = () => nav.pop(APP);

function playerAccounts(state: GameState): Account[] {
  return Object.values(state.ledger.accounts).filter((a) => a.owner === 'player');
}

function Logo({ size = 30 }: { size?: number }) {
  return (
    <span class="kb-logo" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size * 0.7} height={size * 0.7}>
        <path d="M3.5 8l4.2 3.3L12 5l4.3 6.3L20.5 8l-1.8 9.5H5.3z" fill="currentColor" />
      </svg>
    </span>
  );
}

function PartyAvatar({ state, party, size = 40 }: { state: GameState; party: Party; size?: number }) {
  if (party.kind === 'bot') {
    const b = state.world.bots.find((x) => x.id === party.id);
    if (b) return <Avatar avatar={b.avatar} size={size} />;
  }
  if (party.kind === 'firma') {
    const c = state.world.companies.find((x) => x.id === party.id);
    if (c) return <Img class="logo-img" src={imageUrl(c.logo, { label: c.name[0] })} alt="" style={{ width: size, height: size }} />;
  }
  return (
    <span class="party-icon" style={{ width: size, height: size }}>
      <Icon name={party.kind === 'spieler' ? 'transfer' : 'star'} size={size * 0.5} />
    </span>
  );
}

function TxnRow({ t, state, mine }: { t: Txn; state: GameState; mine: Set<string> }) {
  const amount = signedAmount(t, mine);
  const party = counterparty(state, t, mine);
  return (
    <button class="txn" onClick={() => { tap(); go('umsatz', { id: t.id }); }}>
      <PartyAvatar state={state} party={party} />
      <span class="txn-main">
        <span class="txn-name ellipsis">{party.name}</span>
        <span class="txn-purpose ellipsis">{t.purpose}</span>
      </span>
      <span class="txn-right">
        <Money cents={amount === 0 ? t.amount : amount} sign={amount > 0} />
        <span class="txn-cat">{categoryLabel(t.category)}</span>
      </span>
    </button>
  );
}

// ------------------------------------------------------------------ Übersicht
function Start() {
  const { state } = useGame();
  const accs = playerAccounts(state);
  const giro = state.ledger.accounts[PLAYER_GIRO];
  const cash = state.ledger.accounts[PLAYER_CASH];
  const pots = accs.filter((a) => a.kind === 'sparen' && !a.closed);
  const mine = useMemo(() => new Set(accs.map((a) => a.id)), [accs.length]);
  const recent: Txn[] = [];
  for (let i = state.ledger.txns.length - 1; i >= 0 && recent.length < 5; i--) {
    const t = state.ledger.txns[i];
    if (t.from === PLAYER_GIRO || t.to === PLAYER_GIRO) recent.push(t);
  }
  const bank = state.modules[APP].data as BankData;
  const open = bank.invoices.filter((i) => i.status === 'offen');
  const subs = state.subscriptions.filter((s) => s.from === PLAYER_GIRO && s.status !== 'gekuendigt');
  const total = accs.filter((a) => !a.closed).reduce((s, a) => s + a.balance, 0);
  return (
    <div class="app-screen kb">
      <header class="kb-header">
        <Logo />
        <span class="kb-name">{state.settings.bankName}</span>
        <span class="kb-hello">Hallo {state.player.name.split(' ')[0]}</span>
      </header>
      <div class="scroll content kb-content">
        <button class="kb-card" onClick={() => go('umsaetze', { konto: PLAYER_GIRO })}>
          <div class="kb-card-top">
            <span>Girokonto</span>
            <span class="kb-num">{giro.number}</span>
          </div>
          <Money cents={giro.balance} class="kb-balance" />
          <div class="kb-card-bottom">
            <span>Gesamtvermögen</span>
            <Money cents={total} />
          </div>
        </button>
        <div class="kb-actions">
          <button onClick={() => go('ueberweisen')}><span><Icon name="transfer" /></span>Überweisen</button>
          <button onClick={() => go('sparen')}><span><Icon name="piggy" /></span>Zurücklegen</button>
          <button onClick={() => go('bargeld')}><span><Icon name="cash" /></span>Bargeld</button>
          <button onClick={() => go('abos')}><span><Icon name="repeat" /></span>Abos</button>
        </div>
        {open.length > 0 && (
          <Section title="Offene Rechnungen">
            {open.map((inv) => {
              const c = state.world.companies.find((x) => x.id === inv.companyId);
              const mail = (state.modules['postfach']?.data as { mails: { id: string; actions?: { params: Record<string, unknown> }[] }[] } | undefined)?.mails.find((m) => m.actions?.some((a) => a.params.invoiceId === inv.id));
              return (
                <Row
                  key={inv.id}
                  icon="invoice"
                  iconColor={inv.reminded ? '#d64545' : '#d9822b'}
                  title={`${c?.name ?? 'Rechnung'}: ${inv.title}`}
                  sub={`fällig am ${formatDate(inv.due)}${inv.reminded ? ' · überfällig' : ''}`}
                  right={<Money cents={-inv.amount} />}
                  onClick={mail ? () => nav.openLink({ app: 'postfach', route: 'mail', params: { id: mail.id } }) : undefined}
                />
              );
            })}
          </Section>
        )}
        <Section title="Konten">
          <Row icon="home" iconColor="#123a63" title="Girokonto" sub={giro.number} right={<Money cents={giro.balance} />} chevron onClick={() => go('umsaetze', { konto: PLAYER_GIRO })} />
          {pots.map((p) => (
            <Row key={p.id} icon="piggy" iconColor="#2a8f6a" title={p.name} sub={p.goal ? `Ziel ${formatCents(p.goal)}` : 'Sparfach'} right={<Money cents={p.balance} />} chevron onClick={() => go('sparen')} />
          ))}
          <Row icon="cash" iconColor="#a07a1a" title="Bargeld" sub="Im Portemonnaie" right={<Money cents={cash.balance} />} chevron onClick={() => go('bargeld')} />
          <Row icon="work" title="Geschäftskonto" sub="Mit deiner ersten Firma (Werkbank, späteres Update)" right={<Icon name="lock" size={16} />} />
        </Section>
        <Section title="Letzte Umsätze">
          {recent.length === 0 && <div class="pad muted">Noch keine Umsätze.</div>}
          {recent.map((t) => (
            <TxnRow key={t.id} t={t} state={state} mine={mine} />
          ))}
          <Row title={<span class="kb-link">Alle Umsätze</span>} chevron onClick={() => go('umsaetze', { konto: PLAYER_GIRO })} />
        </Section>
        {subs.length > 0 && (
          <Section title="Nächste Abbuchungen">
            {subs
              .slice()
              .sort((a, b) => a.nextDue - b.nextDue)
              .slice(0, 3)
              .map((s) => (
                <Row key={s.id} icon="repeat" title={s.name} sub={`${formatDate(s.retryAt ?? s.nextDue)} · ${s.payee}`} right={<Money cents={-s.amount} />} onClick={() => go('abos')} />
              ))}
          </Section>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Umsätze (Suche, Filter, virtualisierte Liste)
type Item = { kind: 'kopf'; key: string; label: string; sum: number } | { kind: 'txn'; key: string; t: Txn };
const ZEITRAEUME = [
  { id: '7', label: '7 Tage' },
  { id: '30', label: '30 Tage' },
  { id: '90', label: '90 Tage' },
  { id: 'alle', label: 'Alle' },
] as const;

function Umsaetze({ route }: ScreenProps) {
  const { state } = useGame();
  const accs = playerAccounts(state);
  const [konto, setKonto] = useState(route.params?.konto ?? PLAYER_GIRO);
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [zeitraum, setZeitraum] = useState<string>('alle');
  const [kategorie, setKategorie] = useState<string | null>(null);
  const [richtung, setRichtung] = useState<'alle' | 'ein' | 'aus'>('alle');
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const ids = konto === 'alle' ? accs.map((a) => a.id) : [konto];
  const mine = new Set(konto === 'alle' ? accs.map((a) => a.id) : [konto]);
  const minC = parseCents(minText);
  const maxC = parseCents(maxText);
  const txnCount = state.ledger.txns.length;
  const items = useMemo(() => {
    const out: Item[] = [];
    const q = query.trim().toLowerCase();
    const since = zeitraum === 'alle' ? -Infinity : state.now - Number(zeitraum) * MIN_PER_DAY;
    let lastDay = -1;
    let head: Extract<Item, { kind: 'kopf' }> | null = null;
    for (let i = state.ledger.txns.length - 1; i >= 0; i--) {
      const t = state.ledger.txns[i];
      if (!ids.includes(t.from) && !ids.includes(t.to)) continue;
      if (t.time < since) break;
      const amt = signedAmount(t, mine);
      if (richtung === 'ein' && amt <= 0) continue;
      if (richtung === 'aus' && amt >= 0) continue;
      if (kategorie && t.category !== kategorie) continue;
      if (minC !== null && t.amount < minC) continue;
      if (maxC !== null && t.amount > maxC) continue;
      if (q) {
        const party = counterparty(state, t, mine).name.toLowerCase();
        if (!party.includes(q) && !t.purpose.toLowerCase().includes(q) && !categoryLabel(t.category).toLowerCase().includes(q) && !formatCents(t.amount).includes(q)) continue;
      }
      const d = dayIndex(t.time);
      if (d !== lastDay) {
        head = { kind: 'kopf', key: 'k' + d, label: dayLabel(t.time, state.now), sum: 0 };
        out.push(head);
        lastDay = d;
      }
      head!.sum += amt;
      out.push({ kind: 'txn', key: t.id, t });
    }
    return out;
  }, [txnCount, konto, query, zeitraum, kategorie, richtung, minText, maxText, state.now - (state.now % 60)]);
  const activeFilters = (zeitraum !== 'alle' ? 1 : 0) + (kategorie ? 1 : 0) + (richtung !== 'alle' ? 1 : 0) + (minC !== null || maxC !== null ? 1 : 0);
  const count = items.filter((i) => i.kind === 'txn').length;
  const balance = konto === 'alle' ? accs.reduce((s, a) => s + a.balance, 0) : state.ledger.accounts[konto]?.balance ?? 0;
  return (
    <div class="app-screen kb">
      <Header title="Umsätze" sub={<span>Kontostand <Money cents={balance} /></span>} onBack={back} actions={<IconButton icon="filter" label="Filter" onClick={() => setFilterOpen(true)} badge={activeFilters} />} />
      <VirtualList
        items={items}
        keyOf={(i) => i.key}
        height={(i) => (i.kind === 'kopf' ? 38 : 68)}
        header={
          <div class="kb-tools">
            <div class="search">
              <Icon name="search" size={18} />
              <input value={query} placeholder="Suchen: Name, Zweck, Betrag" onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
              {query && <button onClick={() => setQuery('')} aria-label="Suche leeren"><Icon name="close" size={16} /></button>}
            </div>
            <div class="chips">
              {[...accs.filter((a) => !a.closed || a.balance !== 0), { id: 'alle', name: 'Alle Konten' } as Account].map((a) => (
                <button key={a.id} class={'chip' + (konto === a.id ? ' sel' : '')} onClick={() => setKonto(a.id)}>{a.name}</button>
              ))}
            </div>
            <div class="kb-count">{count} {count === 1 ? 'Buchung' : 'Buchungen'}{activeFilters ? ' (gefiltert)' : ''}</div>
          </div>
        }
        render={(i) =>
          i.kind === 'kopf' ? (
            <div class="day-head">
              <span>{i.label}</span>
              <Money cents={i.sum} sign />
            </div>
          ) : (
            <TxnRow t={i.t} state={state} mine={mine} />
          )
        }
      />
      {count === 0 && <div class="kb-empty-overlay"><Empty icon="search" title="Keine Umsätze" text="Für diese Auswahl gibt es keine Buchungen." /></div>}
      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter">
        <div>
          <div class="field-label">Zeitraum</div>
          <div class="chips">{ZEITRAEUME.map((z) => <button key={z.id} class={'chip' + (zeitraum === z.id ? ' sel' : '')} onClick={() => setZeitraum(z.id)}>{z.label}</button>)}</div>
        </div>
        <div>
          <div class="field-label">Richtung</div>
          <Segmented value={richtung} onChange={setRichtung} options={[{ id: 'alle', label: 'Alle' }, { id: 'ein', label: 'Eingänge' }, { id: 'aus', label: 'Ausgänge' }]} />
        </div>
        <div>
          <div class="field-label">Kategorie</div>
          <div class="chips wrap">
            <button class={'chip' + (!kategorie ? ' sel' : '')} onClick={() => setKategorie(null)}>Alle</button>
            {(Object.keys(CATEGORIES) as CategoryId[]).map((c) => (
              <button key={c} class={'chip' + (kategorie === c ? ' sel' : '')} onClick={() => setKategorie(c)}>{CATEGORIES[c].label}</button>
            ))}
          </div>
        </div>
        <div class="two">
          <TextField label="Betrag ab" value={minText} onInput={setMinText} inputMode="decimal" suffix="€" error={minText && minC === null ? 'Ungültig' : null} />
          <TextField label="Betrag bis" value={maxText} onInput={setMaxText} inputMode="decimal" suffix="€" error={maxText && maxC === null ? 'Ungültig' : null} />
        </div>
        <div class="two">
          <Button kind="sekundaer" onClick={() => { setZeitraum('alle'); setKategorie(null); setRichtung('alle'); setMinText(''); setMaxText(''); }}>Zurücksetzen</Button>
          <Button onClick={() => setFilterOpen(false)}>Anzeigen</Button>
        </div>
      </Sheet>
    </div>
  );
}

// ------------------------------------------------------------------ Detail
function Umsatz({ route }: ScreenProps) {
  const { state } = useGame();
  const t = state.ledger.txns.find((x) => x.id === route.params?.id);
  if (!t) {
    return (
      <div class="app-screen kb">
        <Header title="Umsatz" onBack={back} />
        <Empty icon="invoice" title="Nicht mehr verfügbar" text="Diese Buchung wurde archiviert." />
      </div>
    );
  }
  const mine = new Set(playerAccounts(state).map((a) => a.id));
  const amount = signedAmount(t, mine);
  const party = counterparty(state, t, mine);
  const from = accountParty(state, t.from);
  const to = accountParty(state, t.to);
  const myAcc = mine.has(t.to) ? t.to : t.from;
  const balanceAfter = myAcc === t.to ? t.toBalance : t.fromBalance;
  const origin = () => {
    if (t.source.kind === 'mail' && t.source.ref) nav.openLink({ app: 'postfach', route: 'mail', params: { id: t.source.ref } });
    else if ((t.source.kind === 'abo' || t.source.kind === 'dauerauftrag') && t.source.ref) go('abos');
  };
  const hasOrigin = (t.source.kind === 'mail' || t.source.kind === 'abo' || t.source.kind === 'dauerauftrag') && !!t.source.ref;
  return (
    <div class="app-screen kb">
      <Header title="Umsatz" onBack={back} />
      <div class="scroll content">
        <div class="txn-hero">
          <PartyAvatar state={state} party={party} size={64} />
          <div class="txn-hero-name">{party.name}</div>
          <Money cents={amount === 0 ? t.amount : amount} sign={amount > 0} class="txn-hero-amount" />
          <div class="muted">{formatDateTime(t.time)}</div>
        </div>
        <Section>
          <Row title="Verwendungszweck" sub={t.purpose} />
          <Row icon={categoryIcon(t.category)} title="Kategorie" right={categoryLabel(t.category)} />
          <Row title="Von" right={from.name} />
          <Row title="An" right={to.name} />
          <Row title="Kontostand danach" right={<Money cents={balanceAfter} />} />
          <Row title="Quelle" right={sourceLabel(t.source.kind)} onClick={hasOrigin ? origin : undefined} chevron={hasOrigin} />
          <Row title="Buchungs-ID" right={<span class="mono">{t.id}</span>} />
        </Section>
        {hasOrigin && (
          <div class="pad">
            <Button kind="sekundaer" full icon={t.source.kind === 'mail' ? 'mail' : 'repeat'} onClick={origin}>
              {t.source.kind === 'mail' ? 'Zur zugehörigen E-Mail' : 'Zum Abo'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Überweisen
function Ueberweisen() {
  const { state, sim } = useGame();
  const [bot, setBot] = useState<Bot | null>(null);
  const [amountText, setAmountText] = useState('');
  const [purpose, setPurpose] = useState('');
  const [monthly, setMonthly] = useState(false);
  const [step, setStep] = useState<'wahl' | 'daten' | 'pruefen' | 'fertig'>('wahl');
  const [result, setResult] = useState<BankResult | null>(null);
  const giro = state.ledger.accounts[PLAYER_GIRO];
  const amount = parseCents(amountText);
  const amountError = amountText && amount === null ? 'Bitte einen gültigen Betrag eingeben (z. B. 12,50).' : amount !== null && amount > giro.balance ? 'Nicht genug Guthaben – Überziehen ist nicht möglich.' : amount === 0 ? 'Betrag muss größer als 0 sein.' : null;
  const contacts = state.player.contacts.map((c) => ({ c, b: state.world.bots.find((x) => x.id === c.botId)! })).filter((x) => x.b);
  const relLabel: Record<string, string> = { familie: 'Familie', freund: 'Freund:in', kollege: 'Kolleg:in', bekannt: 'Bekannt' };
  if (step === 'wahl') {
    return (
      <div class="app-screen kb">
        <Header title="Überweisen" sub="Empfänger wählen" onBack={back} />
        <div class="scroll content">
          <Section title="Deine Kontakte">
            {contacts.map(({ c, b }) => (
              <Row key={b.id} lead={<Avatar avatar={b.avatar} size={40} />} title={`${b.firstName} ${b.lastName}`} sub={relLabel[c.relation]} chevron onClick={() => { setBot(b); setStep('daten'); }} />
            ))}
          </Section>
        </div>
      </div>
    );
  }
  if (step === 'daten' && bot) {
    return (
      <div class="app-screen kb">
        <Header title="Überweisen" sub={`an ${bot.firstName} ${bot.lastName}`} onBack={() => setStep('wahl')} />
        <div class="scroll content form">
          <div class="kb-to"><Avatar avatar={bot.avatar} size={48} /><div><b>{bot.firstName} {bot.lastName}</b><div class="muted">{state.ledger.accounts[bot.accountId].number}</div></div></div>
          <TextField label="Betrag" value={amountText} onInput={setAmountText} inputMode="decimal" suffix="€" placeholder="0,00" error={amountError} autoFocus />
          <div class="muted small">Verfügbar: {formatCents(giro.balance)}</div>
          <TextField label="Verwendungszweck" value={purpose} onInput={setPurpose} maxLength={80} placeholder="z. B. Danke fürs Essen" />
          <div class="toggle-row">
            <div><b>Monatlich wiederholen</b><div class="muted small">Als Dauerauftrag, erste Wiederholung in 30 Tagen</div></div>
            <Toggle value={monthly} onChange={setMonthly} />
          </div>
          <Button full disabled={!amount || !!amountError} onClick={() => setStep('pruefen')}>Weiter</Button>
        </div>
      </div>
    );
  }
  if (step === 'pruefen' && bot && amount) {
    return (
      <div class="app-screen kb">
        <Header title="Überweisung prüfen" onBack={() => setStep('daten')} />
        <div class="scroll content form">
          <div class="txn-hero">
            <Avatar avatar={bot.avatar} size={64} />
            <div class="txn-hero-name">{bot.firstName} {bot.lastName}</div>
            <Money cents={-amount} class="txn-hero-amount" />
          </div>
          <Section>
            <Row title="Von" right="Girokonto" />
            <Row title="Verwendungszweck" right={purpose.trim() || 'Überweisung'} />
            <Row title="Ausführung" right={monthly ? 'Jetzt und dann monatlich' : 'Sofort'} />
            <Row title="Kontostand danach" right={<Money cents={giro.balance - amount} />} />
          </Section>
          <Button
            full
            icon="check"
            onClick={() => {
              const r = sim.exec<BankResult>(APP, 'ueberweisen', { botId: bot.id, amount, purpose, monthly });
              setResult(r);
              if (r.ok) setStep('fertig');
              else toast(r.message);
            }}
          >
            Jetzt überweisen
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div class="app-screen kb">
      <Header title="Überweisen" onBack={back} />
      <div class="done">
        <span class="done-icon"><Icon name="check" size={40} stroke={2.4} /></span>
        <div class="done-title">Erledigt</div>
        <div class="muted">{result?.message}</div>
        <Button onClick={back}>Zur Übersicht</Button>
        {result?.ok && result.txnId && <Button kind="text" onClick={() => nav.replace(APP, 'umsatz', { id: result.txnId! })}>Buchung ansehen</Button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Sparfächer
function AmountSheet({ open, title, max, confirm, onClose, onSubmit }: { open: boolean; title: string; max: number; confirm: string; onClose: () => void; onSubmit: (c: number) => void }) {
  const [text, setText] = useState('');
  const c = parseCents(text);
  const err = text && c === null ? 'Ungültiger Betrag' : c !== null && c > max ? `Höchstens ${formatCents(max)}` : null;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <TextField label="Betrag" value={text} onInput={setText} inputMode="decimal" suffix="€" placeholder="0,00" error={err} autoFocus />
      <div class="muted small">Verfügbar: {formatCents(max)}</div>
      <Button full disabled={!c || !!err} onClick={() => { onSubmit(c!); setText(''); onClose(); }}>{confirm}</Button>
    </Sheet>
  );
}

function Sparen() {
  const { state, sim } = useGame();
  const pots = playerAccounts(state).filter((a) => a.kind === 'sparen' && !a.closed);
  const giro = state.ledger.accounts[PLAYER_GIRO];
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [put, setPut] = useState<Account | null>(null);
  const [take, setTake] = useState<Account | null>(null);
  const [close, setClose] = useState<Account | null>(null);
  const run = (cmd: string, p: object) => toast(sim.exec<BankResult>(APP, cmd, p).message);
  const goalC = parseCents(goal);
  return (
    <div class="app-screen kb">
      <Header title="Sparfächer" sub={`Girokonto: ${formatCents(giro.balance)}`} onBack={back} actions={<IconButton icon="plus" label="Neues Sparfach" onClick={() => setNewOpen(true)} />} />
      <div class="scroll content">
        {pots.length === 0 && (
          <Empty icon="piggy" title="Noch kein Sparfach" text="Lege Geld für ein Ziel zurück – getrennt vom Girokonto.">
            <Button icon="plus" onClick={() => setNewOpen(true)}>Sparfach anlegen</Button>
          </Empty>
        )}
        {pots.map((p) => {
          const pct = p.goal ? Math.min(100, Math.round((p.balance / p.goal) * 100)) : null;
          return (
            <div class="pot" key={p.id}>
              <div class="pot-top">
                <span class="pot-icon"><Icon name="piggy" /></span>
                <div class="pot-main">
                  <div class="pot-name">{p.name}</div>
                  <div class="muted small">{p.goal ? `${pct} % von ${formatCents(p.goal)}` : 'Ohne Ziel'}</div>
                </div>
                <Money cents={p.balance} class="pot-balance" />
              </div>
              {pct !== null && <div class="progress"><div style={{ width: pct + '%' }} /></div>}
              <div class="pot-actions">
                <Button small onClick={() => setPut(p)}>Zurücklegen</Button>
                <Button small kind="sekundaer" disabled={p.balance === 0} onClick={() => setTake(p)}>Entnehmen</Button>
                <Button small kind="text" onClick={() => setClose(p)}>Auflösen</Button>
              </div>
            </div>
          );
        })}
      </div>
      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="Neues Sparfach">
        <TextField label="Wofür sparst du?" value={name} onInput={setName} maxLength={30} placeholder="z. B. Urlaub" autoFocus />
        <TextField label="Sparziel (optional)" value={goal} onInput={setGoal} inputMode="decimal" suffix="€" error={goal && goalC === null ? 'Ungültiger Betrag' : null} />
        <Button full disabled={!name.trim() || (!!goal && goalC === null)} onClick={() => { run('sparfachAnlegen', { name, goal: goalC ?? undefined }); setName(''); setGoal(''); setNewOpen(false); }}>Anlegen</Button>
      </Sheet>
      <AmountSheet open={!!put} title={`Zurücklegen: ${put?.name ?? ''}`} max={giro.balance} confirm="Zurücklegen" onClose={() => setPut(null)} onSubmit={(c) => run('zuruecklegen', { potId: put!.id, amount: c })} />
      <AmountSheet open={!!take} title={`Entnehmen: ${take?.name ?? ''}`} max={take?.balance ?? 0} confirm="Ins Girokonto" onClose={() => setTake(null)} onSubmit={(c) => run('entnehmen', { potId: take!.id, amount: c })} />
      <Confirm open={!!close} title="Sparfach auflösen?" text={`Das Guthaben von ${formatCents(close?.balance ?? 0)} wird auf dein Girokonto übertragen.`} confirm="Auflösen" onClose={() => setClose(null)} onConfirm={() => run('sparfachAufloesen', { potId: close!.id })} />
    </div>
  );
}

// ------------------------------------------------------------------ Bargeld
function Bargeld() {
  const { state, sim } = useGame();
  const giro = state.ledger.accounts[PLAYER_GIRO];
  const cash = state.ledger.accounts[PLAYER_CASH];
  const [mode, setMode] = useState<'abheben' | 'einzahlen' | null>(null);
  const [biz, setBiz] = useState<string | null>(null);
  return (
    <div class="app-screen kb">
      <Header title="Bargeld" onBack={back} />
      <div class="scroll content">
        <div class="cash-card">
          <Icon name="cash" size={30} />
          <div>
            <div class="muted small">Im Portemonnaie</div>
            <Money cents={cash.balance} class="kb-balance dark" />
          </div>
        </div>
        <Section>
          <Row icon="download" iconColor="#123a63" title="Abheben" sub={`Vom Girokonto (${formatCents(giro.balance)})`} chevron onClick={() => setMode('abheben')} />
          <Row icon="upload" iconColor="#2a8f6a" title="Einzahlen" sub="Bargeld aufs Girokonto" chevron onClick={() => setMode('einzahlen')} />
          <Row icon="work" title="Auf Geschäftskonto einzahlen" sub="Verfügbar, sobald du eine Firma hast" chevron onClick={() => setBiz(sim.exec<BankResult>(APP, 'geschaeftEinzahlen', { accountId: '', amount: 1 }).message)} />
        </Section>
      </div>
      <AmountSheet open={mode === 'abheben'} title="Abheben" max={giro.balance} confirm="Abheben" onClose={() => setMode(null)} onSubmit={(c) => toast(sim.exec<BankResult>(APP, 'abheben', { amount: c }).message)} />
      <AmountSheet open={mode === 'einzahlen'} title="Einzahlen" max={cash.balance} confirm="Einzahlen" onClose={() => setMode(null)} onSubmit={(c) => toast(sim.exec<BankResult>(APP, 'einzahlen', { amount: c }).message)} />
      <Confirm open={!!biz} title="Kein Geschäftskonto" text={biz} confirm="Verstanden" onClose={() => setBiz(null)} onConfirm={() => {}} />
    </div>
  );
}

// ------------------------------------------------------------------ Abos & Daueraufträge
function inDays(t: number, now: number): string {
  const d = dayIndex(t) - dayIndex(now);
  return d <= 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`;
}

function Abos() {
  const { state, sim } = useGame();
  const [cancel, setCancel] = useState<string | null>(null);
  const mine = state.subscriptions.filter((s) => state.ledger.accounts[s.from]?.owner === 'player');
  const active = mine.filter((s) => s.status !== 'gekuendigt').sort((a, b) => (a.retryAt ?? a.nextDue) - (b.retryAt ?? b.nextDue));
  const ended = mine.filter((s) => s.status === 'gekuendigt');
  const monthly = active.filter((s) => s.status === 'aktiv' && s.interval.unit === 'month' && s.interval.every === 1).reduce((x, s) => x + s.amount, 0);
  const target = mine.find((s) => s.id === cancel);
  return (
    <div class="app-screen kb">
      <Header title="Abos & Daueraufträge" sub={`Monatlich: ${formatCents(monthly)}`} onBack={back} />
      <div class="scroll content">
        {active.length === 0 && <Empty icon="repeat" title="Keine aktiven Abos" text="Abos und Daueraufträge erscheinen hier mit der nächsten Abbuchung." />}
        {active.length > 0 && (
          <Section title="Aktiv">
            {active.map((s) => (
              <div class="sub" key={s.id}>
                <div class="sub-top">
                  <span class={'sub-kind ' + s.kind}>{s.kind === 'abo' ? 'Abo' : 'Dauerauftrag'}</span>
                  {s.status === 'pausiert' && <span class="sub-kind warn">Pausiert</span>}
                  <Money cents={-s.amount} class="sub-amount" />
                </div>
                <div class="sub-name">{s.name}</div>
                <div class="muted small">An {s.payee} · {intervalLabel(s.interval.unit, s.interval.every)}</div>
                <div class="muted small">
                  {s.status === 'pausiert' ? 'Pausiert nach fehlgeschlagenen Abbuchungen' : s.retryAt ? `Neuer Versuch am ${formatDate(s.retryAt)} (nicht genug Guthaben)` : `Nächste Abbuchung: ${formatDate(s.nextDue)} (${inDays(s.nextDue, state.now)})`}
                </div>
                <div class="sub-actions">
                  {s.status === 'pausiert' && <Button small onClick={() => toast(sim.exec<BankResult>(APP, 'aboFortsetzen', { id: s.id }).message)}>Fortsetzen</Button>}
                  <Button small kind="sekundaer" onClick={() => setCancel(s.id)}>Kündigen</Button>
                </div>
              </div>
            ))}
          </Section>
        )}
        {ended.length > 0 && (
          <Section title="Gekündigt">
            {ended.map((s) => (
              <Row key={s.id} icon="repeat" title={s.name} sub={`Gekündigt am ${formatDate(s.cancelledAt ?? state.now)} · ${s.payments} Zahlungen`} right={<Money cents={-s.amount} />} />
            ))}
          </Section>
        )}
      </div>
      <Confirm open={!!target} danger title={`${target?.kind === 'abo' ? 'Abo' : 'Dauerauftrag'} kündigen?`} text={`„${target?.name}“ wird sofort beendet. Es wird nichts mehr abgebucht.`} confirm="Kündigen" onClose={() => setCancel(null)} onConfirm={() => toast(sim.exec<BankResult>(APP, 'aboKuendigen', { id: target!.id }).message)} />
    </div>
  );
}

export const kronbankUi: AppUi = {
  id: APP,
  root: 'start',
  screens: { start: Start, umsaetze: Umsaetze, umsatz: Umsatz, ueberweisen: Ueberweisen, sparen: Sparen, bargeld: Bargeld, abos: Abos },
};
