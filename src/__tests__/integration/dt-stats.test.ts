/**
 * Statistiques véhicules de la DT (CAP-7) : agrégat DT + UL, filtre et ventilation par UL, exports.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET as GET_STATS } from '@/app/api/stats/route';
import { GET as GET_TRIPS } from '@/app/api/stats/trips/route';
import { POST as POST_CSV } from '@/app/api/stats/csv/route';
import { POST as POST_PDF } from '@/app/api/stats/pdf/route';
import { auth } from '@/auth';
import { db, seedVehicle, seedUser, seedTrip, seedDirectionTerritoriale, seedDtBackingUl } from './setup';

const mockedAuth = vi.mocked(auth);
const TODAY = new Date().toISOString().slice(0, 10);

const DT_ID = 'dt-dt-75';
const BACKING = 'ul-dt-dt-75';
const dtSession = (over: Record<string, unknown> = {}) => ({
  user: {
    email: 'dt@dev.local',
    roles: ['DT'],
    ulId: BACKING,
    dtId: DT_ID,
    dtUlIds: ['ul-paris-18', 'ul-paris-17', BACKING],
    ...over,
  },
}) as never;

async function trip(id: string, vehicleId: string, km: number) {
  await seedTrip({
    id, vehicleId, driverId: 'user-1',
    checkOutAt: `${TODAY}T08:00:00.000Z`, checkInAt: `${TODAY}T10:00:00.000Z`,
    mileageOut: 1000, mileageIn: 1000 + km, fuelOut: 80, fuelIn: 70,
  });
}

const get = (path: string) => new Request(`http://localhost${path}`);
const q = (extra = '') => `/api/stats?dateFrom=${TODAY}&dateTo=${TODAY}${extra}`;
const post = (url: string, body: Record<string, unknown>) =>
  new Request(`http://localhost${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

beforeEach(async () => {
  vi.resetAllMocks();
  await db.execute(`DELETE FROM "Trip"`);
  await db.execute(`DELETE FROM "Vehicle"`);
  await db.execute(`DELETE FROM "UniteLocale"`);
  await seedDirectionTerritoriale({ id: DT_ID, name: 'DT 75', slug: 'dt-75' });
  await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
  for (const [id, name, dt] of [
    ['ul-paris-18', 'Paris 18', DT_ID], ['ul-paris-17', 'Paris 17', DT_ID], ['ul-lyon-01', 'Lyon 01', 'dt-dt-69'],
  ]) {
    await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId) VALUES (?, ?, ?, ?)`, args: [id, name, id.slice(3), dt] });
  }
  await seedDtBackingUl(DT_ID);
  await seedUser({ id: 'user-1', email: 'driver@test.com', name: 'Driver' });
  await seedVehicle({ id: 'v18', name: 'VSAV 18', plate: 'AA-111-AA', ulId: 'ul-paris-18' });
  await seedVehicle({ id: 'v17', name: 'VSAV 17', plate: 'BB-222-BB', ulId: 'ul-paris-17' });
  await seedVehicle({ id: 'vdt', name: 'VL DT', plate: 'DD-444-DD', ulId: BACKING });
  await seedVehicle({ id: 'vly', name: 'VSAV 69', plate: 'CC-333-CC', ulId: 'ul-lyon-01' });
  await trip('t18', 'v18', 100);
  await trip('t17', 'v17', 50);
  await trip('tdt', 'vdt', 30);
  await trip('tly', 'vly', 999);
});

describe('GET /api/stats — DT active', () => {
  it('401 sans session', async () => {
    mockedAuth.mockResolvedValue(null as never);
    expect((await GET_STATS(get(q()))).status).toBe(401);
  });

  it('403 pour un compte INACTIF', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['DT', 'INACTIF'] }));
    expect((await GET_STATS(get(q()))).status).toBe(403);
  });

  it('403 si la DT est active mais le compte ne porte pas le rôle DT', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['CHVL'] }));
    expect((await GET_STATS(get(q()))).status).toBe(403);
  });

  it('400 sur des paramètres invalides', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    expect((await GET_STATS(get('/api/stats'))).status).toBe(400);
  });

  it('agrège les UL de la DT et ses véhicules propres, avec une ventilation à trois lignes', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const res = await GET_STATS(get(q()));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.global.totalTrips).toBe(3);
    expect(data.global.totalKm).toBe(180);
    expect(data.byUl).toHaveLength(3);
    expect(data.byUl.reduce((a: number, u: { tripCount: number }) => a + u.tripCount, 0)).toBe(3);
    expect(data.byUl.reduce((a: number, u: { totalKm: number }) => a + u.totalKm, 0)).toBe(data.global.totalKm);
    const names = data.byUl.map((u: { ulName: string }) => u.ulName);
    expect(names).toContain('Véhicules de la DT');
    expect(names).toContain('Paris 18');
    expect(names).not.toContain('Lyon 01');
  });

  it('le périmètre ne vient jamais du client (UL d\'une autre DT → 400)', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const res = await GET_STATS(get(q('&ulId=ul-lyon-01')));
    expect(res.status).toBe(400);
  });

  it('filtrer une UL donne exactement les chiffres de ses propres stats', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const filtered = (await (await GET_STATS(get(q('&ulId=ul-paris-18')))).json()).data;

    mockedAuth.mockResolvedValue({ user: { email: 'a@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    const own = (await (await GET_STATS(get(q()))).json()).data;

    expect(filtered.global).toEqual(own.global);
    expect(filtered.byVehicle).toEqual(own.byVehicle);
    expect(filtered.byDriver).toEqual(own.byDriver);
    expect(filtered.byUl).toHaveLength(1);
  });

  it('filtre sur l\'UL d\'appui : véhicules propres de la DT', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const { data } = await (await GET_STATS(get(q(`&ulId=${BACKING}`)))).json();
    expect(data.global.totalTrips).toBe(1);
    expect(data.byUl[0].ulName).toBe('Véhicules de la DT');
  });
});

describe('GET /api/stats — hors DT active', () => {
  it('réponse UL inchangée : pas de byUl, ulId ignoré', async () => {
    mockedAuth.mockResolvedValue({ user: { email: 'a@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18', dtId: null, dtUlIds: [] } } as never);
    const { data } = await (await GET_STATS(get(q('&ulId=ul-paris-17')))).json();
    expect(data.global.totalTrips).toBe(1);
    expect(data.byUl).toBeUndefined();
  });
});

describe('GET /api/stats/trips — DT active', () => {
  it('liste les trajets de toute la DT, filtrable par UL', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const all = await (await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).json();
    expect(all.trips).toHaveLength(3);
    const one = await (await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}&ulId=ul-paris-17`))).json();
    expect(one.trips).toHaveLength(1);
    const bad = await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}&ulId=ul-lyon-01`));
    expect(bad.status).toBe(400);
  });

  it('403 INACTIF', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['DT', 'INACTIF'] }));
    expect((await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).status).toBe(403);
  });
});

describe('Exports — DT active', () => {
  it('CSV : toute la DT, sans les véhicules d\'une autre DT', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const res = await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('VSAV 18');
    expect(text).toContain('VL DT');
    expect(text).not.toContain('VSAV 69');
  });

  it('CSV : filtre UL, 400 hors DT, plafond 62 jours inchangé', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const text = await (await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY, ulId: 'ul-paris-17' }))).text();
    expect(text).toContain('VSAV 17');
    expect(text).not.toContain('VSAV 18');
    expect((await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY, ulId: 'ul-lyon-01' }))).status).toBe(400);
    expect((await POST_CSV(post('/api/stats/csv', { dateFrom: '2026-01-01', dateTo: '2026-06-01' }))).status).toBe(400);
  });

  it('CSV 403 INACTIF', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['DT', 'INACTIF'] }));
    expect((await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY }))).status).toBe(403);
  });

  it('PDF : fichier généré sur le périmètre DT, 400 pour une UL hors DT', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const res = await POST_PDF(post('/api/stats/pdf', { dateFrom: TODAY, dateTo: TODAY }));
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect((await POST_PDF(post('/api/stats/pdf', { dateFrom: TODAY, dateTo: TODAY, ulId: 'ul-lyon-01' }))).status).toBe(400);
  }, 20000);
});

describe('Compléments — rôles, filtres croisés, périmètre vide, unité', () => {
  it('SUPER_ADMIN avec la DT active : 200', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['SUPER_ADMIN'] }));
    expect((await GET_STATS(get(q()))).status).toBe(200);
  });

  it('session DT sans rôle DT : 403 sur trips, CSV et PDF', async () => {
    mockedAuth.mockResolvedValue(dtSession({ roles: ['CHVL'] }));
    expect((await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).status).toBe(403);
    expect((await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY }))).status).toBe(403);
    expect((await POST_PDF(post('/api/stats/pdf', { dateFrom: TODAY, dateTo: TODAY }))).status).toBe(403);
  });

  it('vehicleId d\'une autre DT combiné au périmètre DT : aucun trajet', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const { data } = await (await GET_STATS(get(q('&vehicleId=vly')))).json();
    expect(data.global.totalTrips).toBe(0);
  });

  it('driverId d\'une autre DT combiné au périmètre DT : aucun trajet', async () => {
    await seedUser({ id: 'user-other', email: 'other@test.com', name: 'Other' });
    await seedTrip({ id: 'tother', vehicleId: 'vly', driverId: 'user-other', checkOutAt: `${TODAY}T09:00:00.000Z` });
    mockedAuth.mockResolvedValue(dtSession());
    const { data } = await (await GET_STATS(get(q('&driverId=user-other')))).json();
    expect(data.global.totalTrips).toBe(0);
  });

  it('dtUlIds vide : aucun trajet', async () => {
    mockedAuth.mockResolvedValue(dtSession({ dtUlIds: [] }));
    const { data } = await (await GET_STATS(get(q()))).json();
    expect(data).toBeNull();
    const trips = await (await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).json();
    expect(trips.trips).toEqual([]);
  });

  it('byUl inclut une UL sans trajet (0 emprunt, 0 km)', async () => {
    await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId) VALUES ('ul-paris-20', 'Paris 20', 'paris-20', ?)`, args: [DT_ID] });
    mockedAuth.mockResolvedValue(dtSession({ dtUlIds: ['ul-paris-18', 'ul-paris-17', 'ul-paris-20', BACKING] }));
    const { data } = await (await GET_STATS(get(q()))).json();
    expect(data.byUl).toHaveLength(4);
    expect(data.byUl.find((u: { ulId: string }) => u.ulId === 'ul-paris-20')).toMatchObject({ ulName: 'Paris 20', tripCount: 0, totalKm: 0, percentOfTotal: 0 });
  });

  it('CSV : colonne « Unite locale » en DT, absente hors DT', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const text = await (await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY }))).text();
    const lines = text.replace('\uFEFF', '').split('\n');
    expect(lines[0].startsWith('Unite locale,')).toBe(true);
    expect(text).toContain('Paris 18');
    expect(text).toContain('Véhicules de la DT');

    mockedAuth.mockResolvedValue({ user: { email: 'a@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    const plain = await (await POST_CSV(post('/api/stats/csv', { dateFrom: TODAY, dateTo: TODAY }))).text();
    expect(plain).not.toContain('Unite locale');
  });

  it('trips : champ ulName en DT uniquement', async () => {
    mockedAuth.mockResolvedValue(dtSession());
    const { trips } = await (await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).json();
    expect(trips.map((t: { ulName: string }) => t.ulName).sort()).toEqual(['Paris 17', 'Paris 18', 'Véhicules de la DT']);
    mockedAuth.mockResolvedValue({ user: { email: 'a@dev.local', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
    const plain = await (await GET_TRIPS(get(`/api/stats/trips?dateFrom=${TODAY}&dateTo=${TODAY}`))).json();
    expect(plain.trips[0].ulName).toBeUndefined();
  });
});
