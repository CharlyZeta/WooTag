import React from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_BRAND, parseBrand, type Brand } from './brand';
import type { CostoxdOptions } from '../../utils/dailyPlans';
import { fileToDataUrl } from '../../utils/pieceRender';

interface Props {
  brand: Brand;
  setBrand: (b: Brand) => void;
  costoxd: CostoxdOptions | null;
}

/** Máximo del logo para que entre en el perfil cloud sin acercarse al límite de 1 MiB de Firestore. */
export const MAX_LOGO_BYTES = 300_000;

/** FEAT-0003: configuración de marca y composición de la pieza. */
export const BrandSettings: React.FC<Props> = ({ brand, setBrand, costoxd }) => {
  const set = (patch: Partial<Brand>) => setBrand(parseBrand({ ...brand, ...patch }));
  const label = 'text-[11px] font-bold uppercase tracking-wider text-slate-500';
  const input = 'w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm';
  const [logoError, setLogoError] = React.useState<string | null>(null);

  const handleLogo = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('El logo pesa más de 300 KB. Usá un SVG o un PNG más liviano.');
      return;
    }
    setLogoError(null);
    set({ logo: await fileToDataUrl(file) });
  };

  return (
    <div className="flex flex-col gap-3 p-3 rounded-xl border border-indigo-100 bg-indigo-50/40">
      <div className="flex items-center justify-between">
        <span className="text-sm font-black text-slate-700">Marca y composición</span>
        <button type="button" onClick={() => setBrand(DEFAULT_BRAND)} className="text-xs text-slate-500 flex items-center gap-1" aria-label="Restablecer marca">
          <RotateCcw className="w-3 h-3" /> Restablecer
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <span className={label}>Logo</span>
        <label className="text-sm text-indigo-700 font-semibold cursor-pointer">
          {brand.logo ? 'Cambiar logo' : 'Subir logo (por defecto, el de Dual)'}
          <input type="file" accept="image/svg+xml,image/png,image/webp,image/jpeg" className="hidden" onChange={(e) => handleLogo(e.target.files?.[0])} />
        </label>
        {brand.logo && <button type="button" className="text-xs text-slate-500 text-left" onClick={() => set({ logo: '' })}>Usar el logo de Dual</button>}
        {logoError && <span role="alert" className="text-xs text-red-600">{logoError}</span>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1"><span className={label}>Azul</span>
          <input type="color" value={brand.navy} onChange={(e) => set({ navy: e.target.value })} className="h-8 w-full" />
        </label>
        <label className="flex flex-col gap-1"><span className={label}>Dorado</span>
          <input type="color" value={brand.gold} onChange={(e) => set({ gold: e.target.value })} className="h-8 w-full" />
        </label>
      </div>

      <label className="flex flex-col gap-1"><span className={label}>Texto del botón</span>
        <input className={input} maxLength={40} value={brand.cta} onChange={(e) => set({ cta: e.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1"><span className={label}>Texto de stock</span>
          <input className={input} maxLength={30} value={brand.stockText} onChange={(e) => set({ stockText: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1"><span className={label}>Texto de reserva</span>
          <input className={input} maxLength={30} value={brand.reserveText} onChange={(e) => set({ reserveText: e.target.value })} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1"><span className={label}>Posición del logo</span>
          <select className={input} value={brand.logoPosition} onChange={(e) => set({ logoPosition: e.target.value as Brand['logoPosition'] })}>
            <option value="left">Izquierda</option><option value="center">Centro</option><option value="right">Derecha</option>
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className={label}>Tamaño del logo {brand.logoScale}%</span>
          <input type="range" min={50} max={140} value={brand.logoScale} onChange={(e) => set({ logoScale: Number(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1"><span className={label}>Fondo</span>
          <select className={input} value={brand.background} onChange={(e) => set({ background: e.target.value as Brand['background'] })}>
            <option value="white">Blanco</option><option value="gradient">Degradado</option>
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className={label}>Estilo de planes</span>
          <select className={input} value={brand.plansStyle} onChange={(e) => set({ plansStyle: e.target.value as Brand['plansStyle'] })}>
            <option value="card">Recuadro</option><option value="outline">Borde dorado</option><option value="plain">Sin recuadro</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1"><span className={label}>Superposición de la foto {brand.overlap}%</span>
        <input type="range" min={0} max={150} value={brand.overlap} onChange={(e) => set({ overlap: Number(e.target.value) })} />
      </label>

      <div className="flex flex-col gap-1">
        <span className={label}>Redondeo del precio con transferencia</span>
        <div className="grid grid-cols-2 gap-2">
          <select className={input} aria-label="Paso de redondeo" value={brand.transferRounding} onChange={(e) => set({ transferRounding: Number(e.target.value) as Brand['transferRounding'] })}>
            <option value={0}>Sin redondeo</option><option value={10}>a $10</option><option value={100}>a $100</option><option value={1000}>a $1.000</option>
          </select>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-semibold" role="radiogroup" aria-label="Dirección del redondeo">
            {(['down', 'up'] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={brand.transferRoundingDirection === d}
                disabled={!brand.transferRounding}
                onClick={() => set({ transferRoundingDirection: d })}
                className={`flex-1 py-1.5 disabled:opacity-40 ${brand.transferRoundingDirection === d ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}
              >
                {d === 'down' ? 'Hacia abajo' : 'Hacia arriba'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        {costoxd
          ? `Descuento por transferencia: ${costoxd.descuentoTransferencia}% (del plugin de planes por día).`
          : 'No se pudo leer la configuración del plugin de planes por día.'}
      </p>
      {!costoxd && (
        <label className="flex flex-col gap-1"><span className={label}>Descuento por transferencia de respaldo (%)</span>
          <input className={input} inputMode="numeric" value={brand.fallbackTransferPercent} onChange={(e) => set({ fallbackTransferPercent: Number(e.target.value) })} />
        </label>
      )}
    </div>
  );
};
