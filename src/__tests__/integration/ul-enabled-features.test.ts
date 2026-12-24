/**
 * Tests d'intégration — activation/désactivation des fonctionnalités par Unité Locale.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const pendingAfter: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => {
    const mod = await importOriginal<typeof import('next/server')>();
    return {
        ...mod,
        after: (fn: () => unknown) => {
            pendingAfter.push(Promise.resolve().then(fn));
        },
    };
});
vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET as getUls, POST as postUl } from '@/app/api/ul/route';
import { PATCH as patchUl } from '@/app/api/ul/[id]/route';
import { GET as getUlQrToken, DELETE as deleteUlQrToken } from '@/app/api/ul/[id]/qr-token/route';
import { GET as getMenuSettings } from '@/app/api/settings/menus/route';
import { GET as getQrUl } from '@/app/api/qr-ul/[token]/route';
import { POST as postQrMissionReport } from '@/app/api/qr-ul/[token]/mission-report/route';
import { GET as getQrStock } from '@/app/api/qr-stock/[token]/stock/route';
import { POST as postQrStockAdjust } from '@/app/api/qr-stock/[token]/adjust/route';
import { GET as getQrUniformsCatalog } from '@/app/api/qr-uniforms/[token]/catalog/route';
import { POST as postQrUniformsLoans } from '@/app/api/qr-uniforms/[token]/loans/route';
import { ensureStockTableExists } from '@/lib/inventory/stocks';
import { auth } from '@/auth';
import { db, seedUniteLocale, seedUser } from './setup';

const mockedAuth = vi.mocked(auth);

const SUPER_ADMIN = { user: { id: 'u-sa', email: 'sa@test.com', name: 'Super', ulId: 'ul-a', roles: ['SUPER_ADMIN'] } };
const ADMIN_A = { user: { id: 'u-admin-a', email: 'admin-a@test.com', name: 'Admin A', ulId: 'ul-a', roles: ['ADMIN'] } };
const CADRE_A = { user: { id: 'u-cadre-a', email: 'cadre-a@test.com', name: 'Cadre A', ulId: 'ul-a', roles: ['CADRE'] } };
const CHVL_B = { user: { id: 'u-chvl-b', email: 'chvl-b@test.com', name: 'Chvl B', ulId: 'ul-b', roles: ['CHVL'] } };

function jsonReq(url: string, method: string, body: unknown): Request {
    return new Request(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

beforeEach(async () => {
    vi.clearAllMocks();
    pendingAfter.length = 0;
    await db.execute(`DELETE FROM "AuditLog"`);
    await db.execute(`DELETE FROM "InvStockLog"`);
    await db.execute(`DELETE FROM "InvBatch"`);
    await db.execute(`DELETE FROM "InvItem"`);
    await db.execute(`DELETE FROM "InvStockList"`);
    await db.execute(`DELETE FROM "UniformLoan"`);
    await db.execute(`DELETE FROM "UniformLoanBatch"`);
    await db.execute(`DELETE FROM "UniformSize"`);
    await db.execute(`DELETE FROM "UniformItem"`);
    await db.execute(`DELETE FROM "UniteLocale"`);

    await seedUniteLocale({ id: 'ul-a', name: 'UL A', slug: 'ul-a' });
    await seedUniteLocale({ id: 'ul-b', name: 'UL B', slug: 'ul-b' });
    await seedUser({ id: 'u-sa', email: 'sa@test.com', name: 'Super', ulId: 'ul-a' });
    await seedUser({ id: 'u-admin-a', email: 'admin-a@test.com', name: 'Admin A', ulId: 'ul-a' });
    await seedUser({ id: 'u-chvl-b', email: 'chvl-b@test.com', name: 'Chvl B', ulId: 'ul-b' });
});

describe('API UL — enabledFeatures par défaut, modification, contrôle d\'accès et audit', () => {
    it('retourne les 4 fonctionnalités activées par défaut pour une UL existante (NULL) et une nouvelle UL', async () => {
        mockedAuth.mockResolvedValue(SUPER_ADMIN as never);

        const getRes = await getUls();
        expect(getRes.status).toBe(200);
        const getData = await getRes.json();
        const ulA = getData.uls.find((u: { id: string }) => u.id === 'ul-a');
        expect(ulA.enabledFeatures).toEqual({
            expenses: true,
            missions: true,
            inventory: true,
            uniforms: true,
        });

        const postRes = await postUl(jsonReq('http://localhost/api/ul', 'POST', { name: 'UL C', slug: 'ul-c' }));
        expect(postRes.status).toBe(201);
        const postData = await postRes.json();
        expect(postData.enabledFeatures).toEqual({
            expenses: true,
            missions: true,
            inventory: true,
            uniforms: true,
        });
    });

    it('permet à ADMIN de modifier son UL avec fusion partielle et journalise dans AuditLog', async () => {
        mockedAuth.mockResolvedValue(ADMIN_A as never);

        const res1 = await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', { enabledFeatures: { uniforms: false } }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );
        expect(res1.status).toBe(200);

        const res2 = await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', { enabledFeatures: { expenses: false } }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );
        expect(res2.status).toBe(200);

        const listRes = await getUls();
        const listData = await listRes.json();
        const ulA = listData.uls.find((u: { id: string }) => u.id === 'ul-a');
        const ulB = listData.uls.find((u: { id: string }) => u.id === 'ul-b');
        expect(ulA.enabledFeatures).toEqual({
            expenses: false,
            missions: true,
            inventory: true,
            uniforms: false,
        });
        expect(ulB.enabledFeatures).toEqual({
            expenses: true,
            missions: true,
            inventory: true,
            uniforms: true,
        });

        await Promise.all(pendingAfter);
        const auditRes = await db.execute(`SELECT action, entityType FROM "AuditLog" WHERE entityType = 'ul'`);
        expect(auditRes.rows.length).toBeGreaterThanOrEqual(2);
    });

    it('refuse 403 à un ADMIN sur une autre UL et aux rôles non-admin', async () => {
        mockedAuth.mockResolvedValue(ADMIN_A as never);
        const otherUlRes = await patchUl(
            jsonReq('http://localhost/api/ul/ul-b', 'PATCH', { enabledFeatures: { missions: false } }),
            { params: Promise.resolve({ id: 'ul-b' }) },
        );
        expect(otherUlRes.status).toBe(403);

        mockedAuth.mockResolvedValue(CADRE_A as never);
        const cadreRes = await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', { enabledFeatures: { missions: false } }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );
        expect(cadreRes.status).toBe(403);

        // Vérifier que ul-b est restée inchangée
        const row = await db.execute({ sql: `SELECT enabledFeatures FROM "UniteLocale" WHERE id = 'ul-b'`, args: [] });
        expect(row.rows[0].enabledFeatures).toBeNull();
    });

    it('rejette 400 pour vehicles ou une clé inconnue', async () => {
        mockedAuth.mockResolvedValue(SUPER_ADMIN as never);

        const vehRes = await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', { enabledFeatures: { vehicles: false } }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );
        expect(vehRes.status).toBe(400);

        const unknownRes = await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', { enabledFeatures: { foo: false } }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );
        expect(unknownRes.status).toBe(400);
    });
});

describe('GET /api/settings/menus — ulFeatures réactif à l\'UL de session', () => {
    it('renvoie ulFeatures de l\'UL active et reflète le changement d\'UL', async () => {
        await db.execute({
            sql: `UPDATE "UniteLocale" SET enabledFeatures = ? WHERE id = 'ul-b'`,
            args: [JSON.stringify({ expenses: true, missions: true, inventory: true, uniforms: false })],
        });

        mockedAuth.mockResolvedValue(ADMIN_A as never);
        const resA = await getMenuSettings();
        expect((await resA.json()).ulFeatures.uniforms).toBe(true);

        mockedAuth.mockResolvedValue(CHVL_B as never);
        const resB = await getMenuSettings();
        expect((await resB.json()).ulFeatures.uniforms).toBe(false);
    });
});

describe('Préservation des données et blocage des QR codes publics par UL', () => {
    it('bloque les QR Missions, Inventaire et Uniformes sur l\'UL du QR puis rétablit l\'accès et les données après réactivation', async () => {
        await ensureStockTableExists();
        await db.execute({
            sql: `UPDATE "UniteLocale" SET qrToken = 'qr-ul-a', uniformQrToken = 'qr-unif-a' WHERE id = 'ul-a'`,
            args: [],
        });
        await db.execute({
            sql: `INSERT INTO "InvStockList" (id, name, ulId, isDefault, qrToken) VALUES ('stk-a', 'Stock A', 'ul-a', 1, 'qr-stk-a')`,
            args: [],
        });
        await db.execute({
            sql: `INSERT INTO "InvItem" (id, stockId, name, quantity, ulId) VALUES ('item-a', 'stk-a', 'Gants', 10, 'ul-a')`,
            args: [],
        });
        await db.execute({
            sql: `INSERT INTO "UniformItem" (id, ulId, name) VALUES ('uitem-a', 'ul-a', 'Polo')`,
            args: [],
        });
        await db.execute({
            sql: `INSERT INTO "UniformSize" (id, itemId, label, quantity) VALUES ('usize-a', 'uitem-a', 'M', 5)`,
            args: [],
        });

        // Désactiver Missions, Inventaire, Uniformes sur UL A
        mockedAuth.mockResolvedValue(SUPER_ADMIN as never);
        await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', {
                enabledFeatures: { missions: false, inventory: false, uniforms: false },
            }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );

        // GET /api/ul/ul-a/qr-token bloqué 403, mais DELETE reste autorisé
        const qrTokGet = await getUlQrToken(new Request('http://localhost/api/ul/ul-a/qr-token'), { params: Promise.resolve({ id: 'ul-a' }) });
        expect(qrTokGet.status).toBe(403);
        const qrTokDel = await deleteUlQrToken(new Request('http://localhost/api/ul/ul-a/qr-token', { method: 'DELETE' }), { params: Promise.resolve({ id: 'ul-a' }) });
        expect(qrTokDel.status).toBe(200);
        const { token: newUlQrToken } = await qrTokDel.json();

        // Scanneur appartenant à UL B (où tout est activé) scannant les QR de UL A → 403 partout
        mockedAuth.mockResolvedValue(CHVL_B as never);
        expect((await getQrUl(new Request(`http://localhost/api/qr-ul/${newUlQrToken}`), { params: Promise.resolve({ token: newUlQrToken }) })).status).toBe(403);
        expect((await postQrMissionReport(jsonReq(`http://localhost/api/qr-ul/${newUlQrToken}/mission-report`, 'POST', {}), { params: Promise.resolve({ token: newUlQrToken }) })).status).toBe(403);
        expect((await getQrStock(new Request('http://localhost/api/qr-stock/qr-stk-a/stock'), { params: Promise.resolve({ token: 'qr-stk-a' }) })).status).toBe(403);
        expect((await postQrStockAdjust(jsonReq('http://localhost/api/qr-stock/qr-stk-a/adjust', 'POST', { movements: [{ itemId: 'item-a', change: -1 }] }), { params: Promise.resolve({ token: 'qr-stk-a' }) })).status).toBe(403);
        expect((await getQrUniformsCatalog(new Request('http://localhost/api/qr-uniforms/qr-unif-a/catalog'), { params: Promise.resolve({ token: 'qr-unif-a' }) })).status).toBe(403);
        expect((await postQrUniformsLoans(jsonReq('http://localhost/api/qr-uniforms/qr-unif-a/loans', 'POST', { lines: [{ sizeId: 'usize-a', quantity: 1 }] }), { params: Promise.resolve({ token: 'qr-unif-a' }) })).status).toBe(403);

        // Réactiver sur UL A → données intactes et accès rétabli
        mockedAuth.mockResolvedValue(SUPER_ADMIN as never);
        await patchUl(
            jsonReq('http://localhost/api/ul/ul-a', 'PATCH', {
                enabledFeatures: { missions: true, inventory: true, uniforms: true },
            }),
            { params: Promise.resolve({ id: 'ul-a' }) },
        );

        mockedAuth.mockResolvedValue(CHVL_B as never);
        expect((await getQrUl(new Request(`http://localhost/api/qr-ul/${newUlQrToken}`), { params: Promise.resolve({ token: newUlQrToken }) })).status).toBe(200);
        const stkRes = await getQrStock(new Request('http://localhost/api/qr-stock/qr-stk-a/stock'), { params: Promise.resolve({ token: 'qr-stk-a' }) });
        expect(stkRes.status).toBe(200);
        expect((await stkRes.json()).items).toHaveLength(1);
        const unifRes = await getQrUniformsCatalog(new Request('http://localhost/api/qr-uniforms/qr-unif-a/catalog'), { params: Promise.resolve({ token: 'qr-unif-a' }) });
        expect(unifRes.status).toBe(200);
        expect((await unifRes.json()).items).toHaveLength(1);
    });
});
