/**
 * Vue globale : un chauffeur lit la fiche (GET) d'un véhicule d'une autre UL de sa DT,
 * jamais celle d'une autre DT, et aucune écriture n'est élargie.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/r2', () => ({ getObject: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4 test')) }));

import { GET as GET_VEHICLE, PATCH as PATCH_VEHICLE } from '@/app/api/vehicles/[id]/route';
import { GET as GET_RESERVATIONS } from '@/app/api/vehicles/[id]/reservations/route';
import { GET as GET_DOCUMENT } from '@/app/api/vehicles/[id]/documents/[documentId]/route';
import { GET as GET_DESINF } from '@/app/api/vehicles/[id]/desinfections/route';
import { auth } from '@/auth';
import { db, seedVehicle, seedDirectionTerritoriale, seedDtBackingUl, seedUser, seedTrip, seedBrandCredential, seedVehicleConnection } from './setup';

const mockedAuth = vi.mocked(auth);

const session = (roles: string[], ulId = 'ul-paris-18') =>
  ({ user: { id: 'u1', email: 'u1@dev.local', roles, ulId } }) as never;

describe('Vue globale — lecture de la fiche d’un véhicule voisin', () => {
  beforeEach(async () => {
    await db.execute(`DELETE FROM "Vehicle"`);
    await db.execute(`DELETE FROM "UniteLocale"`);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    for (const [id, slug, dt] of [['ul-paris-18', 'paris-18', 'dt-dt-75'], ['ul-paris-17', 'paris-17', 'dt-dt-75'], ['ul-lyon-01', 'lyon-01', 'dt-dt-69']]) {
      await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId) VALUES (?, ?, ?, ?)`, args: [id, slug, slug, dt] });
    }
    await seedVehicle({ id: 'v-p17', name: 'VSAV 17', type: 'VPSP', plate: 'BB-222-BB', ulId: 'ul-paris-17' });
    await seedVehicle({ id: 'v-ly', name: 'VSAV 69', type: 'VPSP', plate: 'CC-333-CC', ulId: 'ul-lyon-01' });
  });

  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it('CHVL : fiche d’une autre UL de sa DT en lecture (200)', async () => {
    mockedAuth.mockResolvedValue(session(['CHVL']));
    const res = await GET_VEHICLE(new Request('http://localhost/api/vehicles/VSAV%2017'), params('VSAV 17'));
    expect(res.status).toBe(200);
  });

  it('CHVL : désinfections et réservations du véhicule voisin (200)', async () => {
    mockedAuth.mockResolvedValue(session(['CHVL']));
    expect((await GET_DESINF(new Request('http://localhost/x'), params('VSAV 17'))).status).toBe(200);
    expect((await GET_RESERVATIONS(new Request('http://localhost/x'), params('v-p17'))).status).toBe(200);
  });

  it('CHVL : véhicule d’une autre DT → 404', async () => {
    mockedAuth.mockResolvedValue(session(['CHVL']));
    expect((await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 69'))).status).toBe(404);
    expect((await GET_DESINF(new Request('http://localhost/x'), params('VSAV 69'))).status).toBe(404);
    expect((await GET_RESERVATIONS(new Request('http://localhost/x'), params('v-ly'))).status).toBe(404);
  });

  it('ADMIN sans rôle chauffeur ni DT : véhicule voisin → 404', async () => {
    mockedAuth.mockResolvedValue(session(['ADMIN']));
    expect((await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 17'))).status).toBe(404);
  });

  it('chauffeur INACTIF : véhicule voisin → 404', async () => {
    mockedAuth.mockResolvedValue(session(['CHVL', 'INACTIF']));
    expect((await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 17'))).status).toBe(404);
  });

  it('écriture inchangée : un CHVL ne modifie pas le véhicule voisin', async () => {
    mockedAuth.mockResolvedValue(session(['CHVL']));
    const res = await PATCH_VEHICLE(
      new Request('http://localhost/x', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mileage: 5 }) }),
      params('VSAV 17'),
    );
    expect(res.status).toBe(403); // CHVL : pas de droit de gestion (le rôle est refusé avant le périmètre)
    const row = await db.execute({ sql: `SELECT mileage FROM Vehicle WHERE id = 'v-p17'`, args: [] });
    expect(row.rows[0].mileage).not.toBe(5);
  });
  it('CHVPSP : fiche du véhicule voisin (200)', async () => {
    mockedAuth.mockResolvedValue(session(['CHVPSP']));
    expect((await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 17'))).status).toBe(200);
  });

  it('chauffeur d’une UL membre : véhicule de l’UL d’appui de la DT (200)', async () => {
    await seedDtBackingUl('dt-dt-75');
    await seedVehicle({ id: 'v-dt-own', name: 'VL DT', type: 'VL', plate: 'DD-444-DD', ulId: 'ul-dt-dt-75' });
    mockedAuth.mockResolvedValue(session(['CHVL']));
    expect((await GET_VEHICLE(new Request('http://localhost/x'), params('VL DT'))).status).toBe(200);
  });

  it('document : 200 dans la même DT, 404 pour une autre DT', async () => {
    for (const [docId, vehicleId] of [['doc-17', 'v-p17'], ['doc-69', 'v-ly']]) {
      await db.execute({
        sql: `INSERT INTO "VehicleDocument" (id, vehicleId, r2Key, fileName, size, createdAt) VALUES (?, ?, ?, 'guide.pdf', 10, ?)`,
        args: [docId, vehicleId, `k-${docId}`, new Date().toISOString()],
      });
    }
    mockedAuth.mockResolvedValue(session(['CHVL']));
    const ctx = (id: string, documentId: string) => ({ params: Promise.resolve({ id, documentId }) });
    expect((await GET_DOCUMENT(new Request('http://localhost/x'), ctx('VSAV 17', 'doc-17'))).status).toBe(200);
    expect((await GET_DOCUMENT(new Request('http://localhost/x'), ctx('VSAV 69', 'doc-69'))).status).toBe(404);
  });

  describe('e-mails et erreurs des autres UL', () => {
    beforeEach(async () => {
      await db.execute(`DELETE FROM "Trip"`);
      await db.execute(`DELETE FROM "Reservation"`);
      await db.execute(`DELETE FROM "VehicleConnection"`);
      await seedUser({ id: 'u-driver-17', email: 'driver17@dev.local', name: 'Driver 17' });
      await seedTrip({ id: 't-17', vehicleId: 'v-p17', driverId: 'u-driver-17' });
      await db.execute({
        sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES ('r-17', 'v-p17', 'driver17@dev.local', 'Driver 17', '2030-01-01T08:00:00.000Z', '2030-01-01T10:00:00.000Z', 'CONFIRMED')`,
        args: [],
      });
      await seedBrandCredential({ id: 'cred-17', ulId: 'ul-paris-17' });
      await seedVehicleConnection({ id: 'vc-17', vehicleId: 'v-p17', credentialId: 'cred-17', status: 'ERROR', lastError: 'secret erreur' });
    });

    it('lecteur d’une autre UL : e-mails et lastError absents', async () => {
      mockedAuth.mockResolvedValue(session(['CHVL']));
      const vehicle = await (await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 17'))).json() as {
        trips: Array<{ driverEmail: string | null; driverName: string | null }>;
        connection: { lastError: string | null } | null;
      };
      expect(vehicle.trips[0].driverEmail).toBeNull();
      expect(vehicle.trips[0].driverName).toBe('Driver 17');
      expect(vehicle.connection?.lastError).toBeNull();

      const resa = await (await GET_RESERVATIONS(new Request('http://localhost/x'), params('v-p17'))).json() as Array<{ userEmail: string }> | { reservations: Array<{ userEmail: string }> };
      const list = Array.isArray(resa) ? resa : resa.reservations;
      expect(list[0].userEmail).toBe('');
    });

    it('lecteur de la même UL : e-mails et lastError présents', async () => {
      mockedAuth.mockResolvedValue(session(['CHVL'], 'ul-paris-17'));
      const vehicle = await (await GET_VEHICLE(new Request('http://localhost/x'), params('VSAV 17'))).json() as {
        trips: Array<{ driverEmail: string | null }>;
        connection: { lastError: string | null } | null;
      };
      expect(vehicle.trips[0].driverEmail).toBe('driver17@dev.local');
      expect(vehicle.connection?.lastError).toBe('secret erreur');

      const resa = await (await GET_RESERVATIONS(new Request('http://localhost/x'), params('v-p17'))).json() as Array<{ userEmail: string }> | { reservations: Array<{ userEmail: string }> };
      const list = Array.isArray(resa) ? resa : resa.reservations;
      expect(list[0].userEmail).toBe('driver17@dev.local');
    });
  });
});
