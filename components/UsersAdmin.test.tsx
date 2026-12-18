/**
 * UsersAdmin.test.tsx — FEAT-0004: login sin registro propio, estados de acceso
 * en "Cuenta en la Nube" y panel "Administrar usuarios".
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const authState: Record<string, unknown> = {};
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => authState }));

let listCallback: ((list: unknown[]) => void) | null = null;
const mockCreate = vi.fn();
const mockUpdate = vi.fn(() => Promise.resolve());
const mockRemove = vi.fn(() => Promise.resolve());
const mockPublish = vi.fn(() => Promise.resolve());
const mockAssign = vi.fn(() => Promise.resolve());
vi.mock('../services/accessControl', () => ({
  MIN_PASSWORD_LENGTH: 6,
  normalizeEmail: (e: string) => e.trim().toLowerCase(),
  describeAdminError: (e: { code?: string }) => `ERR ${e?.code ?? ''}`,
  subscribeAccessList: (cb: (list: unknown[]) => void) => { listCallback = cb; return () => undefined; },
  createUserAccount: (...args: unknown[]) => mockCreate(...args),
  updateAccessEntry: (...args: unknown[]) => (mockUpdate as any)(...args),
  removeAccessEntry: (...args: unknown[]) => (mockRemove as any)(...args),
  sendPasswordChangeEmail: () => Promise.resolve(),
  publishSharedSite: (...args: unknown[]) => (mockPublish as any)(...args),
  assignSites: (...args: unknown[]) => (mockAssign as any)(...args),
}));

import { CloudLoginModal } from './CloudLoginModal';
import UsersAdminModal from './UsersAdminModal';

const setAuth = (patch: Record<string, unknown>) => {
  for (const k of Object.keys(authState)) delete authState[k];
  Object.assign(authState, {
    currentUser: null, authUser: null, access: 'loading', isAdmin: false,
    login: vi.fn(() => Promise.resolve()), logout: vi.fn(() => Promise.resolve()),
    resetPassword: vi.fn(), claimAdmin: vi.fn(() => Promise.resolve()),
  }, patch);
};

beforeEach(() => {
  vi.clearAllMocks();
  listCallback = null;
  setAuth({});
});

describe('FEAT-0004 — Cuenta en la Nube', () => {
  it('feat-0004-ac001: el login no ofrece crear una cuenta', () => {
    render(<CloudLoginModal isOpen onClose={() => undefined} />);
    expect(screen.queryByText(/Crear una cuenta/i)).toBeNull();
    expect(screen.getByText(/Las cuentas las crea el administrador/)).toBeTruthy();
    expect(screen.getByText('Ingresar a mi cuenta')).toBeTruthy();
  });

  it('feat-0004-ac003: cuenta sin acceso muestra el aviso y deja cerrar sesión', () => {
    const user = { email: 'ana@test.com' };
    setAuth({ authUser: user, access: 'not-listed' });
    render(<CloudLoginModal isOpen onClose={() => undefined} />);
    expect(screen.getByText('Cuenta sin acceso')).toBeTruthy();
    fireEvent.click(screen.getByText('Cerrar Sesión'));
    expect(authState.logout).toHaveBeenCalled();
  });

  it('feat-0004-ac002: sin administrador, ofrece tomar el control', async () => {
    setAuth({ authUser: { email: 'boss@test.com' }, access: 'unclaimed' });
    render(<CloudLoginModal isOpen onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Ser el administrador'));
    await waitFor(() => expect(authState.claimAdmin).toHaveBeenCalled());
  });

  it('feat-0004-ac004: sólo el administrador ve "Administrar usuarios"', () => {
    const user = { email: 'ana@test.com' };
    setAuth({ authUser: user, currentUser: user, access: 'allowed' });
    const { unmount } = render(<CloudLoginModal isOpen onClose={() => undefined} />);
    expect(screen.queryByText('Administrar usuarios')).toBeNull();
    unmount();
    setAuth({ authUser: user, currentUser: user, access: 'admin', isAdmin: true });
    render(<CloudLoginModal isOpen onClose={() => undefined} />);
    expect(screen.getByText('Administrar usuarios')).toBeTruthy();
  });
});

describe('FEAT-0004 — panel de usuarios', () => {
  const entries = [
    { email: 'boss@test.com', role: 'admin', active: true, createdAt: null, lastSeenAt: new Date('2026-12-18T10:00:00Z'), sites: [], canAddOwnSites: true },
    { email: 'ana@test.com', role: 'user', active: false, createdAt: null, lastSeenAt: null, sites: ['s1'], canAddOwnSites: false },
  ];
  const adminSites = [
    { id: 's1', name: 'Dual', url: 'https://dual', consumerKey: 'ck1', consumerSecret: 'cs1', lastUsed: 0 },
    { id: 's2', name: 'Outlet', url: 'https://outlet', consumerKey: 'ck2', consumerSecret: 'cs2', lastUsed: 0 },
  ];

  const open = () => {
    setAuth({ authUser: { email: 'Boss@test.com' }, access: 'admin', isAdmin: true });
    render(<UsersAdminModal onClose={() => undefined} adminSites={adminSites} />);
    expect(listCallback).not.toBeNull();
  };

  it('feat-0004-ac006: muestra cuántas cuentas hay y cuántas activas', async () => {
    open();
    listCallback?.(entries);
    await waitFor(() => expect(screen.getByTestId('users-count').textContent).toBe('2 cuentas · 1 activa'));
    expect(screen.getByText('ana@test.com')).toBeTruthy();
    expect(screen.getByText('Deshabilitada')).toBeTruthy();
  });

  it('feat-0004-br004: el administrador no puede deshabilitarse ni quitarse a sí mismo', async () => {
    open();
    listCallback?.(entries);
    await waitFor(() => screen.getByText('ana@test.com'));
    expect(screen.queryByLabelText('Deshabilitar boss@test.com')).toBeNull();
    expect(screen.queryByLabelText('Quitar boss@test.com')).toBeNull();
    expect(screen.getByLabelText('Habilitar ana@test.com')).toBeTruthy();
  });

  it('feat-0004-ac005: habilitar y quitar (con confirmación) una cuenta', async () => {
    open();
    listCallback?.(entries);
    await waitFor(() => screen.getByText('ana@test.com'));
    fireEvent.click(screen.getByLabelText('Habilitar ana@test.com'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('ana@test.com', { active: true }));
    fireEvent.click(screen.getByLabelText('Quitar ana@test.com'));
    expect(mockRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('¿Quitar?'));
    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith('ana@test.com'));
  });

  it('feat-0004-ac004: crea una cuenta con email, contraseña y rol', async () => {
    mockCreate.mockResolvedValueOnce({ created: true });
    open();
    listCallback?.(entries);
    fireEvent.change(screen.getByLabelText('Correo de la cuenta nueva'), { target: { value: 'Nuevo@Test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña de la cuenta nueva'), { target: { value: 'clave123' } });
    fireEvent.click(screen.getByText('Crear cuenta'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith('nuevo@test.com', 'clave123', { role: 'user', sites: [], canAddOwnSites: false }, 'boss@test.com'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Cuenta creada: nuevo@test.com/));
  });

  it('rechaza una contraseña corta sin llamar a Firebase', () => {
    open();
    fireEvent.change(screen.getByLabelText('Correo de la cuenta nueva'), { target: { value: 'x@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña de la cuenta nueva'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Crear cuenta'));
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/al menos 6/);
  });

  it('no crea un email que ya está en la lista', () => {
    open();
    listCallback?.(entries);
    fireEvent.change(screen.getByLabelText('Correo de la cuenta nueva'), { target: { value: 'ANA@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña de la cuenta nueva'), { target: { value: 'clave123' } });
    fireEvent.click(screen.getByText('Crear cuenta'));
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/ya está en la lista/);
  });

  it('feat-0005-ac001: al crear, publica las tiendas tildadas y las asigna con el permiso elegido', async () => {
    mockCreate.mockResolvedValueOnce({ created: true });
    open();
    listCallback?.(entries);
    fireEvent.change(screen.getByLabelText('Correo de la cuenta nueva'), { target: { value: 'caja@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña de la cuenta nueva'), { target: { value: 'clave123' } });
    fireEvent.click(screen.getByLabelText('Outlet'));
    fireEvent.click(screen.getByLabelText('Puede usar otras tiendas (conectar las suyas)'));
    fireEvent.click(screen.getByText('Crear cuenta'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith('caja@test.com', 'clave123', { role: 'user', sites: ['s2'], canAddOwnSites: true }, 'boss@test.com'));
    expect(mockPublish).toHaveBeenCalledWith(adminSites[1], 'boss@test.com');
  });

  it('feat-0005-ac002: cada fila resume sus tiendas y deja cambiarlas', async () => {
    open();
    listCallback?.(entries);
    await waitFor(() => expect(screen.getByTestId('sites-ana@test.com').textContent).toBe('Tiendas: Dual'));
    expect(screen.queryByLabelText('Tiendas de boss@test.com')).toBeNull();
    fireEvent.click(screen.getByLabelText('Tiendas de ana@test.com'));
    // [0] = alta de cuenta nueva, [1] = editor de la fila.
    fireEvent.click(screen.getAllByLabelText('Outlet')[1]);
    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith(expect.objectContaining({
      email: 'ana@test.com', siteIds: ['s1', 's2'], adminEmail: 'boss@test.com',
    })));
    fireEvent.click(screen.getAllByLabelText('Puede usar otras tiendas (conectar las suyas)')[1]);
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('ana@test.com', { canAddOwnSites: true }));
  });

  it('feat-0005-br004: al abrir el panel refresca las tiendas compartidas en uso', async () => {
    open();
    listCallback?.(entries);
    await waitFor(() => expect(mockPublish).toHaveBeenCalledWith(adminSites[0], 'boss@test.com'));
    expect(mockPublish).not.toHaveBeenCalledWith(adminSites[1], 'boss@test.com');
  });
});
