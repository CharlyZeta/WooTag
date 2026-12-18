import { describe, it, expect } from 'vitest';
import { contentBounds, pieceFilename } from './pieceRender';

const px = (w: number, h: number, dark: [number, number][]) => {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const [x, y] of dark) {
    const i = (y * w + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 10;
  }
  return data;
};

describe('FEAT-0003 pieceRender', () => {
  it('encuentra el rectángulo con contenido', () => {
    expect(contentBounds(px(5, 5, [[1, 2], [3, 3]]), 5, 5)).toEqual({ x0: 1, y0: 2, x1: 3, y1: 3 });
  });
  it('imagen toda blanca → null', () => {
    expect(contentBounds(px(3, 3, []), 3, 3)).toBeNull();
  });
  it('nombre de archivo seguro por SKU y formato', () => {
    expect(pieceFilename('FR 7000/a', 'story')).toBe('FR_7000_a_story.png');
  });
});
