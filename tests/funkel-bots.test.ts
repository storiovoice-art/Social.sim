import { describe, expect, it } from 'vitest';
import { FUNKEL, MOTIFS } from '../src/config/funkel';
import { TREND_TOPICS } from '../src/content/de/funkel';
import { funkelBotGrammar } from '../src/content/de/funkelBots';
import { botAccountId, followerCount, funkelData } from '../src/apps/funkel/accounts';
import { summarySince } from '../src/apps/funkel/activity';
import { commentText, similarCount } from '../src/apps/funkel/bots';
import { fd } from '../src/apps/funkel/core';
import { commentsOf, createPost, postById } from '../src/apps/funkel/posts';
import type { MailData } from '../src/apps/postfach/core';
import { createRegistry } from '../src/apps/registry';
import type { Variant } from '../src/core/content/textgen';
import { reachOf } from '../src/core/reach';
import { hourOf } from '../src/core/time';
import { DAY, newGame, signUp } from './helpers';

const text = (v: Variant) => (typeof v === 'string' ? v : v.t);
const variants = (sym: string) => funkelBotGrammar[sym].map((v) => (typeof v === 'string' ? { t: v, tags: [] as string[], not: [] as string[] } : { t: v.t, tags: v.tags ?? [], not: v.not ?? [] }));
/** Vorlage → Muster (Variablen als Platzhalter) */
const pattern = (t: string) => new RegExp('^' + t.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[a-z.]+\}/g, '.+') + '$', 's');
const matchesAny = (s: string, list: string[]) => list.some((t) => pattern(t).test(s));

describe('Funkel: Inhalte', () => {
  it('erfüllt die Mindestmengen an Vorlagen', () => {
    const comments = ['fk.k.freundlich', 'fk.k.neutral', 'fk.k.kritisch', 'fk.k.witzig', 'fk.k.frage', 'fk.k.thema'].reduce((n, s) => n + funkelBotGrammar[s].length, 0);
    expect(comments).toBeGreaterThanOrEqual(120);
    for (const tone of ['freundlich', 'neutral', 'kritisch', 'witzig']) expect(funkelBotGrammar['fk.k.' + tone].length).toBeGreaterThanOrEqual(12);
    expect(funkelBotGrammar['fk.kurz'].length).toBeGreaterThanOrEqual(60);
    expect(funkelBotGrammar['fk.lang'].length).toBeGreaterThanOrEqual(20);
    expect(funkelBotGrammar['fk.antwort'].length).toBeGreaterThanOrEqual(30);
    expect(TREND_TOPICS.length).toBeGreaterThanOrEqual(20);
    // Jede Langvorlage hat Titel und Text
    for (const v of funkelBotGrammar['fk.lang']) expect(text(v).split('§')).toHaveLength(2);
    // Jedes Motiv hat Themenkommentare und Bildunterschriften
    for (const m of MOTIFS) {
      expect(variants('fk.k.thema').some((v) => v.tags.includes('m:' + m.id))).toBe(true);
      expect(variants('fk.bild').some((v) => v.tags.includes('m:' + m.id))).toBe(true);
    }
  });

  it('Kommentargenerator: keine offenen Platzhalter, passt zu Motiv und Stimmung, Wiederholungsschutz', () => {
    const sim = newGame();
    const d = funkelData(sim.state);
    const author = botAccountId(sim.state.world.bots[0].id);
    const freundlichNotNeg = variants('fk.k.freundlich').filter((v) => v.not.includes('stimmung:negativ')).map((v) => v.t);
    sim.mutate((ctx) => {
      for (const motif of MOTIFS) {
        for (const mood of ['positiv', 'neutral', 'negativ'] as const) {
          const post = createPost(ctx, fd(ctx), { author, kind: 'bild', text: 'x', image: `beitrag/${motif.id}-1`, motifs: [motif.id], mood }, { silent: true });
          for (const tone of ['freundlich', 'neutral', 'kritisch', 'witzig', 'frage', 'thema'] as const) {
            for (let i = 0; i < 3; i++) {
              const bot = botAccountId(ctx.state.world.bots[(i * 7 + tone.length) % 50].id);
              const t = commentText(ctx, d, post, bot, tone);
              if (!t) continue;
              expect(t).not.toMatch(/[{}[\]]/);
              if (tone === 'thema' && mood !== 'negativ') {
                // Themenkommentar gehört zum Motiv des Beitrags
                const own = variants('fk.k.thema').filter((v) => v.tags.includes('m:' + motif.id)).map((v) => v.t);
                expect(matchesAny(t, own)).toBe(true);
              }
              if (mood === 'negativ' && tone === 'freundlich') expect(matchesAny(t, freundlichNotNeg)).toBe(false);
            }
          }
        }
      }
    });
    // Derselbe Bot wiederholt sich nicht innerhalb seines Gedächtnisses
    sim.mutate((ctx) => {
      const bot = botAccountId(ctx.state.world.bots[3].id);
      const seen: string[] = [];
      for (let i = 0; i < FUNKEL.bots.recentTextsPerBot; i++) {
        const post = createPost(ctx, fd(ctx), { author, kind: 'kurz', text: 'Hallo', mood: 'neutral' }, { silent: true });
        const t = commentText(ctx, d, post, bot, 'neutral');
        if (t) {
          expect(seen).not.toContain(t);
          seen.push(t);
        }
      }
    });
  });
});

describe('Funkel: Bots', () => {
  it('posten nach Tageszeit, greifen Trends auf, kommentieren und antworten einander', () => {
    const sim = newGame({ seed: 77 });
    const d = funkelData(sim.state);
    const before = d.posts.length;
    expect(before).toBeGreaterThan(200); // Startfüllung
    sim.mutate((ctx) => {
      ctx.worldEvent({ type: 'allgemein_wetter', tags: ['allgemein'], actors: [ctx.state.world.bots[0].id], text: 'Hitze', data: { trend: 'hitzewelle' } });
    });
    const trend = d.trends.find((t) => t.end > sim.state.now)!;
    expect(trend).toBeDefined();
    sim.advance(3 * DAY);
    const fresh = d.posts.filter((p) => p.time > sim.state.now - 3 * DAY);
    const byHour = new Array(24).fill(0);
    for (const p of fresh) byHour[hourOf(p.time)]++;
    const night = byHour[2] + byHour[3] + byHour[4];
    const evening = byHour[18] + byHour[19] + byHour[20];
    expect(evening).toBeGreaterThan(night * 3);
    expect(fresh.some((p) => p.tags.includes(trend.tag))).toBe(true);
    // Antworten zwischen Bots beziehen sich auf frühere Kommentare (@Handle)
    let replies = 0;
    for (const p of fresh) {
      for (const c of commentsOf(d, p.id)) {
        if (!c.parent) continue;
        // Erwähnt wird der Autor eines früheren Kommentars unter demselben Beitrag
        const earlier = commentsOf(d, p.id).filter((x) => x.time <= c.time && x.id !== c.id);
        expect(earlier.some((x) => c.text.includes('@' + d.accounts[x.author].handle))).toBe(true);
        replies++;
      }
    }
    expect(replies).toBeGreaterThan(5);
    // Kein Bot-Beitrag mit zu vielen gleichen Kommentaren
    for (const p of fresh) {
      const list = commentsOf(d, p.id);
      for (const c of list) expect(similarCount(list, c.text)).toBeLessThanOrEqual(FUNKEL.bots.similarCommentLimit);
    }
  });

  it('reagieren auf Spielerbeiträge; Bot-Regler verschieben Lob und Kritik', () => {
    const run = (friendliness: 1 | 5, criticism: 1 | 5) => {
      const sim = newGame({ seed: 5 });
      sim.state.settings.bots.friendliness = friendliness;
      sim.state.settings.bots.criticism = criticism;
      const me = signUp(sim);
      const d = funkelData(sim.state);
      d.accounts[me].audience = 3000;
      const ids: string[] = [];
      for (let i = 0; i < 4; i++) {
        ids.push(sim.exec('funkel', 'bildAnmelden', { id: `bild-${i}`, w: 10, h: 10, bytes: 100, thumb: 'x' }).id);
        ids[i] = sim.exec('funkel', 'posten', { kind: 'bild', image: `eigen:bild-${i}`, motifs: ['natur'], text: 'Herrlicher Tag im Park! #natur' }).id;
        sim.advance(DAY / 2);
      }
      sim.advance(DAY);
      const critical = variants('fk.k.kritisch').map((v) => v.t);
      let crit = 0;
      let all = 0;
      for (const id of ids) {
        for (const c of commentsOf(d, id)) {
          all++;
          if (matchesAny(c.text, critical)) crit++;
        }
      }
      return { sim, d, me, ids, crit, all };
    };
    const kind = run(5, 1);
    const hart = run(1, 5);
    const p = postById(kind.d, kind.ids[0])!;
    expect(p.likes).toBeGreaterThan(10);
    expect(kind.all).toBeGreaterThan(3);
    expect(hart.crit / Math.max(1, hart.all)).toBeGreaterThan(kind.crit / Math.max(1, kind.all) + 0.15);
    // Likes erzeugen Aktivitäten und gruppierte Benachrichtigungen
    const likes = kind.d.activity.filter((a) => a.type === 'like' && a.post === kind.ids[0]);
    expect(likes.length).toBeGreaterThan(1);
    expect(likes.every((a) => a.actor && kind.d.accounts[a.actor].botId)).toBe(true);
    const grouped = kind.sim.state.notifications.filter((n) => n.group === `funkel:like:${kind.me}:${kind.ids[0]}`);
    expect(grouped.length).toBeLessThanOrEqual(likes.length);
    expect(grouped.some((n) => (n.count ?? 1) > 1)).toBe(true);
  });

  it('erwähnen den Spieler nach einer Überweisung', () => {
    const sim = newGame({ seed: 9 });
    sim.state.settings.bots.pushiness = 5;
    const me = signUp(sim);
    const d = funkelData(sim.state);
    for (const b of sim.state.world.bots.slice(0, 60)) b.memory.recent.push({ t: sim.state.now, kind: 'geschenk-gemacht', text: '20 € an den Spieler' } as never);
    sim.advance(2 * DAY);
    const mentions = d.activity.filter((a) => a.account === me && a.type === 'erwaehnung');
    expect(mentions.length).toBeGreaterThan(0);
    expect(postById(d, mentions[0].post)!.mentions).toContain(me);
  });
});

describe('Funkel: Bekanntheit', () => {
  it('Reichweitendienst liefert Follower, Engagement, Themen und Bekanntheit', () => {
    const sim = newGame();
    const me = signUp(sim);
    const d = funkelData(sim.state);
    d.accounts[me].audience = 500;
    sim.exec('funkel', 'bildAnmelden', { id: 'bild-r', w: 10, h: 10, bytes: 100, thumb: 'x' });
    sim.exec('funkel', 'posten', { kind: 'bild', image: 'eigen:bild-r', motifs: ['essen'], text: 'Lecker!' });
    sim.advance(DAY);
    const r = reachOf(sim.state, createRegistry());
    expect(r.followers).toBe(followerCount(d, me));
    expect(r.engagementRate).toBeGreaterThan(0);
    expect(r.engagementRate).toBeLessThanOrEqual(1);
    expect(r.topics).toContain('essen');
    expect(r.fame).toBeGreaterThan(0);
    expect(sim.state.player.fame).toBe(r.fame);
  });

  it('Meilensteine: Mail, Weltereignis, Aktivität und Bot-Glückwunsch genau einmal', () => {
    const sim = newGame();
    const me = signUp(sim);
    const d = funkelData(sim.state);
    d.accounts[me].audience = 95;
    const bots = sim.state.world.bots.slice(0, 12);
    const follow = (i: number) => sim.mutate((ctx) => {
      fd(ctx).following[botAccountId(bots[i].id)].push(me);
      ctx.emit('funkel.aktivitaet', { type: 'follower', account: me });
    });
    for (let i = 0; i < 6; i++) follow(i);
    expect(followerCount(d, me)).toBeGreaterThanOrEqual(100);
    const count = () => ({
      act: d.activity.filter((a) => a.type === 'meilenstein' && a.value === 100).length,
      mail: (sim.state.modules.postfach.data as MailData).mails.filter((m) => m.kind === 'funkel-meilenstein').length,
      ev: sim.state.events.filter((e) => e.type === 'funkel_meilenstein').length,
    });
    expect(count()).toEqual({ act: 1, mail: 1, ev: 1 });
    // erneut über die Schwelle: nichts Neues
    sim.mutate((ctx) => {
      const f = fd(ctx).following;
      f[botAccountId(bots[0].id)] = f[botAccountId(bots[0].id)].filter((x) => x !== me);
    });
    for (let i = 6; i < 12; i++) follow(i);
    sim.advance(DAY);
    expect(count()).toEqual({ act: 1, mail: 1, ev: 1 });
    expect(d.milestones[me]).toEqual([100]);
    expect(d.posts.some((p) => p.mentions.includes(me) && /Follower/.test(p.text))).toBe(true);
  });

  it('wer regelmäßig gut postet, gewinnt Follower; wer nichts postet, verliert langsam', () => {
    const grow = (posting: boolean) => {
      const sim = newGame({ seed: 21 });
      const me = signUp(sim);
      const d = funkelData(sim.state);
      d.accounts[me].audience = 2000;
      for (let day = 0; day < 10; day++) {
        if (posting) {
          sim.exec('funkel', 'bildAnmelden', { id: `bild-g${day}`, w: 10, h: 10, bytes: 100, thumb: 'x' });
          sim.exec('funkel', 'posten', { kind: 'bild', image: `eigen:bild-g${day}`, motifs: ['sport'], text: 'Training geschafft! 💪' });
        }
        sim.advance(DAY);
      }
      return d.accounts[me].audience;
    };
    expect(grow(true)).toBeGreaterThan(2000);
    expect(grow(false)).toBeLessThan(2000);
  });

  it('Nachholen: gleicher Seed → gleicher Feed; Zusammenfassung passt zu den Aktivitäten', () => {
    const play = () => {
      const sim = newGame({ seed: 33 });
      const me = signUp(sim);
      sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Bin dann mal weg! #urlaub' });
      sim.exec('funkel', 'besuch', {});
      const since = sim.state.now;
      sim.catchUp(2 * DAY);
      sim.exec('funkel', 'besuch', {});
      const d = funkelData(sim.state);
      return { sim, me, d, since };
    };
    const a = play();
    const b = play();
    expect(a.d.posts.map((p) => p.id + p.text + p.likes)).toEqual(b.d.posts.map((p) => p.id + p.text + p.likes));
    expect(a.d.comments).toEqual(b.d.comments);
    expect(a.d.prevSeen[a.me]).toBe(a.since);
    const s = summarySince(a.d, a.me, a.d.prevSeen[a.me]);
    const acts = a.d.activity.filter((x) => x.account === a.me && x.time > a.since);
    expect(s.likes).toBe(acts.filter((x) => x.type === 'like').length);
    expect(s.comments).toBe(acts.filter((x) => x.type === 'kommentar' || x.type === 'antwort').length);
    expect(s.followers).toBe(acts.filter((x) => x.type === 'follower').length);
    expect(s.likes + s.comments).toBeGreaterThan(0);
  });
});
