/**
 * Startablauf beim ersten Start (und nach einem Zurücksetzen):
 * Willkommen → Name → Avatar → E-Mail-Adresse → Schwierigkeit → Homescreen.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { WELCOME_MAIL } from '../../content/de/mail';
import { PRESETS, type Settings } from '../../config/settings';
import { WORLD } from '../../config/world';
import { DEFAULT_AVATAR, randomAvatar } from '../../core/avatar/avatar';
import { localPartError, suggestLocalPart } from '../../core/mailAddress';
import { isEmailTaken } from '../../core/newGame';
import { rngFor } from '../../core/rng';
import { generateWorld, slugify } from '../../core/world/worldgen';
import type { AvatarConfig } from '../../core/types';
import { AvatarEditor } from '../components/AvatarEditor';
import { Avatar, Button, TextField } from '../components/ui';
import { host } from '../host';
import { Icon } from '../icons';
import { onBackButton, exitApp, tap } from '../platform/device';

const STEPS = ['willkommen', 'name', 'avatar', 'mail', 'schwierigkeit'] as const;
type Step = (typeof STEPS)[number];

function presetSettings(id: string): Partial<Settings> {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[1];
  return { money: { ...p.money }, bots: { ...p.bots } } as Partial<Settings>;
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const seed = useMemo(() => (Math.random() * 2 ** 32) >>> 0, []);
  // Die Welt wird hier schon einmal erzeugt, damit die Adresse gegen alle Bots und Firmen geprüft werden kann
  const world = useMemo(() => generateWorld(seed), [seed]);
  const [step, setStep] = useState<Step>('willkommen');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>(() => randomAvatar(rngFor(seed, 'spieler', 'avatar')) ?? DEFAULT_AVATAR);
  const [local, setLocal] = useState('');
  const [localTouched, setLocalTouched] = useState(false);
  const [domain, setDomain] = useState<string>(WORLD.playerMailDomains[0]);
  const [preset, setPreset] = useState('normal');
  const [busy, setBusy] = useState(false);
  const idx = STEPS.indexOf(step);

  useEffect(
    () =>
      onBackButton(() => {
        if (idx > 0) setStep(STEPS[idx - 1]);
        else exitApp();
      }),
    [idx],
  );

  // Vorschlag für die Adresse aus dem Namen (solange nicht selbst geändert)
  useEffect(() => {
    if (!localTouched) setLocal(slugify(name.trim()).replace(/-/g, '.').slice(0, 30));
  }, [name]);

  const nameClean = name.trim().replace(/\s+/g, ' ');
  const nameError = nameClean.length > 0 && nameClean.length < 2 ? 'Mindestens 2 Zeichen.' : null;
  const address = `${local}@${domain}`;
  const reserved = [WELCOME_MAIL.fromAddress];
  const formatError = localPartError(local);
  const taken = !formatError && isEmailTaken({ world }, address, reserved);
  const suggestion = useMemo(() => (taken ? suggestLocalPart({ world }, local, domain, reserved) : null), [taken, local, domain]);
  const mailError = local ? formatError ?? (taken ? 'Diese Adresse ist schon vergeben.' : null) : null;

  const next = () => {
    tap();
    setStep(STEPS[Math.min(STEPS.length - 1, idx + 1)]);
  };
  const start = async () => {
    if (busy) return;
    setBusy(true);
    tap();
    await host.startNewGame({ seed, playerName: nameClean, avatar, email: address, settings: presetSettings(preset) });
    onDone();
  };

  return (
    <div class={'onb step-' + step}>
      <div class="onb-top">
        {idx > 0 ? (
          <button class="icon-btn" aria-label="Zurück" onClick={() => setStep(STEPS[idx - 1])}><Icon name="back" /></button>
        ) : (
          <span />
        )}
        <div class="onb-dots">
          {STEPS.map((s, i) => <span key={s} class={i === idx ? 'punkt-jetzt' : i < idx ? 'punkt-fertig' : ''} />)}
        </div>
        <span style={{ width: 42 }} />
      </div>

      {step === 'willkommen' && (
        <div class="onb-body mitte">
          <div class="onb-hero">
            <img src="./icon.svg" alt="" width={112} height={112} />
          </div>
          <h1>Willkommen bei social sim</h1>
          <p class="onb-lead">Dein eigenes Handy in einer eigenen kleinen Welt. Schreib Mails, verwalte dein Geld und lerne 150 Menschen kennen, die ihr eigenes Leben führen.</p>
          {host.loadWarning && <p class="onb-warn"><Icon name="warning" size={18} /> {host.loadWarning}</p>}
          <p class="muted small">Alles läuft auf deinem Gerät – ohne Internet, ohne Werbung, ohne echte Käufe.</p>
          <div class="onb-foot"><Button full onClick={next}>Los geht’s</Button></div>
        </div>
      )}

      {step === 'name' && (
        <div class="onb-body">
          <h2>Wie heißt du?</h2>
          <p class="muted">So sprechen dich die Menschen in deiner Welt an. Du kannst den Namen später im Profil ändern.</p>
          <TextField label="Vor- und Nachname" value={name} onInput={setName} maxLength={30} placeholder="z. B. Alex Sommer" error={nameError} autoFocus />
          <div class="onb-foot"><Button full disabled={nameClean.length < 2} onClick={next}>Weiter</Button></div>
        </div>
      )}

      {step === 'avatar' && (
        <div class="onb-body">
          <h2>Dein Avatar</h2>
          <p class="muted">Stell dir dein Aussehen zusammen. Weitere Kleidung und Accessoires gibt es später.</p>
          <div class="onb-avatar"><AvatarEditor value={avatar} onChange={setAvatar} /></div>
          <div class="onb-foot two">
            <Button kind="sekundaer" icon="repeat" onClick={() => setAvatar(randomAvatar(rngFor(seed, 'spieler', 'avatar', Date.now() & 0xffff)))}>Zufall</Button>
            <Button onClick={next}>Weiter</Button>
          </div>
        </div>
      )}

      {step === 'mail' && (
        <div class="onb-body">
          <h2>Deine E-Mail-Adresse</h2>
          <p class="muted">Mit ihr meldest du dich später bei allen Apps an. Wähle einen Namen und einen Anbieter.</p>
          <TextField
            label="Name vor dem @"
            value={local}
            onInput={(v) => { setLocalTouched(true); setLocal(v.toLowerCase().replace(/\s+/g, '.')); }}
            maxLength={30}
            placeholder="vorname.nachname"
            error={mailError}
          />
          {suggestion && (
            <button class="onb-suggest" onClick={() => { setLocalTouched(true); setLocal(suggestion); }}>
              Vorschlag: <b>{suggestion}@{domain}</b>
            </button>
          )}
          <div class="field-label">Anbieter</div>
          <div class="onb-domains">
            {WORLD.playerMailDomains.map((d) => (
              <button key={d} class={domain === d ? 'sel' : ''} onClick={() => { tap(); setDomain(d); }}>@{d}</button>
            ))}
          </div>
          <div class="onb-address">
            <Icon name="mail" size={18} />
            <span class="ellipsis">{local ? address : '…'}</span>
            {local && !mailError && <Icon name="check" size={18} class="ok" />}
          </div>
          <div class="onb-foot"><Button full disabled={!local || !!mailError} onClick={next}>Weiter</Button></div>
        </div>
      )}

      {step === 'schwierigkeit' && (
        <div class="onb-body">
          <h2>Wie soll es sich anfühlen?</h2>
          <p class="muted">Wähle eine Voreinstellung.</p>
          <div class="onb-presets">
            {PRESETS.map((p) => (
              <button key={p.id} class={'preset' + (preset === p.id ? ' sel' : '')} onClick={() => { tap(); setPreset(p.id); }}>
                <b>{p.label}</b>
                <span class="muted small">{p.description}</span>
              </button>
            ))}
          </div>
          <p class="onb-hint"><Icon name="sliders" size={18} /> Jeder Regler (Tempo, Geld, Weltaktivität, Verhalten der Bots …) lässt sich später einzeln in den Einstellungen anpassen.</p>
          <div class="onb-summary">
            <Avatar avatar={avatar} size={48} />
            <div class="ellipsis"><b>{nameClean}</b><div class="muted small ellipsis">{address}</div></div>
          </div>
          <div class="onb-foot"><Button full disabled={busy} onClick={start}>{busy ? 'Welt wird erschaffen …' : 'Spiel starten'}</Button></div>
        </div>
      )}
    </div>
  );
}
