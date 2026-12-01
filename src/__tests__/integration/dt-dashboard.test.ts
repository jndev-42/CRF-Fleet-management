/**
 * Tests d'intégration — tableau de bord DT : véhicules propres (UL d'appui) et gestion des
 * véhicules des UL de la DT par un porteur DT. La session d'une DT active porte
 * `ulId` = UL d'appui et `dtUlIds` = UL de la DT (UL d'appui comprise).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/push', () => ({ sendPushNotification: vi.fn().mockResolvedValue(undefined), notifyUsers: vi.fn(async () => true) }));

import { GET as listVehicles, POST as postVehicle } from '@/app/api/vehicles/route';
import { PATCH as patchMetrics } from '@/app/api/vehicles/[id]/metrics/route';
import { GET as getVehicle } from '@/app/api/vehicles/[id]/route';
import { GET as getReservations } from '@/app/api/vehicles/[id]/reservations/route';
import { GET as listTasks } from '@/app/api/fleet-tracking/tasks/route';
import { GET as listUls } from '@/app/api/ul/route';
import { POST as postMaintenance } from '@/app/api/vehicles/[id]/maintenance/route';
import { PATCH as patchVehicle } from '@/app/api/vehicles/[id]/route';
import { GET as getIncidents } from '@/app/api/vehicles/[id]/incidents/route';
import { PATCH as patchChecklistItem } from '@/app/api/checklist/[itemId]/route';
import { PATCH as patchReservation, DELETE as deleteReservation } from '@/app/api/reservations/[id]/route';
import { PATCH as checkIn } from '@/app/api/trips/[id]/checkin/route';
import { DELETE as deleteConnection } from '@/app/api/vehicles/[id]/connection/route';
import { POST as postDocument } from '@/app/api/vehicles/[id]/documents/route';
import { auth } from '@/auth';
import { db, seedChecklistItem, seedDirectionTerritoriale, seedDtBackingUl, seedTrip, seedUniteLocale, seedUser, seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);

const BACKING = 'ul-dt-dt-75';
const DT_UL_IDS = [BACKING, 'ul-paris-18', 'ul-paris-17'];

const dtSession = (roles: string[] = ['DT']) =>
    ({ user: { id: 'u-dt', email: 'dt@test.com', roles, ulId: BACKING, dtId: 'dt-dt-75', dtUlIds: DT_UL_IDS } }) as never;
/** Même compte hors DT : sur son UL réelle, sans périmètre DT. */
const ulSession = (roles: string[] = ['DT']) =>
    ({ user: { id: 'u-dt', email: 'dt@test.com', roles, ulId: 'ul-paris-18', dtId: null, dtUlIds: [] } }) as never;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const jsonReq = (method: string, body?: unknown, url = 'http://localhost/api/vehicles') => new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
});
const NEW_VEHICLE = { name: 'VL-DT-1', type: 'VL', plate: 'DT-100-AA', fuelLevel: 80, mileage: 1000 };

beforeEach(async () => {
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    await seedUniteLocale({ id: 'ul-paris-18', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-paris-17', name: 'Paris 17', slug: 'paris-17', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-lyon', name: 'Lyon', slug: 'lyon', dtId: 'dt-dt-69' });
    await seedDtBackingUl('dt-dt-75', { name: 'DT 75 (DT)', slug: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-69', { name: 'DT 69 (DT)', slug: 'dt-dt-69' });
    await seedVehicle({ id: 'V-P18', name: 'VL-P18', plate: 'P18-001-AA', ulId: 'ul-paris-18' });
    await seedVehicle({ id: 'V-LYON', name: 'VL-LYON', plate: 'LYO-001-AA', ulId: 'ul-lyon' });
});

describe('POST /api/vehicles — véhicule propre de la DT', () => {
    it('401 sans session, 403 pour un chauffeur, 400 sur un corps invalide', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await postVehicle(jsonReq('POST', NEW_VEHICLE))).status).toBe(401);
        mockedAuth.mockResolvedValue({ user: { id: 'c', roles: ['CHVL'], ulId: BACKING, dtUlIds: DT_UL_IDS } } as never);
        expect((await postVehicle(jsonReq('POST', NEW_VEHICLE))).status).toBe(403);
        mockedAuth.mockResolvedValue(dtSession());
        expect((await postVehicle(jsonReq('POST', { name: 'X' }))).status).toBe(400);
    });

    it('INACTIF cumulé au rôle DT : 403', async () => {
        mockedAuth.mockResolvedValue(dtSession(['DT', 'INACTIF']));
        expect((await postVehicle(jsonReq('POST', NEW_VEHICLE))).status).toBe(403);
    });

    it('crée le véhicule sur l\'UL d\'appui : visible en « Véhicules de la DT », dans aucune UL', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await postVehicle(jsonReq('POST', NEW_VEHICLE));
        expect(res.status).toBe(201);
        const row = await db.execute(`SELECT ulId FROM Vehicle WHERE name = 'VL-DT-1'`);
        expect(row.rows[0].ulId).toBe(BACKING);

        const own = await (await listVehicles(new Request('http://localhost/api/vehicles'))).json() as Array<{ name: string }>;
        expect(own.map(v => v.name)).toEqual(['VL-DT-1']);

        // Une UL réelle de la DT ne voit pas ce véhicule.
        mockedAuth.mockResolvedValue({ user: { id: 'a', roles: ['ADMIN'], ulId: 'ul-paris-18', dtUlIds: [] } } as never);
        const ul = await (await listVehicles(new Request('http://localhost/api/vehicles'))).json() as Array<{ name: string }>;
        expect(ul.map(v => v.name)).toEqual(['VL-P18']);
    });
});

describe('GET /api/vehicles?view=dt — vue globale', () => {
    it('montre les véhicules des UL de la DT et ceux de la DT, jamais ceux d\'une autre DT', async () => {
        await seedVehicle({ id: 'V-DT', name: 'VL-DT', plate: 'DT-001-AA', ulId: BACKING });
        mockedAuth.mockResolvedValue(dtSession());
        const res = await listVehicles(new Request('http://localhost/api/vehicles?view=dt'));
        expect(res.status).toBe(200);
        const names = (await res.json() as Array<{ name: string }>).map(v => v.name).sort();
        expect(names).toEqual(['VL-DT', 'VL-P18']);
    });
});

describe('gestion des véhicules d\'une UL de la DT (DT active)', () => {
    const patch = (id: string, body: unknown) =>
        patchMetrics(jsonReq('PATCH', body, `http://localhost/api/vehicles/${id}/metrics`), ctx(id));

    it('200 : modifie le kilométrage d\'un véhicule d\'une UL de sa DT', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await patch('V-P18', { mileage: 12345 });
        expect(res.status).toBe(200);
        const row = await db.execute(`SELECT mileage FROM Vehicle WHERE id = 'V-P18'`);
        expect(Number(row.rows[0].mileage)).toBe(12345);
    });

    it('404 : véhicule d\'une UL d\'une autre DT, rien n\'est modifié', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await patch('V-LYON', { mileage: 99999 })).status).toBe(404);
        const row = await db.execute(`SELECT mileage FROM Vehicle WHERE id = 'V-LYON'`);
        expect(Number(row.rows[0].mileage)).toBe(10000);
    });

    it('404 : hors DT, le même compte ne gère pas une autre UL (refus inchangé)', async () => {
        await seedVehicle({ id: 'V-P17', name: 'VL-P17', plate: 'P17-001-AA', ulId: 'ul-paris-17' });
        mockedAuth.mockResolvedValue(ulSession());
        expect((await patch('V-P17', { mileage: 5 })).status).toBe(404);
        // Sa propre UL reste gérable (droits véhicule du rôle DT).
        expect((await patch('V-P18', { mileage: 5 })).status).toBe(200);
    });

    it('403 : INACTIF cumulé au rôle DT', async () => {
        mockedAuth.mockResolvedValue(dtSession(['DT', 'INACTIF']));
        expect((await patch('V-P18', { mileage: 5 })).status).toBe(403);
    });

    it('fiche : lisible dans la DT, 404 pour une autre DT', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await getVehicle(jsonReq('GET'), ctx('VL-P18'))).status).toBe(200);
        expect((await getVehicle(jsonReq('GET'), ctx('VL-LYON'))).status).toBe(404);
    });

    it('réservations d\'un véhicule : lisibles dans la DT, 404 pour une autre DT', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const get = (id: string) => getReservations(new Request(`http://localhost/api/vehicles/${id}/reservations`), ctx(id));
        expect((await get('V-P18')).status).toBe(200);
        expect((await get('V-LYON')).status).toBe(404);
    });
});

describe('suivi technique — véhicules propres de la DT', () => {
    it('200 pour un porteur DT sur l\'UL d\'appui, 403 pour un chauffeur', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        expect((await listTasks(new Request('http://localhost/api/fleet-tracking/tasks'))).status).toBe(200);
        mockedAuth.mockResolvedValue({ user: { id: 'c', roles: ['CHVL'], ulId: BACKING, dtUlIds: DT_UL_IDS } } as never);
        expect((await listTasks(new Request('http://localhost/api/fleet-tracking/tasks'))).status).toBe(403);
    });
});

describe('GET /api/ul — UL d\'appui masquée', () => {
    it('ne liste que les UL réelles', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await listUls();
        const { uls } = await res.json() as { uls: Array<{ id: string }> };
        expect(uls.map(u => u.id).sort()).toEqual(['ul-lyon', 'ul-paris-17', 'ul-paris-18']);
    });
});

/**
 * Familles de routes à périmètre UL : une session DT active atteint le véhicule d'une UL de sa DT
 * (V-P18) et reste dehors pour celui d'une autre DT (V-LYON) — 403 ou 404 selon la route.
 */
describe('périmètre DT active par famille de routes', () => {
    const FUTURE = new Date(Date.now() + 5 * 86400_000);
    const futureWindow = { startTime: FUTURE.toISOString(), endTime: new Date(FUTURE.getTime() + 4 * 3600_000).toISOString() };

    beforeEach(async () => {
        await seedUser({ id: 'someone-else', email: 'someone@test.com', name: 'Someone' });
        for (const [veh, trip, item, res] of [['V-P18', 't-p18', 'ci-p18', 'r-p18'], ['V-LYON', 't-lyon', 'ci-lyon', 'r-lyon']]) {
            await seedTrip({ id: trip, vehicleId: veh, driverId: 'someone-else', checkInAt: new Date().toISOString(), conditionIn: 'BON' });
            await seedChecklistItem({ id: item, vehicleId: veh });
            await db.execute({
                sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES (?, ?, 'x@test.com', 'X', ?, ?, 'PENDING')`,
                args: [res, veh, futureWindow.startTime, futureWindow.endTime],
            });
        }
    });

    type Family = { name: string; call: (v: 'P18' | 'LYON') => Promise<Response>; allowed: (status: number) => boolean };
    const P = { P18: { id: 'V-P18', name: 'VL-P18', trip: 't-p18', item: 'ci-p18', res: 'r-p18' }, LYON: { id: 'V-LYON', name: 'VL-LYON', trip: 't-lyon', item: 'ci-lyon', res: 'r-lyon' } };
    const url = 'http://localhost/api/x';
    const FAMILIES: Family[] = [
        { name: 'maintenance POST', allowed: st => st === 200 || st === 201, call: v => postMaintenance(jsonReq('POST', { date: '2026-12-01', type: 'CT' }, url), ctx(P[v].name)) },
        { name: 'véhicule PATCH', allowed: st => st === 200, call: v => patchVehicle(jsonReq('PATCH', { notes: 'ok' }, url), ctx(P[v].name)) },
        { name: 'documents POST', allowed: st => st !== 403 && st !== 404, call: v => postDocument(new Request(url, { method: 'POST', body: new FormData() }), ctx(P[v].name)) },
        { name: 'trajet checkin', allowed: st => st === 400, call: v => checkIn(jsonReq('PATCH', { conditionIn: 'BON' }, url), ctx(P[v].trip)) },
        { name: 'réservation PATCH', allowed: st => st !== 403 && st !== 404, call: v => patchReservation(jsonReq('PATCH', { reason: 'x' }, url), ctx(P[v].res)) },
        { name: 'réservation DELETE', allowed: st => st === 200, call: v => deleteReservation(jsonReq('DELETE', undefined, url), ctx(P[v].res)) },
        { name: 'checklist PATCH', allowed: st => st === 200, call: v => patchChecklistItem(jsonReq('PATCH', { label: 'Pneus', required: true, order: 1 }, url), { params: Promise.resolve({ itemId: P[v].item }) }) },
        { name: 'connexion DELETE', allowed: st => st === 404 /* autorisé : véhicule non connecté */, call: v => deleteConnection(jsonReq('DELETE', undefined, url), ctx(P[v].name)) },
        { name: 'incidents GET', allowed: st => st === 200, call: v => getIncidents(jsonReq('GET', undefined, url), ctx(P[v].name)) },
    ];

    it.each(FAMILIES.map(f => [f.name, f] as const))('%s : UL de la DT acceptée', async (_n, fam) => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await fam.call('P18');
        expect(fam.allowed(res.status), `statut ${res.status}`).toBe(true);
    });

    it.each(FAMILIES.map(f => [f.name, f] as const))('%s : UL d\'une autre DT refusée (403/404)', async (_n, fam) => {
        mockedAuth.mockResolvedValue(dtSession());
        const res = await fam.call('LYON');
        expect([403, 404], `statut ${res.status}`).toContain(res.status);
    });
});
