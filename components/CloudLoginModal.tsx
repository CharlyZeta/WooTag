import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { X, Cloud, Mail, Lock, AlertCircle, Eye, EyeOff, AlertTriangle, Globe, RefreshCw, CheckCircle2, UploadCloud, Users, ShieldCheck, Ban } from 'lucide-react';
import { WooSite } from '../types';
import { describeAdminError } from '../services/accessControl';

// FEAT-0004: el panel de usuarios sólo lo abre el administrador.
const UsersAdminModal = React.lazy(() => import('./UsersAdminModal'));

interface CloudLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  wooSites?: WooSite[];
  activeSiteId?: string | null;
  onForcePushWooSession?: () => Promise<void>;
  productsCount?: number;
  deviceId?: string;
}

export const CloudLoginModal: React.FC<CloudLoginModalProps> = ({
  isOpen,
  onClose,
  wooSites = [],
  activeSiteId = null,
  onForcePushWooSession,
  productsCount = 0,
  deviceId = '',
}) => {
  const { login, resetPassword, currentUser, authUser, access, isAdmin, claimAdmin, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isUsersOpen, setIsUsersOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [awaitingAccess, setAwaitingAccess] = useState(false);

  // Tras ingresar, el modal se cierra solo si la cuenta está habilitada; si no,
  // queda abierto mostrando por qué no hay acceso.
  useEffect(() => {
    if (awaitingAccess && currentUser) {
      setAwaitingAccess(false);
      onClose();
    }
  }, [awaitingAccess, currentUser, onClose]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const [pushing, setPushing] = useState(false);
  const [pushSuccess, setPushSuccess] = useState(false);

  if (!isOpen) return null;

  const handleForcePush = async () => {
    if (onForcePushWooSession) {
      setPushing(true);
      try {
        await onForcePushWooSession();
        setPushSuccess(true);
        setTimeout(() => setPushSuccess(false), 3000);
      } catch (err) {
        console.error(err);
      } finally {
        setPushing(false);
      }
    }
  };

  const handleClaim = async () => {
    setError('');
    setClaiming(true);
    try {
      await claimAdmin();
    } catch (err) {
      setError(describeAdminError(err));
    } finally {
      setClaiming(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');

    setLoading(true);
    try {
      // FEAT-0004: no hay registro desde la app; las cuentas las crea el administrador.
      // El modal queda abierto hasta saber si la cuenta está habilitada.
      await login(email, password);
      setAwaitingAccess(true);
    } catch (err: any) {
      const code: string = err?.code ?? '';
      if (code === 'auth/invalid-credential')           setError('Credenciales incorrectas');
      else if (code === 'auth/weak-password')           setError('La contraseña es muy débil (mínimo 6 caracteres)');
      else if (code === 'auth/invalid-email')           setError('El correo no tiene un formato válido');
      else if (code === 'auth/user-not-found')          setError('No existe una cuenta con ese correo');
      else if (code === 'auth/wrong-password')          setError('Contraseña incorrecta');
      else if (code === 'auth/too-many-requests')       setError('Demasiados intentos fallidos. Esperá unos minutos.');
      else if (code === 'auth/network-request-failed')  setError('Sin conexión a internet. Verificá tu red.');
      else if (code === 'auth/operation-not-allowed')   setError('El ingreso con email está deshabilitado en Firebase. Habilitalo en Firebase Console → Authentication → Sign-in method.');
      else if (err?.message?.includes('CONFIGURATION_NOT_FOUND')) setError('Proyecto Firebase no configurado correctamente. Revisá las variables VITE_FIREBASE_* en el .env');
      else {
        console.error('[CloudLogin] Firebase error:', code, err?.message);
        setError(`Error inesperado (${code || 'desconocido'}). Revisá la consola para más detalles.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!email) {
      setError('Escribí tu correo primero');
      return;
    }
    setError('');
    setMsg('');
    try {
      await resetPassword(email);
      setMsg('Correo de recuperación enviado');
    } catch {
      setError('Error al enviar el correo');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-[100] animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-100 p-2.5 rounded-xl text-indigo-600">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800 leading-tight">Cuenta en la Nube</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {currentUser ? 'Conectado' : (authUser ? 'Acceso' : 'Iniciar Sesión')}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {currentUser ? (
            <div className="space-y-5 text-slate-700">
              {/* Usuario info */}
              <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <div className="bg-emerald-100 p-2 rounded-xl text-emerald-600">
                  <Cloud className="w-6 h-6 animate-pulse" />
                </div>
                <div className="text-left flex-1 min-w-0">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Sesión en la Nube</p>
                  <p className="font-black text-slate-800 text-sm truncate">{currentUser.email}</p>
                </div>
              </div>

              {/* Diagnóstico de WooCommerce */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-indigo-500" /> Tiendas en la Nube
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                    Total: {wooSites.length}
                  </span>
                </div>

                {wooSites.length === 0 ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-left space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                      <span>Sin credenciales en la nube</span>
                    </div>
                    <p className="text-[11px] text-amber-700 leading-normal">
                      No hay tiendas WooCommerce sincronizadas en tu perfil. Conectá tu tienda en la PC y hacé clic en el botón de abajo para sincronizarla.
                    </p>
                  </div>
                ) : (
                  <div className="border border-slate-100 rounded-2xl divide-y divide-slate-100 max-h-32 overflow-y-auto">
                    {wooSites.map((site) => {
                      const isActive = site.id === activeSiteId;
                      return (
                        <div key={site.id} className="p-3 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors">
                          <div className="flex flex-col text-left min-w-0 pr-2">
                            <span className="font-bold text-slate-800 truncate">{site.name}</span>
                            <span className="text-[10px] text-slate-400 truncate">{site.url}</span>
                          </div>
                          {isActive ? (
                            <span className="flex-shrink-0 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-black text-[9px] uppercase tracking-wider border border-emerald-200">
                              Activa
                            </span>
                          ) : (
                            <span className="flex-shrink-0 bg-slate-50 text-slate-400 px-2 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-wider border border-slate-200">
                              Guardada
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Botón de Sincronización Forzada */}
              {onForcePushWooSession && (
                <div className="space-y-1">
                  <button
                    onClick={handleForcePush}
                    disabled={pushing}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 border-2 transition-all active:scale-[0.98] ${
                      pushSuccess
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-100 hover:border-indigo-200'
                    }`}
                  >
                    {pushing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                        <span>Subiendo credenciales...</span>
                      </>
                    ) : pushSuccess ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>¡Sincronizado correctamente!</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-4 h-4 text-indigo-600" />
                        <span>Subir Credenciales a la Nube</span>
                      </>
                    )}
                  </button>
                  <p className="text-[9px] text-slate-400 leading-normal px-2">
                    Si estás en la PC, usá este botón para subir tus credenciales locales WooCommerce y que el móvil las herede automáticamente al loguearse.
                  </p>
                </div>
              )}

              {/* Stats Técnicas */}
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100 text-[10px] text-left">
                <div className="space-y-0.5">
                  <span className="text-slate-400 font-bold block">Dispositivo</span>
                  <span className="font-mono text-slate-600 font-black truncate block" title={deviceId}>
                    {deviceId ? `${deviceId.substring(0, 10)}...` : 'N/D'}
                  </span>
                </div>
                <div className="space-y-0.5 pl-2 border-l border-slate-200">
                  <span className="text-slate-400 font-bold block">Productos locales</span>
                  <span className="font-mono text-slate-600 font-black block">
                    {productsCount} item{productsCount !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* FEAT-0004: administración de usuarios (sólo administrador) */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsUsersOpen(true)}
                  className="w-full py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white transition-all active:scale-[0.98]"
                >
                  <Users className="w-4 h-4" />
                  Administrar usuarios
                </button>
              )}

              {/* Botón de Logout */}
              <div className="pt-2 border-t border-slate-100 flex gap-2">
                <button
                  onClick={onClose}
                  className="flex-1 py-3 border border-slate-200 hover:bg-slate-50 rounded-xl font-bold text-xs transition-colors"
                >
                  Cerrar Ventana
                </button>
                <button
                  onClick={async () => { await logout(); onClose(); }}
                  className="flex-1 py-3 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  Cerrar Sesión
                </button>
              </div>
            </div>
          ) : authUser ? (
            <div className="space-y-4 text-slate-700" data-testid="cloud-access-state">
              {error && (
                <div className="bg-red-50 text-red-700 p-3 rounded-xl flex gap-2 items-center text-xs font-bold border border-red-100">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Cuenta</p>
                <p className="font-black text-slate-800 text-sm truncate">{authUser.email}</p>
              </div>

              {access === 'loading' && (
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" /> Verificando acceso…
                </div>
              )}

              {(access === 'not-listed' || access === 'disabled') && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                    <Ban className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    <span>{access === 'disabled' ? 'Cuenta deshabilitada' : 'Cuenta sin acceso'}</span>
                  </div>
                  <p className="text-[11px] text-amber-700 leading-normal">
                    {access === 'disabled'
                      ? 'El administrador deshabilitó esta cuenta. Pedile que la vuelva a habilitar.'
                      : 'Esta cuenta no está habilitada para usar la nube. Pedile acceso al administrador.'}
                  </p>
                </div>
              )}

              {access === 'unclaimed' && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-indigo-800 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                    <span>Todavía no hay administrador</span>
                  </div>
                  <p className="text-[11px] text-indigo-700 leading-normal">
                    El primero que tome el control queda como administrador y es el único que puede crear y habilitar cuentas. Se hace una sola vez.
                  </p>
                  <button
                    type="button"
                    onClick={handleClaim}
                    disabled={claiming}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {claiming ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Ser el administrador
                  </button>
                </div>
              )}

              <button
                onClick={async () => { await logout(); }}
                className="w-full py-3 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl font-bold text-xs transition-colors"
              >
                Cerrar Sesión
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-red-50 text-red-700 p-3 rounded-xl flex gap-2 items-center text-xs font-bold border border-red-100">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}
              {msg && (
                <div className="bg-emerald-50 text-emerald-700 p-3 rounded-xl flex gap-2 items-center text-xs font-bold border border-emerald-100">
                  {msg}
                </div>
              )}

              <div className="space-y-3">
                {/* Email */}
                <div className="relative">
                  <Mail className="w-5 h-5 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Correo electrónico"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-sm text-slate-800 transition-all placeholder-slate-400"
                  />
                </div>

                {/* Contraseña */}
                <div className="relative">
                  <Lock className="w-5 h-5 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Contraseña"
                    className="w-full pl-10 pr-10 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-sm text-slate-800 transition-all placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 transform active:scale-95 transition-all shadow-lg shadow-indigo-200 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {loading
                  ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : 'Ingresar a mi cuenta'
                }
              </button>

              <div className="flex items-center justify-between gap-3 text-xs pt-2">
                <span className="text-[10px] text-slate-400 leading-snug">
                  Las cuentas las crea el administrador.
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="shrink-0 text-slate-400 hover:text-indigo-600 font-bold transition-colors"
                >
                  Olvidé mi contraseña
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      {isUsersOpen && (
        <Suspense fallback={null}>
          <UsersAdminModal onClose={() => setIsUsersOpen(false)} adminSites={wooSites} />
        </Suspense>
      )}
    </div>
  );
};
