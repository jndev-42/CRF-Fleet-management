/**
 * Retour d'un trajet « Révision / Contrôle technique » (story 3, domain-model § 5) :
 * passages d'entretien créés dans la transaction du retour, sur la fiche
 * (PATCH /api/trips/[id]/checkin) comme au QR (POST /api/qr/[token]/checkin).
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

vi.mock('@/lib/push', () => ({
    sendPushNotification: vi.fn().mockResolvedValue(undefined),
    notifyRoles: vi.fn().mockResolvedValue(undefined),
}));

import { PATCH } from '@/app/api/trips/[id]/checkin/route';
import { POST as POST_QR_CHECKIN } from '@/app/api/qr/[token]/checkin/route';
import { GET as GET_QR_VEHICLE } from '@/app/api/qr/[token]/vehicle/route';
import { auth } from '@/auth';
import { MAINTENANCE_MISSION_TYPE } from '@/lib/mission-types';
import { parisDay } from '@/lib/maintenanceUtils';
import { db, seedVehicle, seedTrip, seedUser } from './setup';

const mockedAuth = vi.mocked(auth);
const driverSession = { user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVL', 'CHVPSP'], ulId: 'ul-paris-18' }, expires: '2099-01-01' };

type Via = 'fiche' | 'qr';

async function checkin(via: Via, body: Record<string, unknown>): Promise<Response> {
    const payload = { conditionIn: 'Bon état', mileageIn: 45200, fuelIn: 60, confirmMileageAnomaly: true, ...body };
    if (via === 'fiche') {
        const req = new Request('http://localhost/api/trips/trip-1/checkin', {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        });
        return PATCH(req, { params: Promise.resolve({ id: 'trip-1' }) });
    }
    const req = new Request('http://localhost/api/qr/tok-1/checkin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return POST_QR_CHECKIN(req, { params: Promise.resolve({ token: 'tok-1' }) });
}

async function setup(opts: { type?: string; pollutionTracking?: 0 | 1; missionType?: string } = {}) {
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'V1', type: opts.type ?? 'VL', status: 'IN_USE', mileage: 45000, qrToken: 'tok-1' });
    await db.execute({
        sql: `UPDATE "Vehicle" SET pollutionTracking = ?, nextCtDateOverride = '2030-01-01', nextPollutionDateOverride = '2030-06-01' WHERE id = 'V1'`,
        args: [opts.pollutionTracking ?? 0],
    });
    await seedTrip({ id: 'trip-1', vehicleId: 'V1', driverId: 'user-driver', mileageOut: 45000, missionType: opts.missionType ?? MAINTENANCE_MISSION_TYPE });
}

async function records() {
    const res = await db.execute(`SELECT type, date, mileage FROM "VehicleMaintenanceRecord" WHERE vehicleId = 'V1' ORDER BY type`);
    return res.rows.map(r => ({ type: r.type, date: r.date, mileage: Number(r.mileage) }));
}

async function overrides() {
    const res = await db.execute(`SELECT nextCtDateOverride, nextPollutionDateOverride FROM "Vehicle" WHERE id = 'V1'`);
    return { ct: res.rows[0].nextCtDateOverride, pollution: res.rows[0].nextPollutionDateOverride };
}

async function tripClosed() {
    const res = await db.execute(`SELECT checkInAt FROM "Trip" WHERE id = 'trip-1'`);
    return res.rows[0].checkInAt !== null;
}

describe.each<Via>(['fiche', 'qr'])('retour « Révision / Contrôle technique » (%s)', (via) => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockedAuth.mockResolvedValue(driverSession as never);
    });

    it('CT + révision → un passage CT_REVISION du jour au km retour, surcharge CT effacée', async () => {
        await setup();
        const res = await checkin(via, { completedMaintenance: { ct: true, revision: true } });
        expect(res.status).toBe(200);
        expect(await records()).toEqual([{ type: 'CT_REVISION', date: parisDay(), mileage: 45200 }]);
        expect(await overrides()).toEqual({ ct: null, pollution: '2030-06-01' });
    });

    it('CT seul sur un VPSP → passage CT, les deux surcharges effacées', async () => {
        await setup({ type: 'VPSP' });
        const res = await checkin(via, { completedMaintenance: { ct: true } });
        expect(res.status).toBe(200);
        expect((await records()).map(r => r.type)).toEqual(['CT']);
        expect(await overrides()).toEqual({ ct: null, pollution: null });
    });

    it('révision seule → passage REVISION, surcharges inchangées', async () => {
        await setup();
        const res = await checkin(via, { completedMaintenance: { revision: true } });
        expect(res.status).toBe(200);
        expect((await records()).map(r => r.type)).toEqual(['REVISION']);
        expect(await overrides()).toEqual({ ct: '2030-01-01', pollution: '2030-06-01' });
    });

    it('pollution suivie → passage POLLUTION, surcharge pollution effacée', async () => {
        await setup({ pollutionTracking: 1 });
        const res = await checkin(via, { completedMaintenance: { pollution: true } });
        expect(res.status).toBe(200);
        expect((await records()).map(r => r.type)).toEqual(['POLLUTION']);
        expect(await overrides()).toEqual({ ct: '2030-01-01', pollution: null });
    });

    it('CT + pollution suivie → deux passages', async () => {
        await setup({ pollutionTracking: 1 });
        const res = await checkin(via, { completedMaintenance: { ct: true, pollution: true } });
        expect(res.status).toBe(200);
        expect((await records()).map(r => r.type)).toEqual(['CT', 'POLLUTION']);
        expect(await overrides()).toEqual({ ct: null, pollution: null });
    });

    it('pollution non suivie → aucun passage', async () => {
        await setup({ pollutionTracking: 0 });
        const res = await checkin(via, { completedMaintenance: { pollution: true } });
        expect(res.status).toBe(200);
        expect(await records()).toEqual([]);
        expect(await overrides()).toEqual({ ct: '2030-01-01', pollution: '2030-06-01' });
    });

    it.each([{}, undefined])('rien coché (%s) → retour 200, aucun passage', async (completedMaintenance) => {
        await setup();
        const res = await checkin(via, completedMaintenance === undefined ? {} : { completedMaintenance });
        expect(res.status).toBe(200);
        expect(await tripClosed()).toBe(true);
        expect(await records()).toEqual([]);
    });

    it('autre motif (DPS) → champ ignoré, aucun passage', async () => {
        await setup({ missionType: 'DPS' });
        const res = await checkin(via, { completedMaintenance: { ct: true } });
        expect(res.status).toBe(200);
        expect(await records()).toEqual([]);
        expect(await overrides()).toEqual({ ct: '2030-01-01', pollution: '2030-06-01' });
    });

    it('Zod : completedMaintenance.ct non booléen → 400', async () => {
        await setup();
        const res = await checkin(via, { completedMaintenance: { ct: 'oui' } });
        expect(res.status).toBe(400);
        expect(await tripClosed()).toBe(false);
    });

    it("échec d'écriture du passage → 500 et rollback (trajet non clos)", async () => {
        await setup();
        await db.execute(`CREATE TRIGGER fail_maint BEFORE INSERT ON "VehicleMaintenanceRecord" BEGIN SELECT RAISE(ABORT, 'boom'); END`);
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const res = await checkin(via, { completedMaintenance: { ct: true } });
            expect(res.status).toBe(500);
        } finally {
            await db.execute(`DROP TRIGGER IF EXISTS fail_maint`);
            spy.mockRestore();
        }
        expect(await tripClosed()).toBe(false);
        const v = await db.execute(`SELECT status FROM "Vehicle" WHERE id = 'V1'`);
        expect(v.rows[0].status).toBe('IN_USE');
        expect(await overrides()).toEqual({ ct: '2030-01-01', pollution: '2030-06-01' });
    });
});

describe('GET /api/qr/[token]/vehicle — pollutionTracking', () => {
    beforeEach(() => {
        mockedAuth.mockResolvedValue(driverSession as never);
    });

    it.each([[1, true], [0, false]] as const)('pollutionTracking %s → %s', async (stored, expected) => {
        await setup({ pollutionTracking: stored });
        const res = await GET_QR_VEHICLE(new Request('http://localhost/api/qr/tok-1/vehicle'), { params: Promise.resolve({ token: 'tok-1' }) });
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.pollutionTracking).toBe(expected);
        expect(body.activeTrip.missionType).toBe(MAINTENANCE_MISSION_TYPE);
        // Aucune autre métadonnée d'entretien exposée au QR.
        expect(body).not.toHaveProperty('nextCtDateOverride');
        expect(body).not.toHaveProperty('brand');
    });
});
