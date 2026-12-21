import { vi, describe, it, expect, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db, prodDb: db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
const afterTasks = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: vi.fn((task: () => Promise<void>) => { afterTasks.push(task); }),
}));

import { auth } from '@/auth';
import { POST } from '@/app/api/me/ul-lookup/route';
import { db, seedUser, seedUniteLocale, seedDirectionTerritoriale, seedUserUL } from './setup';

const mockedAuth = vi.mocked(auth as unknown as () => Promise<unknown>);
const EMAIL = 'new.user@croix-rouge.fr';
const session = (over: Record<string, unknown> = {}) => ({ user: { id: 'u-new', email: EMAIL, name: 'N', roles: [], ulId: 'default', ...over } });

const post = () => POST(new Request('http://localhost/api/me/ul-lookup', { method: 'POST' }), { params: Promise.resolve({}) } as never);
const directory = (body: string, status = 200) =>
    vi.spyOn(global, 'fetch').mockResolvedValue(new Response(body, { status }));

async function audits() {
    for (const t of afterTasks.splice(0)) await t();
    return (await db.execute(`SELECT action, status, entityId, actorEmail FROM "AuditLog" ORDER BY createdAt`)).rows;
}
async function userULs() {
    return (await db.execute({ sql: `SELECT ulId, is_home, roles FROM "UserUL" WHERE userId = 'u-new'`, args: [] })).rows;
}

describe('POST /api/me/ul-lookup', () => {
    beforeEach(async () => {
        vi.restoreAllMocks();
        vi.stubEnv('UL_DIRECTORY_URL', 'https://directory.test/exec');
        await db.execute(`DELETE FROM "AuditLog"`);
        afterTasks.length = 0;
        await seedUser({ id: 'u-new', email: EMAIL });
        const dt = await seedDirectionTerritoriale();
        await seedUniteLocale({ id: 'ul-paris-15', name: 'Paris 15', slug: 'paris-15', dtId: dt.id });
        mockedAuth.mockResolvedValue(session());
    });

    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null);
        expect((await post()).status).toBe(401);
    });

    it('403 : domaine hors CRF, impersonation, MCP', async () => {
        mockedAuth.mockResolvedValue(session({ email: 'x@dev.local' }));
        expect((await post()).status).toBe(403);
        mockedAuth.mockResolvedValue(session({ impersonatedEmail: 'y@croix-rouge.fr' }));
        expect((await post()).status).toBe(403);
        mockedAuth.mockResolvedValue(session({ mcpTokenId: 't1' }));
        expect((await post()).status).toBe(403);
        mockedAuth.mockResolvedValue(session({ email: 'p@preview.local' }));
        expect((await post()).status).toBe(403);
    });

    it('400 sans identifiant utilisateur', async () => {
        mockedAuth.mockResolvedValue(session({ id: undefined }));
        expect((await post()).status).toBe(400);
    });

    it('rattache à l\'UL existante (UL principale, sans rôle)', async () => {
        const f = directory('{"email":"x","buildingId":"903"}');
        const res = await post();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ assigned: true, ulName: 'Paris 15' });
        expect(f).toHaveBeenCalledOnce();
        expect(await userULs()).toMatchObject([{ ulId: 'ul-paris-15', is_home: 1, roles: null }]);
        const rows = await audits();
        expect(rows.some(r => r.action === "Rattachement automatique à l'UL" && r.status === 200)).toBe(true);
        expect(rows.some(r => String(r.action).includes('échec'))).toBe(false);
    });

    it('crée l\'UL manquante avec ses budgets', async () => {
        directory('{"buildingId":"908"}');
        const res = await post();
        expect(await res.json()).toEqual({ assigned: true, ulName: 'Paris 20' });
        const ul = (await db.execute(`SELECT id, name, slug, dtId, isDtStructure FROM "UniteLocale" WHERE id = 'ul-paris-20'`)).rows[0];
        expect(ul).toMatchObject({ name: 'Paris 20', slug: 'paris-20', dtId: 'dt-dt-75', isDtStructure: 0 });
        const budgets = await db.execute(`SELECT COUNT(*) AS n FROM "ExpenseBudget" WHERE ulId = 'ul-paris-20'`);
        expect(Number(budgets.rows[0].n)).toBe(5);
        expect((await audits()).some(r => r.action === "Création automatique d'une UL" && r.status === 201)).toBe(true);
    });

    it('déjà rattaché : aucun appel externe', async () => {
        await seedUserUL({ userId: 'u-new', ulId: 'ul-paris-15' });
        const f = directory('{"buildingId":"903"}');
        const res = await post();
        expect(await res.json()).toEqual({ assigned: false, reason: 'already-assigned' });
        expect(f).not.toHaveBeenCalled();
    });

    it('buildingId inconnu : échec journalisé', async () => {
        directory('{"buildingId":"123"}');
        const res = await post();
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ assigned: false, reason: 'unknown-building' });
        expect(await userULs()).toHaveLength(0);
        const fail = (await audits()).find(r => String(r.action).startsWith("Rattachement automatique à l'UL : échec"));
        expect(fail).toMatchObject({ status: 422, entityId: '123', actorEmail: EMAIL });
        // Aucune ligne ne se lit comme un rattachement réussi.
        expect((await audits()).some(r => r.status === 200)).toBe(false);
    });

    it('annuaire en panne (HTML) : échec 502', async () => {
        directory('<html>Connexion</html>');
        const res = await post();
        expect(res.status).toBe(502);
        expect(await res.json()).toMatchObject({ assigned: false, reason: 'directory-error' });
        expect(await userULs()).toHaveLength(0);
        const fail = (await audits()).find(r => String(r.action).includes('échec'));
        expect(fail).toMatchObject({ status: 502, entityId: null });
        expect(String(fail?.action)).toContain('réponse sans buildingId');
        expect(String(fail?.action)).not.toContain(EMAIL);
    });

    it('course : un rattachement fait entre-temps n\'est pas écrasé', async () => {
        vi.spyOn(global, 'fetch').mockImplementation(async () => {
            await seedUserUL({ userId: 'u-new', ulId: 'ul-paris-15' });
            return new Response('{"buildingId":"908"}');
        });
        expect(await (await post()).json()).toEqual({ assigned: false, reason: 'already-assigned' });
        expect(await userULs()).toHaveLength(1);
        const ul20 = await db.execute(`SELECT id FROM "UniteLocale" WHERE id = 'ul-paris-20'`);
        expect(ul20.rows).toHaveLength(0);
    });
});
