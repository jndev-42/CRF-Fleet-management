import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ prodDb: {}, db: {} }));

import {
    BUILDING_ID_TO_UL_KEY,
    DirectoryError,
    fetchBuildingId,
    parseBuildingId,
    resolveUlForBuilding,
} from '@/lib/ulDirectory';
import type { DtRow, UlRow } from '@/lib/fleetSync/dt75';

const dt: DtRow = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' };
const ul = (id: string, name: string, slug: string, over: Partial<UlRow> = {}): UlRow =>
    ({ id, name, slug, dtId: dt.id, isDtStructure: false, ...over });

describe('parseBuildingId', () => {
    it('accepte chaîne et nombre', () => {
        expect(parseBuildingId('{"email":"a@b.fr","buildingId":"906"}')).toBe('906');
        expect(parseBuildingId('{"buildingId":906}')).toBe('906');
    });
    it('refuse tout autre format', () => {
        expect(parseBuildingId('<html>Connexion Google</html>')).toBeNull();
        expect(parseBuildingId('{"email":"a@b.fr"}')).toBeNull();
        expect(parseBuildingId('906')).toBeNull();
        expect(parseBuildingId('{"buildingId":"abc"}')).toBeNull();
        expect(parseBuildingId('[1]')).toBeNull();
    });
});

describe('fetchBuildingId', () => {
    const ok = (body: string, status = 200) => vi.fn(async () => new Response(body, { status }));
    it('appelle l\'URL avec l\'email', async () => {
        const f = ok('{"buildingId":"903"}');
        expect(await fetchBuildingId('a+b@croix-rouge.fr', { url: 'https://x.test/exec', fetchImpl: f as unknown as typeof fetch })).toBe('903');
        expect(String((f.mock.calls as unknown as unknown[][])[0][0])).toBe('https://x.test/exec?email=a%2Bb%40croix-rouge.fr');
    });
    it('variable UL_DIRECTORY_URL vide : URL par défaut', async () => {
        vi.stubEnv('UL_DIRECTORY_URL', '');
        const f = vi.fn(async () => new Response('{"buildingId":"906"}'));
        await expect(fetchBuildingId('a@croix-rouge.fr', { fetchImpl: f as unknown as typeof fetch })).resolves.toBe('906');
        expect(String((f.mock.calls[0] as unknown[])[0])).toContain('script.google.com');
        vi.unstubAllEnvs();
    });

    it('échoue avec une URL explicitement vide', async () => {
        await expect(fetchBuildingId('a@croix-rouge.fr', { url: '' , fetchImpl: ok('') as unknown as typeof fetch })).rejects.toBeInstanceOf(DirectoryError);
    });
    it('échoue sur HTTP non 2xx, HTML, réseau', async () => {
        const opts = { url: 'https://x.test/exec' };
        await expect(fetchBuildingId('a@b.fr', { ...opts, fetchImpl: ok('x', 500) as unknown as typeof fetch })).rejects.toThrow(/HTTP 500/);
        await expect(fetchBuildingId('a@b.fr', { ...opts, fetchImpl: ok('<html>') as unknown as typeof fetch })).rejects.toThrow(/buildingId/);
        const boom = vi.fn(async () => { throw new Error('ECONNRESET'); });
        await expect(fetchBuildingId('a@b.fr', { ...opts, fetchImpl: boom as unknown as typeof fetch })).rejects.toBeInstanceOf(DirectoryError);
    });
    it('signale le délai dépassé', async () => {
        const slow = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
            init.signal?.addEventListener('abort', () => rej(init.signal?.reason));
        }));
        await expect(fetchBuildingId('a@b.fr', { url: 'https://x.test/exec', timeoutMs: 20, fetchImpl: slow as unknown as typeof fetch })).rejects.toThrow(/délai/);
    });
});

describe('table', () => {
    it('couvre les ancres connues', () => {
        expect(BUILDING_ID_TO_UL_KEY['889']).toBe('1-2');
        expect(BUILDING_ID_TO_UL_KEY['892']).toBe('4');
        expect(BUILDING_ID_TO_UL_KEY['898']).toBe('10');
        expect(BUILDING_ID_TO_UL_KEY['903']).toBe('15');
        expect(BUILDING_ID_TO_UL_KEY['908']).toBe('20');
    });
});

describe('resolveUlForBuilding', () => {
    const uls = [ul('ul-paris-15', 'Paris 15', 'paris-15'), ul('ul-paris-10', 'Paris 3-10', 'paris-10'), ul('ul-paris-1-2', 'Paris 1-2', 'paris-1-2')];
    it('UL existante', () => {
        expect(resolveUlForBuilding('903', uls, [dt])).toMatchObject({ kind: 'existing', ul: { id: 'ul-paris-15' } });
        expect(resolveUlForBuilding('898', uls, [dt])).toMatchObject({ kind: 'existing', ul: { id: 'ul-paris-10' } });
        expect(resolveUlForBuilding('889', uls, [dt])).toMatchObject({ kind: 'existing', ul: { id: 'ul-paris-1-2' } });
    });
    it('UL à créer', () => {
        expect(resolveUlForBuilding('908', uls, [dt])).toEqual({ kind: 'create', id: 'ul-paris-20', name: 'Paris 20', slug: 'paris-20', dtId: dt.id });
    });
    it('buildingId inconnu', () => {
        expect(resolveUlForBuilding('123', uls, [dt])).toEqual({ kind: 'error', reason: 'unknown-building' });
    });
    it('ambiguë', () => {
        const dup = [...uls, ul('x', 'Paris 15 bis', 'x-15')];
        expect(resolveUlForBuilding('903', dup, [dt])).toEqual({ kind: 'error', reason: 'ambiguous' });
    });
    it('conflit : nom pris hors DT, ou DT introuvable', () => {
        const other = [ul('ul-o', 'Paris 20', 'o-20', { dtId: 'dt-autre' })];
        expect(resolveUlForBuilding('908', other, [dt])).toEqual({ kind: 'error', reason: 'conflict' });
        expect(resolveUlForBuilding('908', [], [])).toEqual({ kind: 'error', reason: 'conflict' });
    });
});
