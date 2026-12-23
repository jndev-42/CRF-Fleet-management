/**
 * Livrable 5/5 de SPEC-dt-structure (CAP-8, CAP-9) : véhicules propres d'une DT empruntables
 * et réservables par tout chauffeur éligible, validés par les porteurs DT ; notifications
 * adressées aux porteurs DT. `@/lib/push` n'est PAS mocké : on lit les lignes `Notification`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
    getRenaultVehicleData: vi.fn().mockResolvedValue(null),
    isConnectedInDb: vi.fn().mockResolvedValue(false),
}));

import { POST as postReservation } from '@/app/api/vehicles/[id]/reservations/route';
import { PATCH as patchReservation, DELETE as deleteReservation } from '@/app/api/reservations/[id]/route';
import { POST as postTrip } from '@/app/api/trips/route';
import { POST as postIncident } from '@/app/api/incidents/route';
import { GET as getVehicle } from '@/app/api/vehicles/[id]/route';
import { GET as getDrivers } from '@/app/api/vehicles/[id]/drivers/route';
import { sendPushNotification, notifyUsers } from '@/lib/push';
import { auth } from '@/auth';
import {
    db, seedRoles, seedUser, seedUserRole, seedUserUL, seedVehicle, seedUniteLocale,
    seedDirectionTerritoriale, seedDtBackingUl,
} from './setup';

const mockedAuth = vi.mocked(auth);
const HOUR = 60 * 60 * 1000;
const iso = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const BACKING = 'ul-dt-dt-75';
const DT_UL_IDS = ['ul-a', 'ul-b', BACKING];

async function notifs(userId: string) {
    return (await db.execute({ sql: `SELECT title, ulId FROM "Notification" WHERE userId = ?`, args: [userId] })).rows;
}

function session(id: string, roles: string[], ulId = 'ul-a', dtUlIds?: string[]) {
    mockedAuth.mockResolvedValue({
        user: { id, email: `${id}@dev.local`, name: id, roles, ulId, ...(dtUlIds ? { dtUlIds, dtId: 'dt-dt-75' } : {}) },
    } as never);
}

const reservationReq = (body: Record<string, unknown>) => new Request('http://localhost/api/vehicles/x/reservations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const window = () => ({ startTime: iso(24), endTime: iso(26) });

async function user(id: string, ulId: string, roles: string[], isHome = true) {
    await seedUser({ id, email: `${id}@dev.local`, name: id });
    for (const r of roles) await seedUserRole(id, r);
    await seedUserUL({ userId: id, ulId, isHome, roles });
}

beforeEach(async () => {
    await seedRoles();
    await seedRoles(['DT']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    await seedUniteLocale({ id: 'ul-a', name: 'UL A', slug: 'ul-a', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-b', name: 'UL B', slug: 'ul-b', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-x', name: 'UL X', slug: 'ul-x', dtId: 'dt-dt-69' });
    await seedDtBackingUl('dt-dt-75');
    await seedVehicle({ id: 'DTV', name: 'DT VL', type: 'VL', plate: 'DT-001-VL', ulId: BACKING });
    await seedVehicle({ id: 'DTP', name: 'DT VPSP', type: 'VPSP', plate: 'DT-002-VP', ulId: BACKING });
    await seedVehicle({ id: 'ULV', name: 'UL B VL', type: 'VL', plate: 'UB-001-VL', ulId: 'ul-b' });
    await user('chvl', 'ul-a', ['CHVL']);
    await user('adminA', 'ul-a', ['ADMIN']);
    await user('adminchvl', 'ul-a', ['ADMIN', 'CHVL']);
    await user('dtholder', 'ul-b', ['DT']);
    await user('dtother', 'ul-x', ['DT']);
});

describe('réservation d\'un véhicule propre de la DT', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null as never);
        expect((await postReservation(reservationReq(window()), params('DTV'))).status).toBe(401);
    });

    it('400 : corps invalide', async () => {
        session('chvl', ['CHVL']);
        const res = await postReservation(reservationReq({ startTime: 'nope', endTime: 'nope' }), params('DTV'));
        expect(res.status).toBe(400);
    });

    it('CHVL d\'une UL de la DT : 201 PENDING, porteur DT notifié (UL d\'appui), ni l\'admin d\'UL ni une autre DT', async () => {
        session('chvl', ['CHVL']);
        const res = await postReservation(reservationReq(window()), params('DTV'));
        expect(res.status).toBe(201);
        expect((await res.json()).status).toBe('PENDING');

        const holder = await notifs('dtholder');
        expect(holder).toHaveLength(1);
        expect(holder[0].ulId).toBe(BACKING);
        expect(await notifs('adminA')).toHaveLength(0);
        expect(await notifs('dtother')).toHaveLength(0);
    });

    it('CHVL face à un VPSP de la DT : 403 (rôle)', async () => {
        session('chvl', ['CHVL']);
        expect((await postReservation(reservationReq(window()), params('DTP'))).status).toBe(403);
    });

    it('CHVL d\'une UL d\'une autre DT : accepté (tout chauffeur éligible)', async () => {
        await user('chvlx', 'ul-x', ['CHVL']);
        session('chvlx', ['CHVL'], 'ul-x');
        expect((await postReservation(reservationReq(window()), params('DTV'))).status).toBe(201);
    });

    it('véhicule d\'une autre UL : refus inchangé (404)', async () => {
        session('chvl', ['CHVL']);
        expect((await postReservation(reservationReq(window()), params('ULV'))).status).toBe(404);
    });

    it('ADMIN d\'UL sans rôle chauffeur : 404', async () => {
        session('adminA', ['ADMIN']);
        expect((await postReservation(reservationReq(window()), params('DTV'))).status).toBe(404);
    });

    it('ADMIN + CHVL d\'UL : reste PENDING (pas d\'auto-validation) et ne réserve pas pour autrui (403)', async () => {
        session('adminchvl', ['ADMIN', 'CHVL']);
        const own = await postReservation(reservationReq(window()), params('DTV'));
        expect(own.status).toBe(201);
        expect((await own.json()).status).toBe('PENDING');

        const other = await postReservation(
            reservationReq({ startTime: iso(48), endTime: iso(50), onBehalfOfUserId: 'chvl' }), params('DTV'));
        expect(other.status).toBe(403);
    });

    it('INACTIF : 403', async () => {
        session('chvl', ['CHVL', 'INACTIF']);
        expect((await postReservation(reservationReq(window()), params('DTV'))).status).toBe(403);
    });

    it('porteur DT, DT active : réserve pour autrui, validée d\'office', async () => {
        session('dtholder', ['DT'], BACKING, DT_UL_IDS);
        const res = await postReservation(
            reservationReq({ ...window(), onBehalfOfUserId: 'chvl' }), params('DTV'));
        expect(res.status).toBe(201);
        expect((await res.json()).status).toBe('VALIDATED');
    });
});

describe('validation, modification, suppression', () => {
    async function pending() {
        await db.execute({
            sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES ('r1','DTV','chvl@dev.local','chvl',?,?,'PENDING')`,
            args: [iso(24), iso(26)],
        });
    }
    const req = () => new Request('http://localhost/api/reservations/r1', { method: 'PATCH' });

    it('porteur DT en DT active : 200 ; le chauffeur voit la notification dans son UL', async () => {
        await pending();
        session('dtholder', ['DT'], BACKING, DT_UL_IDS);
        expect((await patchReservation(req(), params('r1'))).status).toBe(200);

        const mine = await notifs('chvl');
        expect(mine).toHaveLength(1);
        expect(mine[0].ulId).toBe('ul-a');
    });

    it('ADMIN d\'UL : 404 ; chauffeur propriétaire : 403 (ne valide pas)', async () => {
        await pending();
        session('adminA', ['ADMIN']);
        expect((await patchReservation(req(), params('r1'))).status).toBe(404);
        session('chvl', ['CHVL']);
        expect((await patchReservation(req(), params('r1'))).status).toBe(403);
    });

    it('un chauffeur supprime SA réservation, pas celle d\'un autre', async () => {
        await pending();
        await user('chvl2', 'ul-a', ['CHVL']);
        const del = () => deleteReservation(new Request('http://localhost/api/reservations/r1', { method: 'DELETE' }), params('r1'));
        session('chvl2', ['CHVL']);
        expect((await del()).status).toBe(404);
        session('chvl', ['CHVL']);
        expect((await del()).status).toBe(200);
    });
});

describe('prise, fiche et conducteurs', () => {
    const trip = (vehicleId: string) => new Request('http://localhost/api/trips', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, missionType: 'Logistique', conditionOut: 'BON', dsaChecked: false }),
    });

    it('CHVL éligible : 201 sur un VL de la DT ; VPSP : 403 ; véhicule d\'une autre UL : 404', async () => {
        session('chvl', ['CHVL']);
        expect((await postTrip(trip('DTV'))).status).toBe(201);
        expect((await postTrip(trip('DTP'))).status).toBe(403);
        expect((await postTrip(trip('ULV'))).status).toBe(404);
    });

    it('papiers bloqués : 403', async () => {
        await db.execute(`UPDATE "User" SET papiers_valides = 0, start_date_invalidation_process = '2020-01-01T00:00:00.000Z' WHERE id = 'chvl'`);
        session('chvl', ['CHVL']);
        expect((await postTrip(trip('DTV'))).status).toBe(403);
    });

    it('réservé par un autre : 403, même pour l\'admin d\'UL chauffeur', async () => {
        await db.execute({
            sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES ('rv','DTV','other@dev.local','Autre',?,?,'VALIDATED')`,
            args: [iso(-1), iso(1)],
        });
        session('adminchvl', ['ADMIN', 'CHVL']);
        expect((await postTrip(trip('DTV'))).status).toBe(403);
    });

    it('INACTIF : 403', async () => {
        session('chvl', ['CHVL', 'INACTIF']);
        expect((await postTrip(trip('DTV'))).status).toBe(403);
    });

    it('un chauffeur ouvre la fiche et la liste des conducteurs ; l\'admin d\'UL non chauffeur, non', async () => {
        session('chvl', ['CHVL']);
        const res = await getVehicle(new Request('http://localhost/api/vehicles/DT%20VL'), params('DT VL'));
        expect(res.status).toBe(200);
        expect((await res.json()).isDtOwned).toBe(true);
        expect((await getDrivers(new Request('http://localhost/x'), params('DTV'))).status).toBe(200);

        session('adminA', ['ADMIN']);
        expect((await getVehicle(new Request('http://localhost/api/vehicles/DT%20VL'), params('DT VL'))).status).toBe(404);
        expect((await getDrivers(new Request('http://localhost/x'), params('DTV'))).status).toBe(404);
    });
});

describe('notifications d\'un véhicule de DT', () => {
    it('incident déclaré : porteurs de cette DT seulement, in-app sous l\'UL d\'appui', async () => {
        session('chvl', ['CHVL']);
        const res = await postIncident(new Request('http://localhost/api/incidents', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vehicleId: 'DTV', type: 'FLASH', status: 'SUBMITTED' }),
        }));
        expect(res.status).toBe(201);
        expect(await notifs('dtholder')).toHaveLength(1);
        expect((await notifs('dtholder'))[0].ulId).toBe(BACKING);
        expect(await notifs('dtother')).toHaveLength(0);
        expect(await notifs('adminA')).toHaveLength(0);
    });

    const args = { headings: { fr: 'T' }, contents: { fr: 'M' }, mail: { kind: 'expense-submitted' as const } };

    it('quels que soient les rôles demandés (crons, kilométrage, retour) : porteurs DT seuls', async () => {
        await sendPushNotification({ ...args, roles: ['ADMIN', 'RESP_VEHICULE', 'CHVPSP', 'PRESIDENT'], ulId: BACKING });
        expect(await notifs('dtholder')).toHaveLength(1);
        for (const id of ['adminA', 'adminchvl', 'chvl', 'dtother']) expect(await notifs(id)).toHaveLength(0);
    });

    it('rôle DT porté globalement avec rattachement dans la DT ; compte INACTIF exclu', async () => {
        await user('dtglobal', 'ul-a', []);
        await seedUserRole('dtglobal', 'DT');
        await user('dtblocked', 'ul-a', ['DT', 'INACTIF']);
        await sendPushNotification({ ...args, roles: ['ADMIN'], ulId: BACKING });
        expect(await notifs('dtglobal')).toHaveLength(1);
        expect(await notifs('dtblocked')).toHaveLength(0);
    });

    it('aucun porteur : aucune notification', async () => {
        await db.execute(`DELETE FROM "UserUL" WHERE userId = 'dtholder'`);
        await sendPushNotification({ ...args, roles: ['ADMIN'], ulId: BACKING });
        expect((await db.execute(`SELECT id FROM "Notification"`)).rows).toHaveLength(0);
    });

    it('notifyUsers : un chauffeur est notifié sous son UL de rattachement principal, un porteur DT sous l\'UL d\'appui', async () => {
        await notifyUsers({ userIds: ['chvl', 'dtholder'], title: 'x', message: 'y', mail: { kind: 'expense-submitted' }, ulId: BACKING });
        expect((await notifs('chvl'))[0].ulId).toBe('ul-a');
        expect((await notifs('dtholder'))[0].ulId).toBe(BACKING);
    });

    it('UL ordinaire : comportement inchangé', async () => {
        await sendPushNotification({ ...args, roles: ['ADMIN'], ulId: 'ul-a' });
        expect(await notifs('adminA')).toHaveLength(1);
        expect(await notifs('dtholder')).toHaveLength(0);
    });
});
