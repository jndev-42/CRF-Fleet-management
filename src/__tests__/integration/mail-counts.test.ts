/** Tests d'intégration — GET /api/audit-logs/mail-counts : accès, 30 jours de Paris, jours sans mail. */
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { auth } from '@/auth';
import { GET } from '@/app/api/audit-logs/mail-counts/route';
import { db } from './setup';

const mockedAuth = vi.mocked(auth as unknown as () => Promise<unknown>);
const as = (...roles: string[]) => mockedAuth.mockResolvedValue({ user: { id: 'x', email: 'x@croix-rouge.fr', roles } });
const seed = (day: string, sent: number, refused: number) =>
    db.execute({ sql: `INSERT INTO "MailDailyCount" (day, sent, refused) VALUES (?, ?, ?)`, args: [day, sent, refused] });

beforeEach(() => {
    // 23 h 30 UTC : déjà le 24 à Paris.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T23:30:00Z') });
});
afterEach(() => { vi.useRealTimers(); });

describe('GET /api/audit-logs/mail-counts', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null);
        expect((await GET()).status).toBe(401);
    });

    it.each([['ADMIN'], ['PRESIDENT'], ['DT']])('403 pour %s', async role => {
        as(role);
        expect((await GET()).status).toBe(403);
    });

    it('403 pour un SUPER_ADMIN devenu INACTIF', async () => {
        as('SUPER_ADMIN', 'INACTIF');
        expect((await GET()).status).toBe(403);
    });

    it('30 jours de Paris, aujourd\'hui en premier, 0 pour un jour sans mail, avec la limite', async () => {
        as('SUPER_ADMIN');
        await seed('2026-12-24', 3, 1);
        await seed('2026-12-22', 41, 0);
        await seed('2026-11-25', 7, 2);
        await seed('2026-11-24', 99, 99); // 31e jour : hors fenêtre

        const res = await GET();
        expect(res.status).toBe(200);
        const { limit, days } = await res.json();
        expect(limit).toBe(500);
        expect(days).toHaveLength(30);
        expect(days.slice(0, 3)).toEqual([
            { day: '2026-12-24', sent: 3, refused: 1 },
            { day: '2026-12-23', sent: 0, refused: 0 },
            { day: '2026-12-22', sent: 41, refused: 0 },
        ]);
        expect(days[29]).toEqual({ day: '2026-11-25', sent: 7, refused: 2 });
    });

    it('500 sans détail technique si la table manque', async () => {
        as('SUPER_ADMIN');
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        await db.execute(`ALTER TABLE "MailDailyCount" RENAME TO "MailDailyCount_hidden"`);
        try {
            const res = await GET();
            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({ error: 'Erreur serveur' });
        } finally {
            await db.execute(`ALTER TABLE "MailDailyCount_hidden" RENAME TO "MailDailyCount"`);
            spy.mockRestore();
        }
    });
});
