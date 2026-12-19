import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, Loader2, Search, Settings2, Sparkles, AlertTriangle, Info } from 'lucide-react';
import type { WooConfig } from '../../types';
import { fetchCostoxdOptions, fetchProductImageDataUrl, groupByCategory, searchSocialProducts, type SocialProduct } from '../../services/wooService';
import {
  dailyPlans,
  parseCostoxdOptions,
  plansFromMeta,
  roundTransfer,
  transferPrice,
  type CostoxdOptions,
} from '../../utils/dailyPlans';
import {
  downloadDataUrl,
  fileToDataUrl,
  ImageLoadError,
  imageUrlToDataUrl,
  pieceFilename,
  trimWhitespace,
} from '../../utils/pieceRender';
import { FORMATS, FORMAT_LABELS, ICONS, parseOrder, stockFromStatus, type Format, type Icon, type Order, type Plan, type StockBadge } from './order';
import { DEFAULT_BRAND, type Brand } from './brand';
import { pieceHtml } from './template';
import { selectFeatures } from './features';
import { PiecePreview, type PiecePreviewHandle } from './PiecePreview';
import { BrandSettings } from './BrandSettings';
import { DUAL_LOGO_DATA_URL } from './logoDual';

interface Props {
  wooConfig: WooConfig | null;
  brand: Brand;
  setBrand: (b: Brand) => void;
  onOpenConnection: () => void;
}

type PlansSource = 'plugin' | 'meta' | 'none' | 'manual';

const ALL_FORMATS = Object.keys(FORMATS) as Format[];

const parseFeatures = (text: string): { icon: Icon; text: string }[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) => {
      const colon = line.indexOf(':');
      const key = colon > 0 ? line.slice(0, colon).trim().toLowerCase() : '';
      const known = ICONS.includes(key as Icon);
      const text = known ? line.slice(colon + 1).trim() : line;
      return { icon: known ? (key as Icon) : 'check', text: (text || line).slice(0, 60) };
    });

const numberInput = (v: string) => {
  const n = Number(v.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** FEAT-0003: pestaña principal "Imágenes". */
export const SocialTab: React.FC<Props> = ({ wooConfig, brand, setBrand, onOpenConnection }) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SocialProduct[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<SocialProduct | null>(null);
  const [costoxd, setCostoxd] = useState<CostoxdOptions | null>(null);
  const costoxdLoaded = useRef<string | null>(null);

  // Datos editables de la pieza
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [listPrice, setListPrice] = useState(0);
  const [transfer, setTransfer] = useState(0);
  const [stock, setStock] = useState<StockBadge>('instock');
  const [plansMode, setPlansMode] = useState<Order['plans']['mode']>('list');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansSource, setPlansSource] = useState<PlansSource>('none');
  const [featuresText, setFeaturesText] = useState('');
  const [specs, setSpecs] = useState('');
  const [depth, setDepth] = useState(true);
  const [formats, setFormats] = useState<Format[]>(['story', 'portrait', 'square']);
  const [image, setImage] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [picking, setPicking] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const previews = useRef<Partial<Record<Format, PiecePreviewHandle | null>>>({});

  // Parámetros del plugin de planes por día: una vez por tienda (Main Flow 3).
  useEffect(() => {
    if (!wooConfig || costoxdLoaded.current === wooConfig.url) return;
    costoxdLoaded.current = wooConfig.url;
    fetchCostoxdOptions(wooConfig)
      .then((raw) => setCostoxd(raw ? parseCostoxdOptions(raw) : null))
      .catch(() => setCostoxd(null));
  }, [wooConfig]);

  const computeTransfer = useCallback(
    (activePrice: number) => {
      const pct = costoxd?.descuentoTransferencia ?? brand.fallbackTransferPercent;
      const raw = transferPrice(activePrice, pct);
      return raw === null ? 0 : roundTransfer(raw, brand.transferRounding, brand.transferRoundingDirection);
    },
    [costoxd, brand.fallbackTransferPercent, brand.transferRounding, brand.transferRoundingDirection]
  );

  const applyProduct = useCallback(
    (p: SocialProduct) => {
      setSelected(p);
      setName(p.name.slice(0, 70));
      setDescription(p.description.slice(0, 220));
      setListPrice(p.regularPrice || p.activePrice);
      setTransfer(computeTransfer(p.activePrice));
      setStock(stockFromStatus(p.stockStatus));
      setSpecs(p.specs || p.description);
      setFeaturesText('');

      const notices: string[] = [];
      if (p.type === 'variable') notices.push('Producto variable: los precios corresponden a la variante más barata.');
      let source: PlansSource = 'none';
      let computed: Plan[] = [];
      if (costoxd) {
        computed = dailyPlans(p.activePrice, costoxd).map((x) => ({ days: x.days, perDay: x.perDay }));
        source = 'plugin';
      } else {
        computed = plansFromMeta(p.cxdMeta);
        source = computed.length ? 'meta' : 'none';
        notices.push(
          computed.length
            ? 'Precios por día tomados de la tienda; no se pudo leer la configuración del plugin.'
            : 'No hay precios por día para este producto: cargalos a mano o elegí "No mostrar".'
        );
      }
      setPlans(computed);
      setPlansSource(source);
      setPlansMode(computed.length ? 'list' : 'none');
      setNotice(notices.join(' ') || null);

      setImage('');
      setImageError(null);
      if (p.image) {
        setLoadingImage(true);
        // Directo si la tienda manda CORS; si no, por la ruta del plugin (AF-03).
        imageUrlToDataUrl(p.image)
          .catch(async (e) => {
            const viaPlugin = wooConfig ? await fetchProductImageDataUrl(p.id, wooConfig) : null;
            if (viaPlugin) return viaPlugin;
            throw e;
          })
          .then(trimWhitespace)
          .then(setImage)
          .catch((e) => setImageError(e instanceof ImageLoadError ? e.message : 'No se pudo cargar la foto.'))
          .finally(() => setLoadingImage(false));
      } else {
        setImageError('El producto no tiene foto en la tienda. Subila desde tu PC.');
      }
    },
    [costoxd, computeTransfer, wooConfig]
  );

  // Si cambian el redondeo o llegan los parámetros del plugin, recalcular sobre el producto elegido.
  useEffect(() => {
    if (selected) setTransfer(computeTransfer(selected.activePrice));
  }, [computeTransfer, selected]);

  useEffect(() => {
    if (selected && costoxd && plansSource !== 'manual') {
      setPlans(dailyPlans(selected.activePrice, costoxd));
      setPlansSource('plugin');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [costoxd]);

  const groupedResults = useMemo(() => groupByCategory(results), [results]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wooConfig) return onOpenConnection();
    setSearching(true);
    setError(null);
    try {
      const found = await searchSocialProducts(query, wooConfig);
      setResults(found);
      if (found.length === 1) applyProduct(found[0]);
      if (!found.length) setError('No se encontraron productos.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo buscar.');
    } finally {
      setSearching(false);
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    setLoadingImage(true);
    try {
      setImage(await trimWhitespace(await fileToDataUrl(file)));
    } catch {
      setImageError('No se pudo leer la imagen elegida.');
    } finally {
      setLoadingImage(false);
    }
  };

  const handlePick = async () => {
    setPicking(true);
    try {
      const sel = await selectFeatures(name, specs, brand.business);
      setFeaturesText(sel.features.map((f) => `${f.icon}: ${f.text}`).join('\n'));
      setNotice(sel.warning ?? null);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No se pudieron elegir características.');
    } finally {
      setPicking(false);
    }
  };

  const { order, orderError } = useMemo(() => {
    try {
      const o = parseOrder({
        formats: formats.length ? formats : ['story'],
        product: { name, description, image: 'pieza' },
        prices: { list: listPrice, transfer },
        plans: { mode: plansMode, items: plans.filter((p) => p.days > 0 && p.perDay > 0) },
        features: parseFeatures(featuresText),
        stock,
        depth,
      });
      return { order: o, orderError: null as string | null };
    } catch (e) {
      return { order: null, orderError: e instanceof Error ? e.message : String(e) };
    }
  }, [formats, name, description, listPrice, transfer, plansMode, plans, featuresText, stock, depth]);

  const logo = brand.logo || DUAL_LOGO_DATA_URL;
  const htmlByFormat = useMemo(() => {
    if (!order) return null;
    return Object.fromEntries(order.formats.map((f) => [f, pieceHtml(order, logo, image, f, brand)])) as Partial<Record<Format, string>>;
  }, [order, logo, image, brand]);

  const canDownload = Boolean(order && image && !downloading);

  const download = async (list: Format[]) => {
    if (!order) return;
    setDownloading(true);
    try {
      for (const f of list) {
        const png = await previews.current[f]?.capture();
        if (png) downloadDataUrl(png, pieceFilename(selected?.sku || name, f));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el PNG.');
    } finally {
      setDownloading(false);
    }
  };

  const updatePlan = (i: number, patch: Partial<Plan>) => {
    setPlans((prev) => prev.map((p, n) => (n === i ? { ...p, ...patch } : p)));
    setPlansSource('manual');
  };

  const label = 'text-[11px] font-bold uppercase tracking-wider text-slate-500';
  const input = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full overflow-hidden bg-gray-100">
      <aside className="w-full md:w-[400px] shrink-0 bg-white border-r border-slate-200 overflow-y-auto p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-800">Imágenes para redes</h2>
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            aria-label="Configuración de marca"
            className={`p-2 rounded-lg ${showSettings ? 'bg-indigo-100 text-indigo-700' : 'text-slate-500 hover:bg-slate-100'}`}
          >
            <Settings2 className="w-5 h-5" />
          </button>
        </div>

        {showSettings && <BrandSettings brand={brand} setBrand={setBrand} costoxd={costoxd} />}

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            className={input}
            placeholder={wooConfig ? 'SKU o nombre del producto' : 'Conectá la tienda para buscar'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar producto"
          />
          <button type="submit" disabled={searching} className="px-3 rounded-lg bg-indigo-600 text-white disabled:opacity-50" aria-label="Buscar">
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </form>

        {results.length > 1 && (
          <div className="flex flex-col gap-1">
            <span className={label}>
              {results.length} productos en {groupedResults.length} {groupedResults.length === 1 ? 'rubro' : 'rubros'} · elegí uno
            </span>
            <div className="max-h-80 overflow-y-auto border border-slate-200 rounded-lg" data-testid="social-results">
              {groupedResults.map((g) => (
                <section key={g.category} aria-label={g.category}>
                  <h3 className="sticky top-0 bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                    {g.category} <span className="font-normal text-slate-400">({g.products.length})</span>
                  </h3>
                  <ul className="divide-y">
                    {g.products.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => applyProduct(p)}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${selected?.id === p.id ? 'bg-indigo-50 font-bold' : ''}`}
                        >
                          {p.name}<span className="block text-xs text-slate-400">{p.sku}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {notice && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2 flex gap-2">
            <Info className="w-4 h-4 shrink-0 text-indigo-500" />{notice}
          </p>
        )}

        <div className="flex flex-col gap-1">
          <span className={label}>Foto</span>
          {loadingImage && <p className="text-xs text-slate-500 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />Cargando foto…</p>}
          {imageError && (
            <p role="alert" className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />{imageError}
            </p>
          )}
          <label className="flex items-center gap-2 text-sm text-indigo-700 font-semibold cursor-pointer">
            <ImagePlus className="w-4 h-4" /> Subir foto desde la PC
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0])} />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className={label}>Nombre ({name.length}/70)</span>
          <input className={input} maxLength={70} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={label}>Descripción opcional ({description.length}/220)</span>
          <textarea className={input} rows={3} maxLength={220} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className={label}>Precio de lista</span>
            <input className={input} inputMode="numeric" value={listPrice || ''} onChange={(e) => setListPrice(numberInput(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>Con transferencia</span>
            <input className={input} inputMode="numeric" value={transfer || ''} onChange={(e) => setTransfer(numberInput(e.target.value))} />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className={label}>Etiqueta de stock</span>
          <select className={input} value={stock} onChange={(e) => setStock(e.target.value as StockBadge)}>
            <option value="instock">{brand.stockText}</option>
            <option value="reserve">{brand.reserveText}</option>
            <option value="none">No mostrar</option>
          </select>
        </label>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className={label}>Precios por día</span>
            <span className="text-[10px] text-slate-400">
              {plansSource === 'plugin' ? 'Calculados con el plugin' : plansSource === 'meta' ? 'Guardados en la tienda' : plansSource === 'manual' ? 'Editados a mano' : ''}
            </span>
          </div>
          <select className={input} value={plansMode} onChange={(e) => setPlansMode(e.target.value as Order['plans']['mode'])}>
            <option value="list">Listado por plazo</option>
            <option value="from">Desde (la cuota más baja)</option>
            <option value="none">No mostrar</option>
          </select>
          {plansMode !== 'none' && (
            <div className="grid grid-cols-2 gap-2">
              {plans.map((p, i) => (
                <div key={i} className="flex items-center gap-1">
                  <input className={`${input} w-16`} aria-label="Días" inputMode="numeric" value={p.days || ''} onChange={(e) => updatePlan(i, { days: numberInput(e.target.value) })} />
                  <span className="text-xs text-slate-400">d</span>
                  <input className={input} aria-label="Cuota por día" inputMode="numeric" value={p.perDay || ''} onChange={(e) => updatePlan(i, { perDay: numberInput(e.target.value) })} />
                </div>
              ))}
              <button type="button" className="text-xs text-indigo-700 font-semibold text-left" onClick={() => { setPlans((prev) => [...prev, { days: 0, perDay: 0 }]); setPlansSource('manual'); }}>
                + Agregar plazo
              </button>
            </div>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className={label}>Ficha técnica (para elegir características)</span>
          <textarea className={input} rows={3} value={specs} onChange={(e) => setSpecs(e.target.value)} />
        </label>
        <button type="button" onClick={handlePick} disabled={picking || !specs.trim()} className="flex items-center justify-center gap-2 rounded-lg border border-indigo-200 text-indigo-700 font-semibold py-2 text-sm disabled:opacity-50">
          {picking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Elegir las mejores
        </button>
        <label className="flex flex-col gap-1">
          <span className={label}>Características (una por línea, "icono: texto")</span>
          <textarea className={`${input} font-mono text-xs`} rows={4} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} placeholder="volumen: 417 litros" />
          <span className="text-[10px] text-slate-400">Íconos: {ICONS.join(', ')}</span>
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={depth} onChange={(e) => setDepth(e.target.checked)} /> Efecto profundidad
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className={label}>Formatos</legend>
          {ALL_FORMATS.map((f) => (
            <label key={f} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={formats.includes(f)}
                onChange={(e) => setFormats((prev) => (e.target.checked ? ALL_FORMATS.filter((x) => x === f || prev.includes(x)) : prev.filter((x) => x !== f)))}
              />
              {FORMAT_LABELS[f]}
            </label>
          ))}
        </fieldset>
      </aside>

      <section className="flex-1 overflow-auto p-6">
        {!selected && !name ? (
          <div className="h-full flex items-center justify-center text-slate-400 text-sm text-center">
            Buscá un producto de la tienda para armar sus imágenes.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!canDownload}
                onClick={() => order && download(order.formats)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold disabled:opacity-50"
              >
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Descargar todos
              </button>
              {orderError && <span role="alert" className="text-sm text-red-600">{orderError}</span>}
              {!image && !loadingImage && <span className="text-sm text-amber-700">Falta la foto para descargar.</span>}
            </div>
            <div className="flex flex-wrap gap-6 items-start">
              {order && htmlByFormat && order.formats.map((f) => (
                <div key={f} className="flex flex-col gap-2">
                  <PiecePreview
                    ref={(h) => { previews.current[f] = h; }}
                    html={htmlByFormat[f] || ''}
                    format={f}
                    displayWidth={f === 'story' ? 300 : 340}
                  />
                  <button
                    type="button"
                    disabled={!canDownload}
                    onClick={() => download([f])}
                    className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" /> Descargar PNG
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default SocialTab;
export { DEFAULT_BRAND };
