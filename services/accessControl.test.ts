/**
 * accessControl.test.ts — FEAT-0004: lista de cuentas habilitadas.
 *
 * Se mockean firebase/app, firebase/auth, firebase/firestore y ./firebase.
 * Las reglas reales se verificaron aparte contra el emulador de Firestore
 * (ver contracts/FEAT-0004.md); acá se prueba lo que hace la app.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDoc = vi.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') }));
const mockCollection = vi.fn((_db: unknown, name: string) => ({ path: name }));
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn(() => Promise.resolve());
const mockUpdateDoc = vi.fn(() => Promise.resolve());
const mockDeleteDoc = vi.fn(() => Promise.resolve());
const mockOnSnapshot = vi.fn();
const batchSet = vi.fn();
const batchCommit = vi.fn(() => Promise.resolve());

vi.mock('firebase/firestore', () => ({
  doc: (...args: unknown[]) => (mockDoc as any)(...args),
  collection: (...args: unknown[]) => (mockCollection as any)(...args),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  setDoc: (...args: unknown[]) => (mockSetDoc as any)(...args),
  updateDoc: (...args: unknown[]) => (mockUpdateDoc as any)(...args),
  deleteDoc: (...args: unknown[]) => (mockDeleteDoc as any)(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  serverTimestamp: () => 'SERVER_TS',
  writeBatch: () => ({ set: batchSet, commit: batchCommit }),
}));

const mockCreateUser = vi.fn();
const mockSignOut = vi.fn(() => Promise.resolve());
const mockSendReset = vi.fn(() => Promise.resolve());
const mockInitializeAuth = vi.fn(() => ({ name: 'secondary-auth' }));
const mockInitializeApp = vi.fn(() => ({ name: 'wootag-user-admin' }));

vi.mock('firebase/app', () => ({
  getApp: () => ({ options: { apiKey: 'k', projectId: 'p' } }),
  getApps: () => [],
  initializeApp: (...args: unknown[]) => (mockInitializeApp as any)(...args),
}));

vi.mock('firebase/auth', () => ({
  initializeAuth: (...args: unknown[]) => (mockInitializeAuth as any)(...args),
  inMemoryPersistence: 'MEMORY',
  createUserWithEmailAndPassword: (...args: unknown[]) => mockCreateUser(...args),
  signOut: (...args: unknown[]) => (mockSignOut as any)(...args),
  sendPasswordResetEmail: (...args: unknown[]) => (mockSendReset as any)(...args),
}));

vi.mock('./firebase', () => ({ auth: { name: 'main-auth' }, db: { name: 'db' } }));

import {
  canUseCloud,
  claimFirstAdmin,
  createUserAccount,
  describeAdminError,
  normalizeEmail,
  parseAccessEntry,
  removeAccessEntry,
  sendPasswordChangeEmail,
  statusFromEntry,
  subscribeAccessList,
  touchLastSeen,
  updateAccessEntry,
  watchAccess,
} from './accessControl';

const snap = (data: Record<string, unknown> | null, fromCache = false) => ({
  exists: () => data !== null,
  data: () => data ?? undefined,
  metadata: { fromCache },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('FEAT-0004 — reglas de estado', () => {
  it('feat-0004-br001: el email se normaliza a minúsculas y sin espacios', () => {
    expect(normalizeEmail('  Ana@Dual.COM ')).toBe('ana@dual.com');
  });

  it('feat-0004-br002: sólo admin, allowed y unknown pueden usar la nube', () => {
    expect(canUseCloud('admin')).toBe(true);
    expect(canUseCloud('allowed')).toBe(true);
    expect(canUseCloud('unknown')).toBe(true);
    for (const s of ['loading', 'disabled', 'not-listed', 'unclaimed'] as const) {
      expect(canUseCloud(s)).toBe(false);
    }
  });

  it('feat-0004-br003: una entrada sin active=true cuenta como deshabilitada y un rol raro como usuario', () => {
    const entry = parseAccessEntry('x@y.com', { role: 'root' });
    expect(entry.role).toBe('user');
    expect(entry.active).toBe(false);
    expect(statusFromEntry(entry)).toBe('disabled');
    expect(statusFromEntry(parseAccessEntry('a@b.com', { role: 'admin', active: true }))).toBe('admin');
    expect(statusFromEntry(parseAccessEntry('a@b.com', { role: 'user', active: true }))).toBe('allowed');
  });

  it('convierte los Timestamp de Firestore a Date', () => {
    const when = new Date('2026-12-18T10:00:00Z');
    const entry = parseAccessEntry('a@b.com', { role: 'user', active: true, lastSeenAt: { toDate: () => when } });
    expect(entry.lastSeenAt).toEqual(when);
    expect(entry.createdAt).toBeNull();
  });
});

describe('FEAT-0004 — watchAccess', () => {
  const start = () => {
    const statuses: string[] = [];
    let next: (s: unknown) => void = () => undefined;
    let error: (e: unknown) => void = () => undefined;
    mockOnSnapshot.mockImplementationOnce((_ref, onNext, onError) => {
      next = onNext; error = onError;
      return () => undefined;
    });
    const stop = watchAccess('Ana@Dual.com', s => statuses.push(s));
    return { statuses, next: (s: unknown) => next(s), error: (e: unknown) => error(e), stop };
  };

  it('mira el documento access/{email en minúsculas}', () => {
    start();
    expect(mockDoc).toHaveBeenCalledWith({ name: 'db' }, 'access', 'ana@dual.com');
  });

  it('feat-0004-ac003: entrada activa → allowed; deshabilitada → disabled', () => {
    const w = start();
    w.next(snap({ role: 'user', active: true }));
    w.next(snap({ role: 'user', active: false }));
    expect(w.statuses).toEqual(['allowed', 'disabled']);
  });

  it('feat-0004-af01: sin entrada y con administrador asignado → not-listed', async () => {
    mockGetDoc.mockResolvedValueOnce(snap({ claimedAt: 1 }));
    const w = start();
    w.next(snap(null));
    await vi.waitFor(() => expect(w.statuses).toEqual(['not-listed']));
    expect(mockDoc).toHaveBeenCalledWith({ name: 'db' }, 'config', 'bootstrap');
  });

  it('feat-0004-af02: sin entrada y sin administrador → unclaimed', async () => {
    mockGetDoc.mockResolvedValueOnce(snap(null));
    const w = start();
    w.next(snap(null));
    await vi.waitFor(() => expect(w.statuses).toEqual(['unclaimed']));
  });

  it('un "no existe" de la caché local no decide nada', () => {
    const w = start();
    w.next(snap(null, true));
    expect(w.statuses).toEqual([]);
    expect(mockGetDoc).not.toHaveBeenCalled();
  });

  it('feat-0004-br005: un error (reglas viejas, sin conexión) → unknown', () => {
    const w = start();
    w.error({ code: 'permission-denied' });
    expect(w.statuses).toEqual(['unknown']);
  });

  it('después de cancelar no emite más', () => {
    const w = start();
    w.stop();
    w.next(snap({ role: 'user', active: true }));
    expect(w.statuses).toEqual([]);
  });
});

describe('FEAT-0004 — acciones', () => {
  it('feat-0004-ac002: claimFirstAdmin crea la entrada admin y config/bootstrap en un solo lote', async () => {
    await claimFirstAdmin('Boss@Dual.com');
    expect(batchSet).toHaveBeenCalledTimes(2);
    expect(batchSet.mock.calls[0][0]).toEqual({ path: 'access/boss@dual.com' });
    expect(batchSet.mock.calls[0][1]).toMatchObject({ role: 'admin', active: true });
    expect(batchSet.mock.calls[1][0]).toEqual({ path: 'config/bootstrap' });
    expect(batchCommit).toHaveBeenCalledTimes(1);
  });

  it('feat-0004-ac004: crear cuenta usa una instancia aparte en memoria y no toca la sesión del admin', async () => {
    mockCreateUser.mockResolvedValueOnce({ user: { uid: 'n1' } });
    const result = await createUserAccount('Nuevo@Dual.com', 'clave123', 'user', 'Boss@Dual.com');

    expect(result).toEqual({ created: true });
    expect(mockInitializeApp).toHaveBeenCalledWith({ apiKey: 'k', projectId: 'p' }, 'wootag-user-admin');
    expect(mockInitializeAuth).toHaveBeenCalledWith({ name: 'wootag-user-admin' }, { persistence: 'MEMORY' });
    expect(mockCreateUser).toHaveBeenCalledWith({ name: 'secondary-auth' }, 'nuevo@dual.com', 'clave123');
    expect(mockSignOut).toHaveBeenCalledWith({ name: 'secondary-auth' });
    expect(mockSignOut).not.toHaveBeenCalledWith({ name: 'main-auth' });
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'access/nuevo@dual.com' },
      { role: 'user', active: true, createdAt: 'SERVER_TS', createdBy: 'boss@dual.com' },
    );
  });

  it('feat-0004-af03: si el email ya tenía cuenta, sólo la habilita', async () => {
    mockCreateUser.mockRejectedValueOnce({ code: 'auth/email-already-in-use' });
    const result = await createUserAccount('viejo@dual.com', 'clave123', 'admin', 'boss@dual.com');
    expect(result).toEqual({ created: false });
    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'access/viejo@dual.com' },
      expect.objectContaining({ role: 'admin', active: true }),
    );
  });

  it('otro error al crear la cuenta no habilita nada', async () => {
    mockCreateUser.mockRejectedValueOnce({ code: 'auth/weak-password' });
    await expect(createUserAccount('x@dual.com', '123', 'user', 'boss@dual.com')).rejects.toMatchObject({ code: 'auth/weak-password' });
    expect(mockSetDoc).not.toHaveBeenCalled();
  });

  it('actualizar, quitar, último ingreso y correo de contraseña', async () => {
    await updateAccessEntry('A@b.com', { active: false });
    expect(mockUpdateDoc).toHaveBeenCalledWith({ path: 'access/a@b.com' }, { active: false });
    await touchLastSeen('A@b.com');
    expect(mockUpdateDoc).toHaveBeenLastCalledWith({ path: 'access/a@b.com' }, { lastSeenAt: 'SERVER_TS' });
    await removeAccessEntry('A@b.com');
    expect(mockDeleteDoc).toHaveBeenCalledWith({ path: 'access/a@b.com' });
    await sendPasswordChangeEmail('A@b.com');
    expect(mockSendReset).toHaveBeenCalledWith({ name: 'main-auth' }, 'a@b.com');
  });

  it('feat-0004-ac006: la lista llega ordenada por email', () => {
    const got: string[][] = [];
    mockOnSnapshot.mockImplementationOnce((_ref, onNext) => {
      onNext({ docs: [
        { id: 'zeta@d.com', data: () => ({ role: 'user', active: true }) },
        { id: 'alfa@d.com', data: () => ({ role: 'admin', active: true }) },
      ] });
      return () => undefined;
    });
    subscribeAccessList(list => got.push(list.map(e => e.email)), () => undefined);
    expect(mockCollection).toHaveBeenCalledWith({ name: 'db' }, 'access');
    expect(got).toEqual([['alfa@d.com', 'zeta@d.com']]);
  });

  it('describe en castellano los errores frecuentes', () => {
    expect(describeAdminError({ code: 'auth/admin-restricted-operation' })).toMatch(/Enable create \(sign-up\)/);
    expect(describeAdminError({ code: 'permission-denied' })).toMatch(/reglas/);
    expect(describeAdminError({})).toMatch(/error desconocido/);
  });
});
