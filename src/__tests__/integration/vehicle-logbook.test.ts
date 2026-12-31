/** Carnet de bord : GET /api/vehicles/[id]/logbook et /logbook/[tripId]. */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET as LIST } from '@/app/api/vehicles/[id]/logbook/route';
import { GET as DETAIL } from '@/app/api/vehicles/[id]/logbook/[tripId]/route';
import { auth } from '@/auth';
import type { LogbookResponse, LogbookTripDetail } from '@/lib/logbook/types';
import { db, seedVehicle, seedUser, seedTrip, seedChecklistItem, seedIncident } from './setup';

const as = (roles: string[], ulId = 'ul-paris-18', extra: Record<string, unknown> = {}) =>
  vi.mocked(auth).mockResolvedValue({ user: { id: 'me', email: 'me@test.com', roles, ulId, ...extra }, expires: '2099-01-01' } as never);

/** « Tout » sauf mention contraire : la période par défaut dépend de la date du jour. */
const list = (id = 'VL001', query = '?period=all') =>
  LIST(new Request(`http://localhost/api/vehicles/${id}/logbook${query}`), { params: Promise.resolve({ id }) });
const listBody = async (id = 'VL001', query = '?period=all'): Promise<LogbookResponse> => (await list(id, query)).json();
const detail = (tripId: string, id = 'VL001') =>
  DETAIL(new Request('http://localhost/x'), { params: Promise.resolve({ id, tripId }) });
const set = (table: string, id: string, values: Record<string, string | number | null>) => db.execute({
  sql: `UPDATE "${table}" SET ${Object.keys(values).map(k => `"${k}" = ?`).join(', ')} WHERE id = ?`,
  args: [...Object.values(values), id],
});

beforeEach(async () => {
  await seedUser({ id: 'user-driver', email: 'driver@test.com', name: 'Inès M.' });
  await seedVehicle({ id: 'VL001', name: 'VL186' });
  as(['RESP_VEHICULE']);
});

describe('accès au carnet de bord', () => {
  it('401 sans session, sur les deux routes', async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    expect((await list()).status).toBe(401);
    expect((await detail('trip-1')).status).toBe(401);
  });

  it.each([[['CHVL']], [['PRESIDENT', 'CADRE']], [['ADMIN', 'INACTIF']]])('403 pour %o', async (roles) => {
    as(roles);
    expect((await list()).status).toBe(403);
    expect((await detail('trip-1')).status).toBe(403);
  });

  it('400 pour une page, une date, une période ou un filtre invalide, et un début après la fin', async () => {
    for (const q of ['?from=2026-02-30', '?to=hier', '?period=2ans', '?filter=x', '?from=2026-12-15&to=2026-12-01']) {
      expect((await list('VL001', q)).status, q).toBe(400);
    }
    expect((await list('VL001', '?page=0')).status).toBe(400);
    expect((await list('VL001', '?page=abc')).status).toBe(400);
  });

  it('404 pour une autre UL et pour un véhicule inconnu', async () => {
    await seedTrip({ id: 'trip-1' });
    expect((await list('inconnu')).status).toBe(404);
    as(['RESP_VEHICULE'], 'ul-paris-15');
    expect((await list()).status).toBe(404);
    expect((await detail('trip-1')).status).toBe(404);
  });

  it('ouvert à l\'UL attributaire, à la DT active et au SUPER_ADMIN', async () => {
    await set('Vehicle', 'VL001', { ulId: 'ul-dt-paris', assignedUlId: 'ul-paris-15' });
    as(['RESP_VEHICULE'], 'ul-paris-15');
    expect((await list()).status).toBe(200);
    as(['DT'], 'ul-dt-paris', { dtId: 'dt-paris', dtUlIds: ['ul-dt-paris', 'ul-paris-18'] });
    expect((await list()).status).toBe(200);
    as(['DT'], 'ul-dt-lyon', { dtId: 'dt-lyon', dtUlIds: ['ul-dt-lyon'] });
    expect((await list()).status).toBe(404);
    as(['SUPER_ADMIN'], 'default');
    expect((await list()).status).toBe(200);
  });

  it('homonyme : par identifiant ou par nom, jamais celui d\'une autre UL', async () => {
    await seedVehicle({ id: 'AUTRE', name: 'VL186', plate: 'ZZ-999-ZZ', ulId: 'ul-paris-15' });
    await seedTrip({ id: 'trip-autre', vehicleId: 'AUTRE' });
    await seedTrip({ id: 'trip-1' });
    const body = await listBody('VL186');
    expect(body.vehicle.id).toBe('VL001');
    expect(body.entries.map(e => e.id)).toEqual(['trip-1']);
    expect((await list('AUTRE')).status).toBe(404);
    expect((await detail('trip-autre')).status).toBe(404);
    // Les deux homonymes dans le périmètre : le nom seul ne désigne plus personne.
    as(['DT'], 'ul-dt', { dtId: 'dt', dtUlIds: ['ul-paris-18', 'ul-paris-15'] });
    expect((await list('VL186')).status).toBe(404);
    expect((await listBody('AUTRE')).entries.map(e => e.id)).toEqual(['trip-autre']);
  });
});

describe('registre', () => {
  it('45 sorties : chacune une seule fois, de la plus récente à la plus ancienne', async () => {
    const start = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 45; i++) {
      await seedTrip({
        id: `t${i}`,
        checkOutAt: new Date(start + i * 86_400_000).toISOString(),
        checkInAt: i === 44 ? null : new Date(start + i * 86_400_000 + 3_600_000).toISOString(),
      });
    }
    // Conducteur sans compte (les clés étrangères ne sont pas appliquées en prod).
    await set('Trip', 't10', { driverId: null });

    const pages = [await listBody(), await listBody('VL001', '?period=all&page=2'), await listBody('VL001', '?period=all&page=3')];
    const ids = pages.flatMap(p => p.entries.map(e => e.id));
    expect(ids).toEqual(Array.from({ length: 45 }, (_, i) => `t${44 - i}`));
    expect(pages[0]).toMatchObject({ page: 1, totalPages: 3, totals: { trips: 45, incidents: 0, upkeep: 0 } });
    expect(pages[0].entries[0]).toMatchObject({ checkInAt: null, distanceKm: null, desinfType: null });
    expect(pages.flatMap(p => p.entries).find(e => e.id === 't10')).toMatchObject({ driverName: null });
    // Au-delà de la dernière page : la dernière.
    expect((await listBody('VL001', '?period=all&page=99')).page).toBe(3);
  });

  it('ligne légère : checklist additionnée, désinfection affichée, sans photo ni commentaire', async () => {
    await seedTrip({ id: 't1', missionType: 'Désinfection', checkOutAt: '2026-12-02T17:30:00.000Z', checkInAt: '2026-12-02T19:10:00.000Z', mileageOut: 100, mileageIn: 142 });
    await set('Trip', 't1', { checklistOut: '{"a":true,"b":false}', checklistIn: '{"c":true}', parkingPhoto: 'data:image/png;base64,AAAA', commentsOut: 'secret' });
    const res = await list();
    const text = await res.text();
    expect(text).not.toContain('data:image');
    expect(text).not.toContain('parkingPhoto');
    expect(text).not.toContain('secret');
    expect((JSON.parse(text) as LogbookResponse).entries[0]).toMatchObject({
      driverName: 'Inès M.', distanceKm: 42, checklist: { checked: 2, total: 3 }, desinfType: 'trimestrielle',
    });
  });

  it('véhicule sans sortie', async () => {
    expect(await listBody()).toMatchObject({ entries: [], empty: true, page: 1, totalPages: 1, totals: { trips: 0, incidents: 0, upkeep: 0 } });
  });
});

describe('détail d\'une sortie', () => {
  it('toutes les données, libellés figés puis actuels puis « Point supprimé »', async () => {
    await seedChecklistItem({ id: 'b', label: 'Libellé actuel' });
    await seedTrip({ id: 't1', checkOutAt: '2026-12-12T06:45:00.000Z', checkInAt: '2026-12-12T18:20:00.000Z', mileageOut: 100, mileageIn: 142, fuelOut: 80, fuelIn: 65, conditionOut: 'Bon état', conditionIn: 'Problème signalé' });
    await set('Vehicle', 'VL001', { hasDSA: 1 });
    await set('Trip', 't1', {
      missionName: 'Semi', missionLeadName: 'Léa V.', dsaChecked: 1, renaultDataValidated: 0,
      cleanlinessOut: 'Propre', cleanlinessIn: 'Sale', parkingOut: 'Box 4', parkingIn: 'Box 5',
      checklistOut: '{"a":false,"b":true,"c":true}', checklistOutLabels: '{"a":"Gilets"}',
      desinfType: 'simple', desinfLotNumber: '24-118', desinfResponsable: 'Thomas B.',
      incident: 'Pare-chocs', commentsOut: 'RAS', commentsIn: 'Voir rapport',
      photosSkipped: 1, driveFolderId: 'ancien-id-drive', parkingPhoto: 'data:image/png;base64,AAAA',
    });
    const body: LogbookTripDetail = await (await detail('t1')).json();
    expect(body).toMatchObject({
      driverName: 'Inès M.', missionName: 'Semi', missionLeadName: 'Léa V.', fuelLabel: 'Carburant', distanceKm: 42,
      pendingValidation: true, dsaChecked: true, incidentText: 'Pare-chocs', photosRef: null, parkingPhoto: 'data:image/png;base64,AAAA',
      desinfection: { type: 'simple', lot: '24-118', responsable: 'Thomas B.' },
      out: { mileage: 100, fuel: 80, condition: 'Bon état', cleanliness: 'Propre', parking: 'Box 4', comments: 'RAS', withoutPhoto: true },
      in: { mileage: 142, fuel: 65, condition: 'Problème signalé', cleanliness: 'Sale', parking: 'Box 5', comments: 'Voir rapport', withoutPhoto: false, checklist: null },
    });
    expect(body.out.checklist).toEqual([
      { id: 'a', label: 'Gilets', checked: false },
      { id: 'b', label: 'Libellé actuel', checked: true },
      { id: 'c', label: 'Point supprimé', checked: true },
    ]);
  });

  it('véhicule électrique sans DSA, sortie en cours', async () => {
    await set('Vehicle', 'VL001', { fuelType: 'Électrique' });
    await seedTrip({ id: 't1' });
    await set('Trip', 't1', { driverId: null });
    expect(await (await detail('t1')).json()).toMatchObject({
      driverName: null, fuelLabel: 'Batterie', dsaChecked: null, desinfection: null, pendingValidation: false, in: { at: null, mileage: null },
    });
  });

  it('404 pour une sortie inconnue ou d\'un autre véhicule', async () => {
    await seedVehicle({ id: 'VL002', name: 'VL2' });
    await seedTrip({ id: 't2', vehicleId: 'VL002' });
    expect((await detail('inconnue')).status).toBe(404);
    expect((await detail('t2')).status).toBe(404);
  });
});

describe('incidents', () => {
  const incident = async (id: string, values: Record<string, string | null>) => {
    await seedIncident({ id, userId: 'user-driver', status: 'SUBMITTED' });
    await set('IncidentReport', id, values);
  };

  beforeEach(async () => {
    await seedTrip({ id: 't6', checkOutAt: '2026-12-06T12:00:00.000Z', checkInAt: '2026-12-06T21:15:00.000Z' });
    await seedTrip({ id: 't12', checkOutAt: '2026-12-12T06:45:00.000Z', checkInAt: '2026-12-12T18:20:00.000Z' });
  });

  it('deux rapports liés sous leur sortie et dans son détail ; non lié près de la plus proche ; rien n\'est écrit', async () => {
    await incident('a', { tripId: 't12', occurredAt: '2026-12-12T16:30' });
    await incident('b', { tripId: 't12', occurredAt: '2026-12-20T10:00' });
    await incident('flash', { occurredAt: '2026-12-08T11:05' });
    const body = await listBody();
    expect(body.entries.map(e => e.id)).toEqual(['t12', 'b', 'a', 'flash', 't6']);
    expect(body.totals).toMatchObject({ trips: 2, incidents: 3 });
    expect(body.entries[3]).toMatchObject({ linked: false, at: '2026-12-08T10:05:00.000Z', gap: { tripId: 't6', relation: 'after' } });
    const trip: LogbookTripDetail = await (await detail('t12')).json();
    expect(trip.incidents.map(i => [i.id, i.linked, i.gap?.relation])).toEqual([['a', true, 'during'], ['b', true, 'after']]);
    expect((await db.execute(`SELECT tripId FROM IncidentReport WHERE id = 'flash'`)).rows[0].tripId).toBeNull();
  });

  it('sortie liée supprimée ou d\'un autre véhicule : non lié, jamais perdu ; sans date : date de déclaration ; brouillon visible', async () => {
    await seedVehicle({ id: 'VL002', name: 'VL2' });
    await seedTrip({ id: 'ailleurs', vehicleId: 'VL002' });
    await db.execute('PRAGMA foreign_keys = OFF');
    await incident('perdu', { tripId: 'supprimee', occurredAt: null, createdAt: '2026-12-07 08:00:00', status: 'DRAFT', userId: 'parti' });
    await incident('etranger', { tripId: 'ailleurs', occurredAt: '2026-12-12T10:00' });
    const { entries } = await listBody();
    expect(entries.map(e => e.id)).toEqual(['t12', 'etranger', 'perdu', 't6']);
    expect(entries[2]).toMatchObject({ linked: false, atIsDeclaration: true, at: '2026-12-07T08:00:00.000Z', status: 'DRAFT', authorName: null });
    expect(entries[1]).toMatchObject({ linked: false, gap: { tripId: 't12', relation: 'during' }, authorName: 'Inès M.' });
  });

  it('proche d\'une sortie d\'une autre page : suit cette page', async () => {
    for (let i = 0; i < 20; i++) await seedTrip({ id: `n${i}`, checkOutAt: `2026-12-15T${String(i).padStart(2, '0')}:00:00.000Z`, checkInAt: `2026-12-15T${String(i).padStart(2, '0')}:30:00.000Z` });
    await incident('flash', { occurredAt: '2026-12-08T11:05' });
    expect((await listBody()).entries.some(e => e.id === 'flash')).toBe(false);
    expect((await listBody('VL001', '?period=all&page=2')).entries.map(e => e.id)).toEqual(['t12', 'flash', 't6']);
  });
});

describe('entretiens et immobilisations', () => {
  it('à leur jour calendaire, sans décalage de fuseau, entre les sorties', async () => {
    await seedTrip({ id: 't28', checkOutAt: '2026-11-28T09:00:00.000Z', checkInAt: '2026-11-28T10:00:00.000Z' });
    await seedTrip({ id: 't2', checkOutAt: '2026-12-02T17:30:00.000Z', checkInAt: '2026-12-02T19:10:00.000Z' });
    const record = (id: string, date: string, type: string) => db.execute({ sql: 'INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, 48160)', args: [id, 'VL001', date, type] });
    const period = (id: string, from: string, to: string | null) => db.execute({ sql: 'INSERT INTO "VehicleMaintenance" (id, vehicleId, startDate, endDate, reason) VALUES (?, ?, ?, ?, ?)', args: [id, 'VL001', from, to, 'Pare-chocs'] });
    await record('ct', '2026-11-30', 'CT');
    await record('pollution', '2026-12-02T00:00:00.000Z', 'POLLUTION');
    await period('ouverte', '2026-12-14T00:00:00.000Z', null);
    await period('finie', '2026-12-03T00:00:00.000Z', '2026-12-05T23:59:59.999Z');
    const body = await listBody();
    expect(body.entries.map(e => e.id)).toEqual(['ouverte', 'finie', 'pollution', 't2', 'ct', 't28']);
    expect(body.entries[0]).toMatchObject({ kind: 'immobilisation', day: '2026-12-14', endDay: null, reason: 'Pare-chocs' });
    expect(body.entries[1]).toMatchObject({ day: '2026-12-03', endDay: '2026-12-05' });
    expect(body.entries[4]).toMatchObject({ kind: 'maintenance', type: 'CT', day: '2026-11-30', mileage: 48160 });
    expect(body.totals).toEqual({ trips: 2, incidents: 0, upkeep: 4 });
  });
});

describe('période et filtres', () => {
  const returned = (id: string, day: string) => seedTrip({ id, checkOutAt: `${day}T09:00:00.000Z`, checkInAt: `${day}T10:00:00.000Z` });
  const ids = async (query: string) => (await listBody('VL001', query)).entries.map(e => e.id);

  it('3 mois par défaut ; « Rien » n\'est pas « aucune entrée »', async () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    await returned('vieille', ago(200));
    expect(await listBody('VL001', '')).toMatchObject({ entries: [], empty: false, totals: { trips: 0 } });
    await returned('recente', ago(40));
    expect(await ids('')).toEqual(['recente']);
    expect(await ids('?period=30d')).toEqual([]);
    expect(await ids('?period=12m')).toEqual(['recente', 'vieille']);
  });

  it('chaque filtre, combiné à une plage', async () => {
    for (const day of ['01', '02', '03', '04', '05', '06', '07', '08']) await returned(`d${day}`, `2026-12-${day}`);
    await seedTrip({ id: 'ouverte', checkOutAt: '2026-12-09T09:00:00.000Z' });
    await set('Trip', 'ouverte', { checklistOut: '{"a":false}', photosSkipped: 1 });
    await set('Trip', 'd01', { checklistOut: '{"a":true,"b":false}' });
    await set('Trip', 'd02', { conditionIn: 'Problème signalé' });
    await set('Trip', 'd03', { incident: 'Rayure' });
    await set('Trip', 'd04', { photosSkippedIn: 1 });
    await set('Trip', 'd05', { desinfType: 'simple', checklistOut: '{"a":true}' });
    await set('Trip', 'd06', { missionType: 'Désinfection' });
    await set('Trip', 'd07', { desinfType: 'aucune' });
    await set('Trip', 'd08', { desinfLotNumber: '24-118' });
    await seedIncident({ id: 'lie', userId: 'user-driver', tripId: 'd05', status: 'SUBMITTED' });
    await set('IncidentReport', 'lie', { occurredAt: '2026-12-05T10:30' });
    await seedIncident({ id: 'seul', userId: 'user-driver', status: 'SUBMITTED' });
    await set('IncidentReport', 'seul', { occurredAt: '2026-12-07T18:00' });
    await db.execute(`INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type) VALUES ('ct', 'VL001', '2026-12-02', 'CT')`);

    const all = '?from=2026-12-01&to=2026-12-31';
    expect(await ids(`${all}&filter=incident`)).toEqual(['seul', 'd05', 'lie', 'd03']);
    expect(await ids(`${all}&filter=check`)).toEqual(['d04', 'd03', 'd02', 'd01']);
    expect(await ids(`${all}&filter=desinf`)).toEqual(['d08', 'd06', 'd05', 'lie']);
    expect(await ids(`${all}&filter=upkeep`)).toEqual(['ct']);

    const first = '?from=2026-12-01&to=2026-12-03';
    expect(await ids(`${first}&filter=incident`)).toEqual(['d03']);
    expect(await ids(`${first}&filter=check`)).toEqual(['d03', 'd02', 'd01']);
    expect(await ids(`${first}&filter=desinf`)).toEqual([]);
    expect(await ids('?from=2026-12-03&filter=upkeep')).toEqual([]);
    expect(await ids(first)).toEqual(['d03', 'ct', 'd02', 'd01']);
  });
});
