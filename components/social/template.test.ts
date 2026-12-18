import { describe, it, expect } from 'vitest';
import { parseOrder, stockFromStatus, type Order } from './order';
import { pieceHtml, plansBlock } from './template';
import { DEFAULT_BRAND, parseBrand } from './brand';
import { pickByRules, checkAi, splitSpecs } from './features';

const base = (over: Record<string, unknown> = {}): Order =>
  parseOrder({
    formats: ['story'],
    product: { name: 'Freidora FR7000', description: 'Sin aceite', image: 'pieza' },
    prices: { list: 2159900, transfer: 1943900 },
    plans: { mode: 'list', items: [{ days: 30, perDay: 14800 }, { days: 90, perDay: 5200 }] },
    features: [{ icon: 'volumen', text: '7 litros' }],
    stock: 'instock',
    ...over,
  });

describe('FEAT-0003 plantilla de la pieza', () => {
  it('AC-010: sin descripción no hay párrafo', () => {
    const o = base({ product: { name: 'X', description: '', image: 'pieza' } });
    expect(pieceHtml(o, '', '')).not.toContain('class="desc"');
    expect(pieceHtml(base(), '', '')).toContain('<p class="desc">Sin aceite</p>');
  });

  it('AC-011: etiqueta de stock según estado', () => {
    expect(pieceHtml(base({ stock: 'none' }), '', '')).not.toContain('class="stock');
    const reserve = pieceHtml(base({ stock: 'reserve' }), '', '');
    expect(reserve).toContain('class="stock reserve">Reservar</div>');
    expect(pieceHtml(base(), '', '')).toContain('>Stock<br>Disponible</div>');
  });

  it('AC-012: escapa el HTML de los textos', () => {
    const o = base({ product: { name: '<script>alert(1)</script>', description: '', image: 'pieza' } });
    const html = pieceHtml(o, '', '');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&#60;script&#62;');
  });

  it('AC-013: el modo Desde muestra la cuota más baja sin plazo', () => {
    const block = plansBlock(base({ plans: { mode: 'from', items: [{ days: 30, perDay: 14800 }, { days: 90, perDay: 5200 }] } }));
    expect(block).toContain('Desde <b>$5.200</b> por día');
    expect(block).not.toMatch(/\d+ días/);
  });

  it('BR-007: el listado ordena por días y BR-008: la lista no se tacha', () => {
    const o = base({ plans: { mode: 'list', items: [{ days: 90, perDay: 5200 }, { days: 30, perDay: 14800 }] } });
    expect(o.plans.items.map((p) => p.days)).toEqual([30, 90]);
    const html = pieceHtml(o, '', '');
    expect(html).not.toMatch(/line-through|<s>|<del>/);
    expect(html).toContain('Precio de lista<b>$2.159.900</b>');
    expect(html).toContain('Pago transferencia<b>$1.943.900</b>');
  });

  it('cada formato fija su tamaño de lienzo', () => {
    expect(pieceHtml(base(), '', '', 'portrait')).toContain('<body class="portrait');
    expect(pieceHtml(base(), '', '', 'square')).toContain('<body class="square');
  });

  it('admite los 9 plazos del plugin', () => {
    const items = [30, 60, 90, 120, 150, 180, 210, 240, 270].map((days) => ({ days, perDay: 1000 }));
    expect(base({ plans: { mode: 'list', items } }).plans.items).toHaveLength(9);
  });

  it('la CSP de la plantilla no permite scripts ni red', () => {
    expect(pieceHtml(base(), '', '')).toContain("default-src 'none'; img-src data: blob:");
  });
});

describe('FEAT-0003 stockFromStatus (BR-009)', () => {
  it('mapea los estados de WooCommerce', () => {
    expect(stockFromStatus('instock')).toBe('instock');
    expect(stockFromStatus('onbackorder')).toBe('reserve');
    expect(stockFromStatus('outofstock')).toBe('none');
  });
});

describe('FEAT-0003 marca', () => {
  it('valores inválidos vuelven a los de fábrica', () => {
    const b = parseBrand({ navy: 'rojo', transferRounding: 7, transferRoundingDirection: 'izq', logoScale: 999 });
    expect(b.navy).toBe(DEFAULT_BRAND.navy);
    expect(b.transferRounding).toBe(0);
    expect(b.transferRoundingDirection).toBe('down');
    expect(b.logoScale).toBe(140);
  });
  it('conserva el redondeo elegido', () => {
    const b = parseBrand({ transferRounding: 100, transferRoundingDirection: 'up' });
    expect(b.transferRounding).toBe(100);
    expect(b.transferRoundingDirection).toBe('up');
  });
});

describe('FEAT-0003 características', () => {
  it('elige por reglas en orden de importancia', () => {
    const f = pickByRules('Capacidad 417 litros\nConsumo 350 W\nGarantía 1 año');
    expect(f.map((x) => x.icon)).toEqual(['volumen', 'energia', 'check']);
  });
  it('descarta cifras que no están en la ficha', () => {
    const f = checkAi(['Capacidad 417 litros'], [{ line: 1, icon: 'volumen', text: '500 litros' }]);
    expect(f[0].text).toBe('Capacidad 417 litros');
  });
});

describe('FIX-0036 cuadrado y 4:5 centrados', () => {
  it('la columna de precios toma el ancho de su contenido y la foto el resto', () => {
    const html = pieceHtml(base(), '', '');
    expect(html).toMatch(/\.square \.side \{[^}]*width:max-content[^}]*max-width:470px/);
  });
});

describe('FIX-0036 ficha en una sola línea', () => {
  const runOn = 'Pava silbadora de acero 1,5L Vonne CCN090 Espesor del acero: 0,40 mm Diámetro de la base: 16 cm Peso: 0,36 kg';
  it('corta antes de cada rótulo', () => {
    expect(splitSpecs(runOn)).toEqual([
      'Pava silbadora de acero 1,5L Vonne CCN090',
      'Espesor del acero: 0,40 mm',
      'Diámetro de la base: 16 cm',
      'Peso: 0,36 kg',
    ]);
  });
  it('no corta una línea con un solo rótulo', () => {
    expect(splitSpecs('Material: acero inoxidable')).toEqual(['Material: acero inoxidable']);
  });
  it('las reglas eligen características separadas, no la descripción entera', () => {
    const picked = pickByRules(runOn);
    expect(picked.map((f) => f.text)).toContain('Peso: 0,36 kg');
    expect(picked.every((f) => f.text.length <= 60)).toBe(true);
    expect(picked.find((f) => f.icon === 'peso')?.text).toBe('Peso: 0,36 kg');
  });
});
