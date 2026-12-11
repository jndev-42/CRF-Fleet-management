/**
 * Tests d'intégration — le rôle DT n'est attribuable / retirable que par un SUPER_ADMIN
 * ou un ADMIN portant lui-même le rôle DT (CAP-2).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET, POST } from '@/app/api/users/route';
import { PATCH } from '@/app/api/users/[email]/route';
import { PUT as PUT_UL, PATCH as PATCH_UL } from '@/app/api/users/[email]/ul/route';
import { auth } from '@/auth';
import { db, seedUser, seedRoles, seedUserRole, seedUniteLocale, seedUserUL } from './setup';

const mockedAuth = vi.mocked(auth);
const UL = 'ul-paris-18';
const as = (roles: string[]) => mockedAuth.mockResolvedValue({ user: { email: 'actor@test.com', roles, ulId: UL } } as never);

const json = (method: string, body: unknown) => new Request('http://localhost/api/users', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

async function globalRoles(userId: string): Promise<string[]> {
    const res = await db.execute({ sql: `SELECT r.name FROM "UserRole" ur JOIN "Role" r ON r.id = ur.roleId WHERE ur.userId = ?`, args: [userId] });
    return res.rows.map(r => r.name as string).sort();
}

beforeEach(async () => {
    await seedRoles(['SUPER_ADMIN', 'ADMIN', 'CHVL', 'CADRE', 'DT', 'INACTIF']);
    await seedUniteLocale({ id: UL, name: 'Paris 18', slug: 'paris-18' });
    await seedUser({ id: 'u-target', email: 'target@test.com', name: 'Cible' });
});

describe('PATCH /api/users/[email] — rôle DT', () => {
    const patch = (roles: string[]) => PATCH(json('PATCH', { roles }), { params: Promise.resolve({ email: 'target@test.com' }) });

    it('403 : ADMIN sans DT ne peut pas attribuer DT (rien écrit)', async () => {
        as(['ADMIN']);
        expect((await patch(['CHVL', 'DT'])).status).toBe(403);
        expect(await globalRoles('u-target')).toEqual([]);
    });

    it('200 : ADMIN portant DT peut l\'attribuer', async () => {
        as(['ADMIN', 'DT']);
        expect((await patch(['CHVL', 'DT'])).status).toBe(200);
        expect(await globalRoles('u-target')).toEqual(['CHVL', 'DT']);
    });

    it('200 : SUPER_ADMIN peut l\'attribuer', async () => {
        as(['SUPER_ADMIN']);
        expect((await patch(['DT'])).status).toBe(200);
        expect(await globalRoles('u-target')).toEqual(['DT']);
    });

    it('ADMIN sans DT : retrait refusé (403), reconduction du DT existant permise', async () => {
        await seedUserRole('u-target', 'DT');
        as(['ADMIN']);
        expect((await patch(['CHVL'])).status).toBe(403);
        expect(await globalRoles('u-target')).toEqual(['DT']);
        expect((await patch(['CHVL', 'DT'])).status).toBe(200);
        expect(await globalRoles('u-target')).toEqual(['CHVL', 'DT']);
    });

    it('ADMIN+DT peut retirer DT', async () => {
        await seedUserRole('u-target', 'DT');
        as(['ADMIN', 'DT']);
        expect((await patch(['CHVL'])).status).toBe(200);
        expect(await globalRoles('u-target')).toEqual(['CHVL']);
    });
});

describe('PUT /api/users/[email]/ul — rôle DT', () => {
    const put = (roles: string[]) => PUT_UL(
        json('PUT', { uls: [{ ulId: UL, isHome: true, roles }] }),
        { params: Promise.resolve({ email: 'target@test.com' }) },
    );

    it('403 : ADMIN sans DT ajoute DT, rien d\'écrit', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: true, roles: ['CHVL'] });
        as(['ADMIN']);
        expect((await put(['CHVL', 'DT'])).status).toBe(403);
        const row = await db.execute({ sql: `SELECT roles FROM "UserUL" WHERE userId = 'u-target'`, args: [] });
        expect(row.rows[0].roles).toBe('CHVL');
    });

    it('200 : ADMIN+DT et SUPER_ADMIN réussissent', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: true, roles: ['CHVL'] });
        as(['ADMIN', 'DT']);
        expect((await put(['CHVL', 'DT'])).status).toBe(200);
        as(['SUPER_ADMIN']);
        expect((await put(['CHVL'])).status).toBe(200);
    });

    it('ADMIN sans DT : retrait refusé, reconduction permise', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: true, roles: ['CHVL', 'DT'] });
        await seedUserRole('u-target', 'DT');
        as(['ADMIN']);
        expect((await put(['CHVL'])).status).toBe(403);
        expect((await put(['CHVL', 'DT'])).status).toBe(200);
    });
});

describe('PUT /api/users/[email]/ul — rôle DT hérité du global', () => {
    it('403 : ADMIN sans DT enregistre la home (CSV vide, DT global) avec [CHVL], UserRole garde DT', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: true, roles: null });
        await seedUserRole('u-target', 'DT');
        as(['ADMIN']);
        const res = await PUT_UL(
            json('PUT', { uls: [{ ulId: UL, isHome: true, roles: ['CHVL'] }] }),
            { params: Promise.resolve({ email: 'target@test.com' }) },
        );
        expect(res.status).toBe(403);
        expect(await globalRoles('u-target')).toEqual(['DT']);
    });
});

describe('PATCH /api/users/[email]/ul — ajout / retrait d\'UL et rôle DT', () => {
    const patch = (action: 'add' | 'remove', ulId = UL) => PATCH_UL(
        json('PATCH', { ulId, action, isHome: false }),
        { params: Promise.resolve({ email: 'target@test.com' }) },
    );
    const rowCount = async () => Number((await db.execute(`SELECT COUNT(*) AS n FROM "UserUL" WHERE userId = 'u-target'`)).rows[0].n);

    it('ADMIN sans DT : retirer une UL dont le CSV porte DT → 403, ligne conservée', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: false, roles: ['CHVL', 'DT'] });
        as(['ADMIN']);
        expect((await patch('remove')).status).toBe(403);
        expect(await rowCount()).toBe(1);
    });

    it('ADMIN sans DT : CSV vide + DT global (rôle hérité) → retrait 403, ligne conservée', async () => {
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: false, roles: null });
        await seedUserRole('u-target', 'DT');
        as(['ADMIN']);
        expect((await patch('remove')).status).toBe(403);
        expect(await rowCount()).toBe(1);
    });

    it('ADMIN sans DT : ajouter une UL (ligne nouvelle) pour un compte au DT global → 403, rien ajouté', async () => {
        await seedUserRole('u-target', 'DT');
        as(['ADMIN']);
        expect((await patch('add')).status).toBe(403);
        expect(await rowCount()).toBe(0);
    });

    it('ADMIN sans DT : ajout / retrait autorisés quand aucun DT n\'est en jeu', async () => {
        await seedUserRole('u-target', 'CHVL');
        as(['ADMIN']);
        expect((await patch('add')).status).toBe(200);
        expect(await rowCount()).toBe(1);
        expect((await patch('remove')).status).toBe(200);
        expect(await rowCount()).toBe(0);
    });

    it('ADMIN+DT et SUPER_ADMIN : retrait 200', async () => {
        await seedUserRole('u-target', 'DT');
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: false, roles: null });
        as(['ADMIN', 'DT']);
        expect((await patch('remove')).status).toBe(200);
        await seedUserUL({ userId: 'u-target', ulId: UL, isHome: false, roles: ['DT'] });
        as(['SUPER_ADMIN']);
        expect((await patch('remove')).status).toBe(200);
        expect(await rowCount()).toBe(0);
    });

    it('ADMIN+DT : ajout 200 pour un compte au DT global', async () => {
        await seedUserRole('u-target', 'DT');
        as(['ADMIN', 'DT']);
        expect((await patch('add')).status).toBe(200);
    });
});

describe('POST /api/users — rôle DT', () => {
    const create = (roles: string[]) => POST(json('POST', { email: 'new@test.com', name: 'Nouveau', roles, ulId: UL }));

    it('403 : ADMIN sans DT', async () => {
        as(['ADMIN']);
        expect((await create(['DT'])).status).toBe(403);
        const res = await db.execute(`SELECT id FROM "User" WHERE email = 'new@test.com'`);
        expect(res.rows).toHaveLength(0);
    });

    it('201 : ADMIN+DT, et ADMIN sans DT pour un autre rôle', async () => {
        as(['ADMIN', 'DT']);
        expect((await create(['DT'])).status).toBe(201);
        as(['ADMIN']);
        const res = await POST(json('POST', { email: 'other@test.com', name: 'Autre', roles: ['CHVL'], ulId: UL }));
        expect(res.status).toBe(201);
    });
});

describe('GET /api/users — availableRoles', () => {
    it('propose DT à SUPER_ADMIN et ADMIN+DT, pas à un ADMIN sans DT', async () => {
        const roles = async (actor: string[]) => {
            as(actor);
            const res = await GET(new Request('http://localhost/api/users'));
            return (await res.json() as { availableRoles: string[] }).availableRoles;
        };
        expect(await roles(['SUPER_ADMIN'])).toContain('DT');
        expect(await roles(['ADMIN', 'DT'])).toContain('DT');
        expect(await roles(['ADMIN'])).not.toContain('DT');
    });
});
