/**
 * POST /api/stats/pdf en DT active : périmètre transmis à fetchStatsData et props du document.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { db } = await import('./setup');
  return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/stats-trips', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/stats-trips')>();
  return { ...actual, fetchStatsData: vi.fn(actual.fetchStatsData) };
});
vi.mock('@react-pdf/renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-pdf/renderer')>()),
  renderToBuffer: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4')),
}));

import { auth } from '@/auth';
import { renderToBuffer } from '@react-pdf/renderer';
import { fetchStatsData } from '@/lib/stats-trips';
import { POST } from '@/app/api/stats/pdf/route';
import { db, seedVehicle, seedUser, seedTrip, seedDirectionTerritoriale, seedDtBackingUl } from './setup';

const mockedAuth = vi.mocked(auth);
const TODAY = new Date().toISOString().slice(0, 10);
const DT_ID = 'dt-dt-75';
const BACKING = 'ul-dt-dt-75';
const ALL = ['ul-paris-18', 'ul-paris-17', BACKING];

const session = () => ({ user: { email: 'dt@dev.local', roles: ['DT'], ulId: BACKING, dtId: DT_ID, dtUlIds: ALL } }) as never;
const post = (body: Record<string, unknown>) =>
  new Request('http://localhost/api/stats/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

type Element = { props: { data: { byUl: Array<{ ulId: string }> }; incidentRows: Array<{ incident: string; ulName?: string }>; scopeLabel?: string } };

beforeEach(async () => {
  vi.clearAllMocks();
  await db.execute(`DELETE FROM "Trip"`);
  await db.execute(`DELETE FROM "Vehicle"`);
  await db.execute(`DELETE FROM "UniteLocale"`);
  await seedDirectionTerritoriale({ id: DT_ID, name: 'DT 75', slug: 'dt-75' });
  await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
  for (const [id, name, dt] of [['ul-paris-18', 'Paris 18', DT_ID], ['ul-paris-17', 'Paris 17', DT_ID], ['ul-lyon-01', 'Lyon 01', 'dt-dt-69']]) {
    await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId) VALUES (?, ?, ?, ?)`, args: [id, name, id.slice(3), dt] });
  }
  await seedDtBackingUl(DT_ID);
  await seedUser({ id: 'user-1', email: 'driver@test.com', name: 'Driver' });
  await seedVehicle({ id: 'v18', name: 'VSAV 18', plate: 'AA-111-AA', ulId: 'ul-paris-18' });
  await seedVehicle({ id: 'vly', name: 'VSAV 69', plate: 'CC-333-CC', ulId: 'ul-lyon-01' });
  await seedTrip({ id: 't18', vehicleId: 'v18', driverId: 'user-1', checkOutAt: `${TODAY}T08:00:00.000Z` });
  await seedTrip({ id: 'tly', vehicleId: 'vly', driverId: 'user-1', checkOutAt: `${TODAY}T08:00:00.000Z` });
  await db.execute(`UPDATE "Trip" SET incident = 'Rayure Paris' WHERE id = 't18'`);
  await db.execute(`UPDATE "Trip" SET incident = 'Rayure Lyon' WHERE id = 'tly'`);
});

describe('POST /api/stats/pdf — DT active', () => {
  it('transmet toutes les UL de la DT (appui compris) et exclut l\'autre DT', async () => {
    mockedAuth.mockResolvedValue(session());
    const res = await POST(post({ dateFrom: TODAY, dateTo: TODAY }));
    expect(res.status).toBe(200);
    expect(vi.mocked(fetchStatsData)).toHaveBeenCalledWith(TODAY, TODAY, { ulIds: ALL });
    const el = vi.mocked(renderToBuffer).mock.calls.at(-1)![0] as unknown as Element;
    expect(el.props.data.byUl.map((u) => u.ulId).sort()).toEqual([...ALL].sort());
    expect(el.props.incidentRows).toEqual([expect.objectContaining({ incident: 'Rayure Paris', ulName: 'Paris 18' })]);
    expect(el.props.scopeLabel).toBe('DT 75');
  });

  it('le libellé de périmètre ajoute l\'UL filtrée', async () => {
    mockedAuth.mockResolvedValue(session());
    await POST(post({ dateFrom: TODAY, dateTo: TODAY, ulId: 'ul-paris-18' }));
    expect(vi.mocked(fetchStatsData)).toHaveBeenCalledWith(TODAY, TODAY, { ulIds: ['ul-paris-18'] });
    const el = vi.mocked(renderToBuffer).mock.calls.at(-1)![0] as unknown as Element;
    expect(el.props.scopeLabel).toBe('DT 75 — Paris 18');
  });
});
