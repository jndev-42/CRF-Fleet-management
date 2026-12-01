/**
 * `getBackingDtId`, `findDtHolderIds`, `findDtRecipientIds`, `findHomeUlIds` — base réelle.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});

import { getBackingDtId } from '@/lib/dt/backing';
import { findDtHolderIds, findDtRecipientIds, findHomeUlIds } from '@/lib/dt/recipients';
import { fetchUserDTs } from '@/lib/user-uls';
import {
    db, seedRoles, seedUser, seedUserRole, seedUserUL, seedUniteLocale, seedDirectionTerritoriale, seedDtBackingUl,
} from './setup';

async function user(id: string, ulId: string, csv: string[] | null, globals: string[] = [], isHome = true) {
    await seedUser({ id, email: `${id}@dev.local`, name: id });
    for (const r of globals) await seedUserRole(id, r);
    await seedUserUL({ userId: id, ulId, isHome, roles: csv });
}

beforeEach(async () => {
    await seedRoles();
    await seedRoles(['DT']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    await seedUniteLocale({ id: 'ul-a', name: 'UL A', slug: 'ul-a', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-x', name: 'UL X', slug: 'ul-x', dtId: 'dt-dt-69' });
    await seedDtBackingUl('dt-dt-75');
});

describe('getBackingDtId', () => {
    it('renvoie la DT d\'une UL d\'appui, null sinon', async () => {
        expect(await getBackingDtId('ul-dt-dt-75')).toBe('dt-dt-75');
        expect(await getBackingDtId('ul-a')).toBeNull();
        expect(await getBackingDtId('inconnue')).toBeNull();
    });
    it.each([[''], ['default'], [undefined], [null], [42]])('valeur %j : null sans requête', async (v) => {
        expect(await getBackingDtId(v)).toBeNull();
    });
});

describe('findDtHolderIds', () => {
    it('CSV de l\'UL prioritaire sur les rôles globaux ; rôle global DT avec rattachement dans la DT', async () => {
        await user('csv', 'ul-a', ['DT']);
        await user('global', 'ul-a', null, ['DT']);
        await user('csvOverridesGlobal', 'ul-a', ['CHVL'], ['DT']);
        await user('other', 'ul-x', ['DT']);
        expect((await findDtHolderIds('dt-dt-75')).sort()).toEqual(['csv', 'global']);
    });

    it('INACTIF / GUEST (UL de rattachement principale ou global) exclus', async () => {
        await user('blockedCsv', 'ul-a', ['DT', 'INACTIF']);
        await user('blockedGuest', 'ul-a', ['DT', 'GUEST']);
        await user('blockedGlobal', 'ul-a', ['DT'], ['INACTIF']);
        await user('blockedHome', 'ul-x', ['INACTIF'], [], true);
        await seedUserUL({ userId: 'blockedHome', ulId: 'ul-a', isHome: false, roles: ['DT'] });
        await user('ok', 'ul-a', ['DT']);
        expect(await findDtHolderIds('dt-dt-75')).toEqual(['ok']);
    });

    it('parité avec fetchUserDTs : sont porteurs ceux qui y voient la DT', async () => {
        await user('csv', 'ul-a', ['DT']);
        await user('global', 'ul-a', null, ['DT']);
        await user('none', 'ul-a', ['CHVL']);
        for (const id of ['csv', 'global', 'none']) {
            const dts = await fetchUserDTs(db, id, false);
            const sees = (dts ?? []).some(d => d.id === 'dt-dt-75');
            expect((await findDtHolderIds('dt-dt-75')).includes(id)).toBe(sees);
        }
    });

    it('DT sans rattachement : liste vide', async () => {
        expect(await findDtHolderIds('dt-dt-69')).toEqual([]);
    });
});

describe('findDtRecipientIds', () => {
    it('porteurs si présents, sinon SUPER_ADMIN actifs avec avertissement', async () => {
        await user('boss', 'ul-x', ['SUPER_ADMIN'], ['SUPER_ADMIN']);
        await user('bossOff', 'ul-x', ['SUPER_ADMIN'], ['SUPER_ADMIN', 'INACTIF']);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(await findDtRecipientIds('dt-dt-75')).toEqual(['boss']);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
        await user('holder', 'ul-a', ['DT']);
        expect(await findDtRecipientIds('dt-dt-75')).toEqual(['holder']);
    });
});

describe('findHomeUlIds', () => {
    it('liste vide : aucune requête, résultat vide', async () => {
        expect((await findHomeUlIds([])).size).toBe(0);
    });
    it('UL principale d\'abord, à défaut n\'importe quelle UL, sinon absent', async () => {
        await user('home', 'ul-a', ['CHVL']);
        await seedUserUL({ userId: 'home', ulId: 'ul-x', isHome: false, roles: ['CHVL'] });
        await user('nohome', 'ul-x', ['CHVL'], [], false);
        await seedUser({ id: 'noul', email: 'noul@dev.local', name: 'n' });
        const map = await findHomeUlIds(['home', 'nohome', 'noul']);
        expect(map.get('home')).toBe('ul-a');
        expect(map.get('nohome')).toBe('ul-x');
        expect(map.has('noul')).toBe(false);
    });
});
