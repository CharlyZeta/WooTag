import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

/**
 * FIX-0034: el header del panel lateral se desbordaba (los íconos y el estado de
 * conexión se escondían tras el borde derecho) y repetía la versión que ya está
 * al pie. El estado de la tienda pasa a ser el logo de WooCommerce: verde
 * conectado, gris claro desconectado.
 */

const findRepoRoot = (start: string): string => {
  let current = start;
  for (let i = 0; i < 10; i++) {
    try {
      readFileSync(join(current, 'package.json'));
      readFileSync(join(current, 'App.tsx'));
      return current;
    } catch {
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  throw new Error('No se encontró la raíz del repositorio');
};

const ROOT = findRepoRoot(process.cwd());
const read = (file: string) => readFileSync(join(ROOT, file), 'utf-8');
const controls = read('components/Controls.tsx');

describe('FIX-0034 — header del panel lateral', () => {
  it('FIX-0034-AC-001: la versión aparece una sola vez (al pie), no en el header', () => {
    const usages = controls.match(/APP_VERSION/g) ?? [];
    expect(usages).toHaveLength(2); // import + uso en el footer
    expect(controls).not.toMatch(/v\{APP_VERSION\}[\s\S]{0,400}IMPRIMIR ETIQUETAS/);
  });

  it('FIX-0034-AC-002: el estado de la tienda es el logo de WooCommerce con color por estado', () => {
    expect(controls).toContain("import { WooCommerceIcon } from './WooCommerceIcon'");
    expect(controls).toMatch(/user\s*\n?\s*\? 'border-emerald-200 bg-emerald-50 text-emerald-600/);
    expect(controls).toMatch(/'border-transparent text-slate-300/);
    expect(controls).toContain('aria-label={user ? \'WooCommerce conectado\' : \'WooCommerce desconectado\'}');
    expect(controls).not.toContain('Woo Conectado');
  });

  it('FIX-0034-AC-003: el header no puede desbordar (truncado a la izquierda, íconos fijos)', () => {
    // El bloque de título se encoge y trunca; el cluster de acciones no se comprime.
    expect(controls).toMatch(/flex items-center justify-between gap-2 mb-4 min-w-0/);
    expect(controls).toMatch(/<div className="flex items-center gap-2\.5 min-w-0">/);
    expect(controls).toMatch(/<h1 className="text-lg font-black text-slate-900 leading-none tracking-tight truncate">WooTag<\/h1>/);
    expect(controls).toMatch(/<div className="flex items-center gap-0\.5 shrink-0">/);
  });
});
