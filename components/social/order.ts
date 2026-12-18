/** FEAT-0003: modelo de la pieza, migrado de "Dual Piezas" (src/core/order.ts). */
export const FORMATS = {
  story: { width: 1080, height: 1920 },
  portrait: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
} as const;
export type Format = keyof typeof FORMATS;

export const FORMAT_LABELS: Record<Format, string> = {
  story: 'Historia 9:16',
  portrait: 'Feed 4:5',
  square: 'Cuadrado 1:1',
};

export const ICONS = ['volumen', 'medidas', 'energia', 'frio', 'peso', 'temperatura', 'tiempo', 'check'] as const;
export type Icon = (typeof ICONS)[number];

export interface Plan { days: number; perDay: number }

/** BR-009: estado de stock que se dibuja en la pieza. */
export type StockBadge = 'instock' | 'reserve' | 'none';

export interface Order {
  formats: Format[];
  product: { name: string; description: string; image: string };
  prices: { list: number; transfer: number };
  plans: { mode: 'from' | 'list' | 'none'; from?: number; items: Plan[] };
  features: { icon: Icon; text: string }[];
  stock: StockBadge;
  /** El producto crece por detrás del texto. */
  depth: boolean;
}

export class OrderError extends Error {}

const fail = (msg: string): never => { throw new OrderError(msg); };
const obj = (v: unknown, name: string): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(`${name}: se esperaba un objeto`);
const text = (v: unknown, name: string, max: number): string => {
  if (typeof v !== 'string' || !v.trim()) return fail(`${name}: falta`);
  return v.length > max && name !== 'product.image' ? fail(`${name}: máximo ${max} caracteres`) : v.trim();
};
const amount = (v: unknown, name: string): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fail(`${name}: debe ser un número mayor que 0`);
const list = (v: unknown, name: string, max: number): unknown[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return fail(`${name}: se esperaba una lista`);
  return v.length > max ? fail(`${name}: máximo ${max}`) : v;
};

export function parseOrder(input: unknown): Order {
  const o = obj(input, 'orden');
  const product = obj(o.product, 'product');
  const prices = obj(o.prices, 'prices');
  const plans = obj(o.plans ?? { mode: 'none' }, 'plans');

  const formats = o.formats === undefined ? ['story'] : list(o.formats, 'formats', 5);
  if (!formats.length) fail('formats: elegí al menos uno');
  for (const f of formats) if (!Object.hasOwn(FORMATS, f as string)) fail(`formats: "${f}" no está disponible`);

  const mode = plans.mode;
  if (mode !== 'from' && mode !== 'list' && mode !== 'none') fail('plans.mode: usar "from", "list" o "none"');

  // El plugin admite hasta 9 plazos (30 a 270 días).
  const items = list(plans.items, 'plans.items', 9).map((raw, i) => {
    const p = obj(raw, `plans.items[${i}]`);
    return { days: amount(p.days, `plans.items[${i}].days`), perDay: amount(p.perDay, `plans.items[${i}].perDay`) };
  }).sort((a, b) => a.days - b.days);
  const from = plans.from === undefined ? undefined : amount(plans.from, 'plans.from');
  if (mode === 'list' && !items.length) fail('plans.items: el listado necesita al menos un plan');
  if (mode === 'from' && from === undefined && !items.length) fail('plans.from: falta el monto');

  const features = list(o.features, 'features', 8).map((raw, i) => {
    const f = obj(raw, `features[${i}]`);
    if (!ICONS.includes(f.icon as Icon)) fail(`features[${i}].icon: usar ${ICONS.join(', ')}`);
    return { icon: f.icon as Icon, text: text(f.text, `features[${i}].text`, 60) };
  });

  const stock = o.stock === 'reserve' || o.stock === 'none' ? o.stock : 'instock';

  return {
    formats: formats as Format[],
    product: {
      name: text(product.name, 'product.name', 70),
      description: product.description === undefined || String(product.description).trim() === ''
        ? '' : text(product.description, 'product.description', 220),
      image: text(product.image, 'product.image', 0),
    },
    prices: { list: amount(prices.list, 'prices.list'), transfer: amount(prices.transfer, 'prices.transfer') },
    plans: { mode: mode as Order['plans']['mode'], from, items },
    features,
    stock,
    depth: o.depth !== false,
  };
}

/** BR-009: `stock_status` de WooCommerce → etiqueta de la pieza. */
export const stockFromStatus = (status: string): StockBadge =>
  status === 'instock' ? 'instock' : status === 'onbackorder' ? 'reserve' : 'none';
