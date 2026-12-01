/**
 * Tests d'intégration — GET / PATCH /api/me/fleet-view (préférence d'affichage de /vehicles).
 *
 *  1. 401 sans session (GET et PATCH)
 *  2. GET sans préférence enregistrée : cartes et colonnes par défaut
 *  3. PATCH 400 : corps vide, mode inconnu, colonne non textuelle, champ en trop (userId), JSON invalide
 *  4. PATCH mode puis colonnes : fusion, normalisation, persistance en base
 *  5. Valeur illisible en base : GET retombe sur la valeur par défaut
 *  6. Cloisonnement : on n'écrit que sa propre préférence
 *  7. 404 pour une session dont le compte n'existe pas
 *  8. Colonne inconnue (retirée depuis) : ignorée, pas de 400
 *  9. PATCH sur une valeur illisible : repart de la valeur par défaut
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET, PATCH } from '@/app/api/me/fleet-view/route';
import { auth } from '@/auth';
import { db, seedUser } from './setup';
import { DEFAULT_FLEET_TABLE_COLUMNS } from '@/lib/fleetView/preference';

const mockedAuth = vi.mocked(auth);

function session(id: string) {
    return { user: { id, email: `${id}@test.com`, name: null, roles: ['RESP_VEHICULE'] } };
}

function patchRequest(body: unknown): Request {
    return new Request('http://localhost/api/me/fleet-view', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
}

async function stored(id: string): Promise<unknown> {
    const res = await db.execute({ sql: `SELECT fleetViewPreference FROM "User" WHERE id = ?`, args: [id] });
    return res.rows[0]?.fleetViewPreference ?? null;
}

beforeEach(async () => {
    await seedUser({ id: 'fv-me', email: 'fv-me@test.com' });
    await seedUser({ id: 'fv-other', email: 'fv-other@test.com' });
    await db.execute({ sql: `UPDATE "User" SET fleetViewPreference = NULL WHERE id IN (?, ?)`, args: ['fv-me', 'fv-other'] });
});

describe('/api/me/fleet-view', () => {
    it('1. 401 sans session', async () => {
        // @ts-expect-error — session nulle pour le test
        mockedAuth.mockResolvedValue(null);
        expect((await GET()).status).toBe(401);
        expect((await PATCH(patchRequest({ mode: 'table' }))).status).toBe(401);
    });

    it('2. GET sans préférence : cartes et colonnes par défaut', async () => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        const res = await GET();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ mode: 'cards', columns: [...DEFAULT_FLEET_TABLE_COLUMNS] });
    });

    it.each([
        ['corps vide', {}],
        ['mode inconnu', { mode: 'liste' }],
        ['colonne non textuelle', { columns: ['name', 42] }],
        ['champ en trop', { mode: 'table', userId: 'fv-other' }],
        ['JSON invalide', '{pas du json'],
    ])('3. PATCH 400 — %s', async (_label, body) => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        const res = await PATCH(patchRequest(body));
        expect(res.status).toBe(400);
        expect(await stored('fv-me')).toBeNull();
    });

    it('4. PATCH mode puis colonnes : fusion et persistance', async () => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));

        let res = await PATCH(patchRequest({ mode: 'table' }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ mode: 'table', columns: [...DEFAULT_FLEET_TABLE_COLUMNS] });

        res = await PATCH(patchRequest({ columns: ['vin', 'plate', 'vin'] }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ mode: 'table', columns: ['name', 'plate', 'vin'] });

        expect(JSON.parse(String(await stored('fv-me')))).toEqual({ mode: 'table', columns: ['name', 'plate', 'vin'] });
        expect(await (await GET()).json()).toEqual({ mode: 'table', columns: ['name', 'plate', 'vin'] });
    });

    it('5. valeur illisible en base : GET retombe sur la valeur par défaut', async () => {
        await db.execute({ sql: `UPDATE "User" SET fleetViewPreference = ? WHERE id = ?`, args: ['{cassé', 'fv-me'] });
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        expect(await (await GET()).json()).toEqual({ mode: 'cards', columns: [...DEFAULT_FLEET_TABLE_COLUMNS] });
    });

    it('6. n\'écrit que la préférence du compte connecté', async () => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        await PATCH(patchRequest({ mode: 'table' }));
        expect(await stored('fv-other')).toBeNull();
    });

    it('7. 404 si le compte de la session n\'existe pas', async () => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-ghost'));
        expect((await GET()).status).toBe(404);
        expect((await PATCH(patchRequest({ mode: 'table' }))).status).toBe(404);
    });

    it('8. colonne inconnue ignorée', async () => {
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        const res = await PATCH(patchRequest({ columns: ['plate', 'colonneRetiree'] }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ mode: 'cards', columns: ['name', 'plate'] });
    });

    it('9. PATCH sur une valeur illisible : repart de la valeur par défaut', async () => {
        await db.execute({ sql: `UPDATE "User" SET fleetViewPreference = ? WHERE id = ?`, args: ['{cassé', 'fv-me'] });
        // @ts-expect-error — session partielle
        mockedAuth.mockResolvedValue(session('fv-me'));
        const res = await PATCH(patchRequest({ mode: 'table' }));
        expect(await res.json()).toEqual({ mode: 'table', columns: [...DEFAULT_FLEET_TABLE_COLUMNS] });
    });
});
