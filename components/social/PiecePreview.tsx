import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FORMATS, FORMAT_LABELS, type Format } from './order';
import { preparePiece, capturePiece } from '../../utils/pieceRender';

export interface PiecePreviewHandle {
  capture: () => Promise<string>;
}

interface Props {
  html: string;
  format: Format;
  /** Ancho en pantalla de la vista previa. */
  displayWidth: number;
  onWarnings?: (format: Format, warnings: string[]) => void;
}

/**
 * Vista previa en vivo de una pieza (FEAT-0003). El iframe no ejecuta scripts
 * (sandbox sin allow-scripts) y la plantilla trae su propia CSP (BR-011).
 */
export const PiecePreview = forwardRef<PiecePreviewHandle, Props>(({ html, format, displayWidth, onWarnings }, ref) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const { width, height } = FORMATS[format];
  const scale = displayWidth / width;

  useImperativeHandle(ref, () => ({
    capture: async () => {
      const doc = frame.current?.contentDocument;
      if (!doc) throw new Error('La vista previa todavía no está lista.');
      return capturePiece(doc, format);
    },
  }), [format]);

  const handleLoad = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    preparePiece(doc, format).then((w) => {
      setWarnings(w);
      onWarnings?.(format, w);
    }).catch(() => undefined);
  };

  useEffect(() => {
    setWarnings([]);
  }, [html]);

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-xs font-bold text-slate-500 uppercase tracking-wider">
        {FORMAT_LABELS[format]} · {width}×{height}
      </figcaption>
      <div
        className="relative overflow-hidden rounded-xl shadow-lg border border-slate-200 bg-white"
        style={{ width: displayWidth, height: height * scale }}
      >
        <iframe
          ref={frame}
          title={`Vista previa ${FORMAT_LABELS[format]}`}
          sandbox="allow-same-origin"
          srcDoc={html}
          onLoad={handleLoad}
          width={width}
          height={height}
          style={{ width, height, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0', position: 'absolute', top: 0, left: 0 }}
        />
      </div>
      {warnings.map((w) => (
        <p key={w} role="alert" className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1" style={{ maxWidth: displayWidth }}>
          {w}
        </p>
      ))}
    </figure>
  );
});
PiecePreview.displayName = 'PiecePreview';
