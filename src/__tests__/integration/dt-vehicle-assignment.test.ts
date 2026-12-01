/**
 * Tests d'intégration — attribution d'un véhicule propre de DT à une UL (CAP-6) :
 * route `PATCH/GET /api/vehicles/[id]/assignment` et accès de l'UL attributaire
 * (liste, fiche, gestion, suppression refusée, vue globale sans doublon, contrôles).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/push', () => ({ sendPushNotification: vi.fn().mockResolvedValue(undefined), notifyUsers: vi.fn(async () => true) }));

import { GET as getAssignment, PATCH as patchAssignment } from '@/app/api/vehicles/[id]/assignment/route';
import { GET as listVehicles } from '@/app/api/vehicles/route';
import { GET as getVehicle, PATCH as patchVehicle, DELETE as deleteVehicle } from '@/app/api/vehicles/[id]/route';
import { POST as postMaintenance } from '@/app/api/vehicles/[id]/maintenance/route';
import { PATCH as patchMetrics } from '@/app/api/vehicles/[id]/metrics/route';
import { GET as getReservations } from '@/app/api/vehicles/[id]/reservations/route';
import { GET as getCalendar } from '@/app/api/vehicles/calendar/route';
import { loadUlControls } from '@/lib/fleetTracking/controlsStore';
import { auth } from '@/auth';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedUniteLocale, seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);

const BACKING = 'ul-dt-dt-75';
const DT_UL_IDS = [BACKING, 'ul-paris-15', 'ul-paris-7'];
const VEHICLE = { id: 'V-753', name: 'VPSP 753', plate: 'DT-753-AA' };

const dtSession = (roles: string[] = ['DT']) =>
    ({ user: { id: 'u-dt', email: 'dt@test.com', roles, ulId: BACKING, dtId: 'dt-dt-75', dtUlIds: DT_UL_IDS } }) as never;
const dt92Session = () =>
    ({ user: { id: 'u-dt92', email: 'dt92@test.com', roles: ['DT'], ulId: 'ul-dt-dt-92', dtId: 'dt-dt-92', dtUlIds: ['ul-dt-dt-92', 'ul-boulogne'] } }) as never;
const ulSession = (ulId: string, roles: string[] = ['ADMIN']) =>
    ({ user: { id: `u-${ulId}`, email: `${ulId}@test.com`, roles, ulId, dtId: null, dtUlIds: [] } }) as never;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const jsonReq = (method: string, body?: unknown, url = 'http://localhost/api/vehicles/x/assignment') => new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
});
const assign = (assignedUlId: unknown, id = VEHICLE.name) => patchAssignment(jsonReq('PATCH', { assignedUlId }), ctx(id));
const assignedUlOf = async (id = VEHICLE.id) =>
    (await db.execute({ sql: `SELECT assignedUlId FROM Vehicle WHERE id = ?`, args: [id] })).rows[0].assignedUlId;
const setAssigned = (ulId: string | null) =>
    db.execute({ sql: `UPDATE Vehicle SET assignedUlId = ? WHERE id = ?`, args: [ulId, VEHICLE.id] });

beforeEach(async () => {
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-92', name: 'DT 92', slug: 'dt-92' });
    await seedUniteLocale({ id: 'ul-paris-15', name: 'Paris 15', slug: 'paris-15', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-boulogne', name: 'Boulogne', slug: 'boulogne', dtId: 'dt-dt-92' });
    await seedDtBackingUl('dt-dt-75', { name: 'DT 75 (DT)', slug: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-92', { name: 'DT 92 (DT)', slug: 'dt-dt-92' });
    await seedVehicle({ ...VEHICLE, type: 'VPSP', ulId: BACKING, firstRegistrationDate: '2020-01-01' });
    await seedVehicle({ id: 'V-P15', name: 'VL-P15', plate: 'P15-001-AA', ulId: 'ul-paris-15' });
});

describe('PATCH /api/vehicles/[id]/assignment', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await assign('ul-paris-15')).status).toBe(401);
    });

    it('403 pour un ADMIN de l\'UL attributaire (même RESP_VEHICULE), rien ne change', async () => {
        await setAssigned('ul-paris-15');
        for (const roles of [['ADMIN'], ['RESP_VEHICULE'], ['DT', 'INACTIF']]) {
            mockedAuth.mockResolvedValue(ulSession('ul-paris-15', roles));
            expect((await assign(null)).status).toBe(403);
        }
        expect(await assignedUlOf()).toBe('ul-paris-15');
    });

    it('400 sur un corps invalide (chaîne vide, champ absent)', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await assign('')).status).toBe(400);
        expect((await patchAssignment(jsonReq('PATCH', {}), ctx(VEHICLE.name))).status).toBe(400);
    });

    it('404 sur un véhicule inconnu', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await assign('ul-paris-15', 'INCONNU')).status).toBe(404);
    });

    it('400 sur un véhicule d\'une UL réelle', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await assign('ul-paris-7', 'VL-P15')).status).toBe(400);
    });

    it('400 sur une cible UL d\'appui, d\'une autre DT ou inconnue', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await assign(BACKING)).status).toBe(400);
        expect((await assign('ul-boulogne')).status).toBe(400);
        expect((await assign('ul-inconnue')).status).toBe(400);
        expect(await assignedUlOf()).toBeNull();
    });

    it('403 pour la DT d\'une autre DT', async () => {
        mockedAuth.mockResolvedValue(dt92Session());
        expect((await assign('ul-boulogne')).status).toBe(403);
        expect(await assignedUlOf()).toBeNull();
    });

    it('200 : attribue, réattribue puis retire, sans toucher à ulId', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await assign('ul-paris-15');
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ success: true, assignedUlId: 'ul-paris-15', assignedUlName: 'Paris 15' });
        expect(await assignedUlOf()).toBe('ul-paris-15');

        expect((await assign('ul-paris-7')).status).toBe(200);
        expect(await assignedUlOf()).toBe('ul-paris-7');

        expect((await assign(null)).status).toBe(200);
        expect(await assignedUlOf()).toBeNull();
        const row = await db.execute({ sql: `SELECT ulId FROM Vehicle WHERE id = ?`, args: [VEHICLE.id] });
        expect(row.rows[0].ulId).toBe(BACKING);
    });

    it('200 pour un SUPER_ADMIN hors DT', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-boulogne', ['SUPER_ADMIN']));
        expect((await assign('ul-paris-15')).status).toBe(200);
    });

    it('GET : UL réelles de la même DT, triées par nom', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await getAssignment(jsonReq('GET'), ctx(VEHICLE.name));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
            assignedUlId: null,
            uls: [{ id: 'ul-paris-15', name: 'Paris 15' }, { id: 'ul-paris-7', name: 'Paris 7' }],
        });
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        expect((await getAssignment(jsonReq('GET'), ctx(VEHICLE.name))).status).toBe(403);
    });
});

describe('accès de l\'UL attributaire', () => {
    beforeEach(async () => {
        await setAssigned('ul-paris-15');
    });

    type ListedVehicle = { name: string; assignedByDt?: boolean; assignedUlName?: string | null };
    const list = async (url = 'http://localhost/api/vehicles') =>
        (await (await listVehicles(new Request(url))).json()) as ListedVehicle[];

    it('liste de l\'UL attributaire : contient le véhicule, drapeau « Attribué par la DT »', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        const vehicles = await list();
        expect(vehicles.map(v => v.name).sort()).toEqual(['VL-P15', 'VPSP 753']);
        expect(vehicles.find(v => v.name === 'VPSP 753')).toMatchObject({ assignedByDt: true, assignedUlName: 'Paris 15' });
        expect(vehicles.find(v => v.name === 'VL-P15')?.assignedByDt).toBe(false);
    });

    it('liste de la DT : le véhicule reste, avec le nom de l\'UL attributaire', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const vehicles = await list();
        expect(vehicles).toHaveLength(1);
        expect(vehicles[0]).toMatchObject({ name: 'VPSP 753', assignedByDt: false, assignedUlName: 'Paris 15' });
    });

    it('vue globale : le véhicule n\'apparaît qu\'une fois', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const names = (await list('http://localhost/api/vehicles?view=dt')).map(v => v.name);
        expect(names.filter(n => n === 'VPSP 753')).toHaveLength(1);
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15', ['ADMIN', 'CHVL']));
        const fromUl = (await list('http://localhost/api/vehicles?view=dt')).map(v => v.name);
        expect(fromUl.filter(n => n === 'VPSP 753')).toHaveLength(1);
    });

    it('une autre UL ne le voit pas dans sa liste', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-7'));
        expect((await list()).map(v => v.name)).toEqual([]);
    });

    it('calendrier de l\'UL attributaire : contient le véhicule', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        const res = await getCalendar(new Request('http://localhost/api/vehicles/calendar'));
        const body = await res.json() as { vehicles: Array<{ name: string }> };
        expect(body.vehicles.map(v => v.name)).toContain('VPSP 753');
    });

    it('gestion autorisée : fiche, édition, kilométrage, entretien, réservations', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        expect((await getVehicle(jsonReq('GET'), ctx(VEHICLE.name))).status).toBe(200);
        expect((await patchVehicle(jsonReq('PATCH', { notes: 'géré par Paris 15' }), ctx(VEHICLE.name))).status).toBe(200);
        expect((await patchMetrics(jsonReq('PATCH', { mileage: 4321 }), ctx(VEHICLE.id))).status).toBe(200);
        const maint = await postMaintenance(jsonReq('POST', { date: '2026-12-01', type: 'REVISION' }), ctx(VEHICLE.name));
        expect([200, 201]).toContain(maint.status);
        expect((await getReservations(new Request(`http://localhost/api/vehicles/${VEHICLE.id}/reservations`), ctx(VEHICLE.id))).status).toBe(200);
        const row = await db.execute({ sql: `SELECT notes, mileage FROM Vehicle WHERE id = ?`, args: [VEHICLE.id] });
        expect(row.rows[0]).toMatchObject({ notes: 'géré par Paris 15', mileage: 4321 });
    });

    it('PATCH du véhicule n\'accepte pas assignedUlId (attribution inchangée)', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        await patchVehicle(jsonReq('PATCH', { assignedUlId: null, notes: 'x' }), ctx(VEHICLE.name));
        expect(await assignedUlOf()).toBe('ul-paris-15');
    });

    it('DELETE : 403 pour l\'UL attributaire, le véhicule reste', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        expect((await deleteVehicle(jsonReq('DELETE'), ctx(VEHICLE.name))).status).toBe(403);
        const row = await db.execute({ sql: `SELECT 1 FROM Vehicle WHERE id = ?`, args: [VEHICLE.id] });
        expect(row.rows).toHaveLength(1);
    });

    it('autre UL : 404 sur la fiche et l\'édition', async () => {
        mockedAuth.mockResolvedValue(ulSession('ul-paris-7'));
        expect((await getVehicle(jsonReq('GET'), ctx(VEHICLE.name))).status).toBe(404);
        expect((await patchVehicle(jsonReq('PATCH', { notes: 'non' }), ctx(VEHICLE.name))).status).toBe(404);
        expect((await deleteVehicle(jsonReq('DELETE'), ctx(VEHICLE.name))).status).toBe(404);
    });

    it('fiche : règles d\'emprunt de l\'UL attributaire (seuil carburant)', async () => {
        await db.execute(`UPDATE UniteLocale SET minFuelReturnPercent = 50 WHERE id = 'ul-paris-15'`);
        await db.execute(`UPDATE UniteLocale SET minFuelReturnPercent = 25 WHERE id = '${BACKING}'`);
        mockedAuth.mockResolvedValue(ulSession('ul-paris-15'));
        const body = await (await getVehicle(jsonReq('GET'), ctx(VEHICLE.name))).json();
        expect(body).toMatchObject({ minFuelReturnPercent: 50, assignedUlId: 'ul-paris-15', assignedUlName: 'Paris 15' });
    });

    it('contrôles de l\'UL attributaire : incluent le véhicule ; retrait → il en sort', async () => {
        const ids = async (ulId: string) => new Set((await loadUlControls(ulId, '2026-12-01')).map(r => r.vehicle.id));
        expect((await ids('ul-paris-15')).has(VEHICLE.id)).toBe(true);
        expect((await ids('ul-paris-7')).has(VEHICLE.id)).toBe(false);
        await setAssigned(null);
        expect((await ids('ul-paris-15')).has(VEHICLE.id)).toBe(false);
    });
});
