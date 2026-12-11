/**
 * Tests d'intégration — écran Missions › Photos.
 *
 * Couvre :
 *   - GET /api/missions/photos → 401, 403 (CHVL, CI/RPAPS, INACTIF), 400 (Zod), 200
 *   - périmètre : UL active seulement, DPS/PAPS seulement, dossier R2 seulement
 *   - filtres : période (bornes incluses), nom (casse et accents ignorés), pagination
 *   - aucune donnée du compte rendu dans la réponse (victimes, équipage…)
 *   - accès média du responsable communication : photos de com de son UL oui,
 *     autre UL non, rapport signé non, compte rendu (/api/missions) non
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Session } from 'next-auth';

const bucket = new Set<string>();

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});

vi.mock('@/auth', () => ({ auth: vi.fn() }));

// Listage R2 remplacé par un bucket en mémoire. On mocke `listMediaFiles` plutôt
// que `@/lib/r2` : la route liste ses dossiers en parallèle, et des `import()`
// concurrents de la fabrique asynchrone du mock peuvent livrer le vrai module.
vi.mock('@/lib/media/server', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/media/server')>();
    const { mimeTypeOfKey, displayNameOfKey } = await import('@/lib/media/refs');
    return {
        ...actual,
        listMediaFiles: vi.fn(async (folderRef: string) => [...bucket]
            .filter(k => k.startsWith(`${folderRef}/`))
            .map(k => ({ id: k, name: displayNameOfKey(k), mimeType: mimeTypeOfKey(k), stage: null }))),
    };
});

import { GET as listPhotos } from '@/app/api/missions/photos/route';
import { GET as listMissions } from '@/app/api/missions/route';
import { GET as getMission } from '@/app/api/missions/[id]/route';
import { canAccessFolder, canAccessMediaKey, canAccessSignedReport } from '@/lib/media/access';
import { auth } from '@/auth';
import { db, seedUser } from './setup';

const mockedAuth = vi.mocked(auth);

const PARIS = 'ul-paris-18';
const LYON = 'ul-lyon-3';
const REF_MARATHON = 'mission-com-photos/paris-18/marathon-20261012-080000-a1b2';
const REF_CONCERT = 'mission-com-photos/paris-18/concert-20261020-180000-c3d4';
const REF_LYON = 'mission-com-photos/lyon-3/fete-20261012-080000-e5f6';
const REF_RESEAU = 'mission-com-photos/paris-18/maraude-20261015-200000-a9b8';
const SIGNED_KEY = 'mission-report-photo/paris-18/marathon-20261012-080000-ffff/0a1b2c3d-rapport.pdf';

function session(roles: string[], ulId: string = PARIS, id = 'user-com'): Session {
    return {
        user: { id, email: `${id}@test.com`, roles, ulId },
        expires: new Date(Date.now() + 3600_000).toISOString(),
    } as Session;
}

function asAuth(s: Session | null) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- auth() est surchargé (middleware / session) ; le mock ne sert que la forme session
    mockedAuth.mockResolvedValue(s as any);
}

function req(params = ''): Request {
    return new Request(`http://localhost/api/missions/photos${params}`);
}

async function seedReport(o: {
    id: string; type: 'DPS' | 'PAPS' | 'RESEAU'; name: string; date: string; ulId: string | null;
    folder: string | null; start?: string; end?: string; signed?: string;
}) {
    await db.execute({
        sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers,
                victim_count, had_acr, ulId, drive_folder_id, signed_report_drive_id, start_time, end_time)
              VALUES (?, 'author-1', ?, ?, ?, ?, 'Lieu secret', '["Jean Victime"]', 3, 1, ?, ?, ?, ?, ?)`,
        args: [o.id, `${o.date}T12:00:00Z`, o.type, o.name, o.date, o.ulId, o.folder, o.signed ?? null, o.start ?? null, o.end ?? null],
    });
}

beforeEach(async () => {
    bucket.clear();
    await seedUser({ id: 'author-1', email: 'author@test.com' });
    await seedReport({ id: 'mr-marathon', type: 'DPS', name: 'Marathon de Paris', date: '2026-10-12', ulId: PARIS, folder: REF_MARATHON, start: '08:00', end: '14:30', signed: SIGNED_KEY });
    await seedReport({ id: 'mr-concert', type: 'PAPS', name: 'Concert Été', date: '2026-10-20', ulId: PARIS, folder: REF_CONCERT, start: '18:00', end: '23:00' });
    await seedReport({ id: 'mr-lyon', type: 'DPS', name: 'Fête des lumières', date: '2026-10-12', ulId: LYON, folder: REF_LYON });
    await seedReport({ id: 'mr-reseau', type: 'RESEAU', name: 'Maraude', date: '2026-10-15', ulId: PARIS, folder: REF_RESEAU });
    await seedReport({ id: 'mr-drive', type: 'DPS', name: 'Ancien poste', date: '2026-09-01', ulId: PARIS, folder: '1AbCdriveId' });
    await seedReport({ id: 'mr-nophoto', type: 'DPS', name: 'Sans photo', date: '2026-10-25', ulId: PARIS, folder: null });
    await seedReport({ id: 'mr-dt', type: 'DPS', name: 'Poste DT', date: '2026-10-26', ulId: null, folder: 'mission-com-photos/paris-18/dt-20261026-080000-1234' });
    bucket.add(`${REF_MARATHON}/0a1b2c3d-photo-1.jpg`);
    bucket.add(`${REF_MARATHON}/1b2c3d4e-photo-2.jpg`);
    bucket.add(`${REF_CONCERT}/2c3d4e5f-scene.png`);
});

describe('GET /api/missions/photos — autorisation', () => {
    it('401 sans session', async () => {
        asAuth(null);
        expect((await listPhotos(req())).status).toBe(401);
    });

    it.each([['CHVL'], ['CI/RPAPS'], ['TRESORIER'], ['RESP_COMMUNICATION', 'INACTIF']])('403 pour %s', async (...roles) => {
        asAuth(session(roles));
        expect((await listPhotos(req())).status).toBe(403);
    });

    it.each([['ADMIN'], ['PRESIDENT'], ['CADRE'], ['RESP_MISSION'], ['RESP_COMMUNICATION'], ['SUPER_ADMIN']])('200 pour %s', async role => {
        asAuth(session([role]));
        expect((await listPhotos(req())).status).toBe(200);
    });
});

describe('GET /api/missions/photos — validation', () => {
    beforeEach(() => asAuth(session(['RESP_COMMUNICATION'])));

    it.each([
        ['?from=12/10/2026'],
        ['?to=2026-1-2'],
        ['?from=2026-10-20&to=2026-10-01'],
        ['?page=0'],
        ['?limit=500'],
        [`?q=${'x'.repeat(101)}`],
    ])('400 pour %s', async params => {
        expect((await listPhotos(req(params))).status).toBe(400);
    });
});

describe('GET /api/missions/photos — contenu', () => {
    beforeEach(() => asAuth(session(['RESP_COMMUNICATION'])));

    it('liste les DPS/PAPS de l\'UL active avec photos, du plus récent au plus ancien', async () => {
        const res = await listPhotos(req());
        const body = await res.json();
        expect(body.total).toBe(2);
        expect(body.posts.map((p: { id: string }) => p.id)).toEqual(['mr-concert', 'mr-marathon']);
        expect(body.posts[1]).toEqual({
            id: 'mr-marathon',
            mission_name: 'Marathon de Paris',
            mission_type: 'DPS',
            mission_date: '2026-10-12',
            start_time: '08:00',
            end_time: '14:30',
            folder_id: REF_MARATHON,
            photo_count: 2,
        });
    });

    it('n\'expose aucune donnée du compte rendu', async () => {
        const text = await (await listPhotos(req())).text();
        for (const secret of ['Lieu secret', 'Jean Victime', 'victim_count', 'had_acr', 'signed_report', SIGNED_KEY, 'author-1']) {
            expect(text).not.toContain(secret);
        }
    });

    it('ne montre que l\'UL active', async () => {
        asAuth(session(['RESP_COMMUNICATION'], LYON));
        const body = await (await listPhotos(req())).json();
        expect(body.posts.map((p: { id: string }) => p.id)).toEqual(['mr-lyon']);
    });

    it('liste vide sans UL active réelle', async () => {
        asAuth(session(['SUPER_ADMIN'], 'default'));
        const body = await (await listPhotos(req())).json();
        expect(body).toMatchObject({ posts: [], total: 0 });
    });

    it('filtre par période, bornes incluses', async () => {
        const body = await (await listPhotos(req('?from=2026-10-12&to=2026-10-12'))).json();
        expect(body.posts.map((p: { id: string }) => p.id)).toEqual(['mr-marathon']);
    });

    it('recherche par nom sans tenir compte de la casse ni des accents', async () => {
        const body = await (await listPhotos(req('?q=ETE'))).json();
        expect(body.posts.map((p: { id: string }) => p.id)).toEqual(['mr-concert']);
    });

    it('combine recherche et période', async () => {
        const body = await (await listPhotos(req('?q=marathon&from=2026-10-13'))).json();
        expect(body.posts).toEqual([]);
    });

    it('pagine', async () => {
        const body = await (await listPhotos(req('?limit=1&page=2'))).json();
        expect(body).toMatchObject({ total: 2, page: 2, limit: 1 });
        expect(body.posts.map((p: { id: string }) => p.id)).toEqual(['mr-marathon']);
    });
});

describe('Responsable communication — accès aux fichiers', () => {
    const resp = () => session(['RESP_COMMUNICATION']);

    it('lit les photos de com de son UL', async () => {
        expect(await canAccessFolder(resp(), REF_MARATHON)).toBe(true);
        expect(await canAccessMediaKey(resp(), `${REF_MARATHON}/0a1b2c3d-photo-1.jpg`)).toBe(true);
    });

    it('ne lit pas les photos d\'une autre UL', async () => {
        expect(await canAccessFolder(resp(), REF_LYON)).toBe(false);
    });

    it('ne lit pas le rapport signé', async () => {
        expect(await canAccessSignedReport(resp(), SIGNED_KEY)).toBe(false);
        expect(await canAccessMediaKey(resp(), SIGNED_KEY)).toBe(false);
    });

    it('INACTIF : aucune photo', async () => {
        expect(await canAccessFolder(session(['RESP_COMMUNICATION', 'INACTIF']), REF_MARATHON)).toBe(false);
    });

    it('n\'accède pas aux comptes rendus', async () => {
        asAuth(resp());
        expect((await listMissions(new Request('http://localhost/api/missions?scope=all'))).status).toBe(403);
        const detail = await getMission(new Request('http://localhost/api/missions/mr-marathon'), { params: Promise.resolve({ id: 'mr-marathon' }) });
        expect(detail.status).toBe(403);
    });
});
