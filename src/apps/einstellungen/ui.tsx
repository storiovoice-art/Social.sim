/** Einstellungen-App (voll) */
import { useState } from 'preact/hooks';
import { APPS } from '../../config/apps';
import { GAME } from '../../config/game';
import { LEVEL_LABELS, PRESETS, SLIDERS, matchPreset, type Level, type Settings } from '../../config/settings';
import { CATCH_UP, SPEEDS } from '../../config/time';
import { formatDateTime, MIN_PER_DAY } from '../../core/time';
import type { ScreenProps, AppUi } from '../../ui/appRegistry';
import { AvatarEditor } from '../../ui/components/AvatarEditor';
import { Avatar, Button, Confirm, Header, LevelSlider, Row, Section, Segmented, TextField, Toggle } from '../../ui/components/ui';
import { toast, useGame } from '../../ui/hooks';
import { host } from '../../ui/host';
import { AppIcon, Icon } from '../../ui/icons';
import { nav } from '../../ui/nav';
import { exportFile, pickTextFile } from '../../ui/platform/device';

const APP = 'einstellungen';
const go = (name: string) => nav.push(APP, name);
const back = () => nav.pop(APP);

function useSettings() {
  const { state, sim } = useGame();
  const set = (fn: (s: Settings) => void) => {
    sim.mutate((c) => fn(c.state.settings));
    host.applyFeedbackSettings();
  };
  return { s: state.settings, set, state, sim };
}

function Screen({ title, children, sub }: { title: string; children: preact.ComponentChildren; sub?: string }) {
  return (
    <div class="app-screen settings-app">
      <Header title={title} sub={sub} onBack={back} variant="hell" />
      <div class="scroll content">{children}</div>
    </div>
  );
}

function Start() {
  const { s, state } = useSettings();
  const preset = matchPreset(s);
  const speed = SPEEDS.find((x) => x.id === s.speed);
  const catchUp = CATCH_UP.find((x) => x.id === s.catchUp);
  return (
    <div class="app-screen settings-app">
      <Header title="Einstellungen" variant="hell" />
      <div class="scroll content">
        <button class="profile-card" onClick={() => go('profil')}>
          <Avatar avatar={state.player.avatar} size={64} />
          <div class="pc-main">
            <div class="pc-name">{state.player.name}</div>
            <div class="pc-sub">{state.player.email}</div>
            <div class="pc-sub">{state.player.phone}</div>
          </div>
          <span class="pc-edit"><Icon name="chevron" /></span>
        </button>
        <Section title="Spiel">
          <Row icon="clock" iconColor="#3c7be0" title="Spielzeit-Tempo" sub={speed?.label} chevron onClick={() => go('tempo')} />
          <Row icon="cash" iconColor="#1f9d6b" title="Schwierigkeit & Geld" sub={preset ? `Preset: ${preset.label}` : 'Benutzerdefiniert'} chevron onClick={() => go('geld')} />
          <Row icon="globe" iconColor="#d9822b" title="Weltaktivität" sub={`Feed: ${LEVEL_LABELS.aktivitaet[s.world.feed - 1]} · Nachrichten: ${LEVEL_LABELS.aktivitaet[s.world.chat - 1]}`} chevron onClick={() => go('welt')} />
          <Row icon="robot" iconColor="#8a5cd6" title="Bot-Verhalten" sub="Freundlichkeit, Kritik, Aufdringlichkeit" chevron onClick={() => go('bots')} />
          <Row icon="restore" iconColor="#5b6b80" title="Offline-Nachholen" sub={catchUp?.label} chevron onClick={() => go('nachholen')} />
        </Section>
        <Section title="Gerät">
          <Row icon="palette" iconColor="#c2477a" title="Darstellung" sub={s.theme === 'system' ? 'Wie System' : s.theme === 'dunkel' ? 'Dunkel' : 'Hell'} chevron onClick={() => go('darstellung')} />
          <Row icon="sound" iconColor="#e0603c" title="Töne & Vibration" sub={`${s.sound ? 'Töne an' : 'Töne aus'} · ${s.vibration ? 'Vibration an' : 'Vibration aus'}`} chevron onClick={() => go('toene')} />
          <Row icon="bell" iconColor="#e8a425" title="Benachrichtigungen" sub="Pro App ein- oder ausschalten" chevron onClick={() => go('benachrichtigungen')} />
        </Section>
        <Section title="Daten">
          <Row icon="save" iconColor="#2f8f9d" title="Spielstand" sub="Exportieren, importieren, zurücksetzen" chevron onClick={() => go('spielstand')} />
          <Row icon="info" iconColor="#6b7280" title="Info" sub={`Version ${GAME.version}`} chevron onClick={() => go('info')} />
        </Section>
      </div>
    </div>
  );
}

function Profil() {
  const { state, sim } = useGame();
  const [name, setName] = useState(state.player.name);
  return (
    <Screen title="Profil & Avatar">
      <Section title="Avatar">
        <div class="pad">
          <AvatarEditor value={state.player.avatar} inventory={state.player.inventory} onChange={(a) => sim.mutate((c) => (c.state.player.avatar = a))} />
        </div>
      </Section>
      <Section title="Name" hint="Dein Name erscheint in Mails und später auf deinen Profilen.">
        <div class="pad">
          <TextField value={name} onInput={setName} maxLength={40} />
          <div class="row-gap" />
          <Button
            small
            disabled={name.trim().length < 2 || name.trim() === state.player.name}
            onClick={() => {
              sim.mutate((c) => (c.state.player.name = name.trim()));
              toast('Name gespeichert');
            }}
          >
            Speichern
          </Button>
        </div>
      </Section>
      <Section title="Kontakt">
        <Row icon="mail" title="E-Mail-Adresse" sub={state.player.email} />
        <Row icon="vibrate" title="Handynummer" sub={state.player.phone} />
      </Section>
    </Screen>
  );
}

function Tempo() {
  const { s, set } = useSettings();
  return (
    <Screen title="Spielzeit-Tempo">
      <Section title="Tempo" hint="Das Tempo wirkt sofort. In Pause steht die Welt still. Schnellzugriff: Statusleiste nach unten ziehen.">
        {SPEEDS.map((sp) => (
          <Row key={sp.id} title={sp.label} sub={sp.description} right={<input type="radio" checked={s.speed === sp.id} readOnly />} onClick={() => set((x) => (x.speed = sp.id))} />
        ))}
      </Section>
    </Screen>
  );
}

function SliderBlock<K extends 'money' | 'world' | 'bots'>({ group }: { group: K }) {
  const { s, set } = useSettings();
  return (
    <>
      {SLIDERS[group].map((d) => (
        <div class="slider-row" key={d.key}>
          <div class="sr-title">{d.label}</div>
          <div class="sr-desc">{d.description}</div>
          <LevelSlider
            value={(s[group] as Record<string, Level>)[d.key]}
            labels={LEVEL_LABELS[d.scale]}
            onChange={(v) => set((x) => ((x[group] as Record<string, Level>)[d.key] = v as Level))}
          />
        </div>
      ))}
    </>
  );
}

function Geld() {
  const { s, set } = useSettings();
  const current = matchPreset(s);
  return (
    <Screen title="Schwierigkeit & Geld">
      <Section title="Presets" hint="Ein Preset setzt Geld-Schwierigkeit und Bot-Verhalten. Danach kannst du jeden Regler einzeln anpassen.">
        <div class="presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              class={'preset' + (current?.id === p.id ? ' sel' : '')}
              onClick={() =>
                set((x) => {
                  x.money = { ...p.money };
                  x.bots = { ...p.bots };
                })
              }
            >
              <span class="preset-title">{p.label}</span>
              <span class="preset-desc">{p.description}</span>
            </button>
          ))}
        </div>
        {!current && <div class="pad muted">Aktuell: Benutzerdefiniert</div>}
      </Section>
      <Section title="Geld-Schwierigkeit" hint="Jeder Regler wirkt unabhängig und sofort auf neue Einnahmen und Ausgaben.">
        <SliderBlock group="money" />
      </Section>
    </Screen>
  );
}

function Welt() {
  return (
    <Screen title="Weltaktivität">
      <Section title="Wie viel passiert" hint="Unabhängig von der Geld-Schwierigkeit: z. B. sehr aktive Welt, aber knappe Kasse.">
        <SliderBlock group="world" />
      </Section>
    </Screen>
  );
}

function Bots() {
  return (
    <Screen title="Bot-Verhalten">
      <Section title="So verhalten sich die Bots" hint="Die Persönlichkeit jedes Bots bleibt erhalten; die Regler verschieben das Verhalten aller Bots.">
        <SliderBlock group="bots" />
      </Section>
    </Screen>
  );
}

function Nachholen() {
  const { s, set } = useSettings();
  return (
    <Screen title="Offline-Nachholen">
      <Section title="Beim Start" hint="Das Nachholen rechnet im Hintergrund und liefert dasselbe Ergebnis wie normales Spielen im gleichen Tempo.">
        {CATCH_UP.map((c) => (
          <Row key={c.id} title={c.label} sub={c.description} right={<input type="radio" checked={s.catchUp === c.id} readOnly />} onClick={() => set((x) => (x.catchUp = c.id))} />
        ))}
      </Section>
    </Screen>
  );
}

function Darstellung() {
  const { s, set } = useSettings();
  return (
    <Screen title="Darstellung">
      <Section title="Farbschema" hint="Gilt für das ganze Handy und alle Apps.">
        <div class="pad">
          <Segmented
            value={s.theme}
            options={[
              { id: 'hell', label: 'Hell' },
              { id: 'dunkel', label: 'Dunkel' },
              { id: 'system', label: 'System' },
            ]}
            onChange={(v) => set((x) => (x.theme = v))}
          />
        </div>
      </Section>
      <Section title="Bank" hint="Der Name der Bank-App ist frei wählbar.">
        <BankName />
      </Section>
    </Screen>
  );
}

function BankName() {
  const { s, sim } = useSettings();
  const [v, setV] = useState(s.bankName);
  return (
    <div class="pad">
      <TextField value={v} onInput={setV} maxLength={24} />
      <div class="row-gap" />
      <Button small disabled={!v.trim() || v.trim() === s.bankName} onClick={() => { sim.exec('kronbank', 'bankName', { name: v }); toast('Name geändert'); }}>
        Übernehmen
      </Button>
    </div>
  );
}

function Toene() {
  const { s, set } = useSettings();
  return (
    <Screen title="Töne & Vibration">
      <Section>
        <Row title="Töne" sub="Kurzer Ton bei Benachrichtigungen" right={<Toggle value={s.sound} onChange={(v) => set((x) => (x.sound = v))} />} />
        <Row title="Vibration" sub="Haptisches Feedback beim Tippen und bei Benachrichtigungen" right={<Toggle value={s.vibration} onChange={(v) => set((x) => (x.vibration = v))} />} />
      </Section>
    </Screen>
  );
}

function Benachrichtigungen() {
  const { s, set } = useSettings();
  return (
    <Screen title="Benachrichtigungen">
      <Section hint="Ausgeschaltete Apps zeigen keine Banner und landen nicht in der Benachrichtigungszentrale. Badges an den Icons bleiben.">
        {APPS.map((a) => (
          <Row
            key={a.id}
            lead={<AppIcon app={a.id} size={30} />}
            title={a.name}
            right={<Toggle value={s.notifications[a.id] !== false} onChange={(v) => set((x) => (x.notifications = { ...x.notifications, [a.id]: v }))} />}
          />
        ))}
      </Section>
      <Section hint="In Funkel lässt sich jede Art (Gefällt mir, Kommentare, Follower …) einzeln abschalten.">
        <Row lead={<AppIcon app="funkel" size={30} />} title="Funkel: Arten einzeln wählen" chevron onClick={() => nav.openLink({ app: 'funkel', route: 'einstellungen' })} />
      </Section>
    </Screen>
  );
}

function Spielstand() {
  const { state } = useGame();
  const [confirmReset, setConfirmReset] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  return (
    <Screen title="Spielstand">
      <Section title="Sichern" hint="Der Spielstand wird automatisch gespeichert. Mit dem Export sicherst du ihn zusätzlich als Datei (.ssim).">
        <Row
          icon="download"
          title="Spielstand exportieren"
          chevron
          onClick={async () => {
            await host.saveNow();
            const name = `social-sim-${state.player.name.split(' ')[0].toLowerCase() || 'spiel'}-${new Date().toISOString().slice(0, 10)}.ssim`;
            try {
              toast(await exportFile(name, await host.exportText()));
            } catch (e) {
              toast('Export fehlgeschlagen: ' + (e as Error).message);
            }
          }}
        />
        <Row
          icon="upload"
          title="Spielstand importieren"
          sub="Ersetzt das aktuelle Spiel"
          chevron
          onClick={async () => {
            const text = await pickTextFile();
            if (text) setPending(text);
          }}
        />
      </Section>
      <Section title="Neu beginnen">
        <Row icon="trash" iconColor="#d64545" title="Spielstand zurücksetzen" sub="Löscht alles und startet neu" onClick={() => setConfirmReset(true)} />
      </Section>
      <Confirm
        open={!!pending}
        title="Spielstand importieren?"
        text="Das aktuelle Spiel wird durch den importierten Spielstand ersetzt. Exportiere es vorher, wenn du es behalten möchtest."
        confirm="Importieren"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          try {
            await host.importText(pending!);
            nav.reset();
            toast('Spielstand importiert');
          } catch (e) {
            toast((e as Error).message);
          }
        }}
      />
      <Confirm
        open={confirmReset}
        danger
        title="Wirklich zurücksetzen?"
        text="Dein ganzes Spiel – Konten, Mails, Kontakte, Einstellungen – wird gelöscht. Das lässt sich nicht rückgängig machen."
        confirm="Alles löschen"
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          nav.reset();
          await host.resetGame();
        }}
      />
    </Screen>
  );
}

function Info() {
  const { state } = useGame();
  const days = Math.floor(state.now / MIN_PER_DAY);
  return (
    <Screen title="Info">
      <div class="info-hero">
        <img src="./icon.svg" width={72} height={72} alt="" />
        <div class="info-name">{GAME.appName}</div>
        <div class="muted">Version {GAME.version} · Etappe {GAME.etappe} von 9</div>
      </div>
      <Section title="Deine Welt">
        <Row title="Spielzeit" right={formatDateTime(state.now)} />
        <Row title="Gespielte Spieltage" right={String(days)} />
        <Row title="Bewohner" right={String(state.world.bots.length)} />
        <Row title="Firmen" right={String(state.world.companies.length)} />
        <Row title="Weltereignisse" right={String(state.counters['we'] ?? 0)} />
        <Row title="Welt-Seed" right={String(state.world.seed)} />
        <Row title="Speicherformat" right={`v${state.meta.saveVersion}`} />
      </Section>
      <Section hint="social sim läuft komplett offline auf deinem Gerät. Es gibt keine Server, keine Werbung und keine Käufe mit echtem Geld. Alle Namen, Firmen, Logos und Texte sind frei erfunden.">
        <Row title="Spielstand-ID" right={state.meta.gameId} />
      </Section>
    </Screen>
  );
}

const screens: Record<string, (p: ScreenProps) => preact.JSX.Element> = {
  start: Start,
  profil: Profil,
  tempo: Tempo,
  geld: Geld,
  welt: Welt,
  bots: Bots,
  nachholen: Nachholen,
  darstellung: Darstellung,
  toene: Toene,
  benachrichtigungen: Benachrichtigungen,
  spielstand: Spielstand,
  info: Info,
};

export const einstellungenUi: AppUi = { id: APP, root: 'start', screens };
