import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './styles.css';
import { DEFAULT_AVATAR } from '../core/avatar/avatar';
import { host } from './host';
import { useHostVersion } from './hooks';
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
  const [phase, setPhase] = useState<'laden' | 'neu' | 'spiel'>('laden');
  useHostVersion();
  useTheme();
  useEffect(() => {
    host.boot().then(async (p) => {
      if (p === 'neu') {
        await host.startNewGame({ seed: (Math.random() * 2 ** 32) >>> 0, playerName: 'Kim Neumann', avatar: DEFAULT_AVATAR, email: 'kim.neumann@postwolke.sim' });
      }
      setPhase('spiel');
    });
  }, []);
  if (phase === 'laden' || !host.sim) return <div class="boot">social sim</div>;
  return <Phone />;
}

render(<Root />, document.getElementById('app')!);
