/** Funkel – eigene Einstellungen (Benachrichtigungen je Art, Bildvorschau, Datensparen, Pro) */
import { FUNKEL, FUNKEL_NOTIFY_KINDS } from '../../../config/funkel';
import { formatCents } from '../../../core/format';
import { formatDateShort } from '../../../core/time';
import { Header, Row, Section, Toggle } from '../../../ui/components/ui';
import { nav } from '../../../ui/nav';
import { proActive, proSubscription } from '../money';
import { APP, go, run, useFunkel } from './common';

export function SettingsScreen() {
  const { state, sim, d } = useFunkel();
  const notes = state.settings.notifications;
  const appOff = notes[APP] === false;
  const setKind = (kind: string, on: boolean) => sim.mutate((c) => (c.state.settings.notifications = { ...c.state.settings.notifications, [`${APP}:${kind}`]: on }));
  const sub = proSubscription(state);
  const pro = proActive(state);
  const proSub = pro && sub ? (sub.status === 'aktiv' ? `Aktiv · ${formatCents(sub.amount)} · nächste Abbuchung ${formatDateShort(sub.nextDue)}` : `Gekündigt · gilt bis ${formatDateShort(sub.nextDue)}`) : 'Funkel ohne Anzeigen';
  return (
    <div class="app-screen fk">
      <Header title="Einstellungen" onBack={go.back} variant="hell" />
      <div class="scroll content">
        <Section title="Benachrichtigungen" hint={appOff ? 'Funkel-Benachrichtigungen sind in den Einstellungen des Handys ganz ausgeschaltet.' : 'Ausgeschaltete Arten erscheinen weiter unter „Aktivität“, aber ohne Banner.'}>
          {FUNKEL_NOTIFY_KINDS.map((k) => (
            <Row key={k.id} title={k.label} right={<Toggle value={!appOff && notes[`${APP}:${k.id}`] !== false} onChange={(v) => !appOff && setKind(k.id, v)} />} />
          ))}
        </Section>
        <Section title="Bilder und Daten" hint="Datensparen lädt Bilder erst, wenn du darauf tippst.">
          <Row title="Bildvorschau im Profil" sub="Bilder statt Text in der Rasteransicht" right={<Toggle value={d.prefs.imagePreview} onChange={(v) => run(sim, 'einstellungen', { imagePreview: v }, true)} />} />
          <Row title="Datensparen" sub="Bilder im Feed nur auf Antippen" right={<Toggle value={d.prefs.dataSaver} onChange={(v) => run(sim, 'einstellungen', { dataSaver: v }, true)} />} />
        </Section>
        <Section title="Konto">
          <Row icon="star" iconColor="#ef7a2a" title={FUNKEL.pro.name} sub={proSub} chevron onClick={() => nav.push(APP, 'pro')} />
          <Row icon="user" iconColor="#8a5cd6" title="Konten" sub="Zweitkonto anlegen oder wechseln" chevron onClick={() => nav.push(APP, 'konten')} />
          <Row icon="edit" iconColor="#3c7be0" title="Profil bearbeiten" sub="Name, Bio, privat oder öffentlich" chevron onClick={() => nav.push(APP, 'profilBearbeiten')} />
        </Section>
      </div>
    </div>
  );
}
