/**
 * Tests d'intégration — réglages des mails (GET / PATCH /api/me/mail-preferences) et désinscription
 * depuis un lien (page /desinscription-mails et POST /api/mail-unsubscribe). DB réelle.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET, PATCH } from '@/app/api/me/mail-preferences/route';
import * as unsubscribeRoute from '@/app/api/mail-unsubscribe/route';
import UnsubscribePage from '@/app/desinscription-mails/page';
import { auth } from '@/auth';
import { signUnsubscribeToken } from '@/lib/mail/unsubscribe';
import { db, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL } from './setup';

const mockedAuth = vi.mocked(auth as unknown as () => Promise<unknown>);
const signIn = (id: string, roles: string[] = ['CHVL']) =>
    mockedAuth.mockResolvedValue({ user: { id, email: `${id}@test.com`, roles } });

const jsonRequest = (path: string, method: string, body: unknown) => new Request(`http://localhost${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
});
const patch = (body: unknown) => PATCH(jsonRequest('/api/me/mail-preferences', 'PATCH', body));
const unsubscribe = (body: unknown) => unsubscribeRoute.POST(jsonRequest('/api/mail-unsubscribe', 'POST', body));

async function stored(id: string): Promise<unknown> {
    const res = await db.execute({ sql: `SELECT mailPreference FROM "User" WHERE id = ?`, args: [id] });
    const raw = res.rows[0].mailPreference;
    return raw === null ? null : JSON.parse(String(raw));
}
const store = (id: string, raw: string) =>
    db.execute({ sql: `UPDATE "User" SET mailPreference = ? WHERE id = ?`, args: [raw, id] });

interface View { enabled: boolean; categories: { id: string; label: string; enabled: boolean }[] }
async function view(): Promise<{ enabled: boolean; on: string[]; off: string[] }> {
    const res = await GET();
    expect(res.status).toBe(200);
    const { enabled, categories } = await res.json() as View;
    return {
        enabled,
        on: categories.filter(c => c.enabled).map(c => c.id),
        off: categories.filter(c => !c.enabled).map(c => c.id),
    };
}

beforeEach(async () => {
    vi.stubEnv('AUTH_SECRET', 'secret-de-test');
    mockedAuth.mockReset();
    mockedAuth.mockResolvedValue(null);
    await seedRoles();
    await seedUniteLocale({ id: 'ul-a', name: 'A', slug: 'a' });
    await seedUniteLocale({ id: 'ul-b', name: 'B', slug: 'b' });
    for (const id of ['moi', 'autre']) {
        await seedUser({ id, email: `${id}@test.com` });
        await seedUserUL({ userId: id, ulId: 'ul-a', roles: ['CHVL'] });
    }
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/me/mail-preferences', () => {
    it('401 sans session, 403 pour un compte INACTIF, sans écriture', async () => {
        expect((await GET()).status).toBe(401);
        expect((await patch({ enabled: false })).status).toBe(401);
        signIn('moi', ['CHVL', 'INACTIF']);
        expect((await GET()).status).toBe(403);
        expect((await patch({ enabled: false })).status).toBe(403);
        expect(await stored('moi')).toBeNull();
    });

    it.each([
        ['vide', {}], ['catégories vides', { categories: {} }], ['catégorie inconnue', { categories: { photos: false } }],
        ['valeur non booléenne', { enabled: 'non' }], ['catégorie non booléenne', { categories: { expenses: 0 } }],
        ['compte visé dans le corps', { enabled: false, userId: 'autre' }], ['JSON invalide', '{'],
    ])('400 : %s', async (_label, body) => {
        signIn('moi');
        expect((await patch(body)).status).toBe(400);
        expect(await stored('moi')).toBeNull();
    });

    it('404 si le compte n\'existe plus', async () => {
        signIn('parti');
        expect((await GET()).status).toBe(404);
        expect((await patch({ enabled: false })).status).toBe(404);
    });

    it('rien de réglé : tout est activé ; un chauffeur VL ne voit ni Inventaire ni Véhicules', async () => {
        signIn('moi');
        expect(await view()).toEqual({ enabled: true, on: ['reservations', 'expenses', 'papers'], off: [] });
    });

    it('voit les catégories d\'un rôle porté dans une autre UL, pas celles d\'une UL où il est bloqué', async () => {
        await seedUserUL({ userId: 'moi', ulId: 'ul-b', isHome: false, roles: ['RESP_INVENTAIRE'] });
        await seedUserUL({ userId: 'autre', ulId: 'ul-b', isHome: false, roles: ['RESP_INVENTAIRE', 'INACTIF'] });
        signIn('moi');
        expect((await view()).on).toEqual(['reservations', 'expenses', 'papers', 'inventory']);
        signIn('autre');
        expect((await view()).on).toEqual(['reservations', 'expenses', 'papers']);
    });

    it('voit les catégories de ses rôles globaux', async () => {
        await seedUserRole('moi', 'ADMIN');
        signIn('moi');
        expect((await view()).on).toEqual(['reservations', 'expenses', 'papers', 'vehicles', 'missions', 'inventory']);
    });

    it('coupe une catégorie, pour ce seul compte', async () => {
        signIn('moi');
        const res = await patch({ categories: { expenses: false } });
        expect(res.status).toBe(200);
        expect(((await res.json()) as View).categories.find(c => c.id === 'expenses')).toEqual({ id: 'expenses', label: 'Notes de frais', enabled: false });
        expect(await stored('moi')).toEqual({ expenses: false });
        expect(await stored('autre')).toBeNull();
    });

    it('couper puis rétablir l\'interrupteur général retrouve les choix', async () => {
        signIn('moi');
        await patch({ categories: { expenses: false } });
        await patch({ enabled: false });
        expect(await view()).toEqual({ enabled: false, on: ['reservations', 'papers'], off: ['expenses'] });
        await patch({ enabled: true });
        expect(await view()).toEqual({ enabled: true, on: ['reservations', 'papers'], off: ['expenses'] });
    });

    it('modifications rapprochées : aucune n\'est perdue', async () => {
        signIn('moi');
        await Promise.all([
            patch({ categories: { expenses: false } }), patch({ categories: { reservations: false } }),
            patch({ categories: { papers: false } }), patch({ enabled: false }),
        ]);
        expect(await stored('moi')).toEqual({ expenses: false, reservations: false, papers: false, enabled: false });
    });

    it.each(['{cassé', '[1]', '"texte"'])('valeur illisible %s : lue comme activée, réparée à l\'écriture', async raw => {
        await store('moi', raw);
        signIn('moi');
        expect((await view()).off).toEqual([]);
        expect((await patch({ categories: { papers: false } })).status).toBe(200);
        expect(await stored('moi')).toEqual({ papers: false });
    });
});

describe('désinscription depuis un mail', () => {
    const token = (userId = 'moi') => signUnsubscribeToken({ userId, category: 'expenses' });
    const page = async (value?: string) => renderToStaticMarkup(await UnsubscribePage({ searchParams: Promise.resolve({ token: value }) }));

    it('ouvrir la page sans confirmer ne change rien, et ne dit pas de qui est le compte', async () => {
        const html = await page(token());
        expect(html).toContain('Notes de frais');
        expect(html).toContain('Confirmer');
        expect(html).not.toMatch(/moi|test\.com|Test Driver/);
        expect(await stored('moi')).toBeNull();
        expect(Object.keys(unsubscribeRoute)).toEqual(['POST']);
    });

    it.each([undefined, 'x', 'a.b'])('page avec un lien invalide (%s) : aucun formulaire', async value => {
        const html = await page(value);
        expect(html).toContain('pas valable');
        expect(html).not.toContain('Confirmer');
    });

    it('sans session : coupe la catégorie, et le réglage de l\'appli le montre', async () => {
        const res = await unsubscribe({ token: token(), scope: 'category' });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true });
        signIn('moi');
        expect(await view()).toEqual({ enabled: true, on: ['reservations', 'papers'], off: ['expenses'] });
    });

    it('coupe tous les mails sans effacer les choix', async () => {
        await store('moi', '{"papers":false}');
        expect((await unsubscribe({ token: token(), scope: 'all' })).status).toBe(200);
        expect(await stored('moi')).toEqual({ papers: false, enabled: false });
    });

    it('connecté avec un autre compte : seul le compte du lien change', async () => {
        signIn('autre');
        expect((await unsubscribe({ token: token('moi'), scope: 'category' })).status).toBe(200);
        expect(await stored('autre')).toBeNull();
        expect(await stored('moi')).toEqual({ expenses: false });
    });

    it('lien altéré, recomposé pour un autre compte ou compte supprimé : même refus, aucune écriture', async () => {
        const [data, signature] = token('moi').split('.');
        const [otherData] = token('autre').split('.');
        const answers = [];
        for (const bad of [`${data}.${signature.slice(0, -1)}`, `${data}x.${signature}`, `${otherData}.${signature}`, token('parti')]) {
            const res = await unsubscribe({ token: bad, scope: 'all' });
            expect(res.status).toBe(400);
            answers.push(await res.text());
        }
        expect(new Set(answers).size).toBe(1);
        expect(await stored('moi')).toBeNull();
        expect(await stored('autre')).toBeNull();
    });

    it.each([
        ['portée absente', { token: 'x.y' }], ['portée inconnue', { token: 'x.y', scope: 'none' }],
        ['jeton absent', { scope: 'all' }], ['JSON invalide', '{'],
    ])('400 : %s', async (_label, body) => {
        expect((await unsubscribe(body)).status).toBe(400);
    });

    it('compte INACTIF : son refus est enregistré, rien d\'autre ne change', async () => {
        await seedUserRole('moi', 'INACTIF');
        const row = async () => (await db.execute(`SELECT * FROM "User" WHERE id = 'moi'`)).rows[0];
        const before = await row();
        expect((await unsubscribe({ token: token(), scope: 'category' })).status).toBe(200);
        expect({ ...await row() }).toEqual({ ...before, mailPreference: '{"expenses":false}' });
        expect((await db.execute(`SELECT COUNT(*) AS n FROM "UserRole" WHERE userId = 'moi'`)).rows[0].n).toBe(1);
    });
});
