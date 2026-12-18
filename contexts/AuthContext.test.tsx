/**
 * AuthContext.test.tsx — Tests para el contexto de autenticación Firebase
 *
 * Cubre:
 * 1. Estado inicial: currentUser null, loading true hasta que onAuthStateChanged resuelve
 * 2. login: delega a signInWithEmailAndPassword
 * 3. register: ya no existe (FEAT-0004: las cuentas las crea el administrador)
 * 4. logout: delega a signOut
 * 5. resetPassword: delega a sendPasswordResetEmail
 * 6. currentUser: se actualiza cuando onAuthStateChanged dispara con usuario
 * 7. FEAT-0004: currentUser sólo si la cuenta está habilitada en `access`
 *
 * Se mockea firebase/auth y ../services/firebase para evitar instancias reales.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';

// ─── Mocks ────────────────────────────────────────────────────────────────────

// Guardamos la referencia del callback para dispararlo manualmente en los tests
let authStateCallback: ((user: any) => void) | null = null;

const mockSignIn = vi.fn();
const mockCreateUser = vi.fn();
const mockSignOut = vi.fn();
const mockSendPasswordReset = vi.fn();

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: any, callback: (user: any) => void) => {
    authStateCallback = callback;
    // Retorna una función de cancelación
    return () => { authStateCallback = null; };
  },
  signInWithEmailAndPassword: (...args: any[]) => mockSignIn(...args),
  createUserWithEmailAndPassword: (...args: any[]) => mockCreateUser(...args),
  signOut: (...args: any[]) => mockSignOut(...args),
  sendPasswordResetEmail: (...args: any[]) => mockSendPasswordReset(...args),
}));

vi.mock('../services/firebase', () => ({
  auth: { name: 'mock-auth' },
}));

// FEAT-0004: el estado de acceso se controla a mano desde cada test.
let accessCallback: ((status: string, entry?: unknown) => void) | null = null;
const mockWatchAccess = vi.fn((_email: string, cb: (status: string, entry?: unknown) => void) => {
  accessCallback = cb;
  return () => { accessCallback = null; };
});
const mockTouchLastSeen = vi.fn(() => Promise.resolve());
const mockClaimFirstAdmin = vi.fn(() => Promise.resolve());

vi.mock('../services/accessControl', () => ({
  ACCESS_CHECK_TIMEOUT_MS: 8000,
  canUseCloud: (status: string) => status === 'admin' || status === 'allowed' || status === 'unknown',
  watchAccess: (email: string, cb: (status: string, entry?: unknown) => void) => mockWatchAccess(email, cb),
  touchLastSeen: (email: string) => (mockTouchLastSeen as any)(email),
  claimFirstAdmin: (email: string) => (mockClaimFirstAdmin as any)(email),
}));

import { AuthProvider, useAuth } from './AuthContext';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Componente auxiliar que expone el contexto para testear */
const TestConsumer: React.FC = () => {
  const { currentUser, authUser, access, accessEntry, isAdmin, loading } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{currentUser?.email ?? 'null'}</span>
      <span data-testid="auth-user">{authUser?.email ?? 'null'}</span>
      <span data-testid="access">{access}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="sites">{accessEntry?.sites.join(',') ?? 'none'}</span>
    </div>
  );
};

function renderWithAuth() {
  return render(
    <AuthProvider>
      <TestConsumer />
    </AuthProvider>
  );
}

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  authStateCallback = null;
  accessCallback = null;
});

// ─── 1. Estado inicial y loading ──────────────────────────────────────────────

describe('AuthProvider — estado inicial', () => {
  it('inicia con loading=true y sin usuario', () => {
    renderWithAuth();
    // Mientras authStateCallback no se invoca, loading queda en true
    // y el contenido de children no se renderiza ({!loading && children})
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('pasa a loading=false y usuario null cuando onAuthStateChanged dispara con null', async () => {
    renderWithAuth();

    act(() => {
      authStateCallback?.(null);
    });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
      expect(screen.getByTestId('user').textContent).toBe('null');
    });
  });

  it('actualiza currentUser cuando onAuthStateChanged dispara con un usuario', async () => {
    renderWithAuth();

    const mockUser = { email: 'test@example.com', uid: 'abc123' };

    act(() => {
      authStateCallback?.(mockUser);
    });
    await waitFor(() => expect(accessCallback).not.toBeNull());
    act(() => { accessCallback?.('allowed'); });

    await waitFor(() => {
      expect(screen.getByTestId('user').textContent).toBe('test@example.com');
    });
  });
});

// ─── 1b. FEAT-0004: acceso habilitado por el administrador ────────────────────

describe('AuthProvider — FEAT-0004 acceso por lista', () => {
  const login = async (status: string) => {
    renderWithAuth();
    act(() => { authStateCallback?.({ email: 'Ana@Test.com', uid: 'u1' }); });
    await waitFor(() => expect(accessCallback).not.toBeNull());
    act(() => { accessCallback?.(status); });
    await waitFor(() => expect(screen.getByTestId('access').textContent).toBe(status));
  };

  it('feat-0004-ac003: una cuenta que no está en la lista no tiene nube (currentUser null)', async () => {
    await login('not-listed');
    expect(screen.getByTestId('user').textContent).toBe('null');
    expect(screen.getByTestId('auth-user').textContent).toBe('Ana@Test.com');
    expect(mockTouchLastSeen).not.toHaveBeenCalled();
  });

  it('feat-0004-ac003: una cuenta deshabilitada no tiene nube', async () => {
    await login('disabled');
    expect(screen.getByTestId('user').textContent).toBe('null');
  });

  it('feat-0004-ac004: el administrador tiene nube, isAdmin y se anota su último ingreso', async () => {
    await login('admin');
    expect(screen.getByTestId('user').textContent).toBe('Ana@Test.com');
    expect(screen.getByTestId('admin').textContent).toBe('true');
    expect(mockTouchLastSeen).toHaveBeenCalledWith('Ana@Test.com');
  });

  it('feat-0005-ac003: expone la entrada de acceso (tiendas asignadas) y la actualiza en vivo', async () => {
    await login('allowed');
    expect(screen.getByTestId('sites').textContent).toBe('none');
    act(() => { accessCallback?.('allowed', { email: 'ana@test.com', role: 'user', active: true, sites: ['s1', 's2'], canAddOwnSites: false }); });
    await waitFor(() => expect(screen.getByTestId('sites').textContent).toBe('s1,s2'));
  });

  it('feat-0004-ac005: deshabilitar la cuenta en vivo corta la nube sin recargar', async () => {
    await login('allowed');
    expect(screen.getByTestId('user').textContent).toBe('Ana@Test.com');
    act(() => { accessCallback?.('disabled'); });
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('null'));
  });

  it('feat-0004-br005: si no se puede verificar (unknown) no se bloquea: deciden las reglas', async () => {
    await login('unknown');
    expect(screen.getByTestId('user').textContent).toBe('Ana@Test.com');
    expect(screen.getByTestId('admin').textContent).toBe('false');
  });

  it('feat-0004-br005: si la verificación no responde, a los 8 s pasa a unknown y muestra la app', async () => {
    vi.useFakeTimers();
    try {
      renderWithAuth();
      act(() => { authStateCallback?.({ email: 'lenta@test.com', uid: 'u2' }); });
      expect(screen.queryByTestId('loading')).toBeNull();
      act(() => { vi.advanceTimersByTime(8000); });
      expect(screen.getByTestId('access').textContent).toBe('unknown');
      expect(screen.getByTestId('user').textContent).toBe('lenta@test.com');
    } finally {
      vi.useRealTimers();
    }
  });
});

// ─── 2. Métodos de autenticación ──────────────────────────────────────────────

describe('AuthProvider — métodos de autenticación', () => {
  /** Helper: renderiza y resuelve el estado inicial */
  async function setup() {
    let ctxRef: ReturnType<typeof useAuth> | null = null;

    const Capturer: React.FC = () => {
      ctxRef = useAuth();
      return null;
    };

    render(
      <AuthProvider>
        <Capturer />
      </AuthProvider>
    );

    // Resolver el estado inicial
    act(() => { authStateCallback?.(null); });
    await waitFor(() => expect(ctxRef?.loading).toBe(false));

    return ctxRef!;
  }

  it('login: llama a signInWithEmailAndPassword con email y password', async () => {
    mockSignIn.mockResolvedValueOnce({ user: { email: 'a@b.com' } });
    const ctx = await setup();

    await ctx.login('a@b.com', 'secret123');

    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(mockSignIn).toHaveBeenCalledWith(
      { name: 'mock-auth' },
      'a@b.com',
      'secret123'
    );
  });

  it('feat-0004-ac001: no expone registro propio (las cuentas las crea el administrador)', async () => {
    const ctx = await setup();

    expect((ctx as unknown as Record<string, unknown>).register).toBeUndefined();
    expect(mockCreateUser).not.toHaveBeenCalled();
  });

  it('logout: llama a signOut con la instancia de auth', async () => {
    mockSignOut.mockResolvedValueOnce(undefined);
    const ctx = await setup();

    await ctx.logout();

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ name: 'mock-auth' });
  });

  it('resetPassword: llama a sendPasswordResetEmail con email', async () => {
    mockSendPasswordReset.mockResolvedValueOnce(undefined);
    const ctx = await setup();

    await ctx.resetPassword('recuperar@test.com');

    expect(mockSendPasswordReset).toHaveBeenCalledTimes(1);
    expect(mockSendPasswordReset).toHaveBeenCalledWith(
      { name: 'mock-auth' },
      'recuperar@test.com'
    );
  });

  it('login: propaga el error cuando las credenciales son inválidas', async () => {
    const authError = Object.assign(new Error('Invalid credentials'), {
      code: 'auth/invalid-credential',
    });
    mockSignIn.mockRejectedValueOnce(authError);
    const ctx = await setup();

    await expect(ctx.login('x@y.com', 'wrong')).rejects.toThrow('Invalid credentials');
  });
});
