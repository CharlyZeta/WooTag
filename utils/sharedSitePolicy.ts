/**
 * FEAT-0005: qué hacer con la sesión de WooCommerce cuando cambian las tiendas
 * asignadas por el administrador o el permiso de usar tiendas propias.
 *
 * Función pura: `App.tsx` la consulta cada vez que cambia algo y aplica el resultado.
 */
import type { WooSite } from '../types';

export type SitePolicyAction =
  | { type: 'none' }
  | { type: 'disconnect' }
  | { type: 'connect'; site: WooSite };

export interface SitePolicyInput {
  /** Tienda de la sesión activa (o `null` si no hay sesión). */
  sessionSiteId: string | null;
  hasSession: boolean;
  sharedSites: WooSite[];
  /** Ids que eran compartidos antes de este cambio (para detectar una tienda quitada). */
  previousSharedIds: ReadonlySet<string>;
  ownSites: WooSite[];
  canAddOwnSites: boolean;
  /** Tienda elegida la última vez (perfil o `localStorage`). */
  preferredSiteId: string | null;
}

export function decideSiteAction(input: SitePolicyInput): SitePolicyAction {
  const { sessionSiteId, hasSession, sharedSites, previousSharedIds, ownSites, canAddOwnSites, preferredSiteId } = input;
  const sharedIds = new Set(sharedSites.map((s) => s.id));

  if (hasSession) {
    if (sessionSiteId && sharedIds.has(sessionSiteId)) return { type: 'none' };
    // Le quitaron la tienda compartida que estaba usando.
    if (sessionSiteId && previousSharedIds.has(sessionSiteId)) return { type: 'disconnect' };
    // Sin permiso, sólo valen las asignadas.
    if (!canAddOwnSites) return { type: 'disconnect' };
    return { type: 'none' };
  }

  // Sin sesión: conectar sola a una asignada si no hay tiendas propias que usar.
  if (sharedSites.length > 0 && (!canAddOwnSites || ownSites.length === 0)) {
    const site = sharedSites.find((s) => s.id === preferredSiteId) ?? sharedSites[0];
    return { type: 'connect', site };
  }
  return { type: 'none' };
}

/** Tiendas que la cuenta ve en "Mis Tiendas": primero las asignadas. */
export function visibleSites(sharedSites: WooSite[], ownSites: WooSite[], canAddOwnSites: boolean): WooSite[] {
  if (!canAddOwnSites) return sharedSites;
  const sharedIds = new Set(sharedSites.map((s) => s.id));
  return [...sharedSites, ...ownSites.filter((s) => !sharedIds.has(s.id))];
}
