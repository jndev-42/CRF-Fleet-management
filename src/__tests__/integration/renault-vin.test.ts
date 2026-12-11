/**
 * Tests d'intégration — GET /api/renault/[vin].
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
// Mock partiel : `VehicleNotConnectedError` doit rester la vraie classe, la
// route la teste avec `instanceof` pour renvoyer 400 plutôt que 500.
vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
    getRenaultVehicleData: vi.fn(),
}));

import { GET } from '@/app/api/renault/[vin]/route';
import { auth } from '@/auth';
import { getRenaultVehicleData, VehicleNotConnectedError } from '@/lib/vehicle-connection';
import { db, seedVehicle, seedDirectionTerritoriale } from './setup';

const mockedAuth = vi.mocked(auth);
const mockedGetRenaultVehicleData = vi.mocked(getRenaultVehicleData);

beforeEach(() => {
    vi.resetAllMocks();
});

describe('GET /api/renault/[vin]', () => {
    it('retourne 401 sans session', async () => {
        mockedAuth.mockResolvedValue(null as never);
        const res = await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(res.status).toBe(401);
    });

    it('retourne 404 pour un VIN inconnu', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'user@test.com', roles: ['ADMIN'], ulId: 'ul-paris-18' } } as never);
        const res = await GET(new Request('http://localhost/api/renault/unknown'), { params: Promise.resolve({ vin: 'unknown' }) });
        expect(res.status).toBe(404);
    });

    it('retourne 404 pour un utilisateur hors UL du véhicule', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'user@test.com', roles: ['CHVL'], ulId: 'ul-lyon-3' } } as never);
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: 'VF1AB123456789012', ulId: 'ul-paris-18' });

        const res = await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(res.status).toBe(404);
    });

    it('retourne les données pour un utilisateur de la même UL (happy path)', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'user@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } } as never);
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: 'VF1AB123456789012', ulId: 'ul-paris-18' });
        mockedGetRenaultVehicleData.mockResolvedValue({ totalMileage: 1234, batteryLevel: 80 } as never);

        const res = await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.totalMileage).toBe(1234);
    });

    it('vue globale : un CHVL de la même DT lit (200), celui d\'une autre DT non (404)', async () => {
        await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
        await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
        for (const [id, dt] of [['ul-rv-a', 'dt-dt-75'], ['ul-rv-b', 'dt-dt-75'], ['ul-rv-c', 'dt-dt-69']]) {
            await db.execute({ sql: `INSERT OR REPLACE INTO "UniteLocale" (id, name, slug, dtId) VALUES (?, ?, ?, ?)`, args: [id, id, id, dt] });
        }
        await seedVehicle({ id: 'VL-RV', name: 'VL-RV', vin: 'VF1DT0000000000001', ulId: 'ul-rv-a' });
        mockedGetRenaultVehicleData.mockResolvedValue({ totalMileage: 1 } as never);
        const ctx = { params: Promise.resolve({ vin: 'VF1DT0000000000001' }) };

        mockedAuth.mockResolvedValue({ user: { email: 'u@test.com', roles: ['CHVL'], ulId: 'ul-rv-b' } } as never);
        expect((await GET(new Request('http://localhost/x'), ctx)).status).toBe(200);

        mockedAuth.mockResolvedValue({ user: { email: 'u@test.com', roles: ['CHVL'], ulId: 'ul-rv-c' } } as never);
        expect((await GET(new Request('http://localhost/x'), ctx)).status).toBe(404);
    });

    it('retourne 400 si le véhicule n\'a aucune connexion constructeur', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'user@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } } as never);
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: 'VF1AB123456789012', ulId: 'ul-paris-18' });
        mockedGetRenaultVehicleData.mockRejectedValue(new VehicleNotConnectedError());

        const res = await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(res.status).toBe(400);
    });

    it('résout le VIN en UUID de véhicule avant d\'appeler la télémétrie', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'user@test.com', roles: ['CHVL'], ulId: 'ul-paris-18' } } as never);
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: 'VF1AB123456789012', ulId: 'ul-paris-18' });
        mockedGetRenaultVehicleData.mockResolvedValue({ totalMileage: 1234 } as never);

        await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(mockedGetRenaultVehicleData).toHaveBeenCalledWith('VL001');
    });

    it('autorise un SUPER_ADMIN hors UL', async () => {
        mockedAuth.mockResolvedValue({ user: { email: 'super@test.com', roles: ['SUPER_ADMIN'], ulId: 'ul-lyon-3' } } as never);
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: 'VF1AB123456789012', ulId: 'ul-paris-18' });
        mockedGetRenaultVehicleData.mockResolvedValue({ totalMileage: 1234 } as never);

        const res = await GET(new Request('http://localhost/api/renault/VF1AB123456789012'), { params: Promise.resolve({ vin: 'VF1AB123456789012' }) });
        expect(res.status).toBe(200);
    });
});
