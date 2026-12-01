import { describe, it, expect } from 'vitest';
import { resolveStatsScope } from '@/lib/dt/statsScope';

describe('resolveStatsScope', () => {
  it('hors DT : UL de session, ulId demandé ignoré', () => {
    expect(resolveStatsScope({ roles: ['ADMIN'], ulId: 'ul-1', dtId: null }, 'ul-2')).toEqual({ ok: true, dt: false, ulId: 'ul-1' });
  });

  it('hors DT sans UL exploitable : périmètre vide', () => {
    expect(resolveStatsScope({ roles: ['ADMIN'], ulId: 'default' })).toMatchObject({ ok: false, empty: true });
    expect(resolveStatsScope({ roles: ['ADMIN'] })).toMatchObject({ ok: false, empty: true });
  });

  const dt = { roles: ['DT'], ulId: 'ul-dt', dtId: 'dt-1', dtUlIds: ['a', 'b', 'ul-dt'] };

  it('DT active : toutes les UL de session', () => {
    expect(resolveStatsScope(dt)).toEqual({ ok: true, dt: true, ulIds: ['a', 'b', 'ul-dt'] });
  });

  it('DT active : restriction à une UL de la liste, 400 hors liste', () => {
    expect(resolveStatsScope(dt, 'b')).toEqual({ ok: true, dt: true, ulIds: ['b'] });
    expect(resolveStatsScope(dt, 'z')).toMatchObject({ ok: false, status: 400 });
  });

  it('DT active : 403 sans rôle DT ou INACTIF', () => {
    expect(resolveStatsScope({ ...dt, roles: ['CHVL'] })).toMatchObject({ ok: false, status: 403 });
    expect(resolveStatsScope({ ...dt, roles: ['DT', 'INACTIF'] })).toMatchObject({ ok: false, status: 403 });
  });

  it('DT active sans UL : périmètre vide', () => {
    expect(resolveStatsScope({ ...dt, dtUlIds: [] })).toMatchObject({ ok: false, empty: true });
  });
});
