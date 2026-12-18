/** FEAT-0003: logo de Dual por defecto (assets/logo_dual.svg de "Dual Piezas"), como data URL (BR-011). */
import svg from './logo_dual.svg?raw';

const toBase64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary);
};

export const DUAL_LOGO_DATA_URL = `data:image/svg+xml;base64,${toBase64(svg)}`;
