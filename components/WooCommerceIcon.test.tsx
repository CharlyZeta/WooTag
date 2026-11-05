import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WooCommerceIcon } from './WooCommerceIcon';

describe('WooCommerceIcon', () => {
  it('renderiza el logo con etiqueta accesible por defecto', () => {
    render(<WooCommerceIcon />);

    const svg = screen.getByRole('img', { name: 'WooCommerce' });
    // El viewBox va recortado al glifo (wordmark ancho y bajo).
    expect(svg.getAttribute('viewBox')).toBe('0 8.6 24 6.8');
    expect(svg.getAttribute('fill')).toBe('currentColor');
    expect(svg.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(100);
  });

  it('acepta una etiqueta y un tamaño personalizados (estado conectado/desconectado)', () => {
    const { rerender } = render(<WooCommerceIcon className="w-5 h-5" title="WooCommerce conectado" />);
    expect(screen.getByRole('img', { name: 'WooCommerce conectado' })).toBeDefined();

    rerender(<WooCommerceIcon className="w-5 h-5" title="WooCommerce desconectado" />);
    expect(screen.getByRole('img', { name: 'WooCommerce desconectado' })).toBeDefined();
  });
});
