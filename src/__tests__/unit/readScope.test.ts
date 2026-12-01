/**
 * `shareDt` / `isOutsideUlForRead` : lecture de la fiche d'un véhicule en vue globale.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const execute = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ db: { execute } }));

import { shareDt, isOutsideUlForRead } from '@/lib/dt/readScope';

describe('shareDt', () => {
    beforeEach(() => { execute.mockReset(); });

    it('vrai si la requête trouve une DT commune', async () => {
        execute.mockResolvedValue({ rows: [{ 1: 1 }] });
        expect(await shareDt('ul-a', 'ul-b')).toBe(true);
    });
    it('faux si aucune DT commune', async () => {
        execute.mockResolvedValue({ rows: [] });
        expect(await shareDt('ul-a', 'ul-c')).toBe(false);
    });
    it('faux sans interroger la base pour un id non textuel', async () => {
        expect(await shareDt(undefined, 'ul-b')).toBe(false);
        expect(await shareDt('ul-a', null)).toBe(false);
        expect(execute).not.toHaveBeenCalled();
    });
});

describe('isOutsideUlForRead', () => {
    beforeEach(() => { execute.mockReset(); });

    it('même UL : dedans, sans requête', async () => {
        expect(await isOutsideUlForRead(['CHVL'], 'ul-a', 'ul-a')).toBe(false);
        expect(execute).not.toHaveBeenCalled();
    });
    it('chauffeur, même DT : dedans', async () => {
        execute.mockResolvedValue({ rows: [{ 1: 1 }] });
        expect(await isOutsideUlForRead(['CHVL'], 'ul-a', 'ul-b')).toBe(false);
    });
    it('chauffeur, autre DT : dehors', async () => {
        execute.mockResolvedValue({ rows: [] });
        expect(await isOutsideUlForRead(['CHVPSP'], 'ul-a', 'ul-c')).toBe(true);
    });
    it('porteur DT, même DT : dedans', async () => {
        execute.mockResolvedValue({ rows: [{ 1: 1 }] });
        expect(await isOutsideUlForRead(['DT'], 'ul-a', 'ul-b')).toBe(false);
    });
    it.each([[''], ['default'], [undefined], [null], [42]])('UL de session %j : dehors sans requête', async (ulId) => {
        expect(await isOutsideUlForRead(['CHVL'], ulId, 'ul-b')).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });
    it('INACTIF : dehors sans requête', async () => {
        expect(await isOutsideUlForRead(['CHVL', 'INACTIF'], 'ul-a', 'ul-b')).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });
    it('rôle ni chauffeur ni DT : dehors sans requête', async () => {
        expect(await isOutsideUlForRead(['ADMIN'], 'ul-a', 'ul-b')).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });
    it('UL d\'appui d\'une DT (la requête renvoie un dtId) : lisible par un chauffeur de n\'importe quelle UL', async () => {
        execute.mockResolvedValue({ rows: [{ dtId: 'dt-1' }] });
        expect(await isOutsideUlForRead(['CHVL'], 'ul-x', 'ul-dt-dt-1')).toBe(false);
    });
    it('UL d\'appui : un rôle sans chauffeur reste dehors, sans requête', async () => {
        execute.mockResolvedValue({ rows: [{ dtId: 'dt-1' }] });
        expect(await isOutsideUlForRead(['ADMIN'], 'ul-x', 'ul-dt-dt-1')).toBe(true);
        expect(execute).not.toHaveBeenCalled();
    });
});
