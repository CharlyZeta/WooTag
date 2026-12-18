/** FEAT-0003: marca y composición de la pieza, migrado de "Dual Piezas" (src/core/brand.ts). */
import type { TransferRoundingDirection, TransferRoundingStep } from '../../utils/dailyPlans';

export interface Brand {
  /** data URL; vacío usa el logo de Dual incluido en la app */
  logo: string;
  navy: string;
  gold: string;
  cta: string;
  business: string;
  background: 'white' | 'gradient';
  stockText: string;
  /** BR-009: texto para productos disponibles para reserva */
  reserveText: string;
  logoPosition: 'left' | 'center' | 'right';
  /** porcentaje del tamaño normal; el logo nunca cambia de proporción ni de color */
  logoScale: number;
  plansStyle: 'card' | 'outline' | 'plain';
  /** porcentaje de superposición del producto en el efecto profundidad */
  overlap: number;
  /** BR-003 */
  transferRounding: TransferRoundingStep;
  transferRoundingDirection: TransferRoundingDirection;
  /** AF-01: % de transferencia si el plugin no responde */
  fallbackTransferPercent: number;
}

export const DEFAULT_BRAND: Brand = {
  logo: '',
  navy: '#0f2140',
  gold: '#efb832',
  cta: '¡COMPRÁ AHORA EN DUAL!',
  business: 'una tienda de equipamiento para comercios y hogar en Argentina',
  background: 'white',
  stockText: 'Stock Disponible',
  reserveText: 'Reservar',
  logoPosition: 'left',
  logoScale: 100,
  plansStyle: 'card',
  overlap: 100,
  transferRounding: 0,
  transferRoundingDirection: 'down',
  fallbackTransferPercent: 10,
};

/** Todo valor ausente o inválido vuelve al de fábrica: un dato roto no frena la app. */
export function parseBrand(input: unknown): Brand {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  type TextKey = 'logo' | 'navy' | 'gold' | 'cta' | 'business' | 'stockText' | 'reserveText';
  const pick = (key: TextKey, valid: (v: string) => boolean) => {
    const v = typeof o[key] === 'string' ? (o[key] as string).trim() : '';
    return v && valid(v) ? v : DEFAULT_BRAND[key];
  };
  const oneOf = <T extends string | number>(value: unknown, options: readonly T[]) =>
    options.includes(value as T) ? value as T : options[0];
  const percent = (value: unknown, min: number, max: number, fallback = 100) => {
    const n = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : Number.NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  return {
    logo: pick('logo', (v) => v.length < 3_000_000 && /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v)),
    navy: pick('navy', (v) => /^#[0-9a-f]{6}$/i.test(v)),
    gold: pick('gold', (v) => /^#[0-9a-f]{6}$/i.test(v)),
    cta: pick('cta', (v) => v.length <= 40),
    business: pick('business', (v) => v.length <= 120),
    background: oneOf(o.background, ['white', 'gradient'] as const),
    stockText: pick('stockText', (v) => v.length <= 30),
    reserveText: pick('reserveText', (v) => v.length <= 30),
    logoPosition: oneOf(o.logoPosition, ['left', 'center', 'right'] as const),
    logoScale: percent(o.logoScale, 50, 140),
    plansStyle: oneOf(o.plansStyle, ['card', 'outline', 'plain'] as const),
    overlap: percent(o.overlap, 0, 150),
    transferRounding: oneOf(Number(o.transferRounding), [0, 10, 100, 1000] as const),
    transferRoundingDirection: oneOf(o.transferRoundingDirection, ['down', 'up'] as const),
    fallbackTransferPercent: percent(o.fallbackTransferPercent, 0, 90, 10),
  };
}
