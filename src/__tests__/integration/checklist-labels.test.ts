/**
 * Libellés de checklist figés (CAP-8) sur les quatre routes d'écriture d'une sortie : prise et
 * retour, depuis la fiche et par QR code. Les points sont renommés et supprimés par les vraies
 * routes de gestion.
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

import { POST as CHECKOUT } from '@/app/api/trips/route';
import { PATCH as CHECKIN } from '@/app/api/trips/[id]/checkin/route';
import { POST as QR_CHECKOUT } from '@/app/api/qr/[token]/checkout/route';
import { POST as QR_CHECKIN } from '@/app/api/qr/[token]/checkin/route';
import { PATCH as RENAME_ITEM, DELETE as DELETE_ITEM } from '@/app/api/checklist/[itemId]/route';
import { auth } from '@/auth';
import { readChecklist } from '@/lib/checklistLabels';
import { db, seedVehicle, seedUser, seedTrip, seedChecklistItem } from './setup';

const session = (id: string, roles: string[]) => ({
  user: { id, name: id, email: `${id}@test.com`, roles, ulId: 'ul-paris-18' },
  expires: '2099-01-01',
}) as never;
const asDriver = () => vi.mocked(auth).mockResolvedValue(session('user-driver', ['CHVL']));
const asManager = () => vi.mocked(auth).mockResolvedValue(session('manager', ['RESP_VEHICULE']));

function jsonRequest(method: string, body?: Record<string, unknown>): Request {
  return new Request('http://localhost/api/test', {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

const outBody = { missionType: 'Logistique', conditionOut: 'BON', dsaChecked: false };
const inBody = { conditionIn: 'BON', mileageIn: 10120, fuelIn: 60 };
const qrParams = { params: Promise.resolve({ token: 'tok' }) };

/** Une sortie est déjà ouverte (sans libellé figé) pour les routes de retour. */
const ROUTES = [
  {
    name: 'POST /api/trips', side: 'Out', status: 201,
    send: (extra: Record<string, unknown>) => CHECKOUT(jsonRequest('POST', { ...outBody, vehicleId: 'VL001', ...extra })),
  },
  {
    name: 'POST /api/qr/[token]/checkout', side: 'Out', status: 201,
    send: (extra: Record<string, unknown>) => QR_CHECKOUT(jsonRequest('POST', { ...outBody, ...extra }), qrParams),
  },
  {
    name: 'PATCH /api/trips/[id]/checkin', side: 'In', status: 200,
    send: (extra: Record<string, unknown>) => CHECKIN(jsonRequest('PATCH', { ...inBody, ...extra }), { params: Promise.resolve({ id: 'trip-1' }) }),
  },
  {
    name: 'POST /api/qr/[token]/checkin', side: 'In', status: 200,
    send: (extra: Record<string, unknown>) => QR_CHECKIN(jsonRequest('POST', { ...inBody, ...extra }), qrParams),
  },
] as const;

async function readTrip() {
  const { rows } = await db.execute(`SELECT checklistOut, checklistIn, checklistOutLabels, checklistInLabels FROM "Trip" WHERE vehicleId = 'VL001'`);
  expect(rows).toHaveLength(1);
  return rows[0] as unknown as Record<string, string | null>;
}

async function currentLabels(): Promise<Record<string, string>> {
  const { rows } = await db.execute(`SELECT id, label FROM "VehicleChecklistItem" WHERE vehicleId = 'VL001'`);
  return Object.fromEntries(rows.map(r => [String(r.id), String(r.label)]));
}

describe.each(ROUTES)('libellés de checklist figés — $name', ({ side, status, send }) => {
  const answers = `checklist${side}`;
  const labels = `checklist${side}Labels`;

  beforeEach(async () => {
    await seedUser({ id: 'user-driver', email: 'user-driver@test.com' });
    await seedVehicle({ id: 'VL001', status: side === 'In' ? 'IN_USE' : 'AVAILABLE', qrToken: 'tok' });
    await seedVehicle({ id: 'VL002', name: 'Autre véhicule' });
    const type = side === 'Out' ? 'checkout' : 'checkin';
    await seedChecklistItem({ id: 'p1', label: 'Pneus', type });
    await seedChecklistItem({ id: 'p2', label: 'Huile', type, order: 1 });
    await seedChecklistItem({ id: 'etranger', vehicleId: 'VL002', label: 'Point du VL002', type });
    if (side === 'In') {
      await seedTrip({ id: 'trip-1', vehicleId: 'VL001', driverId: 'user-driver' });
      await db.execute(`UPDATE "Trip" SET checklistOut = '{"ancien":true}' WHERE id = 'trip-1'`);
    }
    asDriver();
  });

  it('renommer puis supprimer un point ne change rien au libellé relu', async () => {
    expect((await send({ [answers]: { p1: true, p2: false } })).status).toBe(status);

    const saved = await readTrip();
    expect(JSON.parse(saved[answers]!)).toEqual({ p1: true, p2: false });
    expect(JSON.parse(saved[labels]!)).toEqual({ p1: 'Pneus', p2: 'Huile' });

    asManager();
    const p1 = { params: Promise.resolve({ itemId: 'p1' }) };
    expect((await RENAME_ITEM(jsonRequest('PATCH', { label: 'Roues' }), p1)).status).toBe(200);
    expect(await currentLabels()).toMatchObject({ p1: 'Roues' });
    const expected = [
      { id: 'p1', label: 'Pneus', checked: true },
      { id: 'p2', label: 'Huile', checked: false },
    ];
    let trip = await readTrip();
    expect(readChecklist(trip[answers], trip[labels], await currentLabels())).toEqual(expected);

    expect((await DELETE_ITEM(jsonRequest('DELETE'), p1)).status).toBe(200);
    expect(await currentLabels()).not.toHaveProperty('p1');
    trip = await readTrip();
    expect(readChecklist(trip[answers], trip[labels], await currentLabels())).toEqual(expected);
  });

  it('ignore les libellés envoyés par le navigateur', async () => {
    const res = await send({ [answers]: { p1: true }, [labels]: { p1: 'Falsifié' }, labels: { p1: 'Falsifié' } });
    expect(res.status).toBe(status);
    expect(JSON.parse((await readTrip())[labels]!)).toEqual({ p1: 'Pneus' });
  });

  it('point disparu ou d\'un autre véhicule : sortie enregistrée, ce point sans libellé', async () => {
    expect((await send({ [answers]: { p1: true, disparu: true, etranger: false } })).status).toBe(status);
    const trip = await readTrip();
    expect(JSON.parse(trip[answers]!)).toEqual({ p1: true, disparu: true, etranger: false });
    expect(JSON.parse(trip[labels]!)).toEqual({ p1: 'Pneus' });
    expect(readChecklist(trip[answers], trip[labels], await currentLabels())).toEqual([
      { id: 'p1', label: 'Pneus', checked: true },
      { id: 'disparu', label: 'Point supprimé', checked: true },
      { id: 'etranger', label: 'Point supprimé', checked: false },
    ]);
  });

  it.each([[{}], [{ [answers]: {} }]])('aucune réponse (%o) : libellés NULL', async (extra) => {
    expect((await send(extra)).status).toBe(status);
    expect((await readTrip())[labels]).toBeNull();
  });

  if (side === 'In') {
    it('sortie ouverte avant la livraison : départ intact et lisible, retour avec libellés', async () => {
      expect((await send({ [answers]: { p1: true } })).status).toBe(status);
      const trip = await readTrip();
      expect(trip.checklistOut).toBe('{"ancien":true}');
      expect(trip.checklistOutLabels).toBeNull();
      expect(readChecklist(trip.checklistOut, trip.checklistOutLabels, { ancien: 'Libellé actuel' }))
        .toEqual([{ id: 'ancien', label: 'Libellé actuel', checked: true }]);
      expect(JSON.parse(trip.checklistInLabels!)).toEqual({ p1: 'Pneus' });
    });
  }
});
