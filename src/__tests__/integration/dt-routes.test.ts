/**
 * Tests d'intégration — GET/POST /api/dt et PATCH/DELETE /api/dt/[id].
 * Le CRUD des Directions Territoriales est réservé au SUPER_ADMIN (lecture : tout compte connecté).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET, POST } from '@/app/api/dt/route';
import { PATCH, DELETE } from '@/app/api/dt/[id]/route';
import { auth } from '@/auth';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedUniteLocale, seedUser, seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);
const as = (roles: string[]) => mockedAuth.mockResolvedValue({ user: { email: 'x@test.com', roles } } as never);

const jsonReq = (method: string, body?: unknown) => new Request('http://localhost/api/dt', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
});
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(async () => {
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
});

describe('GET /api/dt', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await GET()).status).toBe(401);
    });

    it('200 : liste avec le nombre d\'UL, pour tout compte connecté', async () => {
        await seedUniteLocale({ id: 'ul-1', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
        as(['CHVL']);
        const res = await GET();
        expect(res.status).toBe(200);
        const { dts } = await res.json() as { dts: Array<{ id: string; name: string; ulCount: number }> };
        expect(dts).toEqual([{ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulCount: 1 }]);
    });
});

describe('POST /api/dt', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await POST(jsonReq('POST', { name: 'DT 69' }))).status).toBe(401);
    });

    it('403 pour un ADMIN', async () => {
        as(['ADMIN']);
        expect((await POST(jsonReq('POST', { name: 'DT 69' }))).status).toBe(403);
    });

    it('400 : nom vide ou absent', async () => {
        as(['SUPER_ADMIN']);
        expect((await POST(jsonReq('POST', { name: '   ' }))).status).toBe(400);
        expect((await POST(jsonReq('POST', {}))).status).toBe(400);
    });

    it('400 : nom sans caractère exploitable pour un slug', async () => {
        as(['SUPER_ADMIN']);
        expect((await POST(jsonReq('POST', { name: '!!!' }))).status).toBe(400);
    });

    it('409 : doublon (espaces et casse du slug normalisés)', async () => {
        as(['SUPER_ADMIN']);
        expect((await POST(jsonReq('POST', { name: '  DT   75 ' }))).status).toBe(409);
        expect((await POST(jsonReq('POST', { name: 'dt 75' }))).status).toBe(409);
    });

    it('201 : crée la DT avec un id dt-<slug>', async () => {
        as(['SUPER_ADMIN']);
        const res = await POST(jsonReq('POST', { name: 'DT Île-de-France' }));
        expect(res.status).toBe(201);
        const data = await res.json() as { id: string; slug: string };
        expect(data.slug).toBe('dt-ile-de-france');
        expect(data.id).toBe('dt-dt-ile-de-france');
        const row = await db.execute({ sql: `SELECT name FROM "DirectionTerritoriale" WHERE id = ?`, args: [data.id] });
        expect(row.rows[0].name).toBe('DT Île-de-France');
    });
});

describe('PATCH /api/dt/[id]', () => {
    it('401 / 403 / 400 / 404', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await PATCH(jsonReq('PATCH', { name: 'X' }), ctx('dt-dt-75'))).status).toBe(401);
        as(['ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'X' }), ctx('dt-dt-75'))).status).toBe(403);
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: '' }), ctx('dt-dt-75'))).status).toBe(400);
        expect((await PATCH(jsonReq('PATCH', { name: 'X' }), ctx('inconnue'))).status).toBe(404);
    });

    it('409 : nom déjà pris par une autre DT', async () => {
        await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'DT 69' }), ctx('dt-dt-75'))).status).toBe(409);
    });

    it('200 : renomme sans changer l\'id (les UL restent rattachées)', async () => {
        await seedUniteLocale({ id: 'ul-1', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
        as(['SUPER_ADMIN']);
        const res = await PATCH(jsonReq('PATCH', { name: 'DT Paris' }), ctx('dt-dt-75'));
        expect(res.status).toBe(200);
        const row = await db.execute(`SELECT d.id, d.name, ul.dtId FROM "DirectionTerritoriale" d JOIN "UniteLocale" ul ON ul.dtId = d.id`);
        expect(row.rows[0].id).toBe('dt-dt-75');
        expect(row.rows[0].name).toBe('DT Paris');
    });
});

describe('POST puis PATCH — id déjà pris', () => {
    it('renommer « DT 75 » puis recréer « DT 75 » : 201 avec un id suffixé', async () => {
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'DT Paris' }), ctx('dt-dt-75'))).status).toBe(200);
        const res = await POST(jsonReq('POST', { name: 'DT 75' }));
        expect(res.status).toBe(201);
        expect((await res.json() as { id: string }).id).toBe('dt-dt-75-2');
        const again = await POST(jsonReq('POST', { name: 'DT Paris' }));
        expect(again.status).toBe(409);
        // Un nouveau renommage puis recréation prend le suivant libre.
        await PATCH(jsonReq('PATCH', { name: 'DT Nord' }), ctx('dt-dt-75-2'));
        const third = await POST(jsonReq('POST', { name: 'DT 75' }));
        expect((await third.json() as { id: string }).id).toBe('dt-dt-75-3');
    });
});

describe('PATCH /api/dt/[id] — rapports de mission', () => {
    it('le renommage suit dans mission_reports.dt_code (et seulement pour l\'ancien nom)', async () => {
        const insert = (id: string, dt: string) => db.execute({
            sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers, dt_code)
                  VALUES (?, 'u', '2026-01-01', 'DPS', 'M', '2026-01-01', 'L', '[]', ?)`,
            args: [id, dt],
        });
        await insert('r1', 'DT 75');
        await insert('r2', 'DT 92');
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'DT Paris' }), ctx('dt-dt-75'))).status).toBe(200);
        const rows = await db.execute(`SELECT id, dt_code FROM "mission_reports" ORDER BY id`);
        expect(rows.rows.map(r => r.dt_code)).toEqual(['DT Paris', 'DT 92']);
    });
});

describe('DELETE /api/dt/[id]', () => {
    it('401 / 403 / 404', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(401);
        as(['ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(403);
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('inconnue'))).status).toBe(404);
    });

    it('409 tant qu\'une UL y est rattachée, sans rien supprimer', async () => {
        await seedUniteLocale({ id: 'ul-1', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(409);
        const row = await db.execute(`SELECT id FROM "DirectionTerritoriale"`);
        expect(row.rows).toHaveLength(1);
    });

    it('200 : supprime une DT sans UL', async () => {
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(200);
        const row = await db.execute(`SELECT id FROM "DirectionTerritoriale"`);
        expect(row.rows).toHaveLength(0);
    });
});

describe('UL d\'appui de la DT', () => {
    it('POST crée l\'UL d\'appui cachée dans la même opération (id ul-<dtId>, jamais de UserUL)', async () => {
        as(['SUPER_ADMIN']);
        const res = await POST(jsonReq('POST', { name: 'DT 69' }));
        expect(res.status).toBe(201);
        const { id } = await res.json() as { id: string };
        const ul = await db.execute({ sql: `SELECT id, name, slug, dtId, isDtStructure FROM "UniteLocale" WHERE dtId = ?`, args: [id] });
        expect(ul.rows).toHaveLength(1);
        expect(ul.rows[0]).toMatchObject({ id: `ul-${id}`, name: 'DT 69 (DT)', slug: 'dt-dt-69', dtId: id });
        expect(Number(ul.rows[0].isDtStructure)).toBe(1);
        const uu = await db.execute({ sql: `SELECT 1 FROM "UserUL" WHERE ulId = ?`, args: [`ul-${id}`] });
        expect(uu.rows).toHaveLength(0);
    });

    it('POST : slug d\'UL d\'appui déjà pris par une vraie UL → suffixé, création réussie', async () => {
        await seedUniteLocale({ id: 'ul-x', name: 'UL X', slug: 'dt-dt-69' });
        as(['SUPER_ADMIN']);
        expect((await POST(jsonReq('POST', { name: 'DT 69' }))).status).toBe(201);
        const ul = await db.execute(`SELECT slug FROM "UniteLocale" WHERE isDtStructure = 1`);
        expect(ul.rows[0].slug).toBe('dt-dt-69-2');
    });

    it('GET : ulCount ne compte pas l\'UL d\'appui', async () => {
        await seedUniteLocale({ id: 'ul-1', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
        await seedDtBackingUl('dt-dt-75');
        as(['CHVL']);
        const { dts } = await (await GET()).json() as { dts: Array<{ ulCount: number }> };
        expect(dts[0].ulCount).toBe(1);
    });

    it('PATCH : l\'UL d\'appui est renommée avec la DT, son slug ne bouge pas', async () => {
        await seedDtBackingUl('dt-dt-75', { slug: 'dt-dt-75' });
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'DT Paris' }), ctx('dt-dt-75'))).status).toBe(200);
        const ul = await db.execute(`SELECT name, slug FROM "UniteLocale" WHERE id = 'ul-dt-dt-75'`);
        expect(ul.rows[0]).toMatchObject({ name: 'DT Paris (DT)', slug: 'dt-dt-75' });
    });

    it('DELETE : 409 si l\'UL d\'appui porte un véhicule, rien n\'est supprimé', async () => {
        await seedDtBackingUl('dt-dt-75');
        await seedVehicle({ id: 'V-DT', name: 'VL-DT', plate: 'DT-001-AA', ulId: 'ul-dt-dt-75' });
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(409);
        expect((await db.execute(`SELECT id FROM "DirectionTerritoriale"`)).rows).toHaveLength(1);
        expect((await db.execute(`SELECT id FROM "UniteLocale" WHERE id = 'ul-dt-dt-75'`)).rows).toHaveLength(1);
    });

    it('DELETE : sans véhicule ni UL réelle, supprime la DT et son UL d\'appui', async () => {
        await seedDtBackingUl('dt-dt-75');
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(200);
        expect((await db.execute(`SELECT id FROM "DirectionTerritoriale"`)).rows).toHaveLength(0);
        expect((await db.execute(`SELECT id FROM "UniteLocale"`)).rows).toHaveLength(0);
    });

    it('DELETE : une UL réelle rattachée reste bloquante même avec l\'UL d\'appui', async () => {
        await seedDtBackingUl('dt-dt-75');
        await seedUniteLocale({ id: 'ul-1', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(409);
        expect((await db.execute(`SELECT id FROM "UniteLocale" WHERE id = 'ul-dt-dt-75'`)).rows).toHaveLength(1);
    });

    it('PATCH : nom d\'UL d\'appui déjà pris par une autre UL → suffixé, jamais conservé silencieusement', async () => {
        await seedDtBackingUl('dt-dt-75');
        await seedUniteLocale({ id: 'ul-clash', name: 'DT Paris (DT)', slug: 'clash' });
        as(['SUPER_ADMIN']);
        expect((await PATCH(jsonReq('PATCH', { name: 'DT Paris' }), ctx('dt-dt-75'))).status).toBe(200);
        const ul = await db.execute(`SELECT name FROM "UniteLocale" WHERE id = 'ul-dt-dt-75'`);
        expect(ul.rows[0].name).toBe('DT Paris (DT) 2');
    });

    it('DELETE : 409 « véhicules » (et non « UL ») quand seul un véhicule bloque', async () => {
        await seedDtBackingUl('dt-dt-75');
        await seedVehicle({ id: 'V-DT', name: 'VL-DT', plate: 'DT-001-AA', ulId: 'ul-dt-dt-75' });
        as(['SUPER_ADMIN']);
        const res = await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'));
        expect(res.status).toBe(409);
        expect((await res.json() as { error: string }).error).toMatch(/véhicules/);
    });

    it('DELETE : 409 « suivi technique » tant qu\'une ligne du suivi référence l\'UL d\'appui', async () => {
        await seedDtBackingUl('dt-dt-75');
        await db.execute({
            sql: `INSERT INTO "FleetContact" (id, ulId, name, category, createdAt, updatedAt) VALUES ('c1', 'ul-dt-dt-75', 'Garage', 'GARAGE', 'x', 'x')`,
            args: [],
        });
        as(['SUPER_ADMIN']);
        const res = await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'));
        expect(res.status).toBe(409);
        expect((await res.json() as { error: string }).error).toMatch(/suivi technique/);
        expect((await db.execute(`SELECT id FROM "DirectionTerritoriale"`)).rows).toHaveLength(1);
    });

    it('DELETE : supprime aussi les notifications et les thèmes ciblant l\'UL d\'appui', async () => {
        await seedDtBackingUl('dt-dt-75');
        await seedUser({ id: 'u-n', email: 'n@test.com', name: 'N' });
        await db.execute({ sql: `INSERT INTO "Notification" (id, userId, title, message, ulId) VALUES ('n1', 'u-n', 't', 'm', 'ul-dt-dt-75')`, args: [] });
        await db.execute({ sql: `INSERT INTO "SeasonalThemeUL" (theme_key, ul_id) VALUES ('noel', 'ul-dt-dt-75')`, args: [] });
        as(['SUPER_ADMIN']);
        expect((await DELETE(jsonReq('DELETE'), ctx('dt-dt-75'))).status).toBe(200);
        expect((await db.execute(`SELECT id FROM "Notification"`)).rows).toHaveLength(0);
        expect((await db.execute(`SELECT theme_key FROM "SeasonalThemeUL"`)).rows).toHaveLength(0);
    });
});
