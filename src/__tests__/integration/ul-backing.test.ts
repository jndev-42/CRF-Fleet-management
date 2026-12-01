/**
 * Tests d'intégration — l'UL d'appui d'une DT (`isDtStructure = 1`) n'est jamais une UL ordinaire :
 * introuvable par PATCH/DELETE /api/ul/[id], sans QR, sans rattachement utilisateur ; et le préfixe
 * `dt-` des slugs lui est réservé (POST /api/ul).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { POST as postUl } from '@/app/api/ul/route';
import { PATCH as patchUl, DELETE as deleteUl } from '@/app/api/ul/[id]/route';
import { GET as getQr } from '@/app/api/ul/[id]/qr-token/route';
import { PATCH as patchUserUl, PUT as putUserUl } from '@/app/api/users/[email]/ul/route';
import { auth } from '@/auth';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedRoles, seedUniteLocale, seedUser } from './setup';

const mockedAuth = vi.mocked(auth);
const BACKING = 'ul-dt-dt-75';
const SUPER = { user: { id: 'u-super', email: 'super@test.com', roles: ['SUPER_ADMIN'], ulId: 'ul-paris-18' } } as never;

const req = (method: string, body?: unknown) => new Request('http://localhost/api/x', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
});
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(async () => {
    mockedAuth.mockResolvedValue(SUPER);
    await seedRoles(['SUPER_ADMIN', 'ADMIN', 'CHVL']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: 'ul-paris-18', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-75', { name: 'DT 75 (DT)', slug: 'dt-dt-75' });
    await seedUser({ id: 'u-target', email: 'target@test.com', name: 'Cible' });
});

describe('POST /api/ul — slugs réservés', () => {
    const create = (slug: string) => postUl(req('POST', { name: `UL ${slug}`, slug }));

    it('400 : slug commençant par « dt- » (réservé aux DT)', async () => {
        expect((await create('dt-dt-75')).status).toBe(400);
        expect((await create('dt-lyon')).status).toBe(400);
    });

    it('409 : l\'id `ul-<slug>` est déjà pris par une autre UL', async () => {
        await seedUniteLocale({ id: 'ul-foo', name: 'Autre', slug: 'autre' });
        expect((await create('foo')).status).toBe(409);
    });

    it('201 : slug ordinaire', async () => {
        expect((await create('lyon-3')).status).toBe(201);
    });
});

describe('UL d\'appui — introuvable comme UL ordinaire', () => {
    it('PATCH /api/ul/[id] : 404, ligne inchangée', async () => {
        const res = await patchUl(req('PATCH', { name: 'Piratée' }), ctx(BACKING));
        expect(res.status).toBe(404);
        const row = await db.execute({ sql: `SELECT name FROM "UniteLocale" WHERE id = ?`, args: [BACKING] });
        expect(row.rows[0].name).toBe('DT 75 (DT)');
    });

    it('DELETE /api/ul/[id] : 404, ligne conservée', async () => {
        expect((await deleteUl(req('DELETE'), ctx(BACKING))).status).toBe(404);
        const row = await db.execute({ sql: `SELECT id FROM "UniteLocale" WHERE id = ?`, args: [BACKING] });
        expect(row.rows).toHaveLength(1);
    });

    it('GET /api/ul/[id]/qr-token : 404, aucun jeton créé', async () => {
        expect((await getQr(req('GET'), ctx(BACKING))).status).toBe(404);
        const row = await db.execute({ sql: `SELECT qrToken FROM "UniteLocale" WHERE id = ?`, args: [BACKING] });
        expect(row.rows[0].qrToken).toBeNull();
    });

    it('PATCH /api/users/[email]/ul add : 404 ; PUT : 400, aucune ligne UserUL', async () => {
        const p = { params: Promise.resolve({ email: 'target@test.com' }) };
        expect((await patchUserUl(req('PATCH', { ulId: BACKING, isHome: false, action: 'add' }), p)).status).toBe(404);
        expect((await putUserUl(req('PUT', { uls: [{ ulId: BACKING, isHome: false, roles: ['CHVL'] }] }), p)).status).toBe(400);
        const rows = await db.execute({ sql: `SELECT 1 FROM "UserUL" WHERE ulId = ?`, args: [BACKING] });
        expect(rows.rows).toHaveLength(0);
    });
});
