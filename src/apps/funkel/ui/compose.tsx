/** Funkel – Beitrag erstellen (Bild, Kurztext, Langtext, Zitat, Antwort) */
import { useEffect, useRef, useState } from 'preact/hooks';
import { FUNKEL, MOTIFS, type MotifId } from '../../../config/funkel';
import type { ScreenProps } from '../../../ui/appRegistry';
import { Button, Header, Img } from '../../../ui/components/ui';
import { host } from '../../../ui/host';
import { toast } from '../../../ui/hooks';
import { Icon } from '../../../ui/icons';
import { nav } from '../../../ui/nav';
import { tap } from '../../../ui/platform/device';
import { motifProvider } from '../motifs';
import { postById } from '../posts';
import type { PostKind } from '../types';
import { pickImageFile, prepareImage } from './imagePick';
import { AccountPic, APP, go, MiniPost, run, useFunkel } from './common';

type Kind = Extract<PostKind, 'bild' | 'kurz' | 'lang' | 'zitat' | 'antwort'>;

const KINDS: { id: Kind; label: string; icon: string }[] = [
  { id: 'bild', label: 'Bild', icon: 'image' },
  { id: 'kurz', label: 'Kurz', icon: 'text' },
  { id: 'lang', label: 'Lang', icon: 'list' },
];

function newImageId(): string {
  return 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

export function ComposeScreen({ route }: ScreenProps) {
  const { state, sim, d, me } = useFunkel();
  const fixed = route.params?.art as Kind | undefined;
  const ref = route.params?.ref;
  const [kind, setKind] = useState<Kind>(fixed ?? 'bild');
  const [text, setText] = useState(route.params?.text ?? '');
  const [title, setTitle] = useState('');
  const [image, setImage] = useState<{ id: string; thumb: string } | null>(null);
  const [motifs, setMotifs] = useState<MotifId[]>([]);
  const [busy, setBusy] = useState(false);
  const published = useRef(false);
  const imageRef = useRef<string | null>(null);
  imageRef.current = image?.id ?? null;

  // Verworfenes Bild wieder freigeben
  useEffect(
    () => () => {
      const id = imageRef.current;
      if (id && !published.current) {
        sim.exec('funkel', 'bildVerwerfen', { id });
        host.images.delete([id]).catch(() => {});
      }
    },
    [],
  );

  if (!me) return null;
  const max = kind === 'bild' ? FUNKEL.captionMax : kind === 'lang' ? FUNKEL.longMax : FUNKEL.shortMax;
  const refPost = ref ? postById(d, ref) : undefined;

  const pick = async () => {
    tap();
    const file = await pickImageFile();
    if (!file) return;
    setBusy(true);
    try {
      const img = await prepareImage(file);
      const id = newImageId();
      await host.storeImage(id, img.data);
      const r = run(sim, 'bildAnmelden', { id, w: img.w, h: img.h, bytes: img.bytes, thumb: img.thumb }, true);
      if (!r.ok) {
        await host.images.delete([id]);
        return;
      }
      if (image) {
        sim.exec('funkel', 'bildVerwerfen', { id: image.id });
        host.images.delete([image.id]).catch(() => {});
      }
      setImage({ id, thumb: img.thumb });
      // Motiv-Vorschläge (Schnittstelle für spätere Bilderkennung)
      const suggested = await motifProvider().detect({ image: img.thumb, caption: text, chosen: motifs });
      if (suggested.length) setMotifs(suggested);
    } catch {
      toast('Das Bild konnte nicht geladen werden.');
    } finally {
      setBusy(false);
    }
  };

  const toggleMotif = (m: MotifId) => {
    tap();
    if (motifs.includes(m)) setMotifs(motifs.filter((x) => x !== m));
    else if (motifs.length < FUNKEL.motifsMax) setMotifs([...motifs, m]);
    else toast(`Höchstens ${FUNKEL.motifsMax} Stichwörter.`);
  };

  const publish = () => {
    const r = run(sim, 'posten', {
      kind,
      text,
      title: kind === 'lang' ? title : undefined,
      image: kind === 'bild' && image ? 'eigen:' + image.id : undefined,
      motifs: kind === 'bild' ? motifs : [],
      ref: kind === 'zitat' || kind === 'antwort' ? ref : undefined,
    });
    if (r.ok) {
      published.current = true;
      go.back();
      if (r.id) go.post(r.id);
    }
  };

  const canPost = !busy && (kind === 'bild' ? !!image && motifs.length >= FUNKEL.motifsMin : kind === 'lang' ? !!title.trim() && !!text.trim() : !!text.trim());

  return (
    <div class="app-screen fk">
      <Header
        title={fixed === 'zitat' ? 'Zitieren' : fixed === 'antwort' ? 'Antworten' : 'Neuer Beitrag'}
        onBack={go.back}
        variant="hell"
        actions={<button class="fk-post-btn" disabled={!canPost} onClick={() => { tap(); publish(); }}>Posten</button>}
      />
      <div class="scroll content fk-compose">
        <div class="fk-compose-who">
          <AccountPic state={state} acc={me} size={36} />
          <div>
            <b>{me.name}</b>
            <div class="fk-sub">@{me.handle} · {me.private ? 'Nur Follower' : 'Öffentlich'}</div>
          </div>
        </div>
        {!fixed && (
          <div class="fk-kinds">
            {KINDS.map((k) => (
              <button key={k.id} class={kind === k.id ? 'sel' : ''} onClick={() => { tap(); setKind(k.id); }}>
                <Icon name={k.icon} size={18} /> {k.label}
              </button>
            ))}
            <button onClick={() => { tap(); nav.pop(APP); nav.push(APP, 'spendeNeu'); }}>
              <Icon name="gift" size={18} /> Spende
            </button>
          </div>
        )}
        {kind === 'bild' && (
          <>
            <button class={'fk-pick' + (image ? ' has' : '')} onClick={pick} disabled={busy}>
              {image ? <Img src={image.thumb} alt="Gewähltes Bild" /> : <span class="fk-pick-empty"><Icon name="image" size={34} /><span>{busy ? 'Bild wird vorbereitet …' : 'Bild aus der Galerie wählen'}</span></span>}
              {image && <span class="fk-pick-change"><Icon name="edit" size={14} /> Ändern</span>}
            </button>
            <div class="fk-compose-label">Was ist zu sehen? <span class="fk-sub">({motifs.length}/{FUNKEL.motifsMax}, mindestens {FUNKEL.motifsMin})</span></div>
            <div class="chips wrap fk-motif-chips">
              {MOTIFS.map((m) => (
                <button key={m.id} class={'chip' + (motifs.includes(m.id) ? ' sel' : '')} onClick={() => toggleMotif(m.id)}>{m.label}</button>
              ))}
            </div>
          </>
        )}
        {kind === 'lang' && (
          <input class="fk-title-input" value={title} maxLength={FUNKEL.longTitleMax} placeholder="Titel" onInput={(e) => setTitle((e.target as HTMLInputElement).value)} />
        )}
        <textarea
          class={'fk-textarea' + (kind === 'lang' ? ' long' : '')}
          value={text}
          maxLength={max}
          placeholder={kind === 'bild' ? 'Bildunterschrift (optional) – #Hashtags und @Erwähnungen gehen auch' : kind === 'zitat' ? 'Was sagst du dazu?' : kind === 'antwort' ? 'Deine Antwort …' : 'Was gibt es Neues?'}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        />
        <div class={'fk-counter' + (text.length > max * 0.9 ? ' warn' : '')}>{text.length}/{max}</div>
        {refPost && <MiniPost state={state} d={d} post={refPost} />}
        {!me.verified && <p class="fk-warn">Bestätige zuerst dein Konto über die Mail im Postfach.</p>}
        <Button full disabled={!canPost} icon="sent" onClick={publish}>Veröffentlichen</Button>
      </div>
    </div>
  );
}
