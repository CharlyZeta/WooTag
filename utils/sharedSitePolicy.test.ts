/**
 * FEAT-0005: decisión de sesión cuando cambian las tiendas asignadas.
 */
import { describe, it, expect } from 'vitest';
import { decideSiteAction, visibleSites, type SitePolicyInput } from './sharedSitePolicy';
import type { WooSite } from '../types';

const site = (id: string): WooSite => ({ id, name: id, url: `https://${id}`, consumerKey: 'k', consumerSecret: 's', lastUsed: 0 });
const base: SitePolicyInput = {
  sessionSiteId: null,
  hasSession: false,
  sharedSites: [],
  previousSharedIds: new Set(),
  ownSites: [],
  canAddOwnSites: false,
  preferredSiteId: null,
};

describe('FEAT-0005 — decideSiteAction', () => {
  it('feat-0005-ac003: sin sesión y sin tiendas propias, conecta a la asignada preferida', () => {
    expect(decideSiteAction({ ...base, sharedSites: [site('a'), site('b')], preferredSiteId: 'b' })).toEqual({ type: 'connect', site: site('b') });
    expect(decideSiteAction({ ...base, sharedSites: [site('a'), site('b')] })).toEqual({ type: 'connect', site: site('a') });
  });

  it('con permiso y tiendas propias, no conecta sola a una asignada', () => {
    expect(decideSiteAction({ ...base, canAddOwnSites: true, ownSites: [site('mia')], sharedSites: [site('a')] })).toEqual({ type: 'none' });
  });

  it('feat-0005-ac004: si le quitan la tienda que usa, se desconecta', () => {
    expect(decideSiteAction({
      ...base, hasSession: true, sessionSiteId: 'a', canAddOwnSites: true, previousSharedIds: new Set(['a']),
    })).toEqual({ type: 'disconnect' });
  });

  it('feat-0005-br002: sin permiso, una sesión con una tienda propia se corta', () => {
    expect(decideSiteAction({ ...base, hasSession: true, sessionSiteId: 'mia', ownSites: [site('mia')] })).toEqual({ type: 'disconnect' });
  });

  it('con permiso, una tienda propia sigue', () => {
    expect(decideSiteAction({ ...base, hasSession: true, sessionSiteId: 'mia', canAddOwnSites: true, ownSites: [site('mia')] })).toEqual({ type: 'none' });
  });

  it('una sesión con una tienda asignada vigente sigue', () => {
    expect(decideSiteAction({ ...base, hasSession: true, sessionSiteId: 'a', sharedSites: [site('a')] })).toEqual({ type: 'none' });
  });

  it('sin tiendas asignadas ni sesión no hace nada', () => {
    expect(decideSiteAction(base)).toEqual({ type: 'none' });
  });
});

describe('FEAT-0005 — visibleSites', () => {
  it('feat-0005-br002: sin permiso sólo se ven las asignadas', () => {
    expect(visibleSites([site('a')], [site('mia')], false).map(s => s.id)).toEqual(['a']);
  });

  it('con permiso, primero las asignadas y después las propias sin repetir', () => {
    expect(visibleSites([site('a')], [site('a'), site('mia')], true).map(s => s.id)).toEqual(['a', 'mia']);
  });
});
