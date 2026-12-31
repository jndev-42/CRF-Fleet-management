/**
 * Tests d'intégration — fonctionnalité Désinfection (VPSP).
 *
 * Couvre :
 *   - POST /api/trips (checkout) avec missionType = 'Désinfection'
 *     → vérifie la mise à jour de Vehicle.lastDesinfDate / nextDesinfMaxDate
 *     → rejette les véhicules non-VPSP
 *   - PATCH /api/trips/[id]/checkin pour une mission Désinfection
 *     → exige desinfResponsable + desinfLotNumber
 *     → les sauvegarde en base
 *   - GET /api/vehicles/[id]/desinfections
 *     → retourne la main courante des désinfections
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
  getRenaultVehicleData: vi.fn().mockResolvedValue(null),
  isConnectedInDb: vi.fn().mockResolvedValue(false),
}));

vi.mock('@/lib/push', () => ({
  sendPushNotification: vi.fn().mockResolvedValue(undefined),
  notifyRoles: vi.fn().mockResolvedValue(undefined),
}));

import { POST } from '@/app/api/trips/route';
import { PATCH } from '@/app/api/trips/[id]/checkin/route';
import { DELETE } from '@/app/api/trips/[id]/route';
import { GET as GET_DESINF } from '@/app/api/vehicles/[id]/desinfections/route';
import { auth } from '@/auth';
import { db, seedVehicle, seedUser, seedTrip } from './setup';

const mockedAuth = vi.mocked(auth);

function makeCheckOutRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeCheckInRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/trips/trip-1/checkin', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeGetRequest(): Request {
  return new Request('http://localhost/api/vehicles/VPSP01/desinfections');
}

const validCheckOutDesinf = {
  vehicleId: 'VPSP001',
  missionType: 'Désinfection',
  conditionOut: 'Bon état',
  dsaChecked: false,
};

const validCheckInBody = {
  conditionIn: 'Bon état',
  mileageIn: 10050,
  fuelIn: 70,
};

// `ulId: 'ul-paris-18'` sur les sessions de ce bloc : `POST /api/trips` applique un
// cloisonnement UL et refuse en 404 toute session dont l'UL ne correspond pas à celle
// du véhicule ('ul-paris-18' est le défaut de `seedVehicle`). Même convention que les
// sessions déjà explicites plus bas dans ce fichier.
describe('Désinfection — checkout (POST /api/trips)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects Désinfection mission on non-VPSP vehicle with 400', async () => {
    await seedUser({ id: 'user-chvpsp', email: 'chvpsp@test.com', name: 'Driver CHVPSP' });
    // VL type vehicle
    await seedVehicle({ id: 'VL001', name: 'VL186', type: 'VL', status: 'AVAILABLE' });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-chvpsp', email: 'chvpsp@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await POST(makeCheckOutRequest({ ...validCheckOutDesinf, vehicleId: 'VL001' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/VPSP/i);
  });

  it('creates trip for VPSP vehicle — desinf dates NOT set yet at checkout', async () => {
    await seedUser({ id: 'user-chvpsp', email: 'chvpsp@test.com', name: 'Driver CHVPSP' });
    await seedVehicle({
      id: 'VPSP001',
      name: 'VPSP01',
      type: 'VPSP',
      status: 'AVAILABLE',
      mileage: 10000,
      fuelLevel: 70,
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-chvpsp', email: 'chvpsp@test.com', name: 'Driver CHVPSP', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await POST(makeCheckOutRequest(validCheckOutDesinf));
    expect(res.status).toBe(201);

    // Desinf dates are set at CHECKIN, not checkout — should still be null
    const vehicleRes = await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [],
    });
    const v = vehicleRes.rows[0];
    expect(v.lastDesinfDate).toBeNull();
    expect(v.nextDesinfMaxDate).toBeNull();
  });
});

describe('Désinfection — checkin (PATCH /api/trips/[id]/checkin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when desinfResponsable is missing for Désinfection mission', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VPSP001',
      driverId: 'user-driver',
      missionType: 'Désinfection',
      mileageOut: 10000,
      fuelOut: 70,
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-2026-001' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/responsable|lot/i);
  });

  it('returns 400 when desinfLotNumber is missing for Désinfection mission', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VPSP001',
      driverId: 'user-driver',
      missionType: 'Désinfection',
      mileageOut: 10000,
      fuelOut: 70,
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfResponsable: 'Marc Dupont' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/responsable|lot/i);
  });

  it('saves desinfResponsable and desinfLotNumber on successful Désinfection checkin', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VPSP001',
      driverId: 'user-driver',
      missionType: 'Désinfection',
      mileageOut: 10000,
      fuelOut: 70,
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await PATCH(
      makeCheckInRequest({
        ...validCheckInBody,
        desinfResponsable: 'Marc Dupont',
        desinfLotNumber: 'LOT-2026-042',
      }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);

    // Verify DB fields were saved
    const tripRes = await db.execute({
      sql: `SELECT desinfResponsable, desinfLotNumber, checkInAt FROM "Trip" WHERE id = 'trip-1'`,
      args: [],
    });
    const t = tripRes.rows[0];
    expect(t.desinfResponsable).toBe('Marc Dupont');
    expect(t.desinfLotNumber).toBe('LOT-2026-042');
    expect(t.checkInAt).toBeTruthy();

    // Verify Vehicle desinf dates set at checkin
    const vehicleRes = await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [],
    });
    const v = vehicleRes.rows[0];
    expect(v.lastDesinfDate).toBeTruthy();
    expect(v.nextDesinfMaxDate).toBeTruthy();
    // Périodicité par défaut du véhicule : 3 mois
    const expected = await db.execute({
      sql: `SELECT date(?, '+3 months') AS d`,
      args: [v.lastDesinfDate as string],
    });
    expect(v.nextDesinfMaxDate).toBe(expected.rows[0].d);
  });

  it.each([1, 2])('pose l\'échéance à lastDesinfDate + %i mois selon la périodicité du véhicule', async (months) => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE', desinfIntervalMonths: months });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VPSP001',
      driverId: 'user-driver',
      missionType: 'Désinfection',
      mileageOut: 10000,
      fuelOut: 70,
    });
    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfResponsable: 'Jean Dupont', desinfLotNumber: 'LOT-1' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);

    const v = (await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate, date(lastDesinfDate, '+' || ? || ' months') AS expected FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [months],
    })).rows[0];
    expect(v.nextDesinfMaxDate).toBe(v.expected);
  });

  it('does NOT require desinf fields for non-Désinfection missions', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VPSP001',
      driverId: 'user-driver',
      missionType: 'DPS',
      mileageOut: 10000,
      fuelOut: 70,
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await PATCH(
      makeCheckInRequest(validCheckInBody),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
  });
});

describe('Désinfection — suppression trip (DELETE /api/trips/[id])', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makeDeleteRequest(): Request {
    return new Request('http://localhost/api/trips/trip-1', { method: 'DELETE' });
  }

  it('resets desinf dates to NULL when the only completed Désinfection trip is deleted', async () => {
    await seedUser({ id: 'user-admin', email: 'admin@test.com', name: 'Admin' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'AVAILABLE' });

    // Insert a completed désinfection trip directly
    await db.execute({
      sql: `INSERT INTO "Trip" (id, vehicleId, driverId, missionType, checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn, conditionOut, conditionIn)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: ['trip-1', 'VPSP001', 'user-admin', 'Désinfection',
        '2026-03-01T10:00:00.000Z', '2026-03-01T11:00:00.000Z',
        10000, 10050, 70, 68, 'Bon état', 'Bon état'],
    });
    // Set vehicle desinf dates as if checkin already happened
    await db.execute({
      sql: `UPDATE "Vehicle" SET lastDesinfDate = '2026-03-01', nextDesinfMaxDate = '2026-04-12' WHERE id = 'VPSP001'`,
      args: [],
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-admin', email: 'admin@test.com', roles: ['ADMIN'], ulId: 'ul-paris-18' },
    });

    const res = await DELETE(makeDeleteRequest(), { params: Promise.resolve({ id: 'trip-1' }) });
    expect(res.status).toBe(200);

    const vehicleRes = await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [],
    });
    expect(vehicleRes.rows[0].lastDesinfDate).toBeNull();
    expect(vehicleRes.rows[0].nextDesinfMaxDate).toBeNull();
  });

  it('rolls back desinf dates to previous Désinfection when one of multiple is deleted', async () => {
    await seedUser({ id: 'user-admin', email: 'admin@test.com', name: 'Admin' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'AVAILABLE' });

    // Insert two completed désinfection trips — older first
    await db.execute({
      sql: `INSERT INTO "Trip" (id, vehicleId, driverId, missionType, checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn, conditionOut, conditionIn)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: ['trip-old', 'VPSP001', 'user-admin', 'Désinfection',
        '2026-02-01T10:00:00.000Z', '2026-02-01T11:00:00.000Z',
        10000, 10050, 70, 68, 'Bon état', 'Bon état'],
    });
    await db.execute({
      sql: `INSERT INTO "Trip" (id, vehicleId, driverId, missionType, checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn, conditionOut, conditionIn)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: ['trip-1', 'VPSP001', 'user-admin', 'Désinfection',
        '2026-03-01T10:00:00.000Z', '2026-03-01T11:00:00.000Z',
        10050, 10100, 68, 65, 'Bon état', 'Bon état'],
    });
    await db.execute({
      sql: `UPDATE "Vehicle" SET lastDesinfDate = '2026-03-01', nextDesinfMaxDate = '2026-04-12' WHERE id = 'VPSP001'`,
      args: [],
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-admin', email: 'admin@test.com', roles: ['ADMIN'], ulId: 'ul-paris-18' },
    });

    const res = await DELETE(makeDeleteRequest(), { params: Promise.resolve({ id: 'trip-1' }) });
    expect(res.status).toBe(200);

    const vehicleRes = await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [],
    });
    // Should roll back to the older trip's checkin date
    expect(vehicleRes.rows[0].lastDesinfDate).toBe('2026-02-01');
    // Périodicité par défaut : 3 mois
    expect(vehicleRes.rows[0].nextDesinfMaxDate).toBe('2026-05-01');
  });

  it('recalcule avec la périodicité du véhicule quand une désinfection est supprimée', async () => {
    await seedUser({ id: 'user-admin', email: 'admin@test.com', name: 'Admin' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'AVAILABLE', desinfIntervalMonths: 1 });
    for (const [id, day] of [['trip-old', '2026-02-01'], ['trip-1', '2026-03-01']]) {
      await db.execute({
        sql: `INSERT INTO "Trip" (id, vehicleId, driverId, missionType, checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn, conditionOut, conditionIn)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: [id, 'VPSP001', 'user-admin', 'Désinfection',
          `${day}T10:00:00.000Z`, `${day}T11:00:00.000Z`,
          10000, 10050, 70, 68, 'Bon état', 'Bon état'],
      });
    }
    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-admin', email: 'admin@test.com', roles: ['ADMIN'], ulId: 'ul-paris-18' },
    });

    const res = await DELETE(makeDeleteRequest(), { params: Promise.resolve({ id: 'trip-1' }) });
    expect(res.status).toBe(200);

    const v = (await db.execute({
      sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`,
      args: [],
    })).rows[0];
    expect(v.lastDesinfDate).toBe('2026-02-01');
    expect(v.nextDesinfMaxDate).toBe('2026-03-01');
  });
});

describe('Désinfection — historique (GET /api/vehicles/[id]/desinfections)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when not authenticated', async () => {
    // @ts-expect-error — null session for test
    mockedAuth.mockResolvedValue(null);

    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP' });

    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown vehicle', async () => {
    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' },
    });

    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'UNKNOWN' }) });
    expect(res.status).toBe(404);
  });

  it('returns empty array when no completed desinfection trips', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP' });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.desinfections).toEqual([]);
  });

  it('returns completed desinfection trips with correct fields', async () => {
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Marc Dupont' });
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP' });

    // Seed a completed desinfection trip directly in DB
    await db.execute({
      sql: `INSERT INTO "Trip" (
              id, vehicleId, driverId, missionType,
              checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn,
              conditionOut, conditionIn, desinfResponsable, desinfLotNumber
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [
        'trip-desinf-1', 'VPSP001', 'user-driver', 'Désinfection',
        '2026-03-01T10:00:00.000Z', '2026-03-01T11:00:00.000Z',
        10000, 10050, 70, 68,
        'Bon état', 'Bon état',
        'Marc Dupont', 'LOT-2026-001',
      ],
    });

    // Non-desinfection trip — should not appear
    await db.execute({
      sql: `INSERT INTO "Trip" (
              id, vehicleId, driverId, missionType,
              checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn,
              conditionOut, conditionIn
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [
        'trip-dps-1', 'VPSP001', 'user-driver', 'DPS',
        '2026-03-02T10:00:00.000Z', '2026-03-02T11:00:00.000Z',
        10050, 10100, 68, 65,
        'Bon état', 'Bon état',
      ],
    });

    // Active (no checkInAt) desinfection — should not appear
    await db.execute({
      sql: `INSERT INTO "Trip" (
              id, vehicleId, driverId, missionType,
              checkOutAt, mileageOut, fuelOut, conditionOut
            ) VALUES (?,?,?,?,?,?,?,?)`,
      args: [
        'trip-desinf-2', 'VPSP001', 'user-driver', 'Désinfection',
        '2026-03-03T10:00:00.000Z', 10100, 65, 'Bon état',
      ],
    });

    mockedAuth.mockResolvedValue({
      // @ts-expect-error — partial session for test
      user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
    });

    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.desinfections).toHaveLength(1);
    const record = body.desinfections[0];
    expect(record.id).toBe('trip-desinf-1');
    expect(record.desinfResponsable).toBe('Marc Dupont');
    expect(record.desinfLotNumber).toBe('LOT-2026-001');
    expect(record.driverName).toBe('Marc Dupont');
  });
});

describe('Désinfection à chaque retour sur un VPSP (desinfOnReturn)', () => {
  const driverSession = {
    user: { id: 'user-driver', email: 'driver@test.com', name: 'Driver', roles: ['CHVPSP'], ulId: 'ul-paris-18' },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    // @ts-expect-error — partial session for test
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Driver' });
  });

  async function seedVpspTrip(desinfOnReturn: boolean, missionType: string) {
    await seedVehicle({
      id: 'VPSP001', name: 'VPSP01', type: 'VPSP', status: 'IN_USE', desinfOnReturn,
      lastDesinfDate: '2026-01-15', nextDesinfMaxDate: '2026-04-15',
    });
    await seedTrip({ id: 'trip-1', vehicleId: 'VPSP001', driverId: 'user-driver', missionType, mileageOut: 10000, fuelOut: 70 });
  }

  it('option active, retour normal avec lot et type : 200, lot/type enregistrés, échéance inchangée', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      // Un responsable envoyé par le client est ignoré : c'est l'utilisateur qui rend le véhicule.
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-R-1', desinfType: 'simple', desinfResponsable: 'Quelqu\'un d\'autre' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    const trip = (await db.execute({ sql: `SELECT desinfLotNumber, desinfType, desinfResponsable FROM "Trip" WHERE id = 'trip-1'`, args: [] })).rows[0];
    expect(trip.desinfResponsable).toBe('Driver');
    expect(trip.desinfLotNumber).toBe('LOT-R-1');
    expect(trip.desinfType).toBe('simple');
    const v = (await db.execute({ sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`, args: [] })).rows[0];
    expect(v.lastDesinfDate).toBe('2026-01-15');
    expect(v.nextDesinfMaxDate).toBe('2026-04-15');
  });

  it('option active, lot manquant : 400', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfType: 'simple' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/lot.*type/i);
  });

  it('option active, type manquant : 400', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-R-1' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
  });

  it('option active, mission Désinfection : responsable + lot suffisent, échéance recalculée', async () => {
    await seedVpspTrip(true, 'Désinfection');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfResponsable: 'Driver', desinfLotNumber: 'LOT-P-1' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    const v = (await db.execute({ sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`, args: [] })).rows[0];
    expect(v.lastDesinfDate).not.toBe('2026-01-15');
    expect(v.nextDesinfMaxDate).not.toBe('2026-04-15');
  });

  it('option inactive : retour sans lot accepté (comportement actuel)', async () => {
    await seedVpspTrip(false, 'DPS');
    const res = await PATCH(makeCheckInRequest(validCheckInBody), { params: Promise.resolve({ id: 'trip-1' }) });
    expect(res.status).toBe(200);
  });

  it('non-VPSP inchangé : desinfTracking exige lot et type, desinfOnReturn est ignoré', async () => {
    await seedVehicle({ id: 'VL001', name: 'VL01', type: 'VL', status: 'IN_USE', desinfTracking: true });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', missionType: 'DPS', mileageOut: 10000, fuelOut: 70 });
    const res = await PATCH(makeCheckInRequest(validCheckInBody), { params: Promise.resolve({ id: 'trip-1' }) });
    expect(res.status).toBe(400);

    await seedVehicle({ id: 'VL002', name: 'VL02', type: 'VL', status: 'IN_USE', plate: 'ZZ-002-ZZ', desinfOnReturn: true });
    await seedTrip({ id: 'trip-2', vehicleId: 'VL002', driverId: 'user-driver', missionType: 'DPS', mileageOut: 10000, fuelOut: 70 });
    const res2 = await PATCH(makeCheckInRequest(validCheckInBody), { params: Promise.resolve({ id: 'trip-2' }) });
    expect(res2.status).toBe(200);
  });

  it('option active, désinfection complète au retour : 200, échéance trimestrielle inchangée', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-R-1', desinfType: 'complète' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    const trip = (await db.execute({ sql: `SELECT desinfType, desinfLotNumber FROM "Trip" WHERE id = 'trip-1'`, args: [] })).rows[0];
    expect(trip).toMatchObject({ desinfType: 'complète', desinfLotNumber: 'LOT-R-1' });
    const v = (await db.execute({ sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`, args: [] })).rows[0];
    expect(v).toMatchObject({ lastDesinfDate: '2026-01-15', nextDesinfMaxDate: '2026-04-15' });
  });

  it('lot blanc : 400', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: '   ', desinfType: 'complète' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
  });

  it('mission Désinfection : un type envoyé est ignoré (la trimestrielle se déduit de la mission)', async () => {
    await seedVpspTrip(true, 'Désinfection');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfResponsable: 'Driver', desinfLotNumber: 'LOT-P-1', desinfType: 'simple' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    expect((await db.execute({ sql: `SELECT desinfType FROM "Trip" WHERE id = 'trip-1'`, args: [] })).rows[0].desinfType).toBeNull();
  });

  it('« trimestrielle » refusée au retour, même par appel direct : 400 Zod', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-R-1', desinfType: 'trimestrielle' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(400);
  });

  it('« Pas de désinf » sans lot : 200, noté sur le trajet sans lot ni responsable, absent de l\'historique', async () => {
    await seedVpspTrip(true, 'DPS');
    const res = await PATCH(
      // Un lot envoyé par erreur est ignoré : il ferait réapparaître le retour dans l'historique.
      makeCheckInRequest({ ...validCheckInBody, desinfType: 'aucune', desinfLotNumber: 'LOT-ERREUR' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    const trip = (await db.execute({ sql: `SELECT desinfLotNumber, desinfType, desinfResponsable FROM "Trip" WHERE id = 'trip-1'`, args: [] })).rows[0];
    expect(trip.desinfType).toBe('aucune');
    expect(trip.desinfLotNumber).toBeNull();
    expect(trip.desinfResponsable).toBeNull();
    const v = (await db.execute({ sql: `SELECT lastDesinfDate, nextDesinfMaxDate FROM "Vehicle" WHERE id = 'VPSP001'`, args: [] })).rows[0];
    expect(v.nextDesinfMaxDate).toBe('2026-04-15');

    const hist = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    expect((await hist.json()).desinfections).toEqual([]);
  });

  it('non-VPSP suivi : complète et « Pas de désinf » acceptés', async () => {
    await seedVehicle({ id: 'VL001', name: 'VL01', type: 'VL', status: 'IN_USE', desinfTracking: true });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', missionType: 'DPS', mileageOut: 10000, fuelOut: 70 });
    const res = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfLotNumber: 'LOT-VL', desinfType: 'complète' }),
      { params: Promise.resolve({ id: 'trip-1' }) }
    );
    expect(res.status).toBe(200);
    expect((await db.execute({ sql: `SELECT desinfType FROM "Trip" WHERE id = 'trip-1'`, args: [] })).rows[0].desinfType).toBe('complète');

    await seedVehicle({ id: 'VL002', name: 'VL02', type: 'VL', status: 'IN_USE', plate: 'ZZ-002-ZZ', desinfTracking: true });
    await seedTrip({ id: 'trip-2', vehicleId: 'VL002', driverId: 'user-driver', missionType: 'DPS', mileageOut: 10000, fuelOut: 70 });
    const res2 = await PATCH(
      makeCheckInRequest({ ...validCheckInBody, desinfType: 'aucune' }),
      { params: Promise.resolve({ id: 'trip-2' }) }
    );
    expect(res2.status).toBe(200);
    const trip2 = (await db.execute({ sql: `SELECT desinfType, desinfLotNumber FROM "Trip" WHERE id = 'trip-2'`, args: [] })).rows[0];
    expect(trip2.desinfType).toBe('aucune');
    expect(trip2.desinfLotNumber).toBeNull();
  });

  async function seedCompletedTrips() {
    const insert = (id: string, missionType: string, checkInAt: string, lot: string | null, type: string | null) => db.execute({
      sql: `INSERT INTO "Trip" (id, vehicleId, driverId, missionType, checkOutAt, checkInAt, mileageOut, mileageIn, fuelOut, fuelIn,
              conditionOut, conditionIn, desinfLotNumber, desinfType)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [id, 'VPSP001', 'user-driver', missionType, checkInAt, checkInAt, 10000, 10050, 70, 68, 'Bon état', 'Bon état', lot, type],
    });
    await insert('trip-periodic', 'Désinfection', '2026-03-01T11:00:00.000Z', 'LOT-P', null);
    await insert('trip-return', 'DPS', '2026-03-05T11:00:00.000Z', 'LOT-R', 'complète');
    await insert('trip-plain', 'DPS', '2026-03-06T11:00:00.000Z', null, null);
  }

  it('historique, option active : missions Désinfection et retours avec lot, triés par date de retour', async () => {
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP', desinfOnReturn: true });
    await seedCompletedTrips();
    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.desinfections.map((d: { id: string }) => d.id)).toEqual(['trip-return', 'trip-periodic']);
    expect(body.desinfections.map((d: { missionType: string }) => d.missionType)).toEqual(['DPS', 'Désinfection']);
  });

  it('historique, option inactive : missions Désinfection seules', async () => {
    await seedVehicle({ id: 'VPSP001', name: 'VPSP01', type: 'VPSP' });
    await seedCompletedTrips();
    const res = await GET_DESINF(makeGetRequest(), { params: Promise.resolve({ id: 'VPSP01' }) });
    const body = await res.json();
    expect(body.desinfections.map((d: { id: string }) => d.id)).toEqual(['trip-periodic']);
  });
});
