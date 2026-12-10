/**
 * Plattform-Funktionen: Haptik, Töne, Zurück-Taste, Pause/Fortsetzen,
 * Export/Import von Dateien. Funktioniert in der APK (Capacitor) und im Browser.
 */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';

export const isNative = () => Capacitor.isNativePlatform();

let vibrationOn = true;
let soundOn = true;
export function setFeedback(opts: { vibration: boolean; sound: boolean }) {
  vibrationOn = opts.vibration;
  soundOn = opts.sound;
}

export function tap(style: 'light' | 'medium' = 'light') {
  if (!vibrationOn) return;
  if (isNative()) Haptics.impact({ style: style === 'light' ? ImpactStyle.Light : ImpactStyle.Medium }).catch(() => {});
  else navigator.vibrate?.(style === 'light' ? 8 : 15);
}

let audio: AudioContext | null = null;
/** Kurzer, selbst erzeugter Benachrichtigungston (keine Audiodateien nötig) */
export function chime(kind: 'nachricht' | 'geld' = 'nachricht') {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    const notes = kind === 'geld' ? [880, 1320] : [660, 990];
    notes.forEach((f, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      const t = audio!.currentTime + i * 0.09;
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(audio!.destination);
      o.start(t);
      o.stop(t + 0.25);
    });
  } catch {
    /* kein Ton möglich */
  }
}

export function onBackButton(handler: () => void): () => void {
  if (!isNative()) {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handler();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }
  const p = App.addListener('backButton', handler);
  return () => {
    p.then((h) => h.remove());
  };
}

export function exitApp() {
  if (isNative()) App.minimizeApp().catch(() => App.exitApp());
}

/** Pause (App verlassen) und Fortsetzen */
export function onLifecycle(onPause: () => void, onResume: () => void): () => void {
  const vis = () => (document.visibilityState === 'hidden' ? onPause() : onResume());
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('pagehide', onPause);
  let remove: (() => void) | null = null;
  if (isNative()) {
    const p = App.addListener('appStateChange', (s) => (s.isActive ? onResume() : onPause()));
    remove = () => p.then((h) => h.remove());
  }
  return () => {
    document.removeEventListener('visibilitychange', vis);
    window.removeEventListener('pagehide', onPause);
    remove?.();
  };
}

/** Spielstand als Datei weitergeben (Teilen-Dialog) bzw. im Browser herunterladen */
export async function exportFile(name: string, text: string): Promise<string> {
  if (isNative()) {
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: 'social sim – Spielstand', files: [res.uri], dialogTitle: 'Spielstand sichern' });
      return 'Spielstand exportiert.';
    } catch {
      // Teilen abgebrochen: zusätzlich in „Dokumente“ ablegen
      try {
        await Filesystem.writeFile({ path: name, data: text, directory: Directory.Documents, encoding: Encoding.UTF8 });
        return `Gespeichert unter Dokumente/${name}.`;
      } catch {
        return 'Export abgebrochen.';
      }
    }
  }
  const blob = new Blob([text], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'Spielstand heruntergeladen.';
}

/** Datei auswählen und als Text lesen */
export function pickTextFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ssim,.txt,application/octet-stream,text/plain,*/*';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}
