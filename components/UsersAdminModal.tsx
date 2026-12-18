import React, { useEffect, useState } from 'react';
import { X, Users, Mail, Lock, Eye, EyeOff, UserPlus, AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, KeyRound, Trash2, Power } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AccessEntry,
  AccessRole,
  MIN_PASSWORD_LENGTH,
  createUserAccount,
  describeAdminError,
  normalizeEmail,
  removeAccessEntry,
  sendPasswordChangeEmail,
  subscribeAccessList,
  updateAccessEntry,
} from '../services/accessControl';

/**
 * FEAT-0004: panel del administrador para crear cuentas (email + contraseña),
 * habilitarlas, deshabilitarlas y ver cuántas hay y cuándo entraron por última vez.
 */

const formatDate = (date?: Date | null): string =>
  date
    ? date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—';

interface Props {
  onClose: () => void;
}

const UsersAdminModal: React.FC<Props> = ({ onClose }) => {
  const { authUser } = useAuth();
  const myEmail = normalizeEmail(authUser?.email ?? '');

  const [entries, setEntries] = useState<AccessEntry[] | null>(null);
  const [listError, setListError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AccessRole>('user');
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  useEffect(() => subscribeAccessList(
    list => { setEntries(list); setListError(''); },
    err => setListError(describeAdminError(err)),
  ), []);

  const report = (ok: string) => { setError(''); setMsg(ok); };
  const fail = (err: unknown) => { setMsg(''); setError(describeAdminError(err)); };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const key = normalizeEmail(email);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (entries?.some(entry => entry.email === key)) {
      setError('Ese correo ya está en la lista.');
      return;
    }
    setCreating(true);
    try {
      const { created } = await createUserAccount(key, password, role, myEmail);
      report(created
        ? `Cuenta creada: ${key}. Pasale el correo y la contraseña.`
        : `${key} ya tenía cuenta: quedó habilitado con su contraseña de siempre.`);
      setEmail('');
      setPassword('');
      setRole('user');
    } catch (err) {
      fail(err);
    } finally {
      setCreating(false);
    }
  };

  const run = async (target: string, action: () => Promise<void>, ok: string) => {
    setBusyEmail(target);
    try {
      await action();
      report(ok);
    } catch (err) {
      fail(err);
    } finally {
      setBusyEmail(null);
      setConfirmRemove(null);
    }
  };

  const total = entries?.length ?? 0;
  const activeCount = entries?.filter(entry => entry.active).length ?? 0;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[110]" role="dialog" aria-label="Administrar usuarios">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-slate-900 p-2.5 rounded-xl text-white">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800 leading-tight">Usuarios</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest" data-testid="users-count">
                {entries === null ? 'Cargando…' : `${total} cuenta${total !== 1 ? 's' : ''} · ${activeCount} activa${activeCount !== 1 ? 's' : ''}`}
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Alta */}
          <form onSubmit={handleCreate} className="space-y-3 bg-slate-50 border border-slate-100 rounded-2xl p-4">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-indigo-500" /> Nueva cuenta
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="Correo"
                  aria-label="Correo de la cuenta nueva"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border-2 border-slate-200 rounded-xl focus:border-indigo-500 outline-none font-bold text-sm text-slate-800"
                />
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={`Contraseña (mín. ${MIN_PASSWORD_LENGTH})`}
                  aria-label="Contraseña de la cuenta nueva"
                  autoComplete="new-password"
                  className="w-full pl-9 pr-9 py-2.5 bg-white border-2 border-slate-200 rounded-xl focus:border-indigo-500 outline-none font-bold text-sm text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                Rol
                <select
                  value={role}
                  onChange={e => setRole(e.target.value as AccessRole)}
                  className="bg-white border-2 border-slate-200 rounded-lg px-2 py-1 text-xs font-bold"
                >
                  <option value="user">Usuario</option>
                  <option value="admin">Administrador</option>
                </select>
              </label>
              <button
                type="submit"
                disabled={creating}
                className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs flex items-center gap-2 disabled:opacity-70"
              >
                {creating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                Crear cuenta
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="bg-red-50 text-red-700 p-3 rounded-xl flex gap-2 items-center text-xs font-bold border border-red-100">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
            </div>
          )}
          {msg && (
            <div role="status" className="bg-emerald-50 text-emerald-700 p-3 rounded-xl flex gap-2 items-center text-xs font-bold border border-emerald-100">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {msg}
            </div>
          )}

          {/* Lista */}
          {listError ? (
            <div className="bg-red-50 text-red-700 p-3 rounded-xl text-xs font-bold border border-red-100">{listError}</div>
          ) : entries === null ? (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" /> Cargando cuentas…
            </div>
          ) : (
            <ul className="border border-slate-100 rounded-2xl divide-y divide-slate-100" aria-label="Cuentas">
              {entries.map(entry => {
                const isMe = entry.email === myEmail;
                const busy = busyEmail === entry.email;
                return (
                  <li key={entry.email} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-800 truncate">{entry.email}</span>
                        {entry.role === 'admin' && (
                          <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded-full font-black text-[9px] uppercase tracking-wider flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Admin
                          </span>
                        )}
                        <span className={`px-1.5 py-0.5 rounded-full font-black text-[9px] uppercase tracking-wider border ${entry.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                          {entry.active ? 'Activa' : 'Deshabilitada'}
                        </span>
                        {isMe && <span className="text-[9px] font-bold text-slate-400">(vos)</span>}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Alta: {formatDate(entry.createdAt)} · Último ingreso: {formatDate(entry.lastSeenAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {busy && <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(entry.email, () => sendPasswordChangeEmail(entry.email), `Le enviamos a ${entry.email} un correo para cambiar la contraseña.`)}
                        title="Enviar correo para cambiar la contraseña"
                        aria-label={`Enviar cambio de contraseña a ${entry.email}`}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      {!isMe && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(
                              entry.email,
                              () => updateAccessEntry(entry.email, { role: entry.role === 'admin' ? 'user' : 'admin' }),
                              entry.role === 'admin' ? `${entry.email} ya no es administrador.` : `${entry.email} ahora es administrador.`,
                            )}
                            title={entry.role === 'admin' ? 'Quitar administrador' : 'Hacer administrador'}
                            aria-label={`${entry.role === 'admin' ? 'Quitar administrador a' : 'Hacer administrador a'} ${entry.email}`}
                            className={`p-2 rounded-lg hover:bg-slate-100 ${entry.role === 'admin' ? 'text-slate-900' : 'text-slate-400'}`}
                          >
                            <ShieldCheck className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(
                              entry.email,
                              () => updateAccessEntry(entry.email, { active: !entry.active }),
                              entry.active ? `${entry.email} quedó deshabilitada.` : `${entry.email} quedó habilitada.`,
                            )}
                            title={entry.active ? 'Deshabilitar' : 'Habilitar'}
                            aria-label={`${entry.active ? 'Deshabilitar' : 'Habilitar'} ${entry.email}`}
                            className={`p-2 rounded-lg hover:bg-slate-100 ${entry.active ? 'text-emerald-600' : 'text-slate-400'}`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          {confirmRemove === entry.email ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => run(entry.email, () => removeAccessEntry(entry.email), `${entry.email} se quitó de la lista.`)}
                              className="px-2 py-1.5 rounded-lg bg-red-600 text-white font-black text-[10px]"
                            >
                              ¿Quitar?
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRemove(entry.email)}
                              title="Quitar de la lista"
                              aria-label={`Quitar ${entry.email}`}
                              className="p-2 rounded-lg text-red-400 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-[10px] text-slate-400 leading-normal">
            Deshabilitar o quitar una cuenta le corta el acceso a la nube al instante. La cuenta sigue existiendo en Firebase: para borrarla del todo, entrá a la consola de Firebase → Authentication → Users.
          </p>
        </div>
      </div>
    </div>
  );
};

export default UsersAdminModal;
