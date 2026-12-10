/** Spielzeit-Tempo und Offline-Nachholen */

export interface SpeedOption {
  id: string;
  label: string;
  /** Spielminuten pro echter Sekunde (0 = Pause) */
  minutesPerSecond: number;
  description: string;
}

export const SPEEDS: SpeedOption[] = [
  { id: 'pause', label: 'Pause', minutesPerSecond: 0, description: 'Die Zeit steht still. Bots handeln nicht.' },
  { id: 'gemaechlich', label: 'Gemächlich', minutesPerSecond: 0.25, description: 'Ein Spieltag dauert etwa 96 Minuten.' },
  { id: 'normal', label: 'Normal', minutesPerSecond: 1, description: 'Ein Spieltag dauert 24 Minuten.' },
  { id: 'schnell', label: 'Schnell', minutesPerSecond: 4, description: 'Ein Spieltag dauert 6 Minuten.' },
  { id: 'rasant', label: 'Rasant', minutesPerSecond: 15, description: 'Ein Spieltag dauert etwa 1,5 Minuten.' },
];

export const DEFAULT_SPEED = 'normal';

export interface CatchUpOption {
  id: 'aus' | 'begrenzt' | 'voll';
  label: string;
  /** Höchstens so viele Spieltage werden beim Start nachsimuliert */
  maxDays: number;
  description: string;
}

export const CATCH_UP: CatchUpOption[] = [
  { id: 'aus', label: 'Aus', maxDays: 0, description: 'Beim Start geht es genau dort weiter, wo du aufgehört hast.' },
  { id: 'begrenzt', label: 'Begrenzt', maxDays: 2, description: 'Bis zu 2 Spieltage werden beim Start nachsimuliert.' },
  { id: 'voll', label: 'Voll', maxDays: 30, description: 'Die verpasste Zeit wird nachsimuliert (höchstens 30 Spieltage).' },
];

export const DEFAULT_CATCH_UP = 'begrenzt';

/** Wie viele Ticks das Nachholen pro Arbeitsschritt rechnet, bevor die UI wieder dran ist */
export const CATCH_UP_CHUNK_TICKS = 720;

/** Unter dieser verpassten Spielzeit (Minuten) wird ohne Fortschrittsanzeige nachgeholt */
export const CATCH_UP_SILENT_BELOW_MINUTES = 120;
