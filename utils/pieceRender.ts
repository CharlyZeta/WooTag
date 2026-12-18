/**
 * FEAT-0003: render de la pieza a PNG en el navegador (reemplaza render.ts de Electron).
 *
 * La plantilla se monta en un iframe `sandbox="allow-same-origin"` (sin scripts) con su CSP;
 * desde acá se mide, se dibuja la sombra y se captura con html-to-image. Nada sale del navegador (BR-012).
 */
import { toPng } from 'html-to-image';
import { FORMATS, type Format } from '../components/social/order';

/** AF-03: la tienda no permite leer la foto (falta CORS) o no se pudo descargar. */
export class ImageLoadError extends Error {}

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });

/** Descarga una imagen remota como data URL. Requiere CORS en el servidor de la tienda. */
export const imageUrlToDataUrl = async (url: string): Promise<string> => {
  if (url.startsWith('data:')) return url;
  let response: Response;
  try {
    response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  } catch {
    throw new ImageLoadError(
      'La tienda no permite leer la foto: falta la cabecera CORS en wp-content/uploads. Podés subir la foto desde tu PC.'
    );
  }
  if (!response.ok) throw new ImageLoadError(`No se pudo descargar la foto (HTTP ${response.status}).`);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new ImageLoadError('El archivo de la foto no es una imagen.');
  return blobToDataUrl(blob);
};

export const fileToDataUrl = (file: File): Promise<string> => blobToDataUrl(file);

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ImageLoadError('No se pudo leer la imagen.'));
    img.src = src;
  });

/** Rectángulo con contenido: píxeles con alfa > 10 y algún canal < 245. Puro, para tests. */
export const contentBounds = (
  data: Uint8ClampedArray,
  w: number,
  h: number
): { x0: number; y0: number; x1: number; y1: number } | null => {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] > 10 && Math.min(data[i], data[i + 1], data[i + 2]) < 245) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
};

/** Recorta los márgenes casi blancos o transparentes de la foto (como la app de escritorio). */
export const trimWhitespace = async (dataUrl: string): Promise<string> => {
  const img = await loadImage(dataUrl);
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx || !w || !h) return dataUrl;
  ctx.drawImage(img, 0, 0);
  const box = contentBounds(ctx.getImageData(0, 0, w, h).data, w, h);
  if (!box) return dataUrl;
  const out = document.createElement('canvas');
  out.width = box.x1 - box.x0 + 1;
  out.height = box.y1 - box.y0 + 1;
  out.getContext('2d')?.drawImage(canvas, box.x0, box.y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
};

const waitImages = (doc: Document) =>
  Promise.all(
    Array.from(doc.images).map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => undefined)))
  );

/** Sombra elíptica bajo la foto (sólo historia), medida sobre el tamaño real dibujado. */
export const applyShadow = (doc: Document) => {
  const box = doc.querySelector<HTMLElement>('.photo');
  const img = box?.querySelector('img');
  const view = doc.defaultView;
  if (!box || !img || !view || !img.naturalWidth) return;
  if (view.getComputedStyle(box).backgroundImage === 'none') return;
  const scale = Math.min(box.clientWidth / img.naturalWidth, box.clientHeight / img.naturalHeight);
  const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
  const atBottom = view.getComputedStyle(img).objectPosition.endsWith('100%');
  const base = atBottom ? box.clientHeight : (box.clientHeight + height) / 2;
  box.style.background = `radial-gradient(ellipse ${width * 0.56}px 38px at 50% ${base - 6}px,#c9ced8 0,transparent 100%)`;
};

/** AF-05: "no entra" y "foto chica". */
export const measureWarnings = (doc: Document, format: Format): string[] => {
  const { height } = FORMATS[format];
  const cta = doc.querySelector('.cta')?.getBoundingClientRect();
  const main = doc.querySelector('.main')?.getBoundingClientRect();
  const side = doc.querySelector('.side');
  const photo = doc.querySelector<HTMLImageElement>('.photo img');
  const clipped = Boolean(
    main && side && Array.from(side.children).some((c) => {
      const r = c.getBoundingClientRect();
      return r.top < main.top - 1 || r.bottom > main.bottom + 1;
    })
  );
  if ((cta && cta.bottom > height) || clipped) return ['El contenido no entra. Reducí texto, planes o características.'];
  if (photo && photo.clientHeight < (format === 'story' ? 350 : 280)) return ['La foto quedó chica. Reducí texto o características.'];
  return [];
};

/** Prepara el documento del iframe: espera imágenes y fuentes, dibuja la sombra y mide. */
export const preparePiece = async (doc: Document, format: Format): Promise<string[]> => {
  await waitImages(doc);
  await doc.fonts?.ready;
  applyShadow(doc);
  return measureWarnings(doc, format);
};

/** Captura el iframe como PNG del tamaño exacto del formato (AC-009). */
export const capturePiece = async (doc: Document, format: Format): Promise<string> => {
  const { width, height } = FORMATS[format];
  await preparePiece(doc, format);
  return toPng(doc.body, { width, height, pixelRatio: 1, cacheBust: false, skipFonts: true });
};

export const downloadDataUrl = (dataUrl: string, filename: string) => {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

export const pieceFilename = (sku: string, format: Format) =>
  `${(sku || 'pieza').replace(/[^\w.-]+/g, '_')}_${format}.png`;
