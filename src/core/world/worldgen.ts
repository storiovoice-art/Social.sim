/**
 * Weltgenerator: erzeugt aus einem Seed immer dieselben Bots und Firmen.
 * IDs sind stabil (b001 …, f001 …) und ändern sich nie mehr.
 */
import { ECONOMY } from '../../config/economy';
import { BOTS, WORLD } from '../../config/world';
import { COMPANY_WORDS, FIRST_NAMES, INDUSTRIES, INTERESTS, JOBS, LAST_NAMES } from '../../content/de/names';
import { randomAvatar } from '../avatar/avatar';
import { Rng, rngFor } from '../rng';
import type { Bot, Company, CompanySize, Personality } from '../types';

export interface WorldOptions {
  botCount?: number;
  companyCount?: number;
}

export interface GeneratedWorld {
  bots: Bot[];
  companies: Company[];
  /** Startguthaben je Konto-ID (Cent) */
  balances: Record<string, number>;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/&/g, 'und')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const pad3 = (n: number) => String(n).padStart(3, '0');

function personality(rng: Rng): Personality {
  // leicht zur Mitte gezogen (Mittelwert zweier Zufallszahlen)
  const m = () => Math.round(((rng.next() + rng.next()) / 2) * 100) / 100;
  return { friendliness: m(), criticism: m(), activity: m(), discretion: m(), humor: m() };
}

export function generateCompanies(seed: number, count: number): Company[] {
  const rng = rngFor(seed, 'welt', 'firmen');
  const companies: Company[] = [];
  const used = new Set<string>();
  const words = rng.shuffle(COMPANY_WORDS.slice());
  // Firma 1 ist immer der Mobilfunkanbieter des Spielers (Abo- und Rechnungsbeispiel)
  const fixed = ECONOMY.phoneProviderName;
  let w = 0;
  for (let i = 0; i < count; i++) {
    let name: string;
    let industry: (typeof INDUSTRIES)[number];
    if (i === 0) {
      name = fixed;
      industry = INDUSTRIES.find((x) => x.id === 'telekom')!;
    } else {
      industry = rng.pick(INDUSTRIES);
      do {
        const word = words[w++ % words.length];
        const suffix = rng.pick(industry.suffixes);
        name = suffix.startsWith('&') ? `${word} ${suffix}` : rng.chance(0.5) ? `${word} ${suffix}` : `${suffix} ${word}`;
      } while (used.has(name));
    }
    used.add(name);
    const id = 'f' + pad3(i + 1);
    const size: CompanySize = i === 0 ? 'gross' : (rng.weighted(['klein', 'mittel', 'gross'] as CompanySize[], (s) => (s === 'klein' ? 6 : s === 'mittel' ? 3 : 1)) as CompanySize);
    companies.push({
      id,
      name,
      industry: industry.id,
      size,
      reputation: rng.int(25, 90),
      email: `kontakt@${slugify(name)}.${WORLD.companyMailDomain}`,
      accountId: `company:${id}`,
      logo: `firma/${id}`,
      founded: rng.int(1950, 2026),
    });
  }
  return companies;
}

export function generateWorld(seed: number, opts: WorldOptions = {}): GeneratedWorld {
  const botCount = opts.botCount ?? WORLD.botCount;
  const companyCount = opts.companyCount ?? WORLD.companyCount;
  const companies = generateCompanies(seed, companyCount);
  const rng = rngFor(seed, 'welt', 'bots');
  const bots: Bot[] = [];
  const usedNames = new Set<string>();
  const usedPhones = new Set<string>();
  const usedMails = new Set<string>(companies.map((c) => c.email));
  const balances: Record<string, number> = {};

  for (let i = 0; i < botCount; i++) {
    let first = '';
    let last = '';
    let tries = 0;
    do {
      first = rng.pick(FIRST_NAMES);
      // Familien: gleicher Nachname wie ein vorhandener Bot
      last = bots.length > 0 && rng.chance(WORLD.familyShare) ? rng.pick(bots).lastName : rng.pick(LAST_NAMES);
      if (++tries > 500) throw new Error('Namensraum erschöpft: mehr Namen in content/de/names.ts ergänzen');
    } while (usedNames.has(`${first} ${last}`));
    usedNames.add(`${first} ${last}`);

    let phone: string;
    do {
      phone = `${WORLD.phonePrefix}${rng.int(10, 99)} ${rng.int(100, 999)} ${rng.int(1000, 9999)}`;
    } while (usedPhones.has(phone));
    usedPhones.add(phone);

    const base = `${slugify(first)}.${slugify(last)}`.replace(/-/g, '');
    let email = `${base}@${rng.pick(WORLD.botMailDomains)}`;
    let n = 2;
    while (usedMails.has(email)) email = `${base}${n++}@${rng.pick(WORLD.botMailDomains)}`;
    usedMails.add(email);

    const age = rng.int(WORLD.minAge, WORLD.maxAge);
    const job = age >= 67 ? 'Rentner' : age < 22 && rng.chance(0.6) ? 'Studentin' : rng.pick(JOBS);
    const employed = job !== 'Rentner' && job !== 'Studentin' && rng.chance(0.75);
    const fame = Math.round(100 * Math.pow(rng.next(), WORLD.fameExponent));
    const id = 'b' + pad3(i + 1);
    const bot: Bot = {
      id,
      firstName: first,
      lastName: last,
      age,
      job,
      companyId: employed ? rng.pick(companies).id : null,
      interests: rng.sample(INTERESTS, rng.int(WORLD.interestsMin, WORLD.interestsMax)),
      personality: personality(rng),
      avatar: randomAvatar(rng, { age }),
      phone,
      email,
      fame,
      relations: { friends: [], colleagues: [], family: [] },
      accountId: `bot:${id}`,
      wakeHour: rng.int(BOTS.wakeHourMin, BOTS.wakeHourMax),
      sleepHour: rng.int(BOTS.sleepHourMin, BOTS.sleepHourMax) % 24,
      memory: { relation: 0, knowsPlayer: false, lastContact: null, lastMoney: null, recent: [] },
    };
    bots.push(bot);
    const wealth = 0.4 + fame / 60 + (age > 40 ? 0.3 : 0);
    balances[bot.accountId] = Math.round((ECONOMY.botBalanceMin + rng.next() * (ECONOMY.botBalanceMax - ECONOMY.botBalanceMin) * wealth) / 100) * 100;
  }

  // Beziehungen
  const byLast = new Map<string, Bot[]>();
  const byCompany = new Map<string, Bot[]>();
  for (const b of bots) {
    byLast.set(b.lastName, [...(byLast.get(b.lastName) ?? []), b]);
    if (b.companyId) byCompany.set(b.companyId, [...(byCompany.get(b.companyId) ?? []), b]);
  }
  for (const group of byLast.values()) {
    if (group.length < 2) continue;
    for (const b of group) b.relations.family = group.filter((x) => x !== b).map((x) => x.id);
  }
  for (const group of byCompany.values()) {
    const g = group.slice(0, WORLD.colleaguesMaxPerCompany);
    for (const b of g) b.relations.colleagues = g.filter((x) => x !== b).map((x) => x.id);
  }
  const rel = rngFor(seed, 'welt', 'freunde');
  const pairs = Math.round((bots.length * WORLD.friendsPerBot) / 2);
  for (let i = 0; i < pairs && bots.length > 1; i++) {
    const a = rel.pick(bots);
    // Freunde teilen bevorzugt Interessen
    const b = rel.weighted(bots, (x) => (x === a || a.relations.friends.includes(x.id) ? 0 : 1 + x.interests.filter((t) => a.interests.includes(t)).length * 2));
    if (!b) continue;
    a.relations.friends.push(b.id);
    b.relations.friends.push(a.id);
  }

  for (const c of companies) balances[c.accountId] = ECONOMY.companyBalance[c.size];
  return { bots, companies, balances };
}

export function botName(b: Pick<Bot, 'firstName' | 'lastName'>): string {
  return `${b.firstName} ${b.lastName}`;
}
