// @vitest-environment node
// Environnement node et non jsdom : les routes de dépôt lisent un `multipart/form-data` via
// `Request.formData()` (undici), incompatible avec les `File`/`FormData` de jsdom.
/**
 * Tests d'intégration — UL attributaire d'un véhicule propre de DT (CAP-6) : documents, photo
 * et emprunt (`POST /api/trips`) autorisés à l'UL attributaire, refusés à une autre UL.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest';
import sharp from 'sharp';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/push', () => ({
    sendPushNotification: vi.fn().mockResolvedValue(undefined),
    notifyRoles: vi.fn().mockResolvedValue(undefined),
    notifyUsers: vi.fn(async () => true),
}));
vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
    getRenaultVehicleData: vi.fn().mockResolvedValue(null),
    isConnectedInDb: vi.fn().mockResolvedValue(false),
}));

// R2 est un service externe : toujours mocké (stockage en mémoire).
const bucket = new Map<string, Buffer>();
let attemptCounter = 0;
vi.mock('@/lib/r2', async () => {
    const actual = await vi.importActual<typeof import('@/lib/r2')>('@/lib/r2');
    return {
        putObject: vi.fn(async (key: string, body: Buffer) => { bucket.set(key, body); }),
        getObject: vi.fn(async (key: string) => bucket.get(key) ?? null),
        deleteObject: vi.fn(async (key: string) => { bucket.delete(key); }),
        expenseUlSegment: actual.expenseUlSegment,
        buildVehiclePhotoKey: actual.buildVehiclePhotoKey,
        buildVehicleGuideKey: actual.buildVehicleGuideKey,
        newAttemptId: () => `att${++attemptCounter}`,
        R2Error: class R2Error extends Error {},
    };
});

import { auth } from '@/auth';
import { POST as postDocument } from '@/app/api/vehicles/[id]/documents/route';
import { POST as postPhoto } from '@/app/api/vehicles/[id]/photo/route';
import { POST as postTrip } from '@/app/api/trips/route';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedUniteLocale, seedUser, seedVehicle } from './setup';

const mockedAuth = vi.mocked(auth);

const BACKING = 'ul-dt-dt-75';
const VEHICLE = 'VPSP 753';
const VEHICLE_ID = 'V-753';
const PDF = Buffer.from('%PDF-1.7\n% document de test\n%%EOF\n');

const session = (ulId: string, roles: string[], id = `u-${ulId}`) =>
    ({ user: { id, email: `${id}@test.com`, roles, ulId, dtId: null, dtUlIds: [] } }) as never;
const params = () => ({ params: Promise.resolve({ id: VEHICLE }) });

function upload(path: 'documents' | 'photo', body: Buffer, fileName: string, type: string): Request {
    const formData = new FormData();
    formData.append('file', new File([new Uint8Array(body)], fileName, { type }));
    return new Request(`http://localhost/api/vehicles/${encodeURIComponent(VEHICLE)}/${path}`, { method: 'POST', body: formData });
}
const tripRequest = () => new Request('http://localhost/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vehicleId: VEHICLE_ID, missionType: 'DPS', conditionOut: 'Bon état', dsaChecked: true }),
});

let JPEG: Buffer;

beforeEach(async () => {
    JPEG ??= await sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 30, b: 30 } } }).jpeg().toBuffer();
    bucket.clear();
    attemptCounter = 0;
    mockedAuth.mockReset();
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: 'ul-paris-15', name: 'Paris 15', slug: 'paris-15', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7', dtId: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-75', { name: 'DT 75 (DT)', slug: 'dt-dt-75' });
    await seedVehicle({ id: VEHICLE_ID, name: VEHICLE, type: 'VPSP', plate: 'DT-753-AA', ulId: BACKING });
    await db.execute({ sql: `UPDATE Vehicle SET assignedUlId = 'ul-paris-15' WHERE id = ?`, args: [VEHICLE_ID] });
});

describe('UL attributaire : documents et photo', () => {
    it('ADMIN de l\'UL attributaire : dépôt d\'un document (201) et de la photo (200)', async () => {
        mockedAuth.mockResolvedValue(session('ul-paris-15', ['ADMIN']));
        expect((await postDocument(upload('documents', PDF, 'guide.pdf', 'application/pdf'), params())).status).toBe(201);
        expect((await postPhoto(upload('photo', JPEG, 'photo.jpg', 'image/jpeg'), params())).status).toBe(200);
        const docs = await db.execute({ sql: `SELECT 1 FROM "VehicleDocument" WHERE vehicleId = ?`, args: [VEHICLE_ID] });
        expect(docs.rows).toHaveLength(1);
        const photo = await db.execute({ sql: `SELECT photoR2Key FROM Vehicle WHERE id = ?`, args: [VEHICLE_ID] });
        expect(photo.rows[0].photoR2Key).toBeTruthy();
    });

    it('ADMIN d\'une autre UL : refusé (403 / 404 selon la route), rien n\'est déposé', async () => {
        mockedAuth.mockResolvedValue(session('ul-paris-7', ['ADMIN']));
        expect([403, 404]).toContain((await postDocument(upload('documents', PDF, 'guide.pdf', 'application/pdf'), params())).status);
        expect([403, 404]).toContain((await postPhoto(upload('photo', JPEG, 'photo.jpg', 'image/jpeg'), params())).status);
        expect(bucket.size).toBe(0);
    });
});

describe('UL attributaire : emprunt', () => {
    it('chauffeur CHVPSP de l\'UL attributaire : 201', async () => {
        await seedUser({ id: 'u-p15', email: 'u-p15@test.com' });
        mockedAuth.mockResolvedValue(session('ul-paris-15', ['CHVPSP'], 'u-p15'));
        const res = await postTrip(tripRequest());
        expect(res.status).toBe(201);
        const trip = await db.execute({ sql: `SELECT driverId FROM Trip WHERE vehicleId = ?`, args: [VEHICLE_ID] });
        expect(trip.rows[0].driverId).toBe('u-p15');
    });

    it('ADMIN non chauffeur d\'une autre UL : 404', async () => {
        await seedUser({ id: 'u-p7', email: 'u-p7@test.com' });
        mockedAuth.mockResolvedValue(session('ul-paris-7', ['ADMIN'], 'u-p7'));
        expect((await postTrip(tripRequest())).status).toBe(404);
    });
});
