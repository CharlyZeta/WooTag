/**
 * FEAT-0004: control de acceso a la nube.
 *
 * Sólo las cuentas cuyo email figura (activo) en la colección `access` pueden
 * leer o escribir su perfil en Firestore. La lista la maneja el administrador
 * desde la app; las reglas de `firestore.rules` son el control real, esta capa
 * sólo refleja el estado en la interfaz.
 */
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { encryptSecret, decryptSecret } from '../utils/crypto';
import type { WooSite } from '../types';

export type AccessRole = 'admin' | 'user';

/**
 * Estado de acceso de la cuenta conectada.
 * - `loading`: verificando.
 * - `admin` / `allowed`: habilitada.
 * - `disabled`: figura en la lista pero el administrador la deshabilitó.
 * - `not-listed`: no figura en la lista.
 * - `unclaimed`: todavía no hay administrador (primer uso tras publicar las reglas).
 * - `unknown`: no se pudo verificar (sin conexión o reglas viejas). No se bloquea:
 *   las reglas de Firestore deciden.
 */
export type AccessStatus = 'loading' | 'admin' | 'allowed' | 'disabled' | 'not-listed' | 'unclaimed' | 'unknown';

export interface AccessEntry {
  email: string;
  role: AccessRole;
  active: boolean;
  createdAt?: Date | null;
  createdBy?: string | null;
  lastSeenAt?: Date | null;
  /** FEAT-0005: ids de las tiendas compartidas que puede usar. */
  sites: string[];
  /**
   * FEAT-0005: si puede conectar tiendas propias además de las asignadas.
   * Las entradas anteriores a FEAT-0005 no lo tienen y cuentan como `true`
   * (así nadie pierde de golpe las tiendas que ya usaba).
   */
  canAddOwnSites: boolean;
}

export const ACCESS_COLLECTION = 'access';
export const SHARED_SITES_COLLECTION = 'sharedSites';
export const BOOTSTRAP_PATH = ['config', 'bootstrap'] as const;
export const ACCESS_CHECK_TIMEOUT_MS = 8000;
export const MIN_PASSWORD_LENGTH = 6;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** ¿El estado deja usar la nube? `unknown` no bloquea: las reglas deciden. */
export const canUseCloud = (status: AccessStatus): boolean =>
  status === 'admin' || status === 'allowed' || status === 'unknown';

const toDate = (value: unknown): Date | null => {
  if (value && typeof (value as Timestamp).toDate === 'function') return (value as Timestamp).toDate();
  return null;
};

export const parseAccessEntry = (email: string, data: Record<string, unknown> | undefined): AccessEntry => ({
  email,
  role: data?.role === 'admin' ? 'admin' : 'user',
  active: data?.active === true,
  createdAt: toDate(data?.createdAt),
  createdBy: typeof data?.createdBy === 'string' ? data.createdBy : null,
  lastSeenAt: toDate(data?.lastSeenAt),
  sites: Array.isArray(data?.sites) ? (data.sites as unknown[]).filter((id): id is string => typeof id === 'string') : [],
  canAddOwnSites: data?.canAddOwnSites !== false,
});

export const statusFromEntry = (entry: AccessEntry): AccessStatus => {
  if (!entry.active) return 'disabled';
  return entry.role === 'admin' ? 'admin' : 'allowed';
};

/**
 * Sigue en vivo el acceso de `email`: si el administrador lo deshabilita o lo
 * quita, el callback recibe el nuevo estado sin recargar la app.
 */
export function watchAccess(
  email: string,
  onStatus: (status: AccessStatus, entry: AccessEntry | null) => void,
): () => void {
  const key = normalizeEmail(email);
  let cancelled = false;
  const emit = (status: AccessStatus, entry: AccessEntry | null = null) => { if (!cancelled) onStatus(status, entry); };

  const unsubscribe = onSnapshot(
    doc(db, ACCESS_COLLECTION, key),
    (snap) => {
      if (snap.exists()) {
        const entry = parseAccessEntry(key, snap.data());
        emit(statusFromEntry(entry), entry);
        return;
      }
      // Un "no existe" sacado de la caché local no es concluyente: se espera al servidor.
      if (snap.metadata.fromCache) return;
      getDoc(doc(db, ...BOOTSTRAP_PATH))
        .then((boot) => emit(boot.exists() ? 'not-listed' : 'unclaimed'))
        .catch(() => emit('unknown'));
    },
    () => emit('unknown'),
  );

  return () => {
    cancelled = true;
    unsubscribe();
  };
}

/** Anota el último ingreso de la cuenta (las reglas sólo dejan tocar `lastSeenAt`). */
export const touchLastSeen = (email: string): Promise<void> =>
  updateDoc(doc(db, ACCESS_COLLECTION, normalizeEmail(email)), { lastSeenAt: serverTimestamp() });

/**
 * Primer administrador: crea su entrada y la marca `config/bootstrap` en un solo
 * lote. Las reglas sólo lo permiten una vez.
 */
export async function claimFirstAdmin(email: string): Promise<void> {
  const key = normalizeEmail(email);
  const batch = writeBatch(db);
  batch.set(doc(db, ACCESS_COLLECTION, key), {
    role: 'admin',
    active: true,
    createdAt: serverTimestamp(),
    createdBy: key,
  });
  batch.set(doc(db, ...BOOTSTRAP_PATH), { claimedAt: serverTimestamp(), by: key });
  await batch.commit();
}

/** Lista de cuentas habilitadas, en vivo (sólo el administrador puede leerla). */
export function subscribeAccessList(
  onList: (entries: AccessEntry[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return onSnapshot(
    collection(db, ACCESS_COLLECTION),
    (snap) => {
      const entries = snap.docs.map((d) => parseAccessEntry(d.id, d.data()));
      entries.sort((a, b) => a.email.localeCompare(b.email));
      onList(entries);
    },
    onError,
  );
}

// Segunda instancia de Firebase, sólo en memoria: crear una cuenta con el SDK web
// inicia sesión con ella, y así no se pisa la sesión del administrador.
const SECONDARY_APP_NAME = 'wootag-user-admin';
let secondaryAuth: Auth | null = null;
function getSecondaryAuth(): Auth {
  if (secondaryAuth) return secondaryAuth;
  const existing = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  const app = existing ?? initializeApp(getApp().options, SECONDARY_APP_NAME);
  secondaryAuth = initializeAuth(app, { persistence: inMemoryPersistence });
  return secondaryAuth;
}

export interface CreateUserResult {
  /** false si el email ya tenía cuenta: se habilita con su contraseña de siempre. */
  created: boolean;
}

/**
 * Crea la cuenta (email + contraseña) y la habilita en `access`. Si el email ya
 * tenía cuenta en Firebase, sólo la habilita.
 */
export interface NewAccountOptions {
  role: AccessRole;
  /** FEAT-0005: ids de tiendas ya publicadas en `sharedSites`. */
  sites?: string[];
  canAddOwnSites?: boolean;
}

export async function createUserAccount(
  email: string,
  password: string,
  options: NewAccountOptions,
  adminEmail: string,
): Promise<CreateUserResult> {
  const { role, sites = [], canAddOwnSites = false } = options;
  const key = normalizeEmail(email);
  let created = true;
  const second = getSecondaryAuth();
  try {
    await createUserWithEmailAndPassword(second, key, password);
  } catch (err) {
    if ((err as { code?: string })?.code !== 'auth/email-already-in-use') throw err;
    created = false;
  } finally {
    await signOut(second).catch(() => undefined);
  }
  await setDoc(doc(db, ACCESS_COLLECTION, key), {
    role,
    active: true,
    createdAt: serverTimestamp(),
    createdBy: normalizeEmail(adminEmail),
    sites,
    canAddOwnSites,
  });
  return { created };
}

export const updateAccessEntry = (
  email: string,
  patch: { role?: AccessRole; active?: boolean; sites?: string[]; canAddOwnSites?: boolean },
): Promise<void> =>
  updateDoc(doc(db, ACCESS_COLLECTION, normalizeEmail(email)), patch);

/** Quita la cuenta de la lista. La cuenta de Firebase sigue existiendo, pero sin acceso. */
export const removeAccessEntry = (email: string): Promise<void> =>
  deleteDoc(doc(db, ACCESS_COLLECTION, normalizeEmail(email)));

export const sendPasswordChangeEmail = (email: string): Promise<void> =>
  sendPasswordResetEmail(auth, normalizeEmail(email));

// ─── FEAT-0005: tiendas compartidas ──────────────────────────────────────────
// Cada tienda que el administrador asigna se guarda una sola vez en
// `sharedSites/{siteId}` (mismo id que en su perfil). Las claves van ofuscadas
// con el id (igual que en los perfiles: no es confidencialidad, el control real
// son las reglas, que sólo dejan leerla a las cuentas activas que la tienen).

/** Publica (o refresca) una tienda del administrador para poder asignarla. */
export async function publishSharedSite(site: WooSite, adminEmail: string): Promise<void> {
  await setDoc(doc(db, SHARED_SITES_COLLECTION, site.id), {
    name: site.name,
    url: site.url,
    consumerKey: await encryptSecret(site.consumerKey, site.id),
    consumerSecret: await encryptSecret(site.consumerSecret, site.id),
    updatedAt: serverTimestamp(),
    updatedBy: normalizeEmail(adminEmail),
  });
}

/**
 * Cambia las tiendas de una cuenta: publica las que se agregan (con las claves
 * actuales del administrador), guarda la lista y borra de `sharedSites` las que
 * ya no usa nadie.
 */
export async function assignSites(params: {
  email: string;
  siteIds: string[];
  adminSites: WooSite[];
  entries: AccessEntry[];
  adminEmail: string;
}): Promise<void> {
  const { email, siteIds, adminSites, entries, adminEmail } = params;
  const key = normalizeEmail(email);
  const previous = entries.find((e) => e.email === key)?.sites ?? [];
  for (const id of siteIds) {
    const site = adminSites.find((s) => s.id === id);
    if (site) await publishSharedSite(site, adminEmail);
  }
  await updateAccessEntry(key, { sites: siteIds });
  const stillUsed = new Set(entries.filter((e) => e.email !== key).flatMap((e) => e.sites));
  for (const id of previous) {
    if (!siteIds.includes(id) && !stillUsed.has(id)) {
      await deleteDoc(doc(db, SHARED_SITES_COLLECTION, id)).catch(() => undefined);
    }
  }
}

/**
 * Sigue en vivo las tiendas asignadas. `onSites` recibe las que se pudieron leer
 * (ya descifradas) y `ready` en `true` cuando cada id respondió al menos una vez.
 */
export function subscribeSharedSites(
  siteIds: string[],
  onSites: (sites: WooSite[], ready: boolean) => void,
): () => void {
  if (siteIds.length === 0) {
    onSites([], true);
    return () => undefined;
  }
  let cancelled = false;
  const found = new Map<string, WooSite | null>();
  const emit = () => {
    if (cancelled) return;
    const sites = siteIds.map((id) => found.get(id)).filter((s): s is WooSite => Boolean(s));
    onSites(sites, siteIds.every((id) => found.has(id)));
  };
  const unsubscribers = siteIds.map((id) =>
    onSnapshot(
      doc(db, SHARED_SITES_COLLECTION, id),
      (snap) => {
        if (!snap.exists()) {
          found.set(id, null);
          emit();
          return;
        }
        const data = snap.data() as Record<string, string>;
        Promise.all([decryptSecret(data.consumerKey, id), decryptSecret(data.consumerSecret, id)])
          .then(([consumerKey, consumerSecret]) => {
            found.set(id, {
              id,
              name: data.name || data.url,
              url: data.url,
              consumerKey,
              consumerSecret,
              lastUsed: 0,
            });
            emit();
          })
          .catch(() => { found.set(id, null); emit(); });
      },
      () => { found.set(id, null); emit(); },
    ),
  );
  return () => {
    cancelled = true;
    unsubscribers.forEach((u) => u());
  };
}

/** Mensaje en castellano para los errores de Firebase del panel de usuarios. */
export function describeAdminError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email': return 'El correo no tiene un formato válido.';
    case 'auth/weak-password': return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Firebase no deja crear cuentas: en la consola, Authentication → Settings → User actions, tildá "Enable create (sign-up)".';
    case 'auth/network-request-failed': return 'Sin conexión a internet.';
    case 'auth/too-many-requests': return 'Demasiados intentos. Esperá unos minutos.';
    case 'permission-denied': return 'Firestore rechazó el cambio: revisá que estén publicadas las reglas nuevas.';
    default: return `No se pudo completar (${code || 'error desconocido'}).`;
  }
}
