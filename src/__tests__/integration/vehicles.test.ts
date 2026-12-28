/**
 * Tests d'intégration — POST /api/vehicles et PATCH /api/vehicles/[id]
 *
 * Stratégie : appel direct des handlers Next.js avec un vrai SQLite.
 * - Auth mockée (pas de vraie session)
 * - Pas de services externes impliqués
 *
 * Cas couverts :
 *  POST /api/vehicles
 *   1. 401 sans session
 *   2. 403 pour un non-ADMIN (rôle CHVL)
 *   3. 400 Zod — maxFuelCapacity: 0 (min(1))
 *   4. Happy path avec capacité (maxFuelCapacity enregistré en DB)
 *   5. Happy path sans capacité (maxFuelCapacity NULL en DB)
 *   6. 400 Zod — maxBatteryCapacityKwh: 0 (min(1))
 *   7. Happy path EV avec maxBatteryCapacityKwh: 52 enregistré en DB
 *
 *   8. 400 Zod — transmission hors énumération ('Manuelle' | 'Automatique')
 *   9. Happy path avec transmission: 'Automatique' enregistrée en DB
 *
 *  PATCH /api/vehicles/[id]
 *   10. Mise à jour de maxFuelCapacity 56 → 80 vérifiée en DB
 *   11. Mise à jour de maxBatteryCapacityKwh vérifiée en DB
 *   12. Mise à jour de transmission vérifiée en DB
 *   13. Le `vin` est modifiable en PATCH sans connexion constructeur ; refusé (400) si connecté
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { POST, GET as GET_LIST } from '@/app/api/vehicles/route';
import { GET, PATCH } from '@/app/api/vehicles/[id]/route';
import { auth } from '@/auth';
import { db } from './setup';
import { seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);

function makePostRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/vehicles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makePatchRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/vehicles/VL186', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const validVehicleBody = {
  name: 'VL 486',
  type: 'VL',
  plate: 'AB-123-CD',
  fuelLevel: 80,
  mileage: 5000,
  fuelType: 'Diesel',
};

describe('POST /api/vehicles — auth & authorization', () => {
  it('retourne 401 sans session', async () => {
    // @ts-expect-error — null session for test
    mockedAuth.mockResolvedValue(null);
    const res = await POST(makePostRequest(validVehicleBody));
    expect(res.status).toBe(401);
  });

  it('retourne 403 pour un utilisateur non-ADMIN (rôle CHVL)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'chvl@dev.local', roles: ['CHVL'] } } as never);
    const res = await POST(makePostRequest(validVehicleBody));
    expect(res.status).toBe(403);
  });
});

describe('POST /api/vehicles — validation Zod', () => {
  it('retourne 400 si maxFuelCapacity vaut 0 (min 1)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);
    const res = await POST(makePostRequest({ ...validVehicleBody, maxFuelCapacity: 0 }));
    expect(res.status).toBe(400);
    const data = await res.json() as { error: string };
    expect(data.error).toBe('Données invalides');
  });
});

describe('POST /api/vehicles — happy path', () => {
  it('crée un véhicule avec maxFuelCapacity et le persiste en DB', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);

    const res = await POST(makePostRequest({ ...validVehicleBody, maxFuelCapacity: 56 }));
    expect(res.status).toBe(201);

    const body = await res.json() as { maxFuelCapacity: number | null };
    expect(body.maxFuelCapacity).toBe(56);

    // Verify persisted in DB
    const row = await db.execute({
      sql: `SELECT maxFuelCapacity FROM "Vehicle" WHERE name = ?`,
      args: ['VL 486'],
    });
    expect(row.rows[0].maxFuelCapacity).toBe(56);
  });

  it('crée un véhicule sans maxFuelCapacity (NULL en DB)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);

    const res = await POST(makePostRequest(validVehicleBody));
    expect(res.status).toBe(201);

    const body = await res.json() as { maxFuelCapacity: number | null };
    expect(body.maxFuelCapacity).toBeNull();

    const row = await db.execute({
      sql: `SELECT maxFuelCapacity FROM "Vehicle" WHERE name = ?`,
      args: ['VL 486'],
    });
    expect(row.rows[0].maxFuelCapacity).toBeNull();
  });
});

describe('POST /api/vehicles — validation Zod maxBatteryCapacityKwh', () => {
  it('retourne 400 si maxBatteryCapacityKwh vaut 0 (min 1)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);
    const res = await POST(makePostRequest({ ...validVehicleBody, fuelType: 'Électrique', maxBatteryCapacityKwh: 0 }));
    expect(res.status).toBe(400);
    const data = await res.json() as { error: string };
    expect(data.error).toBe('Données invalides');
  });
});

describe('POST /api/vehicles — happy path EV avec maxBatteryCapacityKwh', () => {
  it('crée un VE avec maxBatteryCapacityKwh: 52 et le persiste en DB', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);

    const res = await POST(makePostRequest({ ...validVehicleBody, fuelType: 'Électrique', maxBatteryCapacityKwh: 52 }));
    expect(res.status).toBe(201);

    const body = await res.json() as { maxBatteryCapacityKwh: number | null };
    expect(body.maxBatteryCapacityKwh).toBe(52);

    const row = await db.execute({
      sql: `SELECT maxBatteryCapacityKwh FROM "Vehicle" WHERE name = ?`,
      args: ['VL 486'],
    });
    expect(row.rows[0].maxBatteryCapacityKwh).toBe(52);
  });
});

describe('PATCH /api/vehicles/[id] — mise à jour maxFuelCapacity', () => {
  it('met à jour maxFuelCapacity de 56 vers 80 et vérifie en DB', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    // Seed a vehicle with maxFuelCapacity = 56
    await seedVehicle({ id: 'VL001', name: 'VL186', maxFuelCapacity: 56 });

    const res = await PATCH(
      makePatchRequest({ maxFuelCapacity: 80 }),
      { params: Promise.resolve({ id: 'VL186' }) }
    );
    expect(res.status).toBe(200);

    const row = await db.execute({
      sql: `SELECT maxFuelCapacity FROM "Vehicle" WHERE name = ?`,
      args: ['VL186'],
    });
    expect(row.rows[0].maxFuelCapacity).toBe(80);
  });
});

describe('PATCH /api/vehicles/[id] — mise à jour maxBatteryCapacityKwh', () => {
  it('met à jour maxBatteryCapacityKwh et vérifie en DB', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'VL001', name: 'VL186', maxBatteryCapacityKwh: 40 });

    const res = await PATCH(
      makePatchRequest({ maxBatteryCapacityKwh: 52 }),
      { params: Promise.resolve({ id: 'VL186' }) }
    );
    expect(res.status).toBe(200);

    const row = await db.execute({
      sql: `SELECT maxBatteryCapacityKwh FROM "Vehicle" WHERE name = ?`,
      args: ['VL186'],
    });
    expect(row.rows[0].maxBatteryCapacityKwh).toBe(52);
  });
});

describe('POST /api/vehicles — duplicate checks', () => {
  it('retourne 400 si un véhicule avec le même nom existe déjà', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    // Seed a vehicle
    await seedVehicle({ id: 'VL001', name: 'VL186', plate: 'AA-111-AA' });

    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VL186', plate: 'BB-222-BB' }));
    expect(res.status).toBe(400);

    const body = await res.json() as { error: string };
    expect(body.error).toBe('Un véhicule avec ce nom existe déjà.');
  });

  it('retourne 400 si un véhicule avec la même plaque existe déjà', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    // Seed a vehicle
    await seedVehicle({ id: 'VL001', name: 'VL186', plate: 'AA-111-AA' });

    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VL187', plate: 'AA-111-AA' }));
    expect(res.status).toBe(400);

    const body = await res.json() as { error: string };
    expect(body.error).toBe("Un véhicule avec cette plaque d'immatriculation existe déjà.");
  });
});

describe('Nom de véhicule nettoyé et unique, toutes UL confondues', () => {
  const asAdmin = () => mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
  const rename = (from: string, name: string) => PATCH(makePatchRequest({ name }), { params: Promise.resolve({ id: from }) });
  const names = async () => (await db.execute(`SELECT name FROM "Vehicle" ORDER BY id`)).rows.map(r => r.name);
  const DUPLICATE = 'Un véhicule avec ce nom existe déjà.';

  it.each([
    ['75-188', '  75-188 '],
    ['75-188 ', '75-188'],
    ['VL 18', 'vl 18'],
    [' vl 18 ', 'VL 18  '],
  ])('« %s » existe dans une autre UL : « %s » refusé à la création et au renommage', async (stored, wanted) => {
    asAdmin();
    await seedVehicle({ id: 'v-1', name: stored, plate: 'AA-111-AA', ulId: 'ul-autre' });
    await seedVehicle({ id: 'v-2', name: 'VL 99', plate: 'AA-222-AA' });

    const created = await POST(makePostRequest({ ...validVehicleBody, name: wanted, plate: 'BB-222-BB' }));
    expect(created.status).toBe(400);
    expect(((await created.json()) as { error: string }).error).toBe(DUPLICATE);

    const renamed = await rename('VL 99', wanted);
    expect(renamed.status).toBe(400);
    expect(((await renamed.json()) as { error: string }).error).toBe(DUPLICATE);
    expect(await names()).toEqual([stored, 'VL 99']);
  });

  it('enregistre le nom sans espace au début ni à la fin', async () => {
    asAdmin();
    const created = await POST(makePostRequest({ ...validVehicleBody, name: ' 75-200 ', plate: 'BB-222-BB' }));
    expect(created.status).toBe(201);
    expect(((await created.json()) as { name: string }).name).toBe('75-200');
    expect((await rename('75-200', ' 75-201  ')).status).toBe(200);
    expect(await names()).toEqual(['75-201']);
  });

  it('un véhicule peut changer la casse ou retirer les espaces de son propre nom', async () => {
    asAdmin();
    await seedVehicle({ id: 'v-1', name: 'vl 18 ', plate: 'AA-111-AA' });
    expect((await rename('vl 18 ', 'VL 18')).status).toBe(200);
    expect(await names()).toEqual(['VL 18']);
  });

  it('400 pour un nom fait d\'espaces, sans rien écrire', async () => {
    asAdmin();
    await seedVehicle({ id: 'v-1', name: 'VL186', plate: 'AA-111-AA' });
    expect((await POST(makePostRequest({ ...validVehicleBody, name: '   ', plate: 'BB-222-BB' }))).status).toBe(400);
    expect((await rename('VL186', '   ')).status).toBe(400);
    expect(await names()).toEqual(['VL186']);
  });
});

describe('POST /api/vehicles — VIN facultatif à la création', () => {
  it('enregistre un VIN nettoyé des espaces, le retourne en 201 et le rend visible en GET', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    const res = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 900',
      plate: 'VN-900-VN',
      vin: '  VF1CREATION000001  ',
    }));
    expect(res.status).toBe(201);

    const body = await res.json() as { vin: string | null };
    expect(body.vin).toBe('VF1CREATION000001');

    const row = await db.execute({
      sql: `SELECT vin FROM "Vehicle" WHERE name = ?`,
      args: ['VL 900'],
    });
    expect(row.rows[0].vin).toBe('VF1CREATION000001');

    const getRes = await GET(
      new Request('http://localhost/api/vehicles/VL%20900'),
      { params: Promise.resolve({ id: 'VL 900' }) },
    );
    expect(getRes.status).toBe(200);
    const detail = await getRes.json() as { vin: string | null };
    expect(detail.vin).toBe('VF1CREATION000001');
  });

  it('accepte un VIN atypique de 32 caractères au plus sans contrôle de clé', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    const atypicalVin = 'CHASSIS-REMORQUE-123456789012345'; // 32 caractères exactement
    const res = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 901',
      plate: 'VN-901-VN',
      vin: atypicalVin,
    }));
    expect(res.status).toBe(201);

    const body = await res.json() as { vin: string | null };
    expect(body.vin).toBe(atypicalVin);
  });

  it.each([
    ['absent', undefined],
    ['chaîne vide', ''],
    ['espaces uniquement', '   '],
    ['null', null],
  ])('crée un véhicule avec vin null quand le VIN est %s', async (_label, vinValue) => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    const payload: Record<string, unknown> = { ...validVehicleBody, name: 'VL 902', plate: 'VN-902-VN' };
    if (vinValue !== undefined) payload.vin = vinValue;

    const res = await POST(makePostRequest(payload));
    expect(res.status).toBe(201);

    const body = await res.json() as { vin: string | null };
    expect(body.vin).toBeNull();

    const row = await db.execute({
      sql: `SELECT vin FROM "Vehicle" WHERE name = ?`,
      args: ['VL 902'],
    });
    expect(row.rows[0].vin).toBeNull();
  });

  it('refuse (400) un VIN de plus de 32 caractères après retrait des espaces', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    const res = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 903',
      plate: 'VN-903-VN',
      vin: `  ${'A'.repeat(33)}  `,
    }));
    expect(res.status).toBe(400);

    const data = await res.json() as { error: string; details: Array<{ message: string }> };
    expect(data.error).toBe('Données invalides');
    expect(data.details.some((d) => d.message.includes('32 caractères maximum'))).toBe(true);
  });

  it('autorise deux véhicules partageant le même VIN (aucune contrainte d\'unicité)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    const first = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 904',
      plate: 'VN-904-VN',
      vin: 'VF1DUPLICATE00001',
    }));
    expect(first.status).toBe(201);

    const second = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 905',
      plate: 'VN-905-VN',
      vin: 'VF1DUPLICATE00001',
    }));
    expect(second.status).toBe(201);
    const secondBody = await second.json() as { vin: string | null };
    expect(secondBody.vin).toBe('VF1DUPLICATE00001');
  });

  it('laisse le VIN modifiable puis effaçable en PATCH après création sans connexion constructeur', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    const created = await POST(makePostRequest({
      ...validVehicleBody,
      name: 'VL 906',
      plate: 'VN-906-VN',
      vin: 'VF1INITIAL0000001',
    }));
    expect(created.status).toBe(201);

    const updated = await PATCH(
      new Request('http://localhost/api/vehicles/VL%20906', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vin: 'VF1MODIFIE0000002' }),
      }),
      { params: Promise.resolve({ id: 'VL 906' }) },
    );
    expect(updated.status).toBe(200);
    const updatedRow = await db.execute({ sql: `SELECT vin FROM "Vehicle" WHERE name = ?`, args: ['VL 906'] });
    expect(updatedRow.rows[0].vin).toBe('VF1MODIFIE0000002');

    const cleared = await PATCH(
      new Request('http://localhost/api/vehicles/VL%20906', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vin: null }),
      }),
      { params: Promise.resolve({ id: 'VL 906' }) },
    );
    expect(cleared.status).toBe(200);
    const clearedRow = await db.execute({ sql: `SELECT vin FROM "Vehicle" WHERE name = ?`, args: ['VL 906'] });
    expect(clearedRow.rows[0].vin).toBeNull();
  });
});

describe('PATCH /api/vehicles/[id] — édition des informations du véhicule (ADMIN & SUPER_ADMIN)', () => {
  it('met à jour le nom, la plaque, le VIN et les intervalles de révision par un ADMIN (véhicule non connecté)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'v-100', name: 'VL999', plate: 'XX-123-YY', vin: 'OLDVIN' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL999', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'VL999-NEW',
          plate: 'ZZ-999-ZZ',
          // Sans connexion constructeur, le VIN se saisit depuis la carte Identification.
          vin: 'NEWVIN123456789',
          revisionKmInterval: 20000,
          revisionYearInterval: 2,
        }),
      }),
      { params: Promise.resolve({ id: 'VL999' }) }
    );
    expect(res.status).toBe(200);

    const row = await db.execute({
      sql: `SELECT name, plate, vin, revisionKmInterval, revisionYearInterval FROM "Vehicle" WHERE id = ?`,
      args: ['v-100'],
    });
    expect(row.rows[0].name).toBe('VL999-NEW');
    expect(row.rows[0].plate).toBe('ZZ-999-ZZ');
    expect(row.rows[0].vin).toBe('NEWVIN123456789');
    expect(row.rows[0].revisionKmInterval).toBe(20000);
    expect(row.rows[0].revisionYearInterval).toBe(2);
  });

  it('refuse (400) de modifier le VIN d\'un véhicule connecté, sans rien écrire', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    await seedVehicle({ id: 'v-101', name: 'VL998', plate: 'XX-124-YY', vin: 'CONNECTEDVIN' });
    await db.execute({
      sql: `INSERT INTO "VehicleConnection" (id, vehicleId, credentialId, brand, vin) VALUES (?, ?, ?, ?, ?)`,
      args: ['conn-101', 'v-101', 'cred-1', 'RENAULT', 'CONNECTEDVIN'],
    });
    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL998', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vin: 'AUTREVIN', brand: 'RENAULT' }),
      }),
      { params: Promise.resolve({ id: 'VL998' }) }
    );
    expect(res.status).toBe(400);
    const row = await db.execute({ sql: `SELECT vin, brand FROM "Vehicle" WHERE id = ?`, args: ['v-101'] });
    expect(row.rows[0].vin).toBe('CONNECTEDVIN');
    expect(row.rows[0].brand).toBeNull();
    await db.execute({ sql: `DELETE FROM "VehicleConnection" WHERE id = ?`, args: ['conn-101'] });
  });

  it('refuse (400) un VIN de plus de 32 caractères', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    await seedVehicle({ id: 'v-102', name: 'VL997', plate: 'XX-125-YY' });
    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL997', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vin: 'X'.repeat(33) }),
      }),
      { params: Promise.resolve({ id: 'VL997' }) }
    );
    expect(res.status).toBe(400);
  });

  it('met à jour les informations par un SUPER_ADMIN', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'superadmin@dev.local', roles: ['SUPER_ADMIN'] } } as never);

    await seedVehicle({ id: 'v-101', name: 'VL888', plate: 'WW-111-WW' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL888', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parkingSpot: 'Place A-12',
          notes: 'Notes mises à jour par superadmin',
        }),
      }),
      { params: Promise.resolve({ id: 'VL888' }) }
    );
    expect(res.status).toBe(200);

    const row = await db.execute({
      sql: `SELECT parkingSpot, notes FROM "Vehicle" WHERE id = ?`,
      args: ['v-101'],
    });
    expect(row.rows[0].parkingSpot).toBe('Place A-12');
    expect(row.rows[0].notes).toBe('Notes mises à jour par superadmin');
  });

  it('retourne 400 en cas de nom en doublon avec un autre véhicule', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'v-201', name: 'VL100', plate: 'AA-100-AA' });
    await seedVehicle({ id: 'v-202', name: 'VL200', plate: 'BB-200-BB' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL100', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'VL200' }),
      }),
      { params: Promise.resolve({ id: 'VL100' }) }
    );
    expect(res.status).toBe(400);

    const body = await res.json() as { error: string };
    expect(body.error).toBe('Un véhicule avec ce nom existe déjà.');
  });

  it('retourne 400 en cas de plaque en doublon avec un autre véhicule', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'v-301', name: 'VL300', plate: 'AA-300-AA' });
    await seedVehicle({ id: 'v-302', name: 'VL400', plate: 'BB-400-BB' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL300', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plate: 'BB-400-BB' }),
      }),
      { params: Promise.resolve({ id: 'VL300' }) }
    );
    expect(res.status).toBe(400);

    const body = await res.json() as { error: string };
    expect(body.error).toBe("Un véhicule avec cette plaque d'immatriculation existe déjà.");
  });

  it('retourne 401 sans session (PATCH)', async () => {
    // @ts-expect-error — null session for test
    mockedAuth.mockResolvedValue(null);

    await seedVehicle({ id: 'v-402', name: 'VL501', plate: 'DD-501-DD' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL501', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'VL501-EDITED' }),
      }),
      { params: Promise.resolve({ id: 'VL501' }) }
    );
    expect(res.status).toBe(401);
  });

  it('retourne 403 pour un utilisateur sans privilège admin (ex: CHVL)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'user@dev.local', roles: ['CHVL'] } } as never);

    await seedVehicle({ id: 'v-401', name: 'VL500', plate: 'CC-500-CC' });

    const res = await PATCH(
      new Request('http://localhost/api/vehicles/VL500', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'VL500-EDITED' }),
      }),
      { params: Promise.resolve({ id: 'VL500' }) }
    );
    expect(res.status).toBe(403);
  });
});



describe('POST /api/vehicles — validation Zod transmission', () => {
  it("retourne 400 si transmission n'est pas 'Manuelle' ou 'Automatique'", async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);
    const res = await POST(makePostRequest({ ...validVehicleBody, transmission: 'CVT' }));
    expect(res.status).toBe(400);
    const data = await res.json() as { error: string };
    expect(data.error).toBe('Données invalides');
  });
});

describe('POST /api/vehicles — happy path transmission', () => {
  it("crée un véhicule avec transmission: 'Automatique' et le persiste en DB", async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);

    const res = await POST(makePostRequest({ ...validVehicleBody, transmission: 'Automatique' }));
    expect(res.status).toBe(201);

    const body = await res.json() as { transmission: string | null };
    expect(body.transmission).toBe('Automatique');

    const row = await db.execute({
      sql: `SELECT transmission FROM "Vehicle" WHERE name = ?`,
      args: ['VL 486'],
    });
    expect(row.rows[0].transmission).toBe('Automatique');
  });

  it('crée un véhicule sans transmission (NULL en DB)', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'] } } as never);

    const res = await POST(makePostRequest(validVehicleBody));
    expect(res.status).toBe(201);

    const row = await db.execute({
      sql: `SELECT transmission FROM "Vehicle" WHERE name = ?`,
      args: ['VL 486'],
    });
    expect(row.rows[0].transmission).toBeNull();
  });
});

describe('PATCH /api/vehicles/[id] — mise à jour transmission', () => {
  it("passe un véhicule de NULL à 'Automatique' et vérifie en DB", async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'VL001', name: 'VL186' });

    const res = await PATCH(
      makePatchRequest({ transmission: 'Automatique' }),
      { params: Promise.resolve({ id: 'VL186' }) }
    );
    expect(res.status).toBe(200);

    const row = await db.execute({
      sql: `SELECT transmission FROM "Vehicle" WHERE name = ?`,
      args: ['VL186'],
    });
    expect(row.rows[0].transmission).toBe('Automatique');
  });

  it('retourne 400 si transmission est invalide', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

    await seedVehicle({ id: 'VL001', name: 'VL186' });

    const res = await PATCH(
      makePatchRequest({ transmission: 'Semi-automatique' }),
      { params: Promise.resolve({ id: 'VL186' }) }
    );
    expect(res.status).toBe(400);
  });
});

describe('desinfIntervalMonths — périodicité de désinfection VPSP', () => {
  const asAdmin = () => mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

  it('POST : vaut 3 par défaut', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VPSP 1', type: 'VPSP' }));
    expect(res.status).toBe(201);
    const body = await res.json() as { desinfIntervalMonths: number };
    expect(body.desinfIntervalMonths).toBe(3);
    const row = await db.execute({ sql: `SELECT desinfIntervalMonths FROM "Vehicle" WHERE name = ?`, args: ['VPSP 1'] });
    expect(row.rows[0].desinfIntervalMonths).toBe(3);
  });

  it('POST : enregistre la valeur fournie (2)', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VPSP 2', type: 'VPSP', desinfIntervalMonths: 2 }));
    expect(res.status).toBe(201);
    const row = await db.execute({ sql: `SELECT desinfIntervalMonths FROM "Vehicle" WHERE name = ?`, args: ['VPSP 2'] });
    expect(row.rows[0].desinfIntervalMonths).toBe(2);
  });

  it.each([0, 4])('POST : 400 si desinfIntervalMonths vaut %i', async (value) => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, desinfIntervalMonths: value }));
    expect(res.status).toBe(400);
  });

  it.each([0, 4])('PATCH : 400 si desinfIntervalMonths vaut %i', async (value) => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP' });
    const res = await PATCH(makePatchRequest({ desinfIntervalMonths: value }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(400);
  });

  it('PATCH : recalcule l\'échéance depuis lastDesinfDate', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP', lastDesinfDate: '2026-09-01', nextDesinfMaxDate: '2026-12-01' });
    const res = await PATCH(makePatchRequest({ desinfIntervalMonths: 1 }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT desinfIntervalMonths, nextDesinfMaxDate FROM "Vehicle" WHERE name = ?`, args: ['VL186'] });
    expect(row.rows[0].desinfIntervalMonths).toBe(1);
    expect(row.rows[0].nextDesinfMaxDate).toBe('2026-10-01');
  });

  it('GET : expose desinfIntervalMonths', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP', desinfIntervalMonths: 1 });
    const res = await GET(new Request('http://localhost/api/vehicles/VL186'), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    const body = await res.json() as { desinfIntervalMonths: number };
    expect(body.desinfIntervalMonths).toBe(1);
  });

  it('PATCH : laisse l\'échéance à NULL sans désinfection enregistrée', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP' });
    const res = await PATCH(makePatchRequest({ desinfIntervalMonths: 2 }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT desinfIntervalMonths, nextDesinfMaxDate FROM "Vehicle" WHERE name = ?`, args: ['VL186'] });
    expect(row.rows[0].desinfIntervalMonths).toBe(2);
    expect(row.rows[0].nextDesinfMaxDate).toBeNull();
  });
});

describe('desinfOnReturn — désinfection à chaque retour d\'un VPSP', () => {
  const asAdmin = () => mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
  const readFlag = async (name: string) =>
    (await db.execute({ sql: `SELECT desinfOnReturn, desinfTracking FROM "Vehicle" WHERE name = ?`, args: [name] })).rows[0];

  it('POST VPSP : vaut false par défaut', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VPSP 1', type: 'VPSP' }));
    expect(res.status).toBe(201);
    expect((await res.json() as { desinfOnReturn: boolean }).desinfOnReturn).toBe(false);
    expect((await readFlag('VPSP 1')).desinfOnReturn).toBe(0);
  });

  it('POST VPSP : enregistre l\'option, avec la périodicité', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'VPSP 2', type: 'VPSP', desinfOnReturn: true, desinfIntervalMonths: 2 }));
    expect(res.status).toBe(201);
    expect((await res.json() as { desinfOnReturn: boolean }).desinfOnReturn).toBe(true);
    const row = await readFlag('VPSP 2');
    expect(row.desinfOnReturn).toBe(1);
  });

  it('POST non-VPSP : forcé à 0', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, desinfOnReturn: true, desinfTracking: true }));
    expect(res.status).toBe(201);
    const row = await readFlag('VL 486');
    expect(row.desinfOnReturn).toBe(0);
    expect(row.desinfTracking).toBe(1);
  });

  it('POST : 400 si desinfOnReturn n\'est pas un booléen', async () => {
    asAdmin();
    const res = await POST(makePostRequest({ ...validVehicleBody, type: 'VPSP', desinfOnReturn: 'oui' }));
    expect(res.status).toBe(400);
  });

  it('PATCH VPSP : active puis GET l\'expose', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP' });
    const res = await PATCH(makePatchRequest({ desinfOnReturn: true }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    expect((await readFlag('VL186')).desinfOnReturn).toBe(1);
    const get = await GET(new Request('http://localhost/api/vehicles/VL186'), { params: Promise.resolve({ id: 'VL186' }) });
    expect((await get.json() as { desinfOnReturn: boolean }).desinfOnReturn).toBe(true);
  });

  it('PATCH non-VPSP : ignoré (forcé à 0)', async () => {
    asAdmin();
    await seedVehicle({ id: 'VL001', name: 'VL186', type: 'VL' });
    const res = await PATCH(makePatchRequest({ desinfOnReturn: true }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    expect((await readFlag('VL186')).desinfOnReturn).toBe(0);
  });

  it('GET liste : expose desinfOnReturn (VPSP uniquement)', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VPSP 1', type: 'VPSP', plate: 'AA-001-AA', desinfOnReturn: true });
    await seedVehicle({ id: 'VL001', name: 'VL 1', type: 'VL', plate: 'AA-002-AA', desinfOnReturn: true });
    const res = await GET_LIST(new Request('http://localhost/api/vehicles'));
    expect(res.status).toBe(200);
    const list = await res.json() as Array<{ name: string; desinfOnReturn: boolean }>;
    expect(list.find(v => v.name === 'VPSP 1')?.desinfOnReturn).toBe(true);
    expect(list.find(v => v.name === 'VL 1')?.desinfOnReturn).toBe(false);
  });

  it('PATCH : passer un VPSP en VL efface l\'option', async () => {
    asAdmin();
    await seedVehicle({ id: 'VPSP001', name: 'VL186', type: 'VPSP', desinfOnReturn: true });
    const res = await PATCH(makePatchRequest({ type: 'VL' }), { params: Promise.resolve({ id: 'VL186' }) });
    expect(res.status).toBe(200);
    expect((await readFlag('VL186')).desinfOnReturn).toBe(0);
  });
});

// ─── Métadonnées enrichies, 8 types, BAUS et synchronisation InvLocation ──────

describe('Métadonnées véhicule — POST / PATCH / GET', () => {
  const asManager = () =>
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

  const vpspBody = {
    ...validVehicleBody,
    name: 'VPSP 753',
    type: 'VPSP',
    plate: 'GH-753-PA',
    brand: 'Renault',
    model: 'Master',
    seats: 9,
    insurance: 'Tous risques',
    bausSerialNumber: 'P04371-06',
    firstRegistrationDate: '2021-06-01',
  };

  const patchVehicle = (name: string, body: Record<string, unknown>) =>
    PATCH(
      new Request(`http://localhost/api/vehicles/${encodeURIComponent(name)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: name }) },
    );

  it('crée un VPSP complet (201), persiste les métadonnées et GET les renvoie', async () => {
    asManager();
    const res = await POST(makePostRequest(vpspBody));
    expect(res.status).toBe(201);

    const row = await db.execute({
      sql: `SELECT brand, model, seats, insurance, bausSerialNumber, firstRegistrationDate, pollutionTracking, assignedUlId FROM "Vehicle" WHERE name = ?`,
      args: ['VPSP 753'],
    });
    expect(row.rows[0]).toMatchObject({
      brand: 'Renault', model: 'Master', seats: 9, insurance: 'Tous risques',
      bausSerialNumber: 'P04371-06', firstRegistrationDate: '2021-06-01', pollutionTracking: 1, assignedUlId: null,
    });

    const getRes = await GET(new Request('http://localhost/api/vehicles/VPSP%20753'), { params: Promise.resolve({ id: 'VPSP 753' }) });
    expect(getRes.status).toBe(200);
    const vehicle = await getRes.json();
    expect(vehicle).toMatchObject({
      brand: 'Renault', model: 'Master', seats: 9, insurance: 'Tous risques', bausSerialNumber: 'P04371-06',
      firstRegistrationDate: '2021-06-01', pollutionTracking: true,
      nextCtDateOverride: null, nextPollutionDateOverride: null, assignedUlId: null,
    });
  });

  it('enregistre un BAUS nul pour un VL (POST)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, bausSerialNumber: 'P04371-06' }));
    expect(res.status).toBe(201);
    expect((await res.json()).bausSerialNumber).toBeNull();
    const row = await db.execute({ sql: `SELECT bausSerialNumber FROM "Vehicle" WHERE name = ?`, args: ['VL 486'] });
    expect(row.rows[0].bausSerialNumber).toBeNull();
  });

  it('ignore un BAUS envoyé en PATCH sur un VL', async () => {
    asManager();
    await seedVehicle({ id: 'v-vl', name: 'VL 1', type: 'VL' });
    const res = await patchVehicle('VL 1', { bausSerialNumber: 'P04371-06' });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT bausSerialNumber FROM "Vehicle" WHERE id = ?`, args: ['v-vl'] });
    expect(row.rows[0].bausSerialNumber).toBeNull();
  });

  it('efface le BAUS quand un VPSP devient VL', async () => {
    asManager();
    await seedVehicle({ id: 'v-vpsp', name: 'VPSP 1', type: 'VPSP' });
    await db.execute({ sql: `UPDATE "Vehicle" SET bausSerialNumber = 'B-1' WHERE id = ?`, args: ['v-vpsp'] });
    const res = await patchVehicle('VPSP 1', { type: 'VL' });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT type, bausSerialNumber FROM "Vehicle" WHERE id = ?`, args: ['v-vpsp'] });
    expect(row.rows[0]).toMatchObject({ type: 'VL', bausSerialNumber: null });
  });

  it('conserve le BAUS d\'un VPSP modifié sans toucher au type', async () => {
    asManager();
    await seedVehicle({ id: 'v-vpsp2', name: 'VPSP 2', type: 'VPSP' });
    await db.execute({ sql: `UPDATE "Vehicle" SET bausSerialNumber = 'B-2' WHERE id = ?`, args: ['v-vpsp2'] });
    const res = await patchVehicle('VPSP 2', { brand: 'Peugeot', seats: 5, insurance: 'Tiers' });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT brand, seats, insurance, bausSerialNumber FROM "Vehicle" WHERE id = ?`, args: ['v-vpsp2'] });
    expect(row.rows[0]).toMatchObject({ brand: 'Peugeot', seats: 5, insurance: 'Tiers', bausSerialNumber: 'B-2' });
  });

  it('enregistre le BAUS d\'un VPSP au type historique « VPSP (Ambulance) » (PATCH sans type) et GET l\'expose', async () => {
    asManager();
    await seedVehicle({ id: 'v-amb', name: 'VPSP 9', type: 'VPSP (Ambulance)' });
    await db.execute({ sql: `UPDATE "Vehicle" SET bausSerialNumber = 'OLD' WHERE id = ?`, args: ['v-amb'] });
    const res = await patchVehicle('VPSP 9', { bausSerialNumber: 'P04371-06' });
    expect(res.status).toBe(200);
    const row = await db.execute({ sql: `SELECT type, bausSerialNumber FROM "Vehicle" WHERE id = ?`, args: ['v-amb'] });
    expect(row.rows[0]).toMatchObject({ type: 'VPSP (Ambulance)', bausSerialNumber: 'P04371-06' });

    const getRes = await GET(new Request('http://localhost/api/vehicles/VPSP%209'), { params: Promise.resolve({ id: 'VPSP 9' }) });
    expect((await getRes.json()).bausSerialNumber).toBe('P04371-06');
  });

  it('refuse un type inconnu (400, message français)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, type: 'Tracteur' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(JSON.stringify(body.details)).toContain('Type de véhicule inconnu');
  });

  it('refuse un type inconnu en PATCH (400)', async () => {
    asManager();
    await seedVehicle({ id: 'v-t', name: 'VL 2' });
    const res = await patchVehicle('VL 2', { type: 'Tracteur' });
    expect(res.status).toBe(400);
  });

  it('refuse une assurance invalide (400)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, insurance: 'Collision' }));
    expect(res.status).toBe(400);
  });

  it.each([120, -1])('refuse %i places (400)', async (seats) => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, seats }));
    expect(res.status).toBe(400);
  });

  it('refuse une date de MEC hors format AAAA-MM-JJ (400)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, firstRegistrationDate: '01/06/2021' }));
    expect(res.status).toBe(400);
  });

  it('crée une Remorque à 0 place (201)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'REM 1', plate: 'RE-001-RE', type: 'Remorque', seats: 0, fuelType: 'Non applicable' }));
    expect(res.status).toBe(201);
    const row = await db.execute({ sql: `SELECT type, seats FROM "Vehicle" WHERE name = ?`, args: ['REM 1'] });
    expect(row.rows[0]).toMatchObject({ type: 'Remorque', seats: 0 });
  });

  it.each(['Minibus', 'Remorque', 'PCM', 'Quad'])('crée et édite un véhicule de type %s', async (type) => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: `${type} 1`, plate: `${type}-1`, type: type.toLowerCase() }));
    expect(res.status).toBe(201);
    // Graphie canonique en base, quelle que soit la casse envoyée.
    const row = await db.execute({ sql: `SELECT type FROM "Vehicle" WHERE name = ?`, args: [`${type} 1`] });
    expect(row.rows[0].type).toBe(type);
    const patchRes = await patchVehicle(`${type} 1`, { type, brand: 'Marque' });
    expect(patchRes.status).toBe(200);
  });

  it('renomme l\'emplacement d\'inventaire VEHICLE lié en même temps que le véhicule', async () => {
    asManager();
    await seedVehicle({ id: 'v-inv', name: 'UL 08', type: 'VPSP' });
    await db.execute({
      sql: `INSERT INTO "InvLocation" (id, type, name, vehicleId) VALUES (?, 'VEHICLE', ?, ?)`,
      args: ['loc-v-inv', 'UL 08', 'v-inv'],
    });
    // Emplacement d'un autre nom : jamais touché.
    await db.execute({
      sql: `INSERT INTO "InvLocation" (id, type, name, vehicleId) VALUES (?, 'VEHICLE', ?, ?)`,
      args: ['loc-v-inv-2', 'Coffre arrière', 'v-inv'],
    });

    const res = await patchVehicle('UL 08', { name: 'VPSP 753' });
    expect(res.status).toBe(200);

    const locs = await db.execute({ sql: `SELECT id, name FROM "InvLocation" WHERE vehicleId = ? ORDER BY id`, args: ['v-inv'] });
    expect(locs.rows.map(r => [r.id, r.name])).toEqual([['loc-v-inv', 'VPSP 753'], ['loc-v-inv-2', 'Coffre arrière']]);
  });

  it('renomme sans erreur quand la table InvLocation n\'existe pas', async () => {
    asManager();
    await seedVehicle({ id: 'v-noinv', name: 'VL 3' });
    await db.execute(`ALTER TABLE "InvLocation" RENAME TO "InvLocation_hidden"`);
    try {
      const res = await patchVehicle('VL 3', { name: 'VL 753' });
      expect(res.status).toBe(200);
      const row = await db.execute({ sql: `SELECT name FROM "Vehicle" WHERE id = ?`, args: ['v-noinv'] });
      expect(row.rows[0].name).toBe('VL 753');
    } finally {
      await db.execute(`ALTER TABLE "InvLocation_hidden" RENAME TO "InvLocation"`);
    }
  });
});

describe('Story 2 — suivi pollution et surcharges d\'échéance', () => {
  const asManager = () =>
    mockedAuth.mockResolvedValue({ user: { email: 'admin@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);

  const patchVL = (body: Record<string, unknown>) =>
    PATCH(makePatchRequest(body), { params: Promise.resolve({ id: 'VL186' }) });

  async function dueColumns() {
    const r = await db.execute({
      sql: `SELECT pollutionTracking, nextCtDateOverride, nextPollutionDateOverride FROM "Vehicle" WHERE name = 'VL186'`,
      args: [],
    });
    return r.rows[0];
  }

  it('POST sans pollutionTracking : défaut selon type et carburant', async () => {
    asManager();
    const cases: [string, string, string | null, number][] = [
      ['PCM 1', 'PCM', null, 1],
      ['UTIL E', 'Utilitaire', 'Électrique', 0],
      ['VL D', 'VL', 'Diesel', 0],
      ['REM 1', 'Remorque', null, 0],
    ];
    let i = 0;
    for (const [name, type, fuelType, expected] of cases) {
      i += 1;
      const res = await POST(makePostRequest({ ...validVehicleBody, name, type, fuelType, plate: `ZZ-00${i}-ZZ` }));
      expect(res.status).toBe(201);
      const row = await db.execute({ sql: `SELECT pollutionTracking FROM "Vehicle" WHERE name = ?`, args: [name] });
      expect(row.rows[0].pollutionTracking).toBe(expected);
    }
  });

  it('POST avec pollutionTracking explicite : valeur conservée', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, pollutionTracking: true }));
    expect(res.status).toBe(201);
    expect((await res.json()).pollutionTracking).toBe(true);
    const row = await db.execute({ sql: `SELECT pollutionTracking FROM "Vehicle" WHERE name = ?`, args: ['VL 486'] });
    expect(row.rows[0].pollutionTracking).toBe(1);
  });

  it('Remorque : suivi pollution forcé à 0 (POST explicite, PATCH du suivi, PATCH du type)', async () => {
    asManager();
    const res = await POST(makePostRequest({ ...validVehicleBody, name: 'REM 2', type: 'Remorque', plate: 'ZZ-099-ZZ', pollutionTracking: true }));
    expect(res.status).toBe(201);
    expect((await res.json()).pollutionTracking).toBe(false);
    const created = await db.execute({ sql: `SELECT pollutionTracking FROM "Vehicle" WHERE name = 'REM 2'`, args: [] });
    expect(created.rows[0].pollutionTracking).toBe(0);

    await seedVehicle({ ulId: 'ul-paris-18', type: 'Remorque' });
    expect((await patchVL({ pollutionTracking: true })).status).toBe(200);
    expect((await dueColumns()).pollutionTracking).toBe(0);

    await db.execute({ sql: `UPDATE "Vehicle" SET type = 'VL', pollutionTracking = 1 WHERE name = 'VL186'`, args: [] });
    expect((await patchVL({ type: 'Remorque' })).status).toBe(200);
    expect((await dueColumns()).pollutionTracking).toBe(0);
  });

  it('PATCH surcharges : 401 sans session', async () => {
    mockedAuth.mockResolvedValue(null as never);
    await seedVehicle({ ulId: 'ul-paris-18' });
    expect((await patchVL({ nextCtDateOverride: '2026-12-20' })).status).toBe(401);
  });

  it('PATCH surcharges : 403 pour un CHVL', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'c@dev.local', roles: ['CHVL'], ulId: 'ul-paris-18' } } as never);
    await seedVehicle({ ulId: 'ul-paris-18' });
    expect((await patchVL({ nextCtDateOverride: '2026-12-20' })).status).toBe(403);
    expect((await dueColumns()).nextCtDateOverride).toBeNull();
  });

  it('PATCH surcharges : 400 pour une date mal formée', async () => {
    asManager();
    await seedVehicle({ ulId: 'ul-paris-18' });
    expect((await patchVL({ nextCtDateOverride: '20/12/2026' })).status).toBe(400);
    expect((await patchVL({ nextPollutionDateOverride: '2026-02-30' })).status).toBe(400);
    expect((await dueColumns()).nextCtDateOverride).toBeNull();
  });

  it('PATCH surcharges : 200, enregistrées, renvoyées par GET, puis remises à null', async () => {
    asManager();
    await seedVehicle({ ulId: 'ul-paris-18' });
    const res = await patchVL({ pollutionTracking: true, nextCtDateOverride: '2026-12-20', nextPollutionDateOverride: '2027-01-10' });
    expect(res.status).toBe(200);
    expect(await dueColumns()).toMatchObject({ pollutionTracking: 1, nextCtDateOverride: '2026-12-20', nextPollutionDateOverride: '2027-01-10' });

    const getRes = await GET(new Request('http://localhost/api/vehicles/VL186'), { params: Promise.resolve({ id: 'VL186' }) });
    expect(await getRes.json()).toMatchObject({ pollutionTracking: true, nextCtDateOverride: '2026-12-20', nextPollutionDateOverride: '2027-01-10' });

    expect((await patchVL({ nextCtDateOverride: null, nextPollutionDateOverride: null })).status).toBe(200);
    expect(await dueColumns()).toMatchObject({ pollutionTracking: 1, nextCtDateOverride: null, nextPollutionDateOverride: null });
  });
});
