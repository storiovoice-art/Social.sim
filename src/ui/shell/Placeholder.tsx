import { ETAPPEN, appMeta } from '../../config/apps';
import { Button } from '../components/ui';
import { AppIcon } from '../icons';
import { nav } from '../nav';

/** Sauberer Platzhalter für Apps aus späteren Etappen */
export function Placeholder({ app }: { app: string }) {
  const m = appMeta(app)!;
  return (
    <div class="placeholder" style={{ '--app': m.color, '--app2': m.color2 } as never}>
      <div class="ph-glow" />
      <AppIcon app={app} size={96} />
      <h1>{m.name}</h1>
      <p class="ph-desc">{m.description}</p>
      <div class="ph-card">
        <div class="ph-title">Kommt in einem späteren Update</div>
        <div class="ph-text">
          {m.name} wird in Etappe {m.etappe} („{ETAPPEN[m.etappe]}“) gebaut. Deine Welt läuft schon jetzt – alles, was du bis dahin erlebst, bleibt erhalten.
        </div>
      </div>
      <Button kind="sekundaer" onClick={() => nav.goHome()} icon="home">Zum Homescreen</Button>
    </div>
  );
}
