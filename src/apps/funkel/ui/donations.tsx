/** Funkel – Spendenaufrufe (Karte, Detailseite, Anlegen) und Funkel Pro */
import { useState } from 'preact/hooks';
import { FUNKEL } from '../../../config/funkel';
import { effectiveFactors } from '../../../config/settings';
import { formatCents, parseCents } from '../../../core/format';
import { formatDateShort } from '../../../core/time';
import { PLAYER_GIRO } from '../../../core/newGame';
import { MIN_PER_DAY } from '../../../core/time';
import type { ScreenProps } from '../../../ui/appRegistry';
import { Button, Confirm, Empty, Header, Section, Sheet, TextField } from '../../../ui/components/ui';
import { Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { isPlayerAccount } from '../accounts';
import { donationById, donationOpen, donationProgress, proActive, proPrice, proSubscription } from '../money';
import type { Donation, FunkelData } from '../types';
import { AccountName, AccountPic, APP, go, run, setDonationEmbed, timeAgo, useFunkel } from './common';

function remaining(dn: Donation, now: number): string {
  if (dn.status === 'beendet' || now >= dn.end) return 'beendet';
  const m = dn.end - now;
  if (m < 60) return `noch ${m} Min.`;
  if (m < MIN_PER_DAY) return `noch ${Math.ceil(m / 60)} Std.`;
  const days = Math.ceil(m / MIN_PER_DAY);
  return `noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`;
}

export function Progress({ dn }: { dn: Donation }) {
  const p = donationProgress(dn);
  return (
    <div class={'fk-progress' + (dn.reachedAt !== undefined ? ' fk-progress-done' : '')} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
      <span style={{ width: `${Math.max(2, p * 100)}%` }} />
    </div>
  );
}

/** Spendenkarte (Embed) – im Feed, in Mails und überall, wo Embeds erscheinen */
function DonationCard({ id, compact, onOpen }: { id: string; compact?: boolean; onOpen: () => void }) {
  const { state, d } = useFunkel();
  const dn = donationById(d, id);
  if (!dn) {
    return (
      <div class="fk-embed fk-donation">
        <div class="fk-embed-brand"><Icon name="gift" size={14} /> Spendenaufruf</div>
        <span class="fk-sub">Dieser Spendenaufruf ist nicht mehr verfügbar.</span>
      </div>
    );
  }
  return (
    <button class={'fk-embed fk-donation' + (compact ? ' compact' : '')} onClick={(e) => { e.stopPropagation(); onOpen(); }}>
      <div class="fk-embed-brand"><Icon name="gift" size={14} /> Spendenaufruf</div>
      <b class="fk-donation-title">{dn.purpose}</b>
      <Progress dn={dn} />
      <span class="fk-donation-nums">
        <span><b>{formatCents(dn.raised)}</b> von {formatCents(dn.goal)}</span>
        <span>{dn.donors.length} {dn.donors.length === 1 ? 'Spende' : 'Spenden'} · {dn.reachedAt !== undefined && dn.status === 'aktiv' ? 'Ziel erreicht · ' : ''}{remaining(dn, state.now)}</span>
      </span>
    </button>
  );
}
setDonationEmbed(DonationCard);

// ------------------------------------------------------------------ Detailseite
export function DonationScreen({ route }: ScreenProps) {
  const { state, sim, d, me } = useFunkel();
  const dn = donationById(d, route.params?.id);
  const [give, setGive] = useState(false);
  const [ending, setEnding] = useState(false);
  if (!dn) {
    return (
      <div class="app-screen fk">
        <Header title="Spendenaufruf" onBack={go.back} variant="hell" />
        <Empty icon="gift" title="Spendenaufruf nicht gefunden" text="Er wurde beendet und archiviert." />
      </div>
    );
  }
  const owner = d.accounts[dn.account];
  const mine = isPlayerAccount(d, dn.account);
  const open = donationOpen(dn, state.now);
  const donors = dn.donors.slice().reverse();
  return (
    <div class="app-screen fk">
      <Header title="Spendenaufruf" onBack={go.back} variant="hell" />
      <div class="scroll content fk-donation-page">
        <button class="fk-post-who" onClick={() => { tap(); go.profile(dn.account); }}>
          <AccountPic state={state} acc={owner} size={44} />
          <span class="fk-post-meta"><AccountName acc={owner} /><span class="fk-sub">gestartet {timeAgo(dn.start, state.now)}</span></span>
        </button>
        <h2 class="fk-donation-head">{dn.purpose}</h2>
        <Progress dn={dn} />
        <div class="fk-donation-stats">
          <div><b>{formatCents(dn.raised)}</b><span>gesammelt</span></div>
          <div><b>{formatCents(dn.goal)}</b><span>Ziel</span></div>
          <div><b>{dn.donors.length}</b><span>Spenden</span></div>
        </div>
        <p class="fk-sub">
          {open ? `${remaining(dn, state.now)} · endet am ${formatDateShort(dn.end)}` : `Beendet am ${formatDateShort(dn.end)}`}
          {dn.reachedAt !== undefined && ' · Ziel erreicht 🎉'}
        </p>
        <div class="fk-donation-actions">
          {dn.post && <Button small kind="sekundaer" icon="text" onClick={() => go.post(dn.post!)}>Beitrag ansehen</Button>}
          {!mine && open && me?.verified && <Button small icon="gift" onClick={() => setGive(true)}>Spenden</Button>}
          {mine && open && <Button small kind="sekundaer" onClick={() => setEnding(true)}>Beenden und auszahlen</Button>}
          {mine && dn.donors.length > 0 && !dn.thanksPost && <Button small icon="heart" onClick={() => { tap(); const r = run(sim, 'spendeDanken', { id: dn.id }); if (r.ok && r.id) go.post(r.id); }}>Danke sagen</Button>}
          {mine && dn.thanksPost && <Button small kind="text" onClick={() => go.post(dn.thanksPost!)}>Dankesbeitrag ansehen</Button>}
        </div>
        {mine && <p class="fk-hint">Spenden gehen direkt auf dein Girokonto – du siehst jede einzelne Buchung in der Bank-App.</p>}
        <Section title={`Spenderinnen und Spender (${dn.donors.length})`}>
          {donors.length === 0 && <p class="fk-sub fk-pad">Noch keine Spenden.</p>}
          {donors.map((x) => (
            <div key={x.txn} class="fk-donor">
              <AccountPic state={state} acc={x.botId ? d.accounts['u:' + x.botId] : x.from === PLAYER_GIRO ? me ?? undefined : undefined} size={36} />
              <span class="fk-donor-main">
                <b>{x.name}</b>
                {x.message && <span class="fk-sub">„{x.message}“</span>}
              </span>
              <span class="fk-donor-amt">
                <b>{formatCents(x.amount)}</b>
                <span class="fk-sub">{timeAgo(x.time, state.now)}</span>
              </span>
            </div>
          ))}
        </Section>
      </div>
      <GiveSheet open={give} onClose={() => setGive(false)} dn={dn} d={d} />
      <Confirm
        open={ending}
        title="Spendenaufruf beenden?"
        text={`Danach sind keine Spenden mehr möglich. ${formatCents(dn.raised)} liegen bereits auf deinem Girokonto.`}
        confirm="Beenden"
        onConfirm={() => run(sim, 'spendeBeenden', { id: dn.id })}
        onClose={() => setEnding(false)}
      />
    </div>
  );
}

function GiveSheet({ open, onClose, dn }: { open: boolean; onClose: () => void; dn: Donation; d: FunkelData }) {
  const { state, sim } = useFunkel();
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const amount = parseCents(text);
  const balance = state.ledger.accounts[PLAYER_GIRO].balance;
  const err = text && amount === null ? 'Bitte einen gültigen Betrag eingeben (z. B. 5,00).' : amount !== null && amount > balance ? 'Nicht genug Guthaben.' : null;
  const send = () => {
    if (!amount || err) return;
    const r = run(sim, 'spenden', { id: dn.id, amount, message: msg });
    if (r.ok) {
      setText('');
      setMsg('');
      onClose();
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Spenden">
      <p class="fk-sub">Für „{dn.purpose}“ · Guthaben {formatCents(balance)}</p>
      <div class="fk-chips">
        {[200, 500, 1000, 2500].map((c) => (
          <button key={c} class="fk-chip" onClick={() => { tap(); setText(formatCents(c).replace(/\s?€/, '')); }}>{formatCents(c)}</button>
        ))}
      </div>
      <TextField label="Betrag" value={text} onInput={setText} inputMode="decimal" suffix="€" error={err} placeholder="0,00" />
      <TextField label="Nachricht (optional)" value={msg} onInput={setMsg} maxLength={FUNKEL.donations.messageMax} placeholder="Viel Erfolg!" />
      <Button full disabled={!amount || !!err} onClick={send}>{amount ? `${formatCents(amount)} spenden` : 'Spenden'}</Button>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Anlegen
export function NewDonationScreen() {
  const { sim, me } = useFunkel();
  const DN = FUNKEL.donations;
  const [purpose, setPurpose] = useState('');
  const [goalText, setGoalText] = useState('');
  const [days, setDays] = useState(7);
  const [text, setText] = useState('');
  const goal = parseCents(goalText);
  const goalErr = goalText && (goal === null || goal < DN.goalMin || goal > DN.goalMax) ? `Zwischen ${formatCents(DN.goalMin)} und ${formatCents(DN.goalMax)}.` : null;
  const ok = purpose.trim().length >= 3 && goal !== null && !goalErr;
  const submit = () => {
    if (!ok) return;
    const r = run(sim, 'spendenaufruf', { purpose, goal, days, text });
    if (r.ok && r.id) {
      nav.pop(APP);
      nav.push(APP, 'spende', { id: r.id });
    }
  };
  return (
    <div class="app-screen fk">
      <Header title="Spendenaufruf starten" onBack={go.back} variant="hell" />
      <div class="scroll content fk-form">
        <p class="fk-sub">Als @{me?.handle}. Spenden gehen direkt auf dein Girokonto.</p>
        <TextField label="Wofür sammelst du?" value={purpose} onInput={setPurpose} maxLength={DN.purposeMax} placeholder="z. B. Neue Bänke für den Park" />
        <TextField label="Ziel" value={goalText} onInput={setGoalText} inputMode="decimal" suffix="€" error={goalErr} placeholder="500,00" />
        <div class="field">
          <span class="field-label">Laufzeit: {days} {days === 1 ? 'Tag' : 'Tage'}</span>
          <input class="fk-range" type="range" min={DN.daysMin} max={DN.daysMax} value={days} onInput={(e) => setDays(Number((e.target as HTMLInputElement).value))} />
        </div>
        <TextField label="Text zum Beitrag (optional)" value={text} onInput={setText} maxLength={FUNKEL.shortMax} multiline placeholder="Erzähl, warum dir das wichtig ist." />
        <Button full disabled={!ok} onClick={submit} icon="gift">Veröffentlichen</Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Funkel Pro
export function ProScreen() {
  const { state, sim } = useFunkel();
  const [cancel, setCancel] = useState(false);
  const sub = proSubscription(state);
  const active = proActive(state);
  const running = sub?.status === 'aktiv' && active;
  const price = running ? sub!.amount : proPrice(effectiveFactors(state.settings).prices);
  return (
    <div class="app-screen fk">
      <Header title={FUNKEL.pro.name} onBack={go.back} variant="hell" />
      <div class="scroll content fk-pro">
        <div class="fk-pro-hero">
          <Icon name="star" size={34} />
          <b>{FUNKEL.pro.name}</b>
          <span>Funkel ohne Anzeigen</span>
        </div>
        <div class="fk-pro-price"><b>{formatCents(price)}</b> pro Monat</div>
        <ul class="fk-pro-list">
          <li><Icon name="check" size={16} /> Keine Anzeigen im Feed</li>
          <li><Icon name="check" size={16} /> Bezahlt mit Spielgeld vom Girokonto</li>
          <li><Icon name="check" size={16} /> Monatlich kündbar – auch in der Bank-App</li>
        </ul>
        {running && (
          <>
            <p class="fk-pro-state">Aktiv · nächste Abbuchung am <b>{formatDateShort(sub!.nextDue)}</b></p>
            <Button full kind="sekundaer" onClick={() => setCancel(true)}>Kündigen</Button>
          </>
        )}
        {!running && active && sub && (
          <p class="fk-pro-state">Gekündigt · gilt noch bis <b>{formatDateShort(sub.nextDue)}</b></p>
        )}
        {!running && sub?.status === 'pausiert' && <p class="fk-pro-state">Pausiert: Die Abbuchung hat nicht geklappt.</p>}
        {!running && (
          <Button full icon="star" onClick={() => { tap(); run(sim, 'proAbonnieren'); }}>
            {active ? 'Wieder abonnieren' : `Für ${formatCents(price)}/Monat abonnieren`}
          </Button>
        )}
        <p class="fk-hint">Es ist kein echter Kauf: {FUNKEL.pro.name} kostet nur Spielgeld. Der Preis hängt vom Regler „Preise“ in den Einstellungen ab.</p>
      </div>
      <Confirm
        open={cancel}
        title={`${FUNKEL.pro.name} kündigen?`}
        text="Pro bleibt bis zum Ende des bezahlten Monats aktiv. Danach erscheinen wieder Anzeigen."
        confirm="Kündigen"
        danger
        onConfirm={() => run(sim, 'proKuendigen')}
        onClose={() => setCancel(false)}
      />
    </div>
  );
}
