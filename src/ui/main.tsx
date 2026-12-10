import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './styles.css';
import { host } from './host';
import { useHostVersion } from './hooks';
import { Onboarding } from './onboarding/Onboarding';
import { Phone } from './shell/Phone';

/** Farbschema anwenden (Hell, Dunkel oder wie das System) */
function useTheme() {
  useHostVersion();
  const mode = host.state?.settings.theme ?? 'system';
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => setSysDark(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const dark = mode === 'dunkel' || (mode === 'system' && sysDark);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dunkel' : 'hell';
  }, [dark]);
}

function Root() {
  const [booted, setBooted] = useState(false);
  const [, setRun] = useState(0);
  useHostVersion();
  useTheme();
  useEffect(() => {
    host.boot().then(() => setBooted(true));
  }, []);
  if (!booted) return <div class="boot">social sim</div>;
  // Kein Spielstand (erster Start oder nach dem Zurücksetzen) → Startablauf
  if (!host.sim) return <Onboarding key={host.resetCount} onDone={() => setRun((x) => x + 1)} />;
  return <Phone />;
}

render(<Root />, document.getElementById('app')!);
