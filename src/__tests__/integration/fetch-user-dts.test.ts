/**
 * Tests d'intégration — fetchUserDTs (DT sélectionnables d'un compte) et fetchUserULs (dtId / dtCode).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { fetchUserDTs, fetchUserULs, fetchDtUlIds, type DTEntry } from '@/lib/user-uls';
import type { Client } from '@libsql/client';
import { db, seedUser, seedRoles, seedUserRole, seedUniteLocale, seedUserUL, seedDirectionTerritoriale, seedDtBackingUl } from './setup';

beforeEach(async () => {
    await seedRoles(['SUPER_ADMIN', 'ADMIN', 'CHVL', 'DT', 'INACTIF']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    await seedUniteLocale({ id: 'ul-18', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-17', name: 'Paris 17', slug: 'paris-17', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-lyon', name: 'Lyon', slug: 'lyon', dtId: 'dt-dt-69' });
    await seedUniteLocale({ id: 'ul-nodt', name: 'Sans DT', slug: 'sans-dt' });
    await seedUser({ id: 'u1', email: 'u1@test.com', name: 'U1' });
    // Une DT n'est sélectionnable que si son UL d'appui existe.
    await seedDtBackingUl('dt-dt-75');
    await seedDtBackingUl('dt-dt-69');
});

describe('fetchUserDTs', () => {
    it('DT portée par le CSV d\'une UL : une entrée, UL porteuse', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['CHVL', 'DT'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([
            { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-18' },
        ]);
    });

    it('rattachement principal d\'abord pour l\'UL d\'appui', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-17', isHome: false, roles: ['DT'] });
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['DT'] });
        const dts = (await fetchUserDTs(db, 'u1', false)) as DTEntry[];
        expect(dts).toHaveLength(1);
        expect(dts[0].ulId).toBe('ul-18');
    });

    it('rôle DT global (CSV d\'UL vide) : DT de chaque UL rattachée', async () => {
        await seedUserRole('u1', 'DT');
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: null });
        await seedUserUL({ userId: 'u1', ulId: 'ul-lyon', isHome: false, roles: null });
        const dts = (await fetchUserDTs(db, 'u1', false)) as DTEntry[];
        expect(dts.map(d => d.id)).toEqual(['dt-dt-69', 'dt-dt-75']);
    });

    it('un CSV d\'UL non vide sans DT l\'emporte sur le rôle global', async () => {
        await seedUserRole('u1', 'DT');
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['CHVL'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
    });

    it('UL sans DT, ou compte sans rôle DT : aucune entrée', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-nodt', isHome: true, roles: ['DT'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: false, roles: ['CHVL'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
    });

    it('compte INACTIF : aucune DT, même avec le rôle DT', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['DT', 'INACTIF'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
        expect(await fetchUserDTs(db, 'u1', true)).toEqual([]);
    });

    it('INACTIF sur une UL de rattachement SANS DT : aucune DT, même avec DT sur une autre UL', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-nodt', isHome: true, roles: ['INACTIF'] });
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: false, roles: ['DT'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
        expect(await fetchUserDTs(db, 'u1', true)).toEqual([]);
    });

    it('erreur de lecture : null (et non « aucune DT »)', async () => {
        const failing = { execute: async () => { throw new Error('panne'); } } as unknown as Client;
        expect(await fetchUserDTs(failing, 'u1', false)).toBeNull();
    });

    it('SUPER_ADMIN : toutes les DT ayant une UL, ses propres UL d\'abord pour l\'appui', async () => {
        await seedDirectionTerritoriale({ id: 'dt-vide', name: 'DT vide', slug: 'vide' });
        await seedUserUL({ userId: 'u1', ulId: 'ul-17', isHome: true, roles: ['SUPER_ADMIN'] });
        const dts = (await fetchUserDTs(db, 'u1', true)) as DTEntry[];
        expect(dts.map(d => d.id)).toEqual(['dt-dt-69', 'dt-dt-75']);
        expect(dts.find(d => d.id === 'dt-dt-75')?.ulId).toBe('ul-17');
        expect(dts.find(d => d.id === 'dt-dt-69')?.ulId).toBe('ul-lyon');
    });
});

describe('fetchUserULs — DT', () => {
    it('expose dtId et dtCode (nom de la DT)', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['CHVL'] });
        await seedUserUL({ userId: 'u1', ulId: 'ul-nodt', isHome: false, roles: ['CHVL'] });
        const uls = await fetchUserULs('u1', db);
        const byId = Object.fromEntries(uls.map(u => [u.id, u]));
        expect(byId['ul-18'].dtId).toBe('dt-dt-75');
        expect(byId['ul-18'].dtCode).toBe('DT 75');
        expect(byId['ul-nodt'].dtId).toBeNull();
        expect(byId['ul-nodt'].dtCode).toBeNull();
    });
});

describe('UL d\'appui des DT', () => {
    beforeEach(async () => {
        await seedDtBackingUl('dt-dt-vide');
        await seedDirectionTerritoriale({ id: 'dt-dt-vide', name: 'DT vide', slug: 'dt-vide' });
    });

    it('fetchDtUlIds : UL de la DT, UL d\'appui comprise, jamais celles d\'une autre DT', async () => {
        const ids = (await fetchDtUlIds(db, 'dt-dt-75')) as string[];
        expect([...ids].sort()).toEqual(['ul-17', 'ul-18', 'ul-dt-dt-75']);
        expect(await fetchDtUlIds(db, 'dt-inconnue')).toEqual([]);
    });

    it('fetchDtUlIds : null sur erreur de lecture', async () => {
        const broken = { execute: async () => { throw new Error('boom'); } } as unknown as Client;
        expect(await fetchDtUlIds(broken, 'dt-dt-75')).toBeNull();
    });

    it('SUPER_ADMIN : une DT qui n\'a que son UL d\'appui n\'est pas proposée ; l\'UL d\'appui n\'est jamais l\'UL porteuse', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['SUPER_ADMIN'] });
        const dts = (await fetchUserDTs(db, 'u1', true)) as DTEntry[];
        expect(dts.map(d => d.id)).toEqual(['dt-dt-69', 'dt-dt-75']);
        expect(dts.find(d => d.id === 'dt-dt-69')!.ulId).toBe('ul-lyon');
        expect(dts.find(d => d.id === 'dt-dt-75')!.ulId).toBe('ul-18');
    });

    it('fetchUserULs : n\'expose jamais l\'UL d\'appui (aucune ligne UserUL dessus)', async () => {
        await seedUserUL({ userId: 'u1', ulId: 'ul-18', isHome: true, roles: ['DT'] });
        expect((await fetchUserULs('u1', db)).map(u => u.id)).toEqual(['ul-18']);
    });
});

describe("DT sans UL d'appui", () => {
    it("une DT dont l'UL d'appui n'existe pas (migration non passée) n'est pas sélectionnable, porteur DT comme SUPER_ADMIN", async () => {
        await seedDirectionTerritoriale({ id: 'dt-dt-13', name: 'DT 13', slug: 'dt-13' });
        await seedUniteLocale({ id: 'ul-marseille', name: 'Marseille', slug: 'marseille', dtId: 'dt-dt-13' });
        await seedUserUL({ userId: 'u1', ulId: 'ul-marseille', isHome: true, roles: ['DT'] });
        expect(await fetchUserDTs(db, 'u1', false)).toEqual([]);
        const all = (await fetchUserDTs(db, 'u1', true)) as DTEntry[];
        expect(all.map(d => d.id)).not.toContain('dt-dt-13');
    });

    it('fetchDtUlIds : liste vide pour une DT sans UL', async () => {
        await seedDirectionTerritoriale({ id: 'dt-dt-13', name: 'DT 13', slug: 'dt-13' });
        expect(await fetchDtUlIds(db, 'dt-dt-13')).toEqual([]);
    });
});
