import { describe, expect, it } from 'vitest';
import { FUNKEL } from '../src/config/funkel';
import { funkelData } from '../src/apps/funkel/accounts';
import { fd } from '../src/apps/funkel/core';
import { buildFollowing, buildForYou, hashtagPosts, newerCount, search } from '../src/apps/funkel/feed';
import { commentsOf, containsPhone, createComment, createPost, postById } from '../src/apps/funkel/posts';
import type { Post } from '../src/apps/funkel/types';
import type { MailData } from '../src/apps/postfach/core';
import type { Simulation } from '../src/core/sim';
import { newGame, signUp } from './helpers';

function botPost(sim: Simulation, author: string, text: string, extra: Partial<Post> = {}): Post {
  let p!: Post;
  sim.mutate((ctx) => {
    p = createPost(ctx, fd(ctx), { author, kind: 'kurz', text, ...extra } as never);
  });
  return p;
}

const bots = (sim: Simulation) => Object.values(funkelData(sim.state).accounts).filter((a) => a.kind === 'bot');

describe('Funkel: Beiträge', () => {
  it('prüft Beitragsarten, erkennt #Hashtags und @Erwähnungen', () => {
    const sim = newGame();
    signUp(sim);
    const d = funkelData(sim.state);
    const bot = bots(sim)[0];
    expect(sim.exec('funkel', 'posten', { kind: 'kurz', text: 'x'.repeat(FUNKEL.shortMax + 1) }).ok).toBe(false);
    expect(sim.exec('funkel', 'posten', { kind: 'lang', text: 'Text ohne Titel' }).ok).toBe(false);
    expect(sim.exec('funkel', 'posten', { kind: 'bild', text: 'ohne Bild' }).ok).toBe(false);
    const r = sim.exec('funkel', 'posten', { kind: 'kurz', text: `Sonne heute! #Sommer #sommer @${bot.handle} schau mal` });
    expect(r.ok).toBe(true);
    const p = postById(d, r.id)!;
    expect(p.tags).toEqual(['sommer']);
    expect(p.mentions).toEqual([bot.id]);
    const l = sim.exec('funkel', 'posten', { kind: 'lang', title: 'Mein Tag', text: 'Ein langer Text über den Tag.' });
    expect(postById(d, l.id)!.title).toBe('Mein Tag');
    expect(hashtagPosts(d, d.active, 'sommer').map((x) => x.id)).toContain(r.id);
    const s = search(d, d.active, '#somm');
    expect(s.tags[0].tag).toBe('sommer');
  });

  it('Bearbeiten markiert „bearbeitet“, Löschen räumt Kommentare und Zähler auf', () => {
    const sim = newGame();
    signUp(sim);
    const d = funkelData(sim.state);
    const bot = bots(sim)[1];
    const orig = botPost(sim, bot.id, 'Ein Bot-Beitrag');
    const q = sim.exec('funkel', 'posten', { kind: 'zitat', ref: orig.id, text: 'Stimmt! #richtig' });
    const rp = sim.exec('funkel', 'posten', { kind: 'weiterposten', ref: orig.id });
    expect(q.ok && rp.ok).toBe(true);
    expect(orig.reposts).toBe(2);
    // Bearbeiten
    expect(sim.exec('funkel', 'bearbeiten', { id: q.id, text: 'Doch nicht #falsch' }).ok).toBe(true);
    const qp = postById(d, q.id)!;
    expect(qp.edited).toBeDefined();
    expect(qp.tags).toEqual(['falsch']);
    expect(sim.exec('funkel', 'bearbeiten', { id: rp.id, text: 'x' }).ok).toBe(false);
    expect(sim.exec('funkel', 'bearbeiten', { id: orig.id, text: 'fremd' }).ok).toBe(false);
    // Kommentare unter dem Zitat, dann löschen
    const c1 = sim.exec('funkel', 'kommentieren', { post: q.id, text: 'Erster' });
    sim.mutate((ctx) => {
      createComment(ctx, fd(ctx), { post: q.id, author: bot.id, parent: c1.id, text: 'Antwort vom Bot' });
    });
    expect(qp.comments).toBe(2);
    expect(sim.exec('funkel', 'loeschen', { id: q.id }).ok).toBe(true);
    expect(postById(d, q.id)).toBeUndefined();
    expect(d.comments[q.id]).toBeUndefined();
    expect(orig.reposts).toBe(1);
    expect(sim.exec('funkel', 'kommentieren', { post: q.id, text: 'zu spät' }).ok).toBe(false);
    // Weiterpost eines gelöschten Originals bleibt bestehen, zeigt aber nichts mehr
    sim.mutate((ctx) => {
      fd(ctx).posts = fd(ctx).posts.filter((p) => p.id !== orig.id);
    });
    expect(postById(d, postById(d, rp.id)!.ref)).toBeUndefined();
  });

  it('Kommentarbaum: Tiefe begrenzt, Löschen mit Antworten hinterlässt Platzhalter, Zähler stimmen', () => {
    const sim = newGame();
    signUp(sim);
    const d = funkelData(sim.state);
    const [a, b] = bots(sim);
    const post = sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Diskussion!' }).id as string;
    const c0 = sim.exec('funkel', 'kommentieren', { post, text: 'Ebene 0' }).id;
    let deepest = c0;
    sim.mutate((ctx) => {
      let parent = c0;
      for (let i = 0; i < 5; i++) {
        const c = createComment(ctx, fd(ctx), { post, author: i % 2 ? a.id : b.id, parent, text: `Antwort ${i}` })!;
        expect(c.depth).toBeLessThanOrEqual(FUNKEL.commentMaxDepth);
        parent = c.id;
        deepest = c.id;
      }
    });
    const list = commentsOf(d, post);
    expect(Math.max(...list.map((c) => c.depth))).toBe(FUNKEL.commentMaxDepth);
    // Eltern existieren und sind genau eine Ebene höher
    for (const c of list) if (c.parent) expect(list.find((x) => x.id === c.parent)!.depth).toBe(c.depth - 1);
    expect(postById(d, post)!.comments).toBe(6);
    // Kommentar mit Antworten löschen → Platzhalter
    expect(sim.exec('funkel', 'kommentarLoeschen', { post, id: c0 }).ok).toBe(true);
    expect(commentsOf(d, post).find((c) => c.id === c0)!.deleted).toBe(true);
    expect(postById(d, post)!.comments).toBe(5);
    // Blatt löschen → verschwindet ganz
    expect(sim.exec('funkel', 'kommentarLoeschen', { post, id: deepest }).ok).toBe(true);
    expect(commentsOf(d, post).some((c) => c.id === deepest)).toBe(false);
    expect(postById(d, post)!.comments).toBe(commentsOf(d, post).filter((c) => !c.deleted).length);
  });

  it('Feeds: „Folge ich“ chronologisch, „Für dich“ deterministisch; privat, stumm und blockiert bleiben draußen', () => {
    const sim = newGame();
    const me = signUp(sim);
    const d = funkelData(sim.state);
    const [pub, priv, other] = bots(sim).filter((a) => !a.private).slice(0, 3);
    priv.private = true;
    expect(sim.exec('funkel', 'folgen', { target: pub.id }).ok).toBe(true);
    const p1 = botPost(sim, pub.id, 'Erster #feed');
    sim.advance(5);
    const p2 = botPost(sim, other.id, 'Zweiter #feed');
    sim.advance(5);
    const p3 = botPost(sim, priv.id, 'Privat #feed');
    sim.advance(5);
    const p4 = botPost(sim, pub.id, 'Dritter #feed');
    const following = buildFollowing(sim.state, d, me).map((i) => i.id);
    expect(following.indexOf(p4.id)).toBeLessThan(following.indexOf(p1.id));
    expect(following).not.toContain(p2.id);
    expect(following).not.toContain(p3.id);
    const fy = buildForYou(sim.state, d, me, { ads: true }).map((i) => i.id);
    expect(fy).toEqual(expect.arrayContaining([p1.id, p2.id, p4.id]));
    expect(fy).not.toContain(p3.id);
    expect(buildForYou(sim.state, d, me, { ads: true }).map((i) => i.id)).toEqual(fy);
    // Stumm: aus beiden Feeds raus
    sim.exec('funkel', 'stumm', { target: pub.id, on: true });
    expect(buildFollowing(sim.state, d, me).map((i) => i.id)).not.toContain(p4.id);
    expect(buildForYou(sim.state, d, me, { ads: true }).map((i) => i.id)).not.toContain(p4.id);
    sim.exec('funkel', 'stumm', { target: pub.id, on: false });
    // Blockiert: weder Feed noch Profil
    sim.exec('funkel', 'blockieren', { target: other.id });
    expect(buildForYou(sim.state, d, me, { ads: true }).map((i) => i.id)).not.toContain(p2.id);
    // Neue Beiträge seit Stand
    const stamp = sim.state.now;
    sim.advance(1);
    botPost(sim, pub.id, 'Ganz neu');
    expect(newerCount(d, me, stamp, 'folgeich')).toBe(1);
  });

  it('Handynummer in einem öffentlichen Beitrag erzeugt das Weltereignis genau einmal', () => {
    const sim = newGame();
    signUp(sim);
    const phone = sim.state.player.phone;
    expect(containsPhone(`Ruft mich an: ${phone}`, phone)).toBe(true);
    const spaced = phone.replace(/(\d{3})/g, '$1 ');
    expect(containsPhone(`Nummer ${spaced}!`, phone)).toBe(true);
    expect(containsPhone('Nummer 12345', phone)).toBe(false);
    const count = () => sim.state.events.filter((e) => e.type === 'nummer_oeffentlich').length;
    const r = sim.exec('funkel', 'posten', { kind: 'kurz', text: `Schreibt mir: ${phone}` });
    expect(count()).toBe(1);
    const ev = sim.state.events.find((e) => e.type === 'nummer_oeffentlich')!;
    expect(ev.data).toMatchObject({ post: r.id, phone });
    expect(typeof ev.data!.reach).toBe('number');
    sim.exec('funkel', 'bearbeiten', { id: r.id, text: `Nochmal: ${phone}` });
    expect(count()).toBe(1);
    // Privates Konto: kein Ereignis
    sim.exec('funkel', 'privat', { value: true });
    sim.exec('funkel', 'posten', { kind: 'kurz', text: `Privat: ${phone}` });
    expect(count()).toBe(1);
  });

  it('Teilen per Mail schickt eine Mail mit Embed (Typ + ID), eigene Bilder hängen am Beitrag', () => {
    const sim = newGame();
    signUp(sim);
    const d = funkelData(sim.state);
    const contact = sim.state.player.contacts[0].botId;
    const post = sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Teile mich' }).id as string;
    const r = sim.exec('postfach', 'senden', { botId: contact, subject: 'Schau mal', body: 'Hier', embed: { app: 'funkel', type: 'beitrag', id: post } });
    expect(r.ok).toBe(true);
    const mail = (sim.state.modules.postfach.data as MailData).mails.find((m) => m.id === r.id)!;
    expect(mail.folder).toBe('gesendet');
    expect(mail.embed).toEqual({ app: 'funkel', type: 'beitrag', id: post });
    // Eigenes Bild: anmelden, posten, löschen
    expect(sim.exec('funkel', 'bildAnmelden', { id: 'bild-1', w: 800, h: 600, bytes: 120000, thumb: 'data:image/jpeg;base64,AAAA' }).ok).toBe(true);
    expect(sim.exec('funkel', 'posten', { kind: 'bild', image: 'eigen:bild-1', motifs: [] }).ok).toBe(false);
    expect(sim.exec('funkel', 'posten', { kind: 'bild', image: 'eigen:fehlt', motifs: ['natur'] }).ok).toBe(false);
    const bp = sim.exec('funkel', 'posten', { kind: 'bild', image: 'eigen:bild-1', motifs: ['natur', 'reisen', 'quatsch', 'essen', 'sport'], text: 'Ausblick' });
    expect(bp.ok).toBe(true);
    expect(postById(d, bp.id)!.motifs).toEqual(['natur', 'reisen', 'essen']);
    expect(sim.exec('funkel', 'bildVerwerfen', { id: 'bild-1' }).ok).toBe(false);
    sim.exec('funkel', 'loeschen', { id: bp.id });
    expect(d.images.some((i) => i.id === 'bild-1')).toBe(false);
  });
});
