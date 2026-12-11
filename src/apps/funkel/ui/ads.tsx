/** Funkel – Anzeigenkarte (deutlich als „Anzeige“ gekennzeichnet) */
import { FUNKEL } from '../../../config/funkel';
import { Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { postById } from '../posts';
import { AccountName, AccountPic, APP, go, PostBody, useFunkel } from './common';

export function AdCard({ adId }: { adId: string }) {
  const { state, d } = useFunkel();
  const ad = d.ads.find((a) => a.id === adId);
  const post = ad ? postById(d, ad.post) : undefined;
  if (!ad || !post) return null;
  const acc = d.accounts[ad.sponsor];
  return (
    <article class="fk-card fk-ad">
      <div class="fk-post-head">
        <button class="fk-post-who" onClick={() => { tap(); go.profile(ad.sponsor); }}>
          <AccountPic state={state} acc={acc} size={40} />
          <span class="fk-post-meta">
            <AccountName acc={acc} handle={false} />
            <span class="fk-ad-label"><Icon name="info" size={12} /> Anzeige</span>
          </span>
        </button>
      </div>
      <PostBody state={state} d={d} post={post} />
      <button class="fk-ad-cta" onClick={() => { tap(); go.profile(ad.sponsor); }}>
        Mehr von {acc?.name ?? 'der Firma'} <Icon name="chevron" size={16} />
      </button>
      <button class="fk-ad-pro" onClick={() => { tap(); nav.push(APP, 'pro'); }}>Ohne Anzeigen mit {FUNKEL.pro.name}</button>
    </article>
  );
}
