import { describe, expect, it } from 'vitest';
import { canSeePost, followerCount, follows, funkelData, isMuted } from '../src/apps/funkel/accounts';
import { createFirmAccount, fd } from '../src/apps/funkel/core';
import { createPost } from '../src/apps/funkel/posts';
import type { MailData } from '../src/apps/postfach/core';
import { createRegistry, CORE_MODULES } from '../src/apps/registry';
import { DEFAULT_AVATAR } from '../src/core/avatar/avatar';
import { createNewGame } from '../src/core/newGame';
import { ImageStore } from '../src/core/persistence/imageStore';
import { MemoryKV } from '../src/core/persistence/kv';
import { SaveManager } from '../src/core/persistence/saveManager';
import { Registry, Simulation } from '../src/core/sim';
import { DAY, newGame, signUp } from './helpers';

describe('Funkel: Konten', () => {
  it('legt Konten für alle Bots und Firmen mit eindeutigen Handles an', () => {
    const sim = newGame();
    const d = funkelData(sim.state);
    const accs = Object.values(d.accounts);
    expect(accs.filter((a) => a.kind === 'bot')).toHaveLength(sim.state.world.bots.length);
    expect(accs.filter((a) => a.kind === 'firma')).toHaveLength(sim.state.world.companies.length);
    const handles = accs.map((a) => a.handle);
    expect(new Set(handles).size).toBe(handles.length);
    for (const h of handles) expect(h).toMatch(/^[a-z0-9][a-z0-9_.]{1,18}[a-z0-9]$/);
    // gleicher Seed → gleiche Konten und gleicher Graph
    const d2 = funkelData(newGame().state);
    expect(Object.values(d2.accounts).map((a) => a.handle)).toEqual(handles);
    expect(d2.following).toEqual(d.following);
  });

  it('Anmeldung: Handle eindeutig gegenüber Bots, Bestätigungsmail schaltet das Konto genau einmal frei', () => {
    const sim = newGame();
    const d = funkelData(sim.state);
    const botHandle = Object.values(d.accounts).find((a) => a.kind === 'bot')!.handle;
    expect(sim.exec('funkel', 'registrieren', { handle: botHandle, name: 'X' }).ok).toBe(false);
    expect(sim.exec('funkel', 'registrieren', { handle: 'a', name: 'X' }).ok).toBe(false);
    const r = sim.exec('funkel', 'registrieren', { handle: 'Kim.Funkt', name: 'Kim', bio: 'Hi' });
    expect(r.ok).toBe(true);
    const acc = d.accounts[r.id];
    expect(acc.handle).toBe('kim.funkt');
    expect(acc.verified).toBe(false);
    expect(sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Hallo Welt' }).ok).toBe(false);
    const mails = (sim.state.modules.postfach.data as MailData).mails.filter((m) => m.kind === 'funkel-bestaetigung');
    expect(mails).toHaveLength(1);
    expect(mails[0].toAddress).toBe(sim.state.player.email);
    expect(sim.exec('postfach', 'aktion', { id: mails[0].id, actionId: 'ok' }).ok).toBe(true);
    expect(acc.verified).toBe(true);
    expect(sim.exec('postfach', 'aktion', { id: mails[0].id, actionId: 'ok' }).ok).toBe(false);
    expect(sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Hallo Welt' }).ok).toBe(true);
    expect(sim.exec('funkel', 'registrieren', { handle: 'kim.zwei', name: 'Kim' }).ok).toBe(false);
  });

  it('Zweitkonto: eigene Identität, eigene Follower, Wechsel trennt die Daten', () => {
    const sim = newGame();
    const main = signUp(sim);
    const d = funkelData(sim.state);
    expect(sim.exec('funkel', 'zweitkonto', { handle: 'kim.funkt', name: 'Doppelt' }).ok).toBe(false);
    const r = sim.exec('funkel', 'zweitkonto', { handle: 'geheim.kim', name: 'Anonym' });
    expect(r.ok).toBe(true);
    const second = r.id as string;
    expect(d.active).toBe(second);
    const target = Object.values(d.accounts).find((a) => a.kind === 'bot' && !a.private)!.id;
    sim.exec('funkel', 'folgen', { target });
    expect(follows(d, second, target)).toBe(true);
    expect(follows(d, main, target)).toBe(false);
    sim.exec('funkel', 'wechseln', { id: main });
    expect(d.active).toBe(main);
    sim.exec('funkel', 'posten', { kind: 'kurz', text: 'Vom Hauptkonto' });
    const own = d.posts.filter((p) => p.author === main);
    expect(own).toHaveLength(1);
    expect(d.posts.some((p) => p.author === second)).toBe(false);
    expect(sim.exec('funkel', 'wechseln', { id: 'u:b001' }).ok).toBe(false);
  });

  it('Folgen, Entfolgen, private Konten mit Anfragen und Sichtbarkeit', () => {
    const sim = newGame();
    const me = signUp(sim);
    const d = funkelData(sim.state);
    const bot = 'u:b002';
    // öffentliches Konto: Bot folgt direkt
    sim.mutate((ctx) => {
      const dd = fd(ctx);
      (dd.following[bot] ??= []).push(me);
    });
    expect(followerCount(d, me)).toBe(1);
    sim.exec('funkel', 'privat', { value: true });
    const post = createPost(sim.ctx(), d, { author: me, kind: 'kurz', text: 'Nur für Follower' });
    const stranger = 'u:b003';
    expect(canSeePost(d, stranger, post)).toBe(false);
    expect(canSeePost(d, bot, post)).toBe(true);
    expect(canSeePost(d, null, post)).toBe(false);
    // Anfrage eines Fremden
    sim.mutate((ctx) => {
      fd(ctx).requests.push({ from: stranger, to: me, time: ctx.now });
    });
    expect(sim.exec('funkel', 'anfrageAblehnen', { from: stranger }).ok).toBe(true);
    expect(follows(d, stranger, me)).toBe(false);
    sim.mutate((ctx) => {
      fd(ctx).requests.push({ from: stranger, to: me, time: ctx.now });
    });
    expect(sim.exec('funkel', 'anfrageAnnehmen', { from: stranger }).ok).toBe(true);
    expect(follows(d, stranger, me)).toBe(true);
    expect(canSeePost(d, stranger, post)).toBe(true);
    // Spieler folgt einem privaten Bot → Anfrage
    const privBot = Object.values(d.accounts).find((a) => a.kind === 'bot' && a.private);
    if (privBot) {
      expect(sim.exec('funkel', 'folgen', { target: privBot.id }).message).toContain('Anfrage');
      expect(follows(d, me, privBot.id)).toBe(false);
    }
    sim.exec('funkel', 'folgen', { target: 'u:b004' });
    expect(follows(d, me, 'u:b004')).toBe(d.accounts['u:b004'].private ? false : true);
    sim.exec('funkel', 'entfolgen', { target: 'u:b004' });
    expect(follows(d, me, 'u:b004')).toBe(false);
    // Öffentlich schalten nimmt offene Anfragen an
    sim.mutate((ctx) => {
      fd(ctx).requests.push({ from: 'u:b005', to: me, time: ctx.now });
    });
    sim.exec('funkel', 'privat', { value: false });
    expect(follows(d, 'u:b005', me)).toBe(true);
    expect(d.requests.filter((r) => r.to === me)).toHaveLength(0);
  });

  it('Blockieren trennt beide Richtungen, Stummschalten blendet nur aus', () => {
    const sim = newGame();
    const me = signUp(sim);
    const d = funkelData(sim.state);
    const bot = Object.values(d.accounts).find((a) => a.kind === 'bot' && !a.private)!.id;
    sim.exec('funkel', 'folgen', { target: bot });
    sim.mutate((ctx) => {
      (fd(ctx).following[bot] ??= []).push(me);
    });
    const botPost = createPost(sim.ctx(), d, { author: bot, kind: 'kurz', text: 'Hallo' });
    sim.exec('funkel', 'stumm', { target: bot, on: true });
    expect(isMuted(d, me, bot)).toBe(true);
    expect(canSeePost(d, me, botPost)).toBe(true);
    sim.exec('funkel', 'blockieren', { target: bot });
    expect(follows(d, me, bot)).toBe(false);
    expect(follows(d, bot, me)).toBe(false);
    expect(canSeePost(d, me, botPost)).toBe(false);
    expect(sim.exec('funkel', 'folgen', { target: bot }).ok).toBe(false);
    expect(sim.exec('funkel', 'liken', { id: botPost.id }).ok).toBe(false);
    sim.exec('funkel', 'entblocken', { target: bot });
    expect(canSeePost(d, me, botPost)).toBe(true);
  });

  it('Firmenkonto ist als Datenmodell vorhanden (Eigentümer, Betreuer, Freigabe)', () => {
    const sim = newGame();
    let acc: any;
    sim.mutate((ctx) => {
      acc = createFirmAccount(ctx, { handle: 'meine.firma', name: 'Meine Firma', ownerId: 'player' });
    });
    expect(acc.kind).toBe('firma');
    expect(acc.firm).toEqual({ ownerId: 'player', managerRole: null, approvalMode: 'vorab' });
    expect(funkelData(sim.state).accounts[acc.id]).toBeTruthy();
  });
});

describe('Funkel: Speichern und Migration', () => {
  it('ein Spielstand aus Etappe 1 (ohne Funkel) wird beim Laden ergänzt und läuft weiter', async () => {
    const oldRegistry = new Registry(CORE_MODULES.filter((m) => m.id !== 'funkel'));
    const old = createNewGame(oldRegistry, { seed: 777, playerName: 'Alt', avatar: DEFAULT_AVATAR, email: 'alt@postwolke.sim', realNow: 1_700_000_000_000 });
    old.advance(2 * DAY);
    expect(old.state.modules.funkel).toBeUndefined();
    const kv = new MemoryKV();
    await new SaveManager(kv, oldRegistry).save(old.state);
    const loaded = await new SaveManager(kv, createRegistry()).load();
    expect(loaded!.migrated).toBe(true);
    const sim = new Simulation(loaded!.state, createRegistry());
    const d = funkelData(sim.state);
    expect(Object.keys(d.accounts).length).toBe(old.state.world.bots.length + old.state.world.companies.length);
    expect(d.active).toBeNull();
    // Bestehende Daten unverändert
    expect(sim.state.ledger.txns.length).toBe(old.state.ledger.txns.length);
    expect((sim.state.modules.postfach.data as MailData).mails.length).toBe((old.state.modules.postfach.data as MailData).mails.length);
    signUp(sim);
    sim.advance(DAY);
    expect(sim.state.now).toBe(old.state.now + DAY);
  });

  it('Export und Import umfassen Funkel-Daten und eigene Bilder; alte Exporte ohne Bilder bleiben lesbar', async () => {
    const sim = newGame();
    signUp(sim);
    expect(sim.exec('funkel', 'bildAnmelden', { id: 'bild-1234', w: 800, h: 600, bytes: 1000, thumb: 'data:image/jpeg;base64,AAAA' }).ok).toBe(true);
    expect(sim.exec('funkel', 'posten', { kind: 'bild', image: 'eigen:bild-1234', motifs: ['natur'], text: 'Wald' }).ok).toBe(true);
    const kv = new MemoryKV();
    const store = new ImageStore(kv);
    await store.put('bild-1234', 'data:image/jpeg;base64,BBBB');
    await store.put('verwaist', 'data:image/jpeg;base64,CCCC');
    const sm = new SaveManager(kv, createRegistry());
    const text = sm.exportBundle(sim.state, await store.collect(['bild-1234']));
    const back = sm.parseImportBundle(text);
    expect(back.images).toEqual({ 'bild-1234': 'data:image/jpeg;base64,BBBB' });
    expect(funkelData(back.state).posts.some((p) => p.image === 'eigen:bild-1234')).toBe(true);
    expect(JSON.stringify(funkelData(back.state))).toBe(JSON.stringify(funkelData(sim.state)));
    expect(sm.parseImportBundle(sm.exportText(sim.state)).images).toEqual({});
    expect(await store.prune(['bild-1234'])).toBe(1);
    expect(await store.ids()).toEqual(['bild-1234']);
    // Bildgrenzen
    expect(sim.exec('funkel', 'bildAnmelden', { id: 'riesig-1', w: 1, h: 1, bytes: 99_000_000, thumb: '' }).ok).toBe(false);
  });
});
