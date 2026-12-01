/**
 * `resolveDriverScope` : périmètre d'un chauffeur face à un véhicule propre d'une DT (CAP-8).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const execute = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ db: { execute } }));

import { resolveDriverScope } from '@/lib/dt/driverScope';

const BACKING = 'ul-dt-dt-1';

describe('resolveDriverScope', () => {
    beforeEach(() => {
        execute.mockReset();
        // Seule l'UL d'appui est reconnue comme telle.
        execute.mockImplementation(async ({ args }: { args: string[] }) => ({ rows: args[0] === BACKING ? [{ dtId: 'dt-1' }] : [] }));
    });

    it('même UL : dedans, rôles inchangés, sans requête', async () => {
        const roles = ['ADMIN', 'CHVL'];
        expect(await resolveDriverScope(roles, 'ul-a', 'ul-a')).toEqual({ outside: false, roles, viaDtDriver: false });
        expect(execute).not.toHaveBeenCalled();
    });

    it('chauffeur d\'une autre UL sur un véhicule de la DT : dedans via l\'exception', async () => {
        expect(await resolveDriverScope(['CHVL'], 'ul-x', BACKING)).toEqual({ outside: false, roles: ['CHVL'], viaDtDriver: true });
    });

    it('ADMIN + CHVL : rôles réduits aux rôles de chauffeur', async () => {
        const scope = await resolveDriverScope(['ADMIN', 'RESP_VEHICULE', 'CHVL'], 'ul-a', BACKING);
        expect(scope.viaDtDriver).toBe(true);
        expect(scope.roles).toEqual(['CHVL']);
    });

    it('véhicule d\'une autre UL (pas une UL d\'appui) : dehors', async () => {
        expect((await resolveDriverScope(['CHVL'], 'ul-a', 'ul-b')).outside).toBe(true);
    });

    it('rôle sans chauffeur : dehors, sans requête', async () => {
        expect((await resolveDriverScope(['ADMIN', 'DT'], 'ul-a', BACKING)).outside).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });

    it.each([[''], ['default'], [undefined], [null]])('UL de session %j : dehors sans requête', async (ulId) => {
        expect((await resolveDriverScope(['CHVL'], ulId, BACKING)).outside).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });

    it('INACTIF : dans le périmètre mais le blocage reste dans les rôles retournés', async () => {
        const scope = await resolveDriverScope(['CHVL', 'INACTIF'], 'ul-a', BACKING);
        expect(scope.outside).toBe(false);
        expect(scope.roles).toEqual(['CHVL', 'INACTIF']);
    });

    it('SUPER_ADMIN : jamais dehors', async () => {
        expect((await resolveDriverScope(['SUPER_ADMIN'], 'ul-a', BACKING)).outside).toBe(false);
    });
});
