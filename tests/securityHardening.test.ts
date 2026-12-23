import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * FIX-0037: endurecimiento de seguridad.
 * - Ningún script de terceros: Tailwind se compila en el build.
 * - Ningún script inline (la CSP no necesita 'unsafe-inline' en script-src).
 * - Cabeceras de seguridad en el hosting.
 * - Deploy por FTPS y sin datos del servidor en el repo público.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf-8');

describe('FIX-0037 — endurecimiento de seguridad', () => {
  it('FIX-0037-AC-001: index.html no carga scripts externos ni inline', () => {
    const html = read('index.html');
    expect(html).not.toContain('cdn.tailwindcss.com');
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    // Sólo queda el entry de Vite, servido desde el propio dominio.
    expect(scripts).toEqual(['<script type="module" src="/index.tsx">']);
    expect(html).not.toMatch(/<script\b[^>]*src=["']https?:/);
    expect(html).not.toMatch(/<style\b/);
  });

  it('FIX-0037-AC-002: Tailwind se compila en el build', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.devDependencies.tailwindcss).toBeDefined();
    expect(existsSync(join(ROOT, 'tailwind.config.js'))).toBe(true);
    expect(read('postcss.config.js')).toContain('tailwindcss');
    expect(read('index.css')).toMatch(/@tailwind utilities;/);
    expect(read('index.tsx')).toContain("import './index.css';");
  });

  it('FIX-0037-AC-003: el hosting envía CSP y cabeceras de seguridad', () => {
    const htaccess = read('public/.htaccess');
    const csp = htaccess.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? '';
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(htaccess).toMatch(/X-Frame-Options "DENY"/);
    expect(htaccess).toMatch(/X-Content-Type-Options "nosniff"/);
    expect(htaccess).toMatch(/Referrer-Policy "strict-origin-when-cross-origin"/);
    expect(htaccess).toMatch(/Strict-Transport-Security "max-age=\d+"/);
    expect(htaccess).toMatch(/Permissions-Policy "camera=\(self\)/);
  });

  it('FIX-0037-AC-004: el deploy usa FTPS y no publica la ruta del servidor', () => {
    const workflow = read('.github/workflows/deploy.yml');
    expect(workflow).toMatch(/protocol:\s*ftps/);
    expect(workflow).not.toMatch(/\/home\/[a-z0-9_-]+\//i);
  });
});

/**
 * FIX-0038: el workflow de deploy maneja las credenciales FTP y el .env de
 * producción, así que no puede depender de código que cambie sin aviso.
 */
describe('FIX-0038 — deploy sin dependencias movibles ni secretos en scripts', () => {
  const workflow = read('.github/workflows/deploy.yml');

  it('FIX-0038-AC-001: toda action está fijada por el SHA completo del commit', () => {
    const uses = [...workflow.matchAll(/^\s*uses:\s*(\S+)/gm)].map((m) => m[1]);
    expect(uses.length).toBeGreaterThanOrEqual(3);
    for (const ref of uses) {
      expect(ref, ref).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it('FIX-0038-AC-002: ningún secreto se expande dentro de un run', () => {
    const runLines = workflow.split('\n').filter((line) => /^\s*run:/.test(line));
    for (const line of runLines) {
      expect(line).not.toMatch(/\$\{\{\s*secrets\./);
    }
    expect(workflow).toMatch(/ENV_FILE:\s*\$\{\{\s*secrets\.ENV_FILE\s*\}\}/);
    expect(workflow).toContain('"$ENV_FILE" > .env');
  });

  it('FIX-0038-AC-003: la instalación no corre scripts de las dependencias', () => {
    const installs = workflow.match(/npm (ci|install)\b[^\n]*/g) ?? [];
    expect(installs.length).toBeGreaterThan(0);
    for (const cmd of installs) {
      expect(cmd).toContain('--ignore-scripts');
    }
  });
});
