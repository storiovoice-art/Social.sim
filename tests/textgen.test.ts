import { describe, expect, it } from 'vitest';
import { CORE_MODULES } from '../src/apps/registry';
import { TextGenerator, validateGrammar, mergeGrammars, TextGenError } from '../src/core/content/textgen';
import { mailGrammar } from '../src/content/de/mail';
import { worldEventGrammar } from '../src/content/de/worldEvents';
import { Rng } from '../src/core/rng';
import { imageUrl, placeholderSvg, MANIFEST } from '../src/core/content/images';
import { DAY, newGame } from './helpers';

const VARS = {
  spieler: { name: 'Kim Test', vorname: 'Kim' },
  bot: { name: 'Anna Ahrendt', vorname: 'Anna', nachname: 'Ahrendt', alter: 33, beruf: 'Koch' },
  bot2: { name: 'Ben Bäumler', vorname: 'Ben', nachname: 'Bäumler', alter: 40, beruf: 'Lehrer' },
  firma: { name: 'Nordlicht Software' },
  thema: 'Kochen',
  ort: 'am Hafen',
  ereignis: { text: 'Anna Ahrendt hat einen Preis gewonnen.' },
  betrag: '50,00 €',
  faellig: '15.03.2027',
  titel: 'Einrichtung',
  nummer: 'R-00001',
  betreff: 'Hallo',
};

const TAG_SETS = [
  [],
  ['freundlich'],
  ['neutral'],
  ['kritisch'],
  ['freundlich', 'familie', 'ereignis'],
  ['kritisch', 'freund', 'ereignis'],
  ['neutral', 'bekannt'],
  ['freundlich', 'familie', 'start'],
  ['kritisch', 'kollege'],
];

describe('Text-Generator', () => {
  const grammar = mergeGrammars(mailGrammar, worldEventGrammar);

  it('alle Grammatiken sind gültig (keine fehlenden Symbole, ausgeglichene Klammern)', () => {
    expect(validateGrammar(grammar)).toEqual([]);
    expect(validateGrammar(mergeGrammars(...CORE_MODULES.map((m) => m.grammar ?? {})))).toEqual([]);
  });

  it('erzeugt aus jedem Symbol Texte ohne unbefüllte Variablen', () => {
    const gen = new TextGenerator(grammar);
    const rng = new Rng(1);
    for (const sym of gen.symbols()) {
      for (const tags of TAG_SETS) {
        for (let i = 0; i < 12; i++) {
          let text: string;
          try {
            text = gen.generate(sym, { vars: VARS, tags, rng });
          } catch (e) {
            // Manche Symbole haben für manche Tag-Kombinationen bewusst keine Variante
            if (e instanceof TextGenError && e.message.startsWith('Keine passende Variante')) continue;
            throw e;
          }
          expect(text, `${sym} ${tags}`).not.toMatch(/[{}[\]]/);
          expect(text).not.toMatch(/undefined|null|NaN/);
          expect(text.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('jede Tonalität erzeugt eine vollständige Kontaktmail', () => {
    const gen = new TextGenerator(grammar);
    for (const tone of ['freundlich', 'neutral', 'kritisch']) {
      for (const rel of ['familie', 'freund', 'kollege', 'bekannt']) {
        const t = gen.generate('k.text', { vars: VARS, tags: [tone, rel], rng: new Rng(3) });
        expect(t).toContain('Anna');
        expect(t).not.toMatch(/[{}[\]]/);
      }
    }
  });

  it('unbefüllte Variablen sind ein Fehler', () => {
    const gen = new TextGenerator({ x: ['Hallo {name}!'] });
    expect(() => gen.generate('x', { vars: {}, rng: new Rng(1) })).toThrow(/Unbefüllte Variable/);
  });

  it('Tags filtern Varianten, spezifischere werden bevorzugt', () => {
    const gen = new TextGenerator({ g: [{ t: 'A', tags: ['x'] }, { t: 'B', not: ['x'] }, 'C'] });
    const rng = new Rng(5);
    const withX = new Set(Array.from({ length: 50 }, () => gen.generate('g', { rng, tags: ['x'] })));
    const without = new Set(Array.from({ length: 50 }, () => gen.generate('g', { rng })));
    expect(withX.has('B')).toBe(false);
    expect(without.has('A')).toBe(false);
  });

  it('Wiederholungsschutz: keine direkte Wiederholung, alle Varianten kommen dran', () => {
    const gen = new TextGenerator({ s: ['eins', 'zwei', 'drei', 'vier'] });
    const memory: Record<string, string[]> = {};
    const rng = new Rng(9);
    const out = Array.from({ length: 40 }, () => gen.generate('s', { rng, memory }));
    for (let i = 1; i < out.length; i++) expect(out[i]).not.toBe(out[i - 1]);
    // bei 4 Varianten und Gedächtnis 3: jedes Fenster von 4 enthält alle 4
    for (let i = 0; i + 4 <= out.length; i++) expect(new Set(out.slice(i, i + 4)).size).toBe(4);
  });

  it('im laufenden Spiel entstehen nur vollständige Texte', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 5 }, bots: { friendliness: 3, criticism: 5, pushiness: 5 } } });
    g.advance(10 * DAY);
    const mails = (g.state.modules['postfach'].data as { mails: { subject: string; body: string }[] }).mails;
    expect(mails.length).toBeGreaterThan(5);
    for (const m of mails) expect(m.subject + m.body).not.toMatch(/[{}[\]]|undefined/);
    expect(g.state.events.length).toBeGreaterThan(20);
    for (const e of g.state.events) expect(e.text).not.toMatch(/[{}[\]]|undefined/);
  });
});

describe('Bild-Manifest', () => {
  it('Platzhalter sind deterministisch und unterscheiden sich je ID', () => {
    expect(placeholderSvg('beitrag/kaffee')).toBe(placeholderSvg('beitrag/kaffee'));
    expect(placeholderSvg('beitrag/kaffee')).not.toBe(placeholderSvg('beitrag/konzert'));
    expect(placeholderSvg('firma/f001', { label: 'F' })).toContain('>F<');
  });

  it('jede Manifest-ID liefert eine Bild-URL', () => {
    for (const e of MANIFEST.images) {
      expect(e.id.startsWith(e.category + '/')).toBe(true);
      expect(imageUrl(e.id)).toMatch(/^(data:image\/svg\+xml|\.\/assets\/images\/)/);
    }
    expect(imageUrl('unbekannt/xyz')).toMatch(/^data:image\/svg\+xml/);
  });
});
