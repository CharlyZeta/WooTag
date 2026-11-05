import React, { Suspense, lazy, useState } from 'react';
import { APP_VERSION, PrintRecord, TagConfig, Product, WooConfig, WpUser, DesignProfile, WooSite } from '../types';
import { CloudLoginModal } from './CloudLoginModal';
import { WooCommerceIcon } from './WooCommerceIcon';
import { useAuth } from '../contexts/AuthContext';
import { buildDuplicateNotice } from '../utils/productDuplicates';

// FIX-0025: el escáner (html5-qrcode, ≈327 KB) se descarga recién al abrirlo.
const QrScannerModal = lazy(() =>
  import('./QrScannerModal').then(module => ({ default: module.QrScannerModal }))
);

// Subcomponents
import { DataTab } from './controls/DataTab';
import { ImportTab } from './controls/ImportTab';
import { LayoutTab } from './controls/LayoutTab';
import { DesignTab } from './controls/DesignTab';
import { HistoryTab } from './controls/HistoryTab';

import {
  Cloud, Printer, LogOut, Smartphone, Layers, PackagePlus, Settings, Palette, History, Tag
} from 'lucide-react';

interface ControlsProps {
  config: TagConfig;
  setConfig: React.Dispatch<React.SetStateAction<TagConfig>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onAddProduct: (p: Product) => void;
  wooConfig: WooConfig | null;
  user: WpUser | null;
  onOptimize: (productId: string) => void;
  optimizingId: string | null;
  onLogout: () => void;
  profiles: DesignProfile[];
  onSaveProfile: (name: string) => void;
  onLoadProfile: (id: string) => void;
  onDeleteProfile: (id: string) => void;
  onImportProfile: (profile: DesignProfile) => void;
  onOpenConnection: () => void;
  onPrint: () => void;
  printLog: PrintRecord[];
  onClearPrintLog: () => void;
  wooSites: WooSite[];
  activeSiteId: string | null;
  onForcePushWooSession: () => Promise<void>;
  deviceId: string;
  pendingPriceChangesCount?: number;
  onOpenPriceAudit?: () => void;
  onSwitchToMobileMode?: () => void;
}

export const Controls: React.FC<ControlsProps> = ({
  config,
  setConfig,
  products,
  setProducts,
  onAddProduct,
  wooConfig,
  user,
  onOptimize,
  optimizingId,
  onLogout,
  profiles,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  onImportProfile,
  onOpenConnection,
  onPrint,
  printLog,
  onClearPrintLog,
  wooSites,
  activeSiteId,
  onForcePushWooSession,
  deviceId,
  pendingPriceChangesCount = 0,
  onOpenPriceAudit,
  onSwitchToMobileMode,
}) => {
  const [activeTab, setActiveTab] = useState<'data' | 'import' | 'layout' | 'design' | 'history'>('data');
  const { currentUser } = useAuth();
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);

  const addUniqueProduct = (p: Product, skipDuplicateCheck = false) => {
    const isDuplicate = !skipDuplicateCheck && products.some(existing => existing.sku === p.sku);
    if (isDuplicate) {
      if (!confirm(`El producto con SKU ${p.sku} ya está en la lista. ¿Deseas agregar otra etiqueta igual?`)) {
        return;
      }
    }

    if (currentUser) {
      onAddProduct(p);
    } else {
      const uniqueProduct = { ...p, id: `${p.id}-${Date.now()}-${Math.random()}` };
      setProducts(prev => [...prev, uniqueProduct]);
    }
  };

  /**
   * FIX-0020: alta por lote (árbol de categorías y planilla XLS) con la misma
   * política que el alta individual: una sola confirmación por lote y cada
   * producto pasa por el mismo camino (nube o local).
   */
  const addUniqueProducts = (list: Product[]) => {
    if (list.length === 0) return;
    const notice = buildDuplicateNotice(list, products);
    if (notice && !confirm(notice)) return;
    list.forEach(p => addUniqueProduct(p, true));
  };

  return (
    <div className="bg-white h-screen flex flex-col border-r border-gray-300 w-full md:w-96 lg:w-[450px] shadow-2xl z-20 overflow-hidden">
      {/* Header & Connection Status */}
      <div className="p-4 border-b border-gray-200 bg-white">
        <div className="flex items-center justify-between gap-2 mb-4 min-w-0">
          {/* Logo & Title (la versión ya se muestra al pie del panel) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 bg-gradient-to-tr from-indigo-600 to-violet-600 text-white p-2.5 rounded-xl shadow-lg shadow-indigo-200">
              <Printer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-black text-slate-900 leading-none tracking-tight truncate">WooTag</h1>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Generador AI</span>
            </div>
          </div>

          {/* Acciones y estado de la tienda */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => setIsCloudModalOpen(true)}
              className="p-2 rounded-xl transition-all border-2 border-transparent hover:border-indigo-100 flex items-center gap-2 group relative shrink-0"
              title={currentUser ? "Cuenta Sincronizada Automáticamente" : "Iniciar Sesión en la Nube"}
            >
              <div className="relative">
                <Cloud className={`w-5 h-5 transition-transform group-hover:-translate-y-0.5 ${currentUser ? 'text-indigo-600' : 'text-slate-400 group-hover:text-indigo-500'}`} />
                {currentUser && (
                  <div className="absolute top-0 right-0 w-2 h-2 bg-emerald-500 border border-white rounded-full translate-x-1 -translate-y-1 animate-pulse" />
                )}
              </div>
            </button>

            {wooConfig && currentUser && onOpenPriceAudit && (
              <button
                onClick={onOpenPriceAudit}
                className={`p-2 rounded-xl transition-all border-2 flex items-center gap-1.5 group relative shrink-0 ${
                  pendingPriceChangesCount > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-700 animate-pulse hover:bg-amber-100 shadow-sm'
                    : 'border-transparent text-slate-400 hover:text-amber-600 hover:border-amber-100'
                }`}
                title={
                  pendingPriceChangesCount > 0
                    ? `${pendingPriceChangesCount} cambios de precio o nuevos productos detectados`
                    : 'Auditoría de precios: Todo al día'
                }
              >
                <Tag className="w-5 h-5" />
                {pendingPriceChangesCount > 0 && (
                  <span className="text-[10px] font-black bg-amber-500 text-white px-1.5 py-0.5 rounded-full leading-none shadow-sm">
                    {pendingPriceChangesCount}
                  </span>
                )}
              </button>
            )}

            {onSwitchToMobileMode && (
              <button
                onClick={onSwitchToMobileMode}
                className="p-2 rounded-xl transition-all border-2 border-transparent hover:border-indigo-100 text-slate-400 hover:text-indigo-600 flex items-center gap-1 group relative shrink-0"
                title="Cambiar a Modo Operador Móvil / Góndola"
              >
                <Smartphone className="w-5 h-5 transition-transform group-hover:scale-110" />
              </button>
            )}

            {/* FIX-0034: estado de la tienda como logo de WooCommerce.
                Verde = conectado, gris claro = desconectado. Reemplaza al texto
                de estado, que se cortaba contra el borde derecho del panel. */}
            <button
              type="button"
              onClick={onOpenConnection}
              className={`h-9 w-9 flex items-center justify-center rounded-xl border-2 transition-all shrink-0 ${
                user
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                  : 'border-transparent text-slate-300 hover:text-slate-400 hover:border-slate-200'
              }`}
              title={
                user
                  ? `WooCommerce conectado${user.name ? ` · ${user.name}` : ''} — gestionar tienda`
                  : 'WooCommerce desconectado — conectar tienda'
              }
              aria-label={user ? 'WooCommerce conectado' : 'WooCommerce desconectado'}
              aria-pressed={Boolean(user)}
            >
              <WooCommerceIcon
                className="w-6 h-auto"
                title={user ? 'WooCommerce conectado' : 'WooCommerce desconectado'}
              />
            </button>

            {user && (
              <button
                onClick={onLogout}
                className="group p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border-2 border-transparent hover:border-red-100 shrink-0"
                title="Desconectar Tienda"
              >
                <LogOut className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" />
              </button>
            )}
          </div>
        </div>

        {/* Global Actions */}
        <button
          type="button"
          onClick={onPrint}
          disabled={products.length === 0}
          className="w-full bg-slate-900 hover:bg-black disabled:bg-slate-200 disabled:text-slate-400 text-white px-4 py-3.5 rounded-xl text-sm font-black flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-xl shadow-slate-200 disabled:shadow-none cursor-pointer group"
        >
          <span>IMPRIMIR ETIQUETAS</span>
          <Printer className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 bg-white">
        {[
          { id: 'data', icon: Layers, label: 'Lista' },
          { id: 'import', icon: PackagePlus, label: 'Importar' },
          { id: 'layout', icon: Settings, label: 'Ajustes' },
          { id: 'design', icon: Palette, label: 'Diseño' },
          { id: 'history', icon: History, label: 'Historial', badge: printLog.length > 0 ? printLog.length : null }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 py-2.5 text-[9px] font-black uppercase tracking-tight flex flex-col items-center gap-1 transition-all border-b-2 relative ${
              activeTab === tab.id
                ? 'text-indigo-600 border-indigo-600 bg-indigo-50/50'
                : 'text-slate-400 border-transparent hover:text-slate-600 hover:bg-slate-50'
            }`}
          >
            <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-indigo-600' : 'text-slate-400'}`} />
            {tab.label}
            {'badge' in tab && tab.badge && (
              <span className="absolute top-1.5 right-1 bg-indigo-500 text-white text-[8px] font-black rounded-full w-4 h-4 flex items-center justify-center">
                {tab.badge > 99 ? '99+' : tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-8 bg-white scrollbar-thin scrollbar-thumb-slate-200">
        <div className={activeTab === 'data' ? '' : 'hidden'}>
          <DataTab
            products={products}
            setProducts={setProducts}
            onOptimize={onOptimize}
            optimizingId={optimizingId}
            onGoToImport={() => setActiveTab('import')}
          />
        </div>

        <div className={activeTab === 'import' ? '' : 'hidden'}>
          <ImportTab
            wooConfig={wooConfig}
            currentUser={currentUser}
            products={products}
            setProducts={setProducts}
            onAddUniqueProduct={addUniqueProduct}
            onAddUniqueProducts={addUniqueProducts}
            onOpenConnection={onOpenConnection}
            onOpenQrScanner={() => setIsQrScannerOpen(true)}
            deviceId={deviceId}
            pendingPriceChangesCount={pendingPriceChangesCount}
            onOpenPriceAudit={onOpenPriceAudit}
          />
        </div>

        <div className={activeTab === 'layout' ? '' : 'hidden'}>
          <LayoutTab
            config={config}
            setConfig={setConfig}
          />
        </div>

        <div className={activeTab === 'design' ? '' : 'hidden'}>
          <DesignTab
            config={config}
            setConfig={setConfig}
            profiles={profiles}
            onSaveProfile={onSaveProfile}
            onLoadProfile={onLoadProfile}
            onDeleteProfile={onDeleteProfile}
            onImportProfile={onImportProfile}
          />
        </div>

        <div className={activeTab === 'history' ? '' : 'hidden'}>
          <HistoryTab
            printLog={printLog}
            onClearPrintLog={onClearPrintLog}
          />
        </div>
      </div>

      {/* Footer: App Version */}
      <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-between bg-white no-print">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">WooTag AI</span>
        <span className="text-[11px] font-bold text-slate-600 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">v{APP_VERSION}</span>
      </div>

      {wooConfig && isQrScannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            isOpen={isQrScannerOpen}
            onClose={() => setIsQrScannerOpen(false)}
            wooConfig={wooConfig}
            onProductScanned={addUniqueProduct}
          />
        </Suspense>
      )}

      <CloudLoginModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        wooSites={wooSites}
        activeSiteId={activeSiteId}
        onForcePushWooSession={onForcePushWooSession}
        productsCount={products.length}
        deviceId={deviceId}
      />
    </div>
  );
};
