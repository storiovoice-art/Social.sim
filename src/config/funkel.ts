/**
 * Funkel (Social Media, Etappe 2): alle Spielwerte an einer Stelle.
 * Beträge in ganzen Cent, Zeiten in Spielminuten.
 */

export const FUNKEL = {
  appName: 'Funkel',
  /** Betreiber (fiktiv) – Empfänger des Pro-Abos */
  operatorName: 'Funkel Netzwerk',
  operatorAccountId: 'x:funkel',
  /** Absender der Systemmails */
  mailFrom: 'konto@funkel.sim',

  // ------------------------------------------------------------ Konten
  handleMin: 3,
  handleMax: 20,
  nameMax: 40,
  bioMax: 160,
  /** Wie viele eigene Konten (Privat + Zweitkonten) höchstens */
  maxPlayerAccounts: 4,
  /** Anteil privater Bot-Konten */
  botPrivateShare: 0.12,
  /** Folgen unter Bots: so vielen anderen Bots folgt ein Bot (zusätzlich zu Freunden, Familie, Kollegen) */
  botFollowsExtra: 18,
  /** Publikum außerhalb der 150 Bots (virtuelle Follower) = audienceBase + audienceMax · (Bekanntheit/100)^audienceExp */
  audienceBase: 15,
  audienceMax: 240_000,
  audienceExp: 3,

  // ------------------------------------------------------------ Beiträge
  shortMax: 280,
  longTitleMax: 80,
  longMax: 3000,
  captionMax: 500,
  commentMax: 500,
  /** Tiefe des Kommentarbaums (0 = Kommentar, 1 = Antwort, 2 = Antwort auf Antwort) */
  commentMaxDepth: 2,
  /** Motiv-Stichwörter pro Bildbeitrag */
  motifsMin: 1,
  motifsMax: 3,

  // ------------------------------------------------------------ Eigene Bilder
  image: {
    /** Längste Kante des gespeicherten Bildes (Pixel) */
    maxEdge: 1280,
    /** Längste Kante des Vorschaubildes */
    thumbEdge: 320,
    quality: 0.82,
    thumbQuality: 0.62,
    /** Höchstgröße eines einzelnen Bildes nach dem Verkleinern (Bytes) */
    maxBytes: 900_000,
    /** Gesamtgrenze aller eigenen Bilder (Bytes) */
    totalBytes: 40_000_000,
    /** Höchstzahl eigener Bilder */
    maxCount: 200,
  },

  // ------------------------------------------------------------ Bots
  bots: {
    /** Bot-Beiträge pro Spieltag bei Feed-Menge „Normal“ (vor Tageskurve) */
    postsPerDay: 150,
    /** Budget: höchstens so viele Bot-Aktionen (Beiträge, Kommentare) pro Tick */
    maxActionsPerTick: 4,
    /** Anteile der Beitragsarten bei Bots */
    kindWeights: { bild: 46, kurz: 38, lang: 5, weiterposten: 6, zitat: 5 },
    /** Anteil der Bot-Beiträge zu aktuellen Trends */
    trendShare: 0.3,
    /** Wahrscheinlichkeit, dass ein Bot in einem Beitrag eine erlebte Geld- oder Mail-Aktion mit dem Spieler erwähnt */
    mentionPlayerChance: 0.35,
    /** Kommentare unter Bot-Beiträgen (Erwartungswert bei „Normal“, vor Bekanntheit des Autors) */
    commentsPerBotPost: 1.2,
    /** Chance, dass auf einen Kommentar eine Antwort folgt (Bot-Gespräche) */
    replyChance: 0.32,
    /** Höchstzahl Bot-Kommentare unter einem Bot-Beitrag */
    maxBotCommentsPerPost: 10,
    /** Reaktionszeiten nach einem Beitrag (Spielminuten) */
    reactMin: 4,
    reactMax: 16 * 60,
    /** Likes unter Bot-Beiträgen ≈ Publikum · likeRate (gedämpft) */
    likeRate: 0.025,
    /** Reaktionen auf Spieler-Beiträge */
    player: {
      /** echte Bot-Reaktionen (mit Namen) pro Beitrag: Grundwert, steigt mit Bekanntheit */
      baseReactions: 3,
      maxNamedReactions: 40,
      /** Anteil der Kommentare an den Reaktionen */
      commentShare: 0.28,
      /** Likes aus dem Publikum (anonym) ≈ Publikum · Rate */
      audienceLikeRate: 0.04,
      /** Chance, dass ein Bot nach mehreren Likes folgt */
      followChance: 0.12,
    },
    /** Folgeanfragen an private Spielerkonten: Chance pro „Folgen“ */
    requestInsteadOfFollow: 1,
    /** Antwortzeit eines Bots auf eine Spieler-Antwort im Kommentarstrang */
    answerMin: 10,
    answerMax: 5 * 60,
    /** Höchstens so viele Bot-Kommentare unter einem Beitrag mit gleichem Anfang */
    similarCommentLimit: 1,
    /** Bot-Gedächtnis für eigene Kommentartexte (Wiederholungsschutz pro Bot) */
    recentTextsPerBot: 8,
  },

  // ------------------------------------------------------------ Bekanntheit
  fame: {
    /** Meilensteine (Follower) → Glückwunsch-Mail und Weltereignis */
    milestones: [100, 1_000, 10_000, 100_000, 1_000_000],
    /** Täglicher Grundschwund des Publikums ohne neue Beiträge (Anteil) */
    dailyDecay: 0.004,
    /** Wachstum pro „guter“ Reaktion (Like ≈ 1, Kommentar ≈ 3) relativ */
    growthPerEngagement: 0.06,
    /** Bonus für regelmäßiges Posten (Beitragstage der letzten 7 Tage) */
    regularityBonus: 0.012,
    /** Zufallsschwankung pro Tag (Anteil) */
    noise: 0.01,
    /** Bekanntheit (0–100) aus Followern: 100 · log10(f+1) / log10(fameFull+1) */
    fameFull: 1_000_000,
  },

  // ------------------------------------------------------------ Feed
  feed: {
    /** Gewichte der Bewertung „Für dich“ */
    weightInterest: 2.2,
    weightRelation: 2.5,
    weightFollow: 2,
    weightFame: 0.8,
    weightEngagement: 0.6,
    weightTrend: 1.2,
    /** Halbwertszeit der Aktualität (Spielminuten) */
    halfLife: 10 * 60,
    /** So viele Beiträge werden für „Für dich“ höchstens betrachtet (neueste) */
    candidates: 1200,
    /** Länge eines Feeds */
    length: 300,
    /** Anzeige: jeder n-te Beitrag in „Für dich“ ist eine Anzeige (ohne Pro) */
    adEvery: 6,
  },

  // ------------------------------------------------------------ Trends
  trends: {
    /** Laufzeit eines Trends (Spielminuten) */
    duration: 30 * 60,
    /** Allgemeine Ereignisse (Sport, Wetter, …) pro Spieltag bei „Normal“ */
    generalPerDay: 3,
    /** Anteil der Weltereignisse aus Etappe 1, die zum Trend werden */
    fromWorldEvents: 0.08,
    maxActive: 8,
  },

  // ------------------------------------------------------------ Werbung und Pro
  ads: {
    /** Gleichzeitig aktive Anzeigen von Firmen der Welt */
    activeCompanyAds: 6,
    /** Laufzeit einer Firmen-Anzeige (Spieltage) */
    durationDays: 5,
    /** Budget einer Firmen-Anzeige (Cent) */
    budgetMin: 20_000,
    budgetMax: 400_000,
    /** Wie oft neue Anzeigen geprüft werden (Spielminuten) */
    checkEvery: 60,
    /** Zielgruppen je Branche (Interessen und Motive) */
    industryTargets: {
      steuer: ['finanzen', 'arbeit'],
      gastro: ['kochen', 'essen', 'kaffee'],
      hotel: ['reisen', 'wandern'],
      beratung: ['finanzen', 'arbeit', 'technik'],
      it: ['technik', 'gaming'],
      handel: ['mode', 'kochen', 'alltag'],
      medien: ['film', 'musik', 'buecher'],
      telekom: ['technik', 'gaming'],
      mode: ['mode', 'selfie'],
      energie: ['technik', 'garten'],
    } as Record<string, string[]>,
    /** Motiv des Werbebilds je Branche */
    industryMotif: {
      steuer: 'arbeit', gastro: 'essen', hotel: 'reisen', beratung: 'arbeit', it: 'technik',
      handel: 'alltag', medien: 'kunst', telekom: 'technik', mode: 'mode', energie: 'stadt',
    } as Record<string, string>,
    /** Beendete Anzeigen werden nach so vielen Spieltagen entfernt */
    keepEndedDays: 3,
  },
  pro: {
    name: 'Funkel Pro',
    /** Monatspreis vor Preisfaktor (Cent) */
    price: 499,
  },

  // ------------------------------------------------------------ Spendenaufrufe
  donations: {
    goalMin: 1_000,
    goalMax: 10_000_000,
    daysMin: 1,
    daysMax: 60,
    purposeMax: 120,
    messageMax: 60,
    /** Bot-Spenden pro Spieltag für einen Aufruf des Spielers bei „Normal“ (vor Bekanntheit) */
    botDonationsPerDay: 1.4,
    /** Spendenhöhe (vor Einkommensfaktor) */
    amountMin: 200,
    amountMax: 5_000,
    /** Gleichzeitig laufende Aufrufe von Bots */
    botCampaigns: 3,
    /** Laufzeit und Ziel von Bot-Aufrufen (Ziel vor Einkommensfaktor) */
    botCampaignDaysMin: 4,
    botCampaignDaysMax: 14,
    botGoalMin: 20_000,
    botGoalMax: 250_000,
    /** Bot-Spenden pro Spieltag für einen Bot-Aufruf bei „Normal“ */
    botToBotPerDay: 2,
    /** Gleichzeitig laufende Aufrufe je Spielerkonto */
    maxActivePerAccount: 1,
    /** So viele Bots gratulieren, wenn ein Ziel erreicht ist */
    congrats: 3,
    /** Beendete Aufrufe von Bots werden nach so vielen Spieltagen entfernt */
    keepEndedBotDays: 7,
  },

  // ------------------------------------------------------------ Speicher und Leistung
  /** Bot-Beiträge älter als so viele Spieltage werden archiviert (zu Monatssummen) */
  archiveAfterDays: 60,
  /** Obergrenze aktiver Beiträge im Spielstand (älteste Bot-Beiträge zuerst archiviert) */
  maxPosts: 5_000,
  /** Kommentare alter Bot-Beiträge werden gekürzt (nach Tagen oder wenn es insgesamt zu viele sind) */
  commentKeepDays: 14,
  maxComments: 7_000,
  commentsKeptWhenOld: 2,
  /** Aktivitäten je Spielerkonto */
  maxActivity: 600,
  /** Spielerkonten: Vorschau-Zusammenfassung „Neu seit deinem letzten Besuch“ ab so vielen Spielminuten Abwesenheit */
  newSinceMinutes: 60,
} as const;

/** Motive (Stichwörter beim Posten). Bilderkennung (Etappe 9) liefert dieselben IDs. */
export const MOTIFS = [
  { id: 'natur', label: 'Natur' },
  { id: 'essen', label: 'Essen' },
  { id: 'reisen', label: 'Reisen' },
  { id: 'sport', label: 'Sport' },
  { id: 'haustiere', label: 'Haustiere' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'mode', label: 'Mode' },
  { id: 'auto', label: 'Auto' },
  { id: 'kunst', label: 'Kunst' },
  { id: 'alltag', label: 'Alltag' },
  { id: 'arbeit', label: 'Arbeit' },
  { id: 'stadt', label: 'Stadt' },
  { id: 'musik', label: 'Musik' },
  { id: 'technik', label: 'Technik' },
  { id: 'buecher', label: 'Bücher' },
  { id: 'feier', label: 'Feier' },
  { id: 'selfie', label: 'Selfie' },
] as const;

export type MotifId = (typeof MOTIFS)[number]['id'];

/** Welche Motive zu welchen Interessen (Etappe 1) passen */
export const INTEREST_MOTIFS: Record<string, MotifId[]> = {
  fussball: ['sport'],
  kochen: ['essen'],
  reisen: ['reisen', 'natur'],
  gaming: ['gaming', 'technik'],
  musik: ['musik', 'feier'],
  mode: ['mode', 'selfie'],
  technik: ['technik'],
  politik: ['stadt', 'arbeit'],
  garten: ['natur'],
  kunst: ['kunst'],
  fitness: ['sport', 'selfie'],
  buecher: ['buecher'],
  film: ['kunst', 'alltag'],
  tiere: ['haustiere', 'natur'],
  finanzen: ['arbeit'],
  autos: ['auto'],
  wandern: ['natur', 'reisen'],
  fotografie: ['kunst', 'natur', 'stadt'],
  kaffee: ['essen', 'alltag'],
  wissenschaft: ['technik', 'buecher'],
};

/** Benachrichtigungsarten (in den Einstellungen einzeln abschaltbar; Schlüssel „funkel:<art>“) */
export const FUNKEL_NOTIFY_KINDS = [
  { id: 'like', label: 'Gefällt mir' },
  { id: 'kommentar', label: 'Kommentare' },
  { id: 'antwort', label: 'Antworten' },
  { id: 'erwaehnung', label: 'Erwähnungen' },
  { id: 'follower', label: 'Neue Follower' },
  { id: 'anfrage', label: 'Folgeanfragen' },
  { id: 'spende', label: 'Spenden' },
  { id: 'meilenstein', label: 'Meilensteine' },
] as const;

export type FunkelNotifyKind = (typeof FUNKEL_NOTIFY_KINDS)[number]['id'];
