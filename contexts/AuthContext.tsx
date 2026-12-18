import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  AccessEntry,
  AccessStatus,
  ACCESS_CHECK_TIMEOUT_MS,
  canUseCloud,
  claimFirstAdmin,
  touchLastSeen,
  watchAccess,
} from '../services/accessControl';

interface AuthContextType {
  /**
   * Cuenta con acceso a la nube. Es `null` si no hay sesión o si la cuenta no
   * está habilitada por el administrador (FEAT-0004): toda la sincronización
   * de la app depende de este valor.
   */
  currentUser: User | null;
  /** Cuenta de Firebase con sesión iniciada, esté habilitada o no. */
  authUser: User | null;
  access: AccessStatus;
  /** Entrada de `access` de la cuenta (tiendas asignadas, permisos). FEAT-0005. */
  accessEntry: AccessEntry | null;
  isAdmin: boolean;
  loading: boolean;
  login: (email: string, pass: string) => Promise<unknown>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  claimAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  // El estado se guarda junto con el email al que corresponde: si cambia la
  // cuenta, el estado anterior no se aplica a la nueva ni por un instante.
  const [accessState, setAccessState] = useState<{ email: string | null; status: AccessStatus; entry?: AccessEntry | null }>({ email: null, status: 'loading' });
  // La app se muestra recién cuando se sabe si hay sesión y si está habilitada,
  // para no arrancar sin nube y después "loguearse" sola.
  const [ready, setReady] = useState(false);
  const touchedRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setAuthUser(user);
      setAuthResolved(true);
    });
    return unsubscribe;
  }, []);

  const email = authUser?.email ?? null;
  const access: AccessStatus = authUser && accessState.email === email ? accessState.status : 'loading';

  useEffect(() => {
    if (!authResolved) return;
    if (!authUser) {
      setAccessState({ email: null, status: 'loading' });
      touchedRef.current = null;
      setReady(true);
      return;
    }
    if (!email) {
      // Cuenta sin email (no debería pasar con email/contraseña): no hay forma de autorizarla.
      setAccessState({ email: null, status: 'not-listed' });
      setReady(true);
      return;
    }
    setAccessState({ email, status: 'loading' });
    const timeout = setTimeout(() => {
      setAccessState(prev => (prev.email === email && prev.status === 'loading' ? { email, status: 'unknown' } : prev));
      setReady(true);
    }, ACCESS_CHECK_TIMEOUT_MS);
    const unsubscribe = watchAccess(email, (status, entry) => {
      clearTimeout(timeout);
      setAccessState({ email, status, entry });
      setReady(true);
      if ((status === 'admin' || status === 'allowed') && touchedRef.current !== email) {
        touchedRef.current = email;
        touchLastSeen(email).catch(() => undefined);
      }
    });
    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [authResolved, authUser, email]);

  const login = (loginEmail: string, pass: string) => signInWithEmailAndPassword(auth, loginEmail, pass);
  const logout = () => signOut(auth);
  const resetPassword = (resetEmail: string) => sendPasswordResetEmail(auth, resetEmail);
  const claimAdmin = async () => {
    if (!email) throw new Error('Sin sesión');
    await claimFirstAdmin(email);
  };

  const value: AuthContextType = {
    currentUser: authUser && canUseCloud(access) ? authUser : null,
    authUser,
    access,
    accessEntry: authUser && accessState.email === email ? accessState.entry ?? null : null,
    isAdmin: Boolean(authUser) && access === 'admin',
    loading: !ready,
    login,
    logout,
    resetPassword,
    claimAdmin,
  };

  return (
    <AuthContext.Provider value={value}>
      {ready && children}
    </AuthContext.Provider>
  );
};
