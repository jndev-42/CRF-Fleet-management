/**
 * Tests d'intégration du endpoint PATCH /api/trips/[id]/checkin (retour de véhicule).
 *
 * Même stratégie que checkout.test.ts : appel direct du handler avec Request mocké,
 * dépendances externes substituées (DB temporaire, auth mockée, Renault/Web Push désactivés).
 *
 * Cas critiques couverts :
 *  - Autorisation : seuls le conducteur principal, le 2e conducteur et les ADMIN peuvent retourner
 *  - Idempotence : un trajet déjà clôturé (checkInAt non null) retourne 400
 *  - Effet de bord : vehicle.status repasse à AVAILABLE, mileage et fuelLevel mis à jour
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// vi.mock est hissé (hoisted) — factory async pour accéder à db sans ref circulaire
// DB fichier obligatoire pour la même raison que checkout.test.ts (transaction write)
vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

// La télémétrie et le prédicat de connexion vivent désormais dans
// `@/lib/vehicle-connection` (la route ne consulte plus `Vehicle.vin`).
// Mock partiel : `VehicleNotConnectedError` reste la vraie classe, seuls les
// deux appels réseau/DB sont substitués. `isConnectedInDb` sans implémentation
// renvoie `undefined` → véhicule non connecté par défaut.
vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
  getRenaultVehicleData: vi.fn().mockResolvedValue(null),
  isConnectedInDb: vi.fn().mockResolvedValue(false),
}));

// Désactive les notifications push pour éviter les envois Web Push en test
vi.mock('@/lib/push', () => ({
  sendPushNotification: vi.fn().mockResolvedValue(undefined),
  notifyRoles: vi.fn().mockResolvedValue(undefined),
}));

import { PATCH } from '@/app/api/trips/[id]/checkin/route';
import { auth } from '@/auth';
import { getRenaultVehicleData, isConnectedInDb } from '@/lib/vehicle-connection';
import { db, seedVehicle, seedTrip, seedUser } from './setup';
import { GET as GETVehicle } from '@/app/api/vehicles/[id]/route';
import { sendPushNotification } from '@/lib/push';

const mockedAuth = vi.mocked(auth);

// Construit un Request PATCH et le context `params` attendus par le handler Next.js
function makeRequest(
  tripId: string,
  body: Record<string, unknown>
): [Request, { params: Promise<{ id: string }> }] {
  const request = new Request(`http://localhost/api/trips/${tripId}/checkin`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const context = { params: Promise.resolve({ id: tripId }) };
  return [request, context];
}

const validCheckInBody = {
  conditionIn: 'BON',
  mileageIn: 10120,
  fuelIn: 60,
};

// Session objects for mocking — kept as constants so @ts-expect-error applies to a single line
const driverSession = { user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } };
const otherUserSession = { user: { id: 'other-user', email: 'other@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } };
const secondDriverSession = { user: { id: 'user-second', email: 'second@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } };
const adminSession = { user: { id: 'admin-id', email: 'admin@test.com', roles: ['ADMIN'], ulId: 'ul-paris-18' } };

describe('PATCH /api/trips/[id]/checkin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 404 when trip does not exist (checked before auth check)', async () => {
    // La route vérifie l'existence du trajet avant de vérifier l'authentification,
    // donc on a besoin d'une session valide pour atteindre ce code
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);

    const [req, ctx] = makeRequest('nonexistent-trip', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(404); // trip introuvable en base

    const body = await response.json();
    expect(body.error).toMatch(/trouvée/i);
  });

  it('returns 400 when trip is already checked in', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle();
    await seedTrip({
      id: 'trip-1',
      driverId: 'user-driver',
      checkInAt: new Date(Date.now() - 3600000).toISOString(),
    });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.error).toMatch(/déjà/i);
  });

  it('returns 401 when not authenticated', async () => {
    // @ts-expect-error — null session for test
    mockedAuth.mockResolvedValue(null);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle();
    await seedTrip({ id: 'trip-1', driverId: 'user-driver' });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(401);
  });

  it('returns 403 when a different user tries to checkin', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(otherUserSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle();
    await seedTrip({
      id: 'trip-1',
      driverId: 'user-driver',
      secondDriverId: null,
    });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(403);
  });

  it('returns 200 and vehicle becomes AVAILABLE when primary driver checks in', async () => {
    // Cas nominal : vérifie le retour HTTP ET les effets de bord en base
    // (vehicle.status → AVAILABLE, mileage et fuelLevel mis à jour)
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000, fuelLevel: 75 });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VL001',
      driverId: 'user-driver',
      checkInAt: null,
    });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);

    const trip = await response.json();
    expect(trip.checkInAt).toBeTruthy();
    expect(trip.mileageIn).toBe(10120);
    expect(trip.fuelIn).toBe(60);

    // Vérification des effets de bord en base
    const vehicleResult = await db.execute({
      sql: `SELECT status, mileage, fuelLevel FROM "Vehicle" WHERE id = ?`,
      args: ['VL001'],
    });
    expect(vehicleResult.rows[0].status).toBe('AVAILABLE');
    expect(vehicleResult.rows[0].mileage).toBe(10120);
    expect(vehicleResult.rows[0].fuelLevel).toBe(60);
  });

  it('returns 200 when second driver performs the checkin', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(secondDriverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedUser({ id: 'user-second', email: 'second@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VL001',
      driverId: 'user-driver',
      secondDriverId: 'user-second',
      checkInAt: null,
    });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);
  });

  it('returns 400 without a code when mileageIn is below mileageOut', async () => {
    // Invariant de données : refus sec, non confirmable — le corps ne porte donc aucun `code`.
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });

    const [req, ctx] = makeRequest('trip-1', { ...validCheckInBody, mileageIn: 9900 });
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.code).toBeUndefined();
    expect(body.error).toMatch(/responsable/i);
  });

  it('returns 400 with MILEAGE_CONFIRM_REQUIRED when the delta exceeds the daily cap', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });

    const [req, ctx] = makeRequest('trip-1', { ...validCheckInBody, mileageIn: 10400 });
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.code).toBe('MILEAGE_CONFIRM_REQUIRED');
    expect(body.delta).toBe(400);
    expect(body.maxKm).toBe(150);
    expect(typeof body.durationLabel).toBe('string');

    // Aucun effet de bord : le trajet reste ouvert
    const tripResult = await db.execute({
      sql: `SELECT checkInAt FROM "Trip" WHERE id = ?`,
      args: ['trip-1'],
    });
    expect(tripResult.rows[0].checkInAt).toBeNull();
  });

  it('returns 200 for an excessive delta when confirmMileageAnomaly is true', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });

    const [req, ctx] = makeRequest('trip-1', {
      ...validCheckInBody,
      mileageIn: 10400,
      confirmMileageAnomaly: true,
    });
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);

    const trip = await response.json();
    expect(trip.mileageIn).toBe(10400);
  });

  it('returns 200 for a connected vehicle without mileageIn (Renault values are never checked)', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    // Pas de `vin` sur Vehicle : c'est `VehicleConnection` (via isConnectedInDb)
    // qui ouvre le chemin télémétrie, plus la présence d'un VIN.
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });

    vi.mocked(isConnectedInDb).mockResolvedValueOnce(true);
    // Le mock par défaut du fichier renvoie null → garde « Données manquantes ».
    vi.mocked(getRenaultVehicleData).mockResolvedValueOnce({
      vin: 'VF1TEST000000001',
      totalMileage: 99999, fuelQuantity: 30, fuelAutonomy: null,
      batteryLevel: null, batteryAutonomy: null, chargingStatus: null, plugStatus: null,
      cockpitTimestamp: null, batteryTimestamp: null, isElectric: false,
    });

    // Corps sans mileageIn ni fuelIn : delta constructeur de 89 999 km, jamais contrôlé.
    const [req, ctx] = makeRequest('trip-1', { conditionIn: 'BON' });
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);

    const trip = await response.json();
    expect(trip.mileageIn).toBe(99999);
  });

  it('returns 200 when mileageOut is NULL (Number(null) === 0 must not trigger the check)', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: null });

    const [req, ctx] = makeRequest('trip-1', { ...validCheckInBody, mileageIn: 10200 });
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);
  });

  it("returns 200 when ADMIN performs the checkin for someone else's trip", async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(adminSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', status: 'IN_USE' });
    await seedTrip({
      id: 'trip-1',
      vehicleId: 'VL001',
      driverId: 'user-driver',
      checkInAt: null,
    });

    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);
  });
});

// ── Restitution d'un véhicule en maintenance (critères 1.5 et 1.6) ────────────
// La maintenance est un flag parallèle : elle n'a jamais interdit le check-in, mais
// rien ne le vérifiait. Et la route écrit inconditionnellement 'AVAILABLE' — c'est le
// read-repair de `GET /api/vehicles/[id]` qui doit ensuite reposer 'MAINTENANCE'.
describe('PATCH /api/trips/[id]/checkin — véhicule en maintenance', () => {
  // `seedVehicle` persiste `ulId` ; la session doit donc porter la même UL pour le GET.
  const driverParisSession = {
    user: { id: 'user-driver', email: 'driver@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' },
  };

  async function readStatus(vehicleId: string): Promise<string> {
    const res = await db.execute({ sql: `SELECT status FROM "Vehicle" WHERE id = ?`, args: [vehicleId] });
    return res.rows[0].status as string;
  }

  async function seedOpenMaintenance(vehicleId = 'VL001') {
    await db.execute({
      sql: `INSERT INTO "VehicleMaintenance" (id, vehicleId, startDate, endDate, reason)
            VALUES (?, ?, ?, NULL, ?)`,
      args: ['maint-open', vehicleId, new Date(Date.now() - 86_400_000).toISOString(), 'Panne embrayage'],
    });
  }

  beforeEach(async () => {
    mockedAuth.mockResolvedValue(driverParisSession as never);
    await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Test Driver' });
    await seedVehicle({ id: 'VL001', name: 'VL186', status: 'IN_USE', mileage: 10000, ulId: 'ul-paris-18' });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });
    await seedOpenMaintenance();
  });

  it('le check-in aboutit malgré la maintenance active (critère 1.5)', async () => {
    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    const response = await PATCH(req, ctx);
    expect(response.status).toBe(200);

    const trip = await db.execute({ sql: `SELECT checkInAt FROM Trip WHERE id = ?`, args: ['trip-1'] });
    expect(trip.rows[0].checkInAt).not.toBeNull();
  });

  it('la transition post-restitution est persistée : AVAILABLE puis MAINTENANCE (critère 1.6)', async () => {
    const [req, ctx] = makeRequest('trip-1', validCheckInBody);
    expect((await PATCH(req, ctx)).status).toBe(200);

    // Écriture brute de la route de check-in.
    expect(await readStatus('VL001')).toBe('AVAILABLE');

    // Le read-repair de la fiche véhicule repose la maintenance…
    const getRes = await GETVehicle(new Request('http://localhost/api/vehicles/VL186'), {
      params: Promise.resolve({ id: 'VL186' }),
    });
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.status).toBe('MAINTENANCE');
    expect(getJson.activeMaintenance).not.toBeNull();

    // …et il la PERSISTE, il ne la projette pas seulement.
    expect(await readStatus('VL001')).toBe('MAINTENANCE');
  });
});

describe('PATCH /api/trips/[id]/checkin — lien de la notification d\'incident', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('envoie un lien relatif encodé et exclut l\'auteur', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle({ id: 'VL001', name: 'VL 186', status: 'IN_USE', mileage: 10000 });
    await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver', mileageOut: 10000 });

    const [req, ctx] = makeRequest('trip-1', { ...validCheckInBody, conditionIn: 'Problème signalé' });
    expect((await PATCH(req, ctx)).status).toBe(200);

    expect(sendPushNotification).toHaveBeenCalledWith(expect.objectContaining({
      // Présidents et responsables véhicule : le cadre ne reçoit plus les incidents.
      roles: ['PRESIDENT', 'RESP_VEHICULE'],
      url: '/vehicles/VL%20186',
      mail: { kind: 'checkin-incident', vehicle: 'VL 186' },
      excludeUserId: 'user-driver',
    }));
  });
});

describe('PATCH /api/trips/[id]/checkin — photosSkipped (photos obligatoires au retour)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function checkIn(extra: Record<string, unknown>): Promise<unknown> {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle();
    await seedTrip({ id: 'trip-skip', driverId: 'user-driver' });
    const [req, ctx] = makeRequest('trip-skip', { ...validCheckInBody, ...extra });
    const res = await PATCH(req, ctx);
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: 'SELECT photosSkippedIn FROM Trip WHERE id = ?', args: ['trip-skip'] });
    return row.rows[0].photosSkippedIn;
  }

  it('dérogation sans photo : photosSkippedIn = 1', async () => {
    expect(await checkIn({ photosSkipped: true })).toBe(1);
  });

  it('sans indication : photosSkippedIn = 0', async () => {
    expect(await checkIn({})).toBe(0);
  });

  it('photosSkipped avec un dossier de photos : photosSkippedIn = 0', async () => {
    expect(await checkIn({ photosSkipped: true, driveFolderId: 'drive-folder-123' })).toBe(0);
  });

  it('400 quand photosSkipped n\'est pas un booléen', async () => {
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(driverSession);
    await seedUser({ id: 'user-driver', email: 'driver@test.com' });
    await seedVehicle();
    await seedTrip({ id: 'trip-skip', driverId: 'user-driver' });
    const [req, ctx] = makeRequest('trip-skip', { ...validCheckInBody, photosSkipped: 'oui' });
    expect((await PATCH(req, ctx)).status).toBe(400);
  });

  it('GET /api/vehicles/[id] renvoie photosSkippedIn des sorties', async () => {
    await checkIn({ photosSkipped: true });
    // @ts-expect-error — partial session object for testing
    mockedAuth.mockResolvedValue(adminSession);
    const res = await GETVehicle(new Request('http://localhost/api/vehicles/VL186'), {
      params: Promise.resolve({ id: 'VL186' }),
    });
    const vehicle = await res.json();
    expect(vehicle.trips[0].photosSkippedIn).toBe(true);
  });
});
