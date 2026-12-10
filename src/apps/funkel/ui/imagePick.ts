/**
 * Eigene Bilder: Auswahl über die System-Fotoauswahl (Datei-Eingabe mit
 * accept="image/*"; Android zeigt dafür die Fotoauswahl, es braucht keine
 * Speicherberechtigung und kein Plugin). Das Bild wird lokal verkleinert,
 * als JPEG gespeichert und bekommt ein kleines Vorschaubild.
 */
import { FUNKEL } from '../../../config/funkel';

export interface PickedImage {
  data: string;
  thumb: string;
  w: number;
  h: number;
  bytes: number;
}

/** Öffnet die Fotoauswahl; liefert null, wenn abgebrochen */
export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    let done = false;
    const finish = (f: File | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(f);
    };
    input.onchange = () => finish(input.files?.[0] ?? null);
    // Abbrechen erkennen (nicht jede Plattform meldet „cancel“)
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

function loadBitmap(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht gelesen werden.'));
    };
    img.src = url;
  });
}

function render(img: HTMLImageElement, maxEdge: number, quality: number): { data: string; w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, w, h);
  c.drawImage(img, 0, 0, w, h);
  return { data: canvas.toDataURL('image/jpeg', quality), w, h };
}

/** Größe einer data-URL in Bytes (Base64-Anteil) */
export function dataUrlBytes(data: string): number {
  const i = data.indexOf(',');
  const b64 = i >= 0 ? data.length - i - 1 : data.length;
  return Math.floor((b64 * 3) / 4);
}

/** Verkleinert ein gewähltes Bild; senkt die Qualität, bis es unter die Größengrenze passt */
export async function prepareImage(file: Blob): Promise<PickedImage> {
  const cfg = FUNKEL.image;
  const img = await loadBitmap(file);
  let edge: number = cfg.maxEdge;
  let quality: number = cfg.quality;

  let out = render(img, edge, quality);
  for (let i = 0; i < 6 && dataUrlBytes(out.data) > cfg.maxBytes; i++) {
    if (quality > 0.55) quality -= 0.1;
    else edge = Math.round(edge * 0.8);
    out = render(img, edge, quality);
  }
  const thumb = render(img, cfg.thumbEdge, cfg.thumbQuality).data;
  return { data: out.data, thumb, w: out.w, h: out.h, bytes: dataUrlBytes(out.data) };
}
