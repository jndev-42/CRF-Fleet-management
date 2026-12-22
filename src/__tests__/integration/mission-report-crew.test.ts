/**
 * Tests d'intégration — multi-véhicules et multi-chauffeurs sur les rapports de mission (#211) :
 *   - POST /api/missions et POST /api/qr-ul/[token]/mission-report (0, 1, plusieurs, déduplication,
 *     normalisation sessionUserId, 400 sur identifiant vide/mal formé, rétrocompatibilité payload simple)
 *   - GET /api/missions/[id] (listes ordonnées, scalaires synchronisés, repli pré-migration)
 *   - PATCH /api/missions/[id] (mise à jour listes, historique figé, no-op sans historique, 400)
 *   - DELETE /api/users/[email] (retrait du chauffeur, resync driver_id, rapport & edits intacts)
 *   - DELETE /api/missions/[id] (purge explicite mission_report_vehicles et mission_report_drivers)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/push', () => ({ sendPushNotification: vi.fn() }));

import { POST as postMission } from '@/app/api/missions/route';
import { POST as postQrMission } from '@/app/api/qr-ul/[token]/mission-report/route';
import { GET as getMission, PATCH as patchMission, DELETE as deleteMission } from '@/app/api/missions/[id]/route';
import { DELETE as deleteUser } from '@/app/api/users/[email]/route';
import { auth } from '@/auth';
import { db, seedUser, seedUniteLocale, seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);

const ADMIN_SESSION = {
    user: { id: 'admin@test.com', email: 'admin@test.com', name: 'Admin', ulId: 'ul-18', roles: ['ADMIN'] },
};

const baseBody = {
    selected_ul_id: 'ul-18',
    selected_dt_code: null,
    mission_type: 'RESEAU' as const,
    mission_name: 'Mission Multi',
    mission_date: '2026-12-21',
    location: 'Paris 18',
    volunteers: 'Alice, Bruno',
    pegass_ok: true,
    victim_count: 0,
    presence_ul: null,
    team_dynamics: null,
    all_found_place: null,
    member_difficulties: null,
    free_comment: null,
    mission_comment: null,
    had_acr: false,
    had_hemorrhage: false,
    had_complex_care: false,
    needs_followup: false,
    volunteer_accident: false,
    volunteer_accident_details: null,
    supplies: [],
    intervention_types: [],
    intervention_natures: [],
};

function jsonReq(url: string, method: string, body?: unknown) {
    return new Request(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
}

beforeEach(async () => {
    vi.clearAllMocks();
    await seedUniteLocale({ id: 'ul-18', name: 'Paris 18', slug: 'paris-18' });
    await db.execute({ sql: `UPDATE "UniteLocale" SET qrToken = 'tok-18' WHERE id = 'ul-18'`, args: [] });
    await seedUser({ id: 'u-admin', email: 'admin@test.com', name: 'Admin', roles: ['ADMIN'], ulId: 'ul-18' });
    await seedUser({ id: 'u-d1', email: 'd1@test.com', name: 'Alice', roles: ['CHVPSP'], ulId: 'ul-18' });
    await seedUser({ id: 'u-d2', email: 'd2@test.com', name: 'Bruno', roles: ['CHVL'], ulId: 'ul-18' });
    await seedVehicle({ id: 'v-1', name: 'VPSP 18-01', type: 'VPSP', ulId: 'ul-18' });
    await seedVehicle({ id: 'v-2', name: 'VL 18-02', type: 'VL', ulId: 'ul-18' });
    mockedAuth.mockResolvedValue(ADMIN_SESSION as never);
});

describe('POST /api/missions & QR — multi-véhicules et multi-chauffeurs', () => {
    it('crée un rapport avec plusieurs véhicules et chauffeurs dédupliqués + normalisation session.user.id', async () => {
        const res = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_ids: ['v-1', 'EXTERNAL_VL', 'v-1'],
            driver_ids: ['admin@test.com', 'u-d1', 'u-admin', 'u-d2'],
        }));
        expect(res.status).toBe(201);
        const { id } = await res.json();

        const getRes = await getMission(new Request(`http://localhost/api/missions/${id}`), { params: Promise.resolve({ id }) });
        expect(getRes.status).toBe(200);
        const detail = await getRes.json();
        expect(detail.vehicle_ids).toEqual(['v-1', 'EXTERNAL_VL']);
        expect(detail.vehicles.map((v: { name: string }) => v.name)).toEqual(['VPSP 18-01', 'VL extérieure']);
        expect(detail.driver_ids).toEqual(['u-admin', 'u-d1', 'u-d2']);
        expect(detail.drivers.map((d: { name: string }) => d.name)).toEqual(['Admin', 'Alice', 'Bruno']);
        // Rétrocompatibilité scalaires alignés sur le 1er élément
        expect(detail.vehicle_id).toBe('v-1');
        expect(detail.driver_id).toBe('u-admin');
    });

    it('accepte 0 véhicule et 0 chauffeur, ainsi que la route QR d\'UL', async () => {
        const resEmpty = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_ids: [],
            driver_ids: [],
        }));
        expect(resEmpty.status).toBe(201);
        const { id: idEmpty } = await resEmpty.json();
        const detailEmpty = await (await getMission(new Request(`http://localhost/api/missions/${idEmpty}`), { params: Promise.resolve({ id: idEmpty }) })).json();
        expect(detailEmpty.vehicles).toEqual([]);
        expect(detailEmpty.drivers).toEqual([]);
        expect(detailEmpty.vehicle_id).toBeNull();
        expect(detailEmpty.driver_id).toBeNull();

        const resQr = await postQrMission(
            jsonReq('http://localhost/api/qr-ul/tok-18/mission-report', 'POST', {
                ...baseBody,
                vehicle_ids: ['v-1', 'v-2'],
                driver_ids: ['u-d1', 'u-d2'],
            }),
            { params: Promise.resolve({ token: 'tok-18' }) },
        );
        expect(resQr.status).toBe(201);
        const { id: idQr } = await resQr.json();
        const detailQr = await (await getMission(new Request(`http://localhost/api/missions/${idQr}`), { params: Promise.resolve({ id: idQr }) })).json();
        expect(detailQr.vehicle_ids).toEqual(['v-1', 'v-2']);
        expect(detailQr.driver_ids).toEqual(['u-d1', 'u-d2']);
    });

    it('accepte le payload historique simple (vehicle_id / driver_id) et rejette en 400 tout identifiant vide ou mal formé', async () => {
        const legacyRes = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_id: 'v-2',
            driver_id: 'u-d1',
        }));
        expect(legacyRes.status).toBe(201);
        const { id } = await legacyRes.json();
        const detail = await (await getMission(new Request(`http://localhost/api/missions/${id}`), { params: Promise.resolve({ id }) })).json();
        expect(detail.vehicle_ids).toEqual(['v-2']);
        expect(detail.driver_ids).toEqual(['u-d1']);

        // Identifiant vide ou espaces seuls → 400
        for (const bad of [
            { vehicle_ids: [''] },
            { vehicle_ids: ['   '] },
            { driver_ids: [''] },
            { vehicle_id: '   ' },
            { driver_ids: [123] },
        ]) {
            const res = await postMission(jsonReq('http://localhost/api/missions', 'POST', { ...baseBody, ...bad }));
            expect(res.status).toBe(400);
        }
    });
});

describe('GET / PATCH / DELETE — rétrocompatibilité, historique et intégrité', () => {
    it('GET replie sur vehicle_id / driver_id pour un rapport pré-migration sans lignes dans les tables de liaison', async () => {
        await db.execute({
            sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers, pegass_ok, vehicle_id, driver_id, victim_count, ulId)
                  VALUES ('r-legacy', 'u-admin', '2026-01-01T10:00:00Z', 'RESEAU', 'Ancien', '2026-01-01', 'Paris', '', 1, 'v-1', 'u-d1', 0, 'ul-18')`,
            args: [],
        });

        const res = await getMission(new Request('http://localhost/api/missions/r-legacy'), { params: Promise.resolve({ id: 'r-legacy' }) });
        expect(res.status).toBe(200);
        const detail = await res.json();
        expect(detail.vehicle_ids).toEqual(['v-1']);
        expect(detail.vehicles).toEqual([{ id: 'v-1', name: 'VPSP 18-01', type: 'VPSP' }]);
        expect(detail.driver_ids).toEqual(['u-d1']);
        expect(detail.drivers).toEqual([{ id: 'u-d1', name: 'Alice', email: 'd1@test.com' }]);
    });

    it('PATCH modifie les listes avec historique figé, et ne crée rien sans changement', async () => {
        const createRes = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_ids: ['v-1'],
            driver_ids: ['u-d1'],
        }));
        const { id } = await createRes.json();

        // Sans changement réel → changed: false, 0 historique
        const noopRes = await patchMission(
            jsonReq(`http://localhost/api/missions/${id}`, 'PATCH', {
                ...baseBody,
                vehicle_ids: ['v-1'],
                driver_ids: ['u-d1'],
            }),
            { params: Promise.resolve({ id }) },
        );
        expect(noopRes.status).toBe(200);
        expect(await noopRes.json()).toMatchObject({ changed: false, changes: [] });

        // Modification vers 2 véhicules et 2 chauffeurs
        const editRes = await patchMission(
            jsonReq(`http://localhost/api/missions/${id}`, 'PATCH', {
                ...baseBody,
                vehicle_ids: ['v-1', 'EXTERNAL_VL'],
                driver_ids: ['u-d1', 'u-d2'],
            }),
            { params: Promise.resolve({ id }) },
        );
        expect(editRes.status).toBe(200);
        const editBody = await editRes.json();
        expect(editBody.changed).toBe(true);
        expect(editBody.changes).toEqual([
            { field: 'vehicle_ids', label: 'Véhicule(s)', old: 'VPSP 18-01', new: 'VPSP 18-01, VL extérieure' },
            { field: 'driver_ids', label: 'Chauffeur(s)', old: 'Alice', new: 'Alice, Bruno' },
        ]);

        // Rejet 400 sur identifiant vide en PATCH
        const badPatch = await patchMission(
            jsonReq(`http://localhost/api/missions/${id}`, 'PATCH', {
                ...baseBody,
                vehicle_ids: [''],
                driver_ids: ['u-d1'],
            }),
            { params: Promise.resolve({ id }) },
        );
        expect(badPatch.status).toBe(400);
    });

    it('DELETE /api/users/[email] retire le chauffeur sans supprimer le rapport ni altérer l\'historique, et resynchronise driver_id', async () => {
        const createRes = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_ids: ['v-1'],
            driver_ids: ['u-d1'],
        }));
        const { id } = await createRes.json();

        // Ajout d'un 2e chauffeur pour créer une entrée d'historique figée contenant "Alice"
        await patchMission(
            jsonReq(`http://localhost/api/missions/${id}`, 'PATCH', {
                ...baseBody,
                vehicle_ids: ['v-1'],
                driver_ids: ['u-d1', 'u-d2'],
            }),
            { params: Promise.resolve({ id }) },
        );

        // Suppression de u-d1 (1er chauffeur)
        const delUserRes = await deleteUser(
            new Request('http://localhost/api/users/d1%40test.com', { method: 'DELETE' }),
            { params: Promise.resolve({ email: 'd1%40test.com' }) },
        );
        expect(delUserRes.status).toBe(200);

        const detail = await (await getMission(new Request(`http://localhost/api/missions/${id}`), { params: Promise.resolve({ id }) })).json();
        expect(detail.driver_ids).toEqual(['u-d2']);
        expect(detail.driver_id).toBe('u-d2');
        expect(detail.edits).toHaveLength(1);
        expect(detail.edits[0].changes[0].new).toBe('Alice, Bruno');

        // Suppression du dernier chauffeur restant → driver_id = null
        const delUser2 = await deleteUser(
            new Request('http://localhost/api/users/d2%40test.com', { method: 'DELETE' }),
            { params: Promise.resolve({ email: 'd2%40test.com' }) },
        );
        expect(delUser2.status).toBe(200);
        const detailAfter2 = await (await getMission(new Request(`http://localhost/api/missions/${id}`), { params: Promise.resolve({ id }) })).json();
        expect(detailAfter2.driver_ids).toEqual([]);
        expect(detailAfter2.driver_id).toBeNull();
    });

    it('DELETE /api/missions/[id] supprime aussi toutes les lignes de mission_report_vehicles et mission_report_drivers', async () => {
        const createRes = await postMission(jsonReq('http://localhost/api/missions', 'POST', {
            ...baseBody,
            vehicle_ids: ['v-1', 'v-2'],
            driver_ids: ['u-d1', 'u-d2'],
        }));
        const { id } = await createRes.json();

        const delRes = await deleteMission(new Request(`http://localhost/api/missions/${id}`, { method: 'DELETE' }), { params: Promise.resolve({ id }) });
        expect(delRes.status).toBe(200);

        const vLeft = await db.execute({ sql: `SELECT 1 FROM "mission_report_vehicles" WHERE report_id = ?`, args: [id] });
        const dLeft = await db.execute({ sql: `SELECT 1 FROM "mission_report_drivers" WHERE report_id = ?`, args: [id] });
        expect(vLeft.rows).toHaveLength(0);
        expect(dLeft.rows).toHaveLength(0);
    });
});
