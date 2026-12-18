import { describe, it, expect } from 'vitest';
import {
  DEFAULT_COSTOXD_OPTIONS,
  dailyPlans,
  parseCostoxdOptions,
  plansFromMeta,
  roundTransfer,
  transferPrice,
  type CostoxdOptions,
} from './dailyPlans';

const opts = (over: Partial<CostoxdOptions> = {}): CostoxdOptions => ({ ...DEFAULT_COSTOXD_OPTIONS, ...over });

describe('FEAT-0003 transferPrice (BR-002)', () => {
  it('AC-001: 37.200 con 10 % → 33.480 (como la tienda)', () => {
    expect(roundTransfer(transferPrice(37200, 10)!, 0, 'down')).toBe(33480);
  });
  it('AC-002: aplica el descuento sobre el precio de oferta', () => {
    expect(transferPrice(90000, 10)).toBe(81000);
  });
  it('BR-006: precio 0 o inválido → null', () => {
    expect(transferPrice(0, 10)).toBeNull();
    expect(transferPrice(NaN, 10)).toBeNull();
  });
});

describe('FEAT-0003 roundTransfer (BR-003)', () => {
  it('AC-015: 1.943.910 a la centena, hacia abajo y hacia arriba', () => {
    expect(roundTransfer(1943910, 100, 'down')).toBe(1943900);
    expect(roundTransfer(1943910, 100, 'up')).toBe(1944000);
  });
  it('un valor ya múltiplo no se mueve por errores de coma flotante', () => {
    expect(roundTransfer(37200 * 0.9, 10, 'up')).toBe(33480);
    expect(roundTransfer(37200 * 0.9, 10, 'down')).toBe(33480);
  });
  it('sin paso redondea al entero más cercano', () => {
    expect(roundTransfer(1000.5, 0, 'down')).toBe(1001);
  });
  it('1.000 pesos', () => {
    expect(roundTransfer(3418830, 1000, 'down')).toBe(3418000);
    expect(roundTransfer(3418830, 1000, 'up')).toBe(3419000);
  });
});

describe('FEAT-0003 dailyPlans (BR-004, BR-005)', () => {
  it('AC-003: 402.000, 8 %, coef 1,2, redondeo 100 → 14.800 a 30 días', () => {
    const o = opts({
      redondeo: 100,
      planes: DEFAULT_COSTOXD_OPTIONS.planes.map((p) => (p.dias === 30 ? { ...p, coef: 1.2 } : p)),
    });
    expect(dailyPlans(402000, o).find((p) => p.days === 30)?.perDay).toBe(14800);
  });
  it('AC-004: usa el descuento de precios bajos debajo del umbral', () => {
    const o = opts({ precioLimiteBajos: 50000, descuentoPreciosBajos: 20, descuento: 8, montoMinimo: 0 });
    // 40.000 × 0,8 / 30 = 1066,67 → 1067
    expect(dailyPlans(40000, o)[0]).toEqual({ days: 30, perDay: 1067 });
    // 60.000 × 0,92 / 30 = 1840
    expect(dailyPlans(60000, o)[0]).toEqual({ days: 30, perDay: 1840 });
  });
  it('AC-005: un plazo desactivado no aparece', () => {
    const o = opts({
      planes: DEFAULT_COSTOXD_OPTIONS.planes.map((p) => (p.dias === 240 ? { ...p, activo: false } : p)),
    });
    const days = dailyPlans(1_000_000, o).map((p) => p.days);
    expect(days).not.toContain(240);
    expect(days).toContain(270);
  });
  it('AC-006: descarta cuotas por debajo del mínimo', () => {
    // 159.783 × 0,92 / 30 = 4900,01 → ceil 4901 < 5000
    const o = opts({ montoMinimo: 5000 });
    expect(dailyPlans(159783, o).find((p) => p.days === 30)).toBeUndefined();
  });
  it('redondea siempre hacia arriba al múltiplo', () => {
    const o = opts({ redondeo: 100, montoMinimo: 0 });
    // 100.000 × 0,92 / 30 = 3066,67 → 3100
    expect(dailyPlans(100000, o)[0].perDay).toBe(3100);
  });
  it('BR-006: precio 0 → sin planes', () => {
    expect(dailyPlans(0, opts())).toEqual([]);
  });
  it('devuelve los plazos ordenados por días', () => {
    const days = dailyPlans(5_000_000, opts()).map((p) => p.days);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(days).toHaveLength(9);
  });
});

describe('FEAT-0003 parseCostoxdOptions', () => {
  it('aplica los defaults del cálculo del plugin', () => {
    const o = parseCostoxdOptions({});
    expect(o.descuento).toBe(8);
    expect(o.descuentoPreciosBajos).toBe(8);
    expect(o.redondeo).toBe(1);
    expect(o.montoMinimo).toBe(100);
    expect(o.descuentoTransferencia).toBe(10);
    expect(o.planes.every((p) => p.activo && p.coef === 1)).toBe(true);
  });
  it('lee números como texto y los planes del endpoint', () => {
    const o = parseCostoxdOptions({
      descuento: '36.8',
      redondeo: '100',
      planes: [{ dias: 60, activo: false, coef: '1.5' }, { dias: 90, activo: true, coef: 0 }],
    });
    expect(o.descuento).toBe(36.8);
    expect(o.descuentoPreciosBajos).toBe(36.8);
    expect(o.redondeo).toBe(100);
    expect(o.planes.find((p) => p.dias === 60)).toEqual({ dias: 60, activo: false, coef: 1.5 });
    expect(o.planes.find((p) => p.dias === 90)?.coef).toBe(1);
  });
});

describe('FEAT-0003 plansFromMeta (AF-01)', () => {
  it('AC-008: lee _cxd_p* de meta_data', () => {
    const meta = [
      { key: '_cxd_p30', value: '13400.00' },
      { key: '_cxd_p90', value: '4800.00' },
      { key: '_costoxd_base', value: '1000' },
    ];
    expect(plansFromMeta(meta)).toEqual([
      { days: 30, perDay: 13400 },
      { days: 90, perDay: 4800 },
    ]);
  });
  it('sin meta → vacío', () => {
    expect(plansFromMeta(undefined)).toEqual([]);
  });
});
