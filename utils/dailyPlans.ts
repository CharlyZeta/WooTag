/**
 * FEAT-0003: cálculo de precio con transferencia y planes de pago por día.
 *
 * Réplica exacta de `cxd_calcular_y_guardar_planes` del plugin
 * "Visor de Planes PxD" (calculadora-costoxd 3.4.0). PHP y JS usan el mismo
 * double IEEE-754, así que `Math.ceil` da el mismo resultado que `ceil`.
 */

export const PLAN_DAYS = [30, 60, 90, 120, 150, 180, 210, 240, 270] as const;

export interface CostoxdPlanOption {
  dias: number;
  activo: boolean;
  coef: number;
}

/** Parámetros de `cxd_opciones`, tal como los expone `GET wc/cxd/v1/opciones`. */
export interface CostoxdOptions {
  descuento: number;
  precioLimiteBajos: number;
  descuentoPreciosBajos: number;
  montoMinimo: number;
  redondeo: number;
  descuentoTransferencia: number;
  planes: CostoxdPlanOption[];
}

export interface DailyPlan {
  days: number;
  perDay: number;
}

export type TransferRoundingStep = 0 | 10 | 100 | 1000;
export type TransferRoundingDirection = 'down' | 'up';

const num = (value: unknown, fallback: number): number => {
  const n = typeof value === 'string' ? Number.parseFloat(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
};

/** Defaults del cálculo del plugin cuando una clave no está guardada (BR-004, BR-005). */
export const DEFAULT_COSTOXD_OPTIONS: CostoxdOptions = {
  descuento: 8,
  precioLimiteBajos: 0,
  descuentoPreciosBajos: 8,
  montoMinimo: 100,
  redondeo: 1,
  descuentoTransferencia: 10,
  planes: PLAN_DAYS.map((dias) => ({ dias, activo: true, coef: 1 })),
};

/** Normaliza la respuesta del endpoint, aplicando los mismos defaults que el plugin. */
export const parseCostoxdOptions = (raw: unknown): CostoxdOptions => {
  const o = (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}) as Record<string, unknown>;
  const descuento = num(o.descuento, DEFAULT_COSTOXD_OPTIONS.descuento);
  const rawPlanes = Array.isArray(o.planes) ? (o.planes as Record<string, unknown>[]) : [];
  const planes = PLAN_DAYS.map((dias) => {
    const found = rawPlanes.find((p) => num(p?.dias, -1) === dias);
    const coef = num(found?.coef, 1);
    return {
      dias,
      activo: found ? found.activo !== false && found.activo !== '0' && found.activo !== 0 : true,
      coef: coef > 0 ? coef : 1,
    };
  });
  return {
    descuento,
    precioLimiteBajos: num(o.precio_limite_bajos, 0),
    descuentoPreciosBajos: num(o.descuento_precios_bajos, descuento),
    montoMinimo: num(o.monto_minimo, DEFAULT_COSTOXD_OPTIONS.montoMinimo),
    redondeo: num(o.redondeo, DEFAULT_COSTOXD_OPTIONS.redondeo),
    descuentoTransferencia: num(o.descuento_transferencia, DEFAULT_COSTOXD_OPTIONS.descuentoTransferencia),
    planes,
  };
};

const isValidPrice = (price: number): boolean => Number.isFinite(price) && price > 0;

/** BR-002 / BR-006: precio con transferencia, sin redondear. */
export const transferPrice = (basePrice: number, discountPercent: number): number | null => {
  if (!isValidPrice(basePrice)) return null;
  return basePrice * (1 - discountPercent / 100);
};

/** BR-003: redondeo configurable del precio con transferencia. */
export const roundTransfer = (
  value: number,
  step: TransferRoundingStep,
  direction: TransferRoundingDirection
): number => {
  if (!step) return Math.round(value);
  const units = value / step;
  // Tolerancia para no subir/bajar un escalón por errores de coma flotante (ej. 33480.000000004).
  const snapped = Math.abs(units - Math.round(units)) < 1e-9 ? Math.round(units) : units;
  return (direction === 'up' ? Math.ceil(snapped) : Math.floor(snapped)) * step;
};

/** BR-004 / BR-005 / BR-006: planes de pago por día, como los calcula el plugin. */
export const dailyPlans = (basePrice: number, options: CostoxdOptions): DailyPlan[] => {
  if (!isValidPrice(basePrice)) return [];
  const discount =
    options.precioLimiteBajos > 0 && basePrice < options.precioLimiteBajos
      ? options.descuentoPreciosBajos
      : options.descuento;
  const base = basePrice * (1 - discount / 100);
  const step = Math.max(1, options.redondeo);
  const result: DailyPlan[] = [];
  for (const days of PLAN_DAYS) {
    const plan = options.planes.find((p) => p.dias === days);
    if (plan && !plan.activo) continue;
    const coef = plan && plan.coef > 0 ? plan.coef : 1;
    const perDay = Math.ceil((base * coef) / days / step) * step;
    if (perDay >= options.montoMinimo) result.push({ days, perDay });
  }
  return result;
};

/** AF-01: planes guardados por el plugin en `meta_data` (`_cxd_p30` … `_cxd_p270`). */
export const plansFromMeta = (meta: { key: string; value: unknown }[] | undefined): DailyPlan[] => {
  if (!Array.isArray(meta)) return [];
  const plans: DailyPlan[] = [];
  for (const days of PLAN_DAYS) {
    const entry = meta.find((m) => m?.key === `_cxd_p${days}`);
    const perDay = num(entry?.value, Number.NaN);
    if (Number.isFinite(perDay) && perDay > 0) plans.push({ days, perDay });
  }
  return plans;
};
