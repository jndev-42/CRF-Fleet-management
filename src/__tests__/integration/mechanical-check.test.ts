import { describe, it, expect, vi, beforeEach } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { createClient } from '@libsql/client';
import {
    db,
    seedVehicle,
    seedUser,
    seedUserRole,
    seedUniteLocale,
    seedTrip,
} from './setup';
import { MECHANICAL_CHECK_ITEMS, type MechanicalCheckItemInput } from '@/lib/mechanicalCheck';
import { listTrips, getTripDetail } from '@/lib/logbook/server';

const sendPushNotificationMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@/lib/db', async () => {
    const setup = await import('./setup');
    return { db: setup.db };
});

vi.mock('@/auth', () => ({
    auth: vi.fn(),
}));

import { auth } from '@/auth';
const mockedAuth = vi.mocked(auth);

function mockSession(user: { id: string; email: string; name: string; roles: string[]; ulId: string }) {
    mockedAuth.mockResolvedValue({
        user,
        expires: '2099-01-01T00:00:00.000Z',
    } as never);
}

vi.mock('@/lib/push', () => ({
    sendPushNotification: (...args: unknown[]) => sendPushNotificationMock(...args),
}));

vi.mock('@/lib/vehicle-connection', () => ({
    isConnectedInDb: vi.fn().mockResolvedValue(false),
    getRenaultVehicleData: vi.fn(),
}));

import { POST as createVehicle } from '@/app/api/vehicles/route';
import { GET as getVehicle, PATCH as patchVehicle, DELETE as deleteVehicle } from '@/app/api/vehicles/[id]/route';
import { GET as listMechanicalChecks, POST as postMechanicalCheck } from '@/app/api/vehicles/[id]/mechanical-checks/route';
import { POST as postTrip } from '@/app/api/trips/route';
import { PATCH as checkInTrip } from '@/app/api/trips/[id]/checkin/route';
import { DELETE as deleteTrip } from '@/app/api/trips/[id]/route';
import { GET as getQrVehicle } from '@/app/api/qr/[token]/vehicle/route';
import { POST as qrCheckOut } from '@/app/api/qr/[token]/checkout/route';
import { POST as qrCheckIn } from '@/app/api/qr/[token]/checkin/route';
import { POST as postQrMechanicalCheck } from '@/app/api/qr/[token]/mechanical-checks/route';

function allOkItems(): MechanicalCheckItemInput[] {
    return MECHANICAL_CHECK_ITEMS.map(item => ({ key: item.key, status: 'OK' }));
}

function itemsWithIssue(status: 'FIXED' | 'UNRESOLVED', comment: string): MechanicalCheckItemInput[] {
    const items = allOkItems();
    items[1] = { key: items[1].key, status, comment };
    return items;
}

describe('Vérification mécanique mensuelle — intégration API', () => {
    beforeEach(async () => {
        mockedAuth.mockReset();
        sendPushNotificationMock.mockReset();
        sendPushNotificationMock.mockResolvedValue(undefined);
        await seedUniteLocale({ id: 'ul-paris-18', name: 'UL Paris 18', slug: 'paris-18' });
        await seedUniteLocale({ id: 'ul-paris-15', name: 'UL Paris 15', slug: 'paris-15' });
    });

    it('permet à un gestionnaire d’activer/désactiver mechanicalCheckEnabled et refuse CHVL (403)', async () => {
        await seedUser({ id: 'admin-1', email: 'admin@test.com', name: 'Admin' });
        await seedUserRole('admin-1', 'ADMIN');
        mockSession({ id: 'admin-1', email: 'admin@test.com', name: 'Admin', roles: ['ADMIN'], ulId: 'ul-paris-18' });

        const createRes = await createVehicle(new Request('http://localhost/api/vehicles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'VL-MECA-1',
                type: 'VL',
                plate: 'AA-111-AA',
                fuelLevel: 80,
                mileage: 12000,
                mechanicalCheckEnabled: true,
            }),
        }));
        expect(createRes.status).toBe(201);
        const created = await createRes.json();
        expect(created.mechanicalCheckEnabled).toBe(true);

        const getRes = await getVehicle(new Request('http://localhost/api/vehicles/VL-MECA-1'), {
            params: Promise.resolve({ id: 'VL-MECA-1' }),
        });
        expect(getRes.status).toBe(200);
        const detail = await getRes.json();
        expect(detail.mechanicalCheckEnabled).toBe(true);
        expect(detail.mechanicalCheckStatus.due).toBe(true);

        // CHVL ne peut pas modifier l'option
        await seedUser({ id: 'chvl-1', email: 'chvl@test.com', name: 'Chauffeur' });
        await seedUserRole('chvl-1', 'CHVL');
        mockSession({ id: 'chvl-1', email: 'chvl@test.com', name: 'Chauffeur', roles: ['CHVL'], ulId: 'ul-paris-18' });
        const forbiddenRes = await patchVehicle(new Request('http://localhost/api/vehicles/VL-MECA-1', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mechanicalCheckEnabled: false }),
        }), { params: Promise.resolve({ id: 'VL-MECA-1' }) });
        expect(forbiddenRes.status).toBe(403);
    });

    it('enregistre la vérification au départ (CHECKOUT) et ne la redemande plus ce mois-ci', async () => {
        await seedVehicle({ id: 'v-1', name: 'VL18', ulId: 'ul-paris-18', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'drv-1', email: 'drv@test.com', name: 'Jean Dupont' });
        await seedUserRole('drv-1', 'CHVL');
        mockSession({ id: 'drv-1', email: 'drv@test.com', name: 'Jean Dupont', roles: ['CHVL'], ulId: 'ul-paris-18' });

        const outRes = await postTrip(new Request('http://localhost/api/trips', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                vehicleId: 'v-1',
                missionType: 'DPS',
                conditionOut: 'Bon état',
                dsaChecked: false,
                mechanicalCheck: { items: allOkItems() },
            }),
        }));
        expect(outRes.status).toBe(201);
        const trip = await outRes.json();

        // Tout OK -> aucune notification
        expect(sendPushNotificationMock).not.toHaveBeenCalled();

        // Fiche véhicule : due=false et la sortie porte sa vérification
        const vRes = await getVehicle(new Request('http://localhost/api/vehicles/VL18'), {
            params: Promise.resolve({ id: 'VL18' }),
        });
        const vData = await vRes.json();
        expect(vData.mechanicalCheckStatus.due).toBe(false);
        expect(vData.trips[0].mechanicalCheck?.status).toBe('COMPLETED');
        expect(vData.trips[0].mechanicalCheck?.stage).toBe('CHECKOUT');

        // Retour accepté sans nouvelle vérification
        const inRes = await checkInTrip(new Request(`http://localhost/api/trips/${trip.id}/checkin`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mileageIn: 10020, fuelIn: 70, conditionIn: 'Bon état' }),
        }), { params: Promise.resolve({ id: trip.id }) });
        expect(inRes.status).toBe(200);
    });

    it('bloque le retour (400) si due et absente, autorise l’esquive avec motif (N44) tout en laissant due=true', async () => {
        await seedVehicle({ id: 'v-2', name: 'VL19', ulId: 'ul-paris-18', status: 'IN_USE', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'drv-1', email: 'drv@test.com', name: 'Alice Martin' });
        await seedUserRole('drv-1', 'CHVL');
        await seedTrip({ id: 'trip-1', vehicleId: 'v-2', driverId: 'drv-1', mileageOut: 10000, checkInAt: null });
        mockSession({ id: 'drv-1', email: 'drv@test.com', name: 'Alice Martin', roles: ['CHVL'], ulId: 'ul-paris-18' });

        // Retour sans mechanicalCheck -> 400
        const blocked = await checkInTrip(new Request('http://localhost/api/trips/trip-1/checkin', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mileageIn: 10015, fuelIn: 70, conditionIn: 'Bon état' }),
        }), { params: Promise.resolve({ id: 'trip-1' }) });
        expect(blocked.status).toBe(400);

        // Esquive avec motif -> 200 + N44 + due reste true
        const skipped = await checkInTrip(new Request('http://localhost/api/trips/trip-1/checkin', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                mileageIn: 10015,
                fuelIn: 70,
                conditionIn: 'Bon état',
                mechanicalCheck: { mode: 'SKIPPED', reason: 'Départ sur urgence suivante' },
            }),
        }), { params: Promise.resolve({ id: 'trip-1' }) });
        expect(skipped.status).toBe(200);

        expect(sendPushNotificationMock).toHaveBeenCalledTimes(1);
        expect(sendPushNotificationMock.mock.calls[0][0].mail).toEqual({
            kind: 'mechanical-check-skipped',
            vehicle: 'VL19',
        });

        // Vérifie que due reste true et que l'historique contient l'esquive
        const vRes = await getVehicle(new Request('http://localhost/api/vehicles/VL19'), {
            params: Promise.resolve({ id: 'VL19' }),
        });
        const vData = await vRes.json();
        expect(vData.mechanicalCheckStatus.due).toBe(true);

        const histRes = await listMechanicalChecks(new Request('http://localhost/api/vehicles/VL19/mechanical-checks'), {
            params: Promise.resolve({ id: 'VL19' }),
        });
        const hist = await histRes.json();
        expect(hist.checks).toHaveLength(1);
        expect(hist.checks[0].status).toBe('SKIPPED');
        expect(hist.checks[0].skipReason).toBe('Départ sur urgence suivante');
    });

    it('permet la vérification pendant la sortie (DURING_TRIP), envoie N43 si problème et reste non bloquant si push échoue', async () => {
        await seedVehicle({ id: 'v-3', name: 'VL20', ulId: 'ul-paris-18', status: 'IN_USE', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'drv-1', email: 'drv@test.com', name: 'Paul' });
        await seedUser({ id: 'other-1', email: 'other@test.com', name: 'Tiers' });
        await seedUserRole('drv-1', 'CHVL');
        await seedUserRole('other-1', 'CHVL');
        await seedTrip({ id: 'trip-3', vehicleId: 'v-3', driverId: 'drv-1', mileageOut: 10000, checkInAt: null });

        // Tiers non conducteur -> 403
        mockSession({ id: 'other-1', email: 'other@test.com', name: 'Tiers', roles: ['CHVL'], ulId: 'ul-paris-18' });
        const denied = await postMechanicalCheck(new Request('http://localhost/api/vehicles/VL20/mechanical-checks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: allOkItems() }),
        }), { params: Promise.resolve({ id: 'VL20' }) });
        expect(denied.status).toBe(403);

        // Conducteur avec problème non corrigé + échec push -> 201 quand même
        sendPushNotificationMock.mockRejectedValueOnce(new Error('SMTP down'));
        mockSession({ id: 'drv-1', email: 'drv@test.com', name: 'Paul', roles: ['CHVL'], ulId: 'ul-paris-18' });
        const okRes = await postMechanicalCheck(new Request('http://localhost/api/vehicles/VL20/mechanical-checks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: itemsWithIssue('UNRESOLVED', 'Voyant huile allumé') }),
        }), { params: Promise.resolve({ id: 'VL20' }) });
        expect(okRes.status).toBe(201);
        const body = await okRes.json();
        expect(body.check.stage).toBe('DURING_TRIP');
        expect(body.check.hasIssues).toBe(true);
        expect(body.check.hasUnresolvedIssues).toBe(true);

        expect(sendPushNotificationMock).toHaveBeenCalledTimes(1);
        expect(sendPushNotificationMock.mock.calls[0][0].mail).toEqual({
            kind: 'mechanical-check-issues',
            vehicle: 'VL20',
        });

        // Seconde soumission sur le même mois -> 400
        const dupRes = await postMechanicalCheck(new Request('http://localhost/api/vehicles/VL20/mechanical-checks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: allOkItems() }),
        }), { params: Promise.resolve({ id: 'VL20' }) });
        expect(dupRes.status).toBe(400);

        // Cloisonnement UL sur GET historique -> 404
        mockSession({ id: 'other-1', email: 'other@test.com', name: 'Tiers', roles: ['CHVL'], ulId: 'ul-paris-15' });
        const outsideRes = await listMechanicalChecks(new Request('http://localhost/api/vehicles/VL20/mechanical-checks'), {
            params: Promise.resolve({ id: 'VL20' }),
        });
        expect(outsideRes.status).toBe(404);
    });

    it('supporte le parcours QR complet sans cloisonnement UL (checkout, during trip, checkin)', async () => {
        await seedVehicle({ id: 'v-qr', name: 'VL-QR', ulId: 'ul-paris-18', qrToken: 'tok-qr-1', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'drv-qr', email: 'drv-qr@test.com', name: 'Bénévole Renfort' });
        // Utilisateur d'une autre UL (bypass QR volontaire)
        mockSession({ id: 'drv-qr', email: 'drv-qr@test.com', name: 'Bénévole Renfort', roles: ['CHVL'], ulId: 'ul-paris-15' });

        const infoRes = await getQrVehicle(new Request('http://localhost/api/qr/tok-qr-1/vehicle'), {
            params: Promise.resolve({ token: 'tok-qr-1' }),
        });
        expect(infoRes.status).toBe(200);
        const info = await infoRes.json();
        expect(info.mechanicalCheckStatus.due).toBe(true);

        const outRes = await qrCheckOut(new Request('http://localhost/api/qr/tok-qr-1/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ missionType: 'DPS', conditionOut: 'Bon état' }),
        }), { params: Promise.resolve({ token: 'tok-qr-1' }) });
        expect(outRes.status).toBe(201);

        // Retour sans vérif -> 400
        const blockedIn = await qrCheckIn(new Request('http://localhost/api/qr/tok-qr-1/checkin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mileageIn: 10010, fuelIn: 70, conditionIn: 'Bon état' }),
        }), { params: Promise.resolve({ token: 'tok-qr-1' }) });
        expect(blockedIn.status).toBe(400);

        // Vérif pendant la sortie via QR -> 201
        const duringRes = await postQrMechanicalCheck(new Request('http://localhost/api/qr/tok-qr-1/mechanical-checks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: itemsWithIssue('FIXED', 'Ampoule changée') }),
        }), { params: Promise.resolve({ token: 'tok-qr-1' }) });
        expect(duringRes.status).toBe(201);

        // Retour QR maintenant accepté sans mechanicalCheck
        const okIn = await qrCheckIn(new Request('http://localhost/api/qr/tok-qr-1/checkin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mileageIn: 10010, fuelIn: 70, conditionIn: 'Bon état' }),
        }), { params: Promise.resolve({ token: 'tok-qr-1' }) });
        expect(okIn.status).toBe(200);
    });

    it('intègre le statut mécanique dans le carnet de bord et le filtre « À vérifier »', async () => {
        await seedVehicle({ id: 'v-lb', name: 'VL-LB', ulId: 'ul-paris-18', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'u-1', email: 'u1@test.com', name: 'Claire' });
        await seedTrip({ id: 't-ok', vehicleId: 'v-lb', driverId: 'u-1', checkInAt: '2026-04-02T10:00:00.000Z', mileageOut: 100, mileageIn: 110, conditionIn: 'Bon état' });
        await seedTrip({ id: 't-fixed', vehicleId: 'v-lb', driverId: 'u-1', checkInAt: '2026-04-03T10:00:00.000Z', mileageOut: 110, mileageIn: 120, conditionIn: 'Bon état' });
        await seedTrip({ id: 't-unres', vehicleId: 'v-lb', driverId: 'u-1', checkInAt: '2026-04-04T10:00:00.000Z', mileageOut: 120, mileageIn: 130, conditionIn: 'Bon état' });
        await seedTrip({ id: 't-skip', vehicleId: 'v-lb', driverId: 'u-1', checkInAt: '2026-04-05T10:00:00.000Z', mileageOut: 130, mileageIn: 140, conditionIn: 'Bon état' });

        await db.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck" (id, vehicleId, tripId, month, status, stage, performedByName, performedAt, items, hasIssues, hasUnresolvedIssues)
                  VALUES ('c-ok', 'v-lb', 't-ok', '2026-01', 'COMPLETED', 'CHECKIN', 'Claire', '2026-01-02T10:00:00.000Z', '[]', 0, 0),
                         ('c-fixed', 'v-lb', 't-fixed', '2026-02', 'COMPLETED', 'CHECKIN', 'Claire', '2026-02-03T10:00:00.000Z', '[]', 1, 0),
                         ('c-unres', 'v-lb', 't-unres', '2026-03', 'COMPLETED', 'CHECKIN', 'Claire', '2026-03-04T10:00:00.000Z', '[]', 1, 1),
                         ('c-skip', 'v-lb', 't-skip', '2026-04', 'SKIPPED', 'CHECKIN', 'Claire', '2026-04-05T10:00:00.000Z', NULL, 0, 0)`,
            args: [],
        });

        const { trips, flags } = await listTrips('v-lb');
        expect(trips).toHaveLength(4);
        expect(flags.get('t-ok')?.toCheck).toBe(false);
        expect(flags.get('t-fixed')?.toCheck).toBe(false);
        expect(flags.get('t-unres')?.toCheck).toBe(true);
        expect(flags.get('t-skip')?.toCheck).toBe(true);

        const detail = await getTripDetail(
            { id: 'v-lb', name: 'VL-LB', plate: 'AA', type: 'VL', ulName: 'UL Paris 18', ulId: 'ul-paris-18', assignedUlId: null, hasDSA: false, fuelType: 'Essence' },
            't-skip',
            { id: 'u-1', email: 'u1@test.com', name: 'Claire', roles: ['ADMIN'], ulId: 'ul-paris-18', availableULs: [], availableDTs: [], dtId: null, dtUlIds: [] },
        );
        expect(detail?.mechanicalCheck?.status).toBe('SKIPPED');
    });

    it('préserve l’historique à la suppression d’un trajet (tripId = NULL) et nettoie à la suppression du véhicule', async () => {
        await seedVehicle({ id: 'v-del', name: 'VL-DEL', ulId: 'ul-paris-18', mechanicalCheckEnabled: 1 });
        await seedUser({ id: 'adm-del', email: 'adm@test.com', name: 'Admin' });
        await seedTrip({ id: 't-del', vehicleId: 'v-del', driverId: 'adm-del', checkInAt: '2026-04-02T10:00:00.000Z' });
        await db.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck" (id, vehicleId, tripId, month, status, stage, performedByName, performedAt, items, hasIssues, hasUnresolvedIssues)
                  VALUES ('c-del', 'v-del', 't-del', '2026-04', 'COMPLETED', 'CHECKIN', 'Admin', '2026-04-02T10:00:00.000Z', '[]', 0, 0)`,
            args: [],
        });

        mockSession({ id: 'adm-del', email: 'adm@test.com', name: 'Admin', roles: ['ADMIN'], ulId: 'ul-paris-18' });

        const delTripRes = await deleteTrip(new Request('http://localhost/api/trips/t-del', { method: 'DELETE' }), {
            params: Promise.resolve({ id: 't-del' }),
        });
        expect(delTripRes.status).toBe(200);

        const afterTripDel = await db.execute(`SELECT tripId FROM "VehicleMechanicalCheck" WHERE id = 'c-del'`);
        expect(afterTripDel.rows).toHaveLength(1);
        expect(afterTripDel.rows[0].tripId).toBeNull();

        const delVehRes = await deleteVehicle(new Request('http://localhost/api/vehicles/VL-DEL', { method: 'DELETE' }), {
            params: Promise.resolve({ id: 'VL-DEL' }),
        });
        expect(delVehRes.status).toBe(200);

        const afterVehDel = await db.execute(`SELECT id FROM "VehicleMechanicalCheck" WHERE vehicleId = 'v-del'`);
        expect(afterVehDel.rows).toHaveLength(0);
    });

    it('refuse en 403 un compte INACTIF sur GET et POST /api/vehicles/[id]/mechanical-checks même dans la même UL et conducteur actif', async () => {
        await seedUser({ id: 'inactif-1', email: 'inactif@test.com', name: 'Ex Chauffeur' });
        await seedUserRole('inactif-1', 'INACTIF');
        await seedVehicle({ id: 'v-inactif', name: 'VL-INACTIF', status: 'IN_USE', ulId: 'ul-paris-18', mechanicalCheckEnabled: 1 });
        await seedTrip({ id: 't-inactif', vehicleId: 'v-inactif', driverId: 'inactif-1', mileageOut: 1000 });

        mockSession({ id: 'inactif-1', email: 'inactif@test.com', name: 'Ex Chauffeur', roles: ['INACTIF', 'CHVL'], ulId: 'ul-paris-18' });

        const getRes = await listMechanicalChecks(
            new Request('http://localhost/api/vehicles/VL-INACTIF/mechanical-checks'),
            { params: Promise.resolve({ id: 'VL-INACTIF' }) },
        );
        expect(getRes.status).toBe(403);

        const postRes = await postMechanicalCheck(
            new Request('http://localhost/api/vehicles/VL-INACTIF/mechanical-checks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: allOkItems() }),
            }),
            { params: Promise.resolve({ id: 'VL-INACTIF' }) },
        );
        expect(postRes.status).toBe(403);
        expect(sendPushNotificationMock).not.toHaveBeenCalled();
    });

    it('autorise le retour (fiche et QR) sans nouvelle vérification si la sortie a déjà été vérifiée le mois précédent', async () => {
        await seedUser({ id: 'drv-cross', email: 'cross@test.com', name: 'Chauffeur Nuit' });
        await seedUserRole('drv-cross', 'CHVL');
        mockSession({ id: 'drv-cross', email: 'cross@test.com', name: 'Chauffeur Nuit', roles: ['CHVL'], ulId: 'ul-paris-18' });

        // 1. Retour fiche véhicule (PATCH /api/trips/[id]/checkin)
        await seedVehicle({ id: 'v-cross-1', name: 'VL-CROSS-1', status: 'IN_USE', ulId: 'ul-paris-18', mechanicalCheckEnabled: 1 });
        await seedTrip({ id: 't-cross-1', vehicleId: 'v-cross-1', driverId: 'drv-cross', mileageOut: 10000 });
        await db.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck"
                  (id, vehicleId, tripId, month, status, stage, performedById, performedByName, performedAt, items, hasIssues, hasUnresolvedIssues, createdAt)
                  VALUES ('c-cross-1', 'v-cross-1', 't-cross-1', '2025-01', 'COMPLETED', 'CHECKOUT', 'drv-cross', 'Chauffeur Nuit', '2025-01-31T22:55:00.000Z', '[]', 0, 0, '2025-01-31T22:55:00.000Z')`,
            args: [],
        });

        const ficheRes = await checkInTrip(
            new Request('http://localhost/api/trips/t-cross-1/checkin', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mileageIn: 10025,
                    fuelIn: 75,
                    conditionIn: 'RAS',
                    cleanlinessIn: 'CLEAN',
                }),
            }),
            { params: Promise.resolve({ id: 't-cross-1' }) },
        );
        expect(ficheRes.status).toBe(200);

        // 2. Retour QR (POST /api/qr/[token]/checkin)
        await seedVehicle({ id: 'v-cross-2', name: 'VL-CROSS-2', status: 'IN_USE', ulId: 'ul-paris-18', qrToken: 'qr-cross-2', mechanicalCheckEnabled: 1 });
        await seedTrip({ id: 't-cross-2', vehicleId: 'v-cross-2', driverId: 'drv-cross', mileageOut: 20000 });
        await db.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck"
                  (id, vehicleId, tripId, month, status, stage, performedById, performedByName, performedAt, items, hasIssues, hasUnresolvedIssues, createdAt)
                  VALUES ('c-cross-2', 'v-cross-2', 't-cross-2', '2025-01', 'COMPLETED', 'DURING_TRIP', 'drv-cross', 'Chauffeur Nuit', '2025-01-31T22:58:00.000Z', '[]', 0, 0, '2025-01-31T22:58:00.000Z')`,
            args: [],
        });

        const qrRes = await qrCheckIn(
            new Request('http://localhost/api/qr/qr-cross-2/checkin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mileageIn: 20030,
                    fuelIn: 70,
                    conditionIn: 'RAS',
                    cleanlinessIn: 'CLEAN',
                }),
            }),
            { params: Promise.resolve({ token: 'qr-cross-2' }) },
        );
        expect(qrRes.status).toBe(200);
    });

    it('exécute scripts/add-vehicle-mechanical-check.ts en dry-run puis --apply de manière idempotente', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'mech-mig-'));
        const file = join(dir, 'mig.db');
        const url = `file:${file}`;
        const tsxBin = join(process.cwd(), 'node_modules', '.bin', 'tsx');
        const client = createClient({ url });
        try {
            await client.execute(`CREATE TABLE "Vehicle" (id TEXT PRIMARY KEY, name TEXT NOT NULL)`);

            // Dry-run : n'écrit rien
            execFileSync(tsxBin, ['scripts/add-vehicle-mechanical-check.ts'], {
                env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' },
                stdio: 'pipe',
            });
            const colsDry = await client.execute(`PRAGMA table_info("Vehicle")`);
            expect(colsDry.rows.some(r => r.name === 'mechanicalCheckEnabled')).toBe(false);

            // Premier --apply : ajoute colonne, table et index
            execFileSync(tsxBin, ['scripts/add-vehicle-mechanical-check.ts', '--apply'], {
                env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' },
                stdio: 'pipe',
            });
            const colsApplied = await client.execute(`PRAGMA table_info("Vehicle")`);
            expect(colsApplied.rows.some(r => r.name === 'mechanicalCheckEnabled')).toBe(true);
            const tableApplied = await client.execute(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'VehicleMechanicalCheck'`);
            expect(tableApplied.rows).toHaveLength(1);

            // Second --apply : idempotent sans erreur
            execFileSync(tsxBin, ['scripts/add-vehicle-mechanical-check.ts', '--apply'], {
                env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' },
                stdio: 'pipe',
            });
        } finally {
            client.close();
            rmSync(dir, { recursive: true, force: true });
        }
    }, 20000);
});
