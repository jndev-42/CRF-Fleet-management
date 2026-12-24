/**
 * Proxy — garde « fonctionnalités par UL » + intersection avec `MenuSetting`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const authMock = vi.hoisted(() => vi.fn(() => 'auth-called'));
const getTokenMock = vi.hoisted(() => vi.fn());
const getUlFeaturesMock = vi.hoisted(() => vi.fn());
const getGlobalMenuVisibilityMock = vi.hoisted(() => vi.fn());
const resolveSessionRolesMock = vi.hoisted(() => vi.fn());
const verifyMcpAssertionMock = vi.hoisted(() => vi.fn());
const loadMcpPrincipalMock = vi.hoisted(() => vi.fn());
const prodDbMock = vi.hoisted(() => ({ __db: 'prod' }));
const demoDbMock = vi.hoisted(() => ({ __db: 'demo' }));
const getDemoClientMock = vi.hoisted(() => vi.fn());

vi.mock('next-auth', () => ({ default: () => ({ auth: authMock }) }));
vi.mock('next-auth/jwt', () => ({ getToken: getTokenMock }));
vi.mock('@/auth.config', () => ({ authConfig: {} }));
vi.mock('@/lib/ul-features.server', () => ({
    getUlFeatures: getUlFeaturesMock,
    getGlobalMenuVisibility: getGlobalMenuVisibilityMock,
}));
vi.mock('@/lib/session-roles', () => ({
    resolveSessionRoles: resolveSessionRolesMock,
}));
vi.mock('@/lib/mcp/assertion', () => ({
    MCP_ASSERTION_HEADER: 'x-crf-mcp-assertion',
    verifyMcpAssertion: verifyMcpAssertionMock,
}));
vi.mock('@/lib/mcp/tokens', () => ({
    loadMcpPrincipal: loadMcpPrincipalMock,
}));
vi.mock('@/lib/db', () => ({
    prodDb: prodDbMock,
}));
vi.mock('@/lib/demo/server', () => ({
    getDemoClient: getDemoClientMock,
}));

import { NextRequest } from 'next/server';
import proxy from '@/proxy';
import { DEFAULT_UL_FEATURES } from '@/lib/ul-features';

const SESSION = 'authjs.session-token=abc';
function req(path: string, method = 'GET', cookie: string | null = SESSION, extra: Record<string, string> = {}) {
    return new NextRequest(`http://localhost${path}`, {
        method,
        headers: { ...(cookie ? { cookie } : {}), ...extra },
    });
}
const run = (r: NextRequest) =>
    (proxy as unknown as (r: NextRequest, c: unknown) => Response | string | Promise<Response | string>)(r, {});

beforeEach(() => {
    vi.clearAllMocks();
    getTokenMock.mockResolvedValue({ userId: 'u1', sub: 'google-oauth-sub-1', ulId: 'ul-1', roles: ['ADMIN'] });
    getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES });
    getGlobalMenuVisibilityMock.mockResolvedValue('available');
    resolveSessionRolesMock.mockResolvedValue(['ADMIN']);
    verifyMcpAssertionMock.mockReturnValue(null);
    loadMcpPrincipalMock.mockResolvedValue(null);
    getDemoClientMock.mockReturnValue(null);
});

describe('proxy — fonctionnalités par UL', () => {
    it('redirige vers /vehicles les pages et sous-pages d\'un module désactivé (y compris pour ADMIN et SUPER_ADMIN)', async () => {
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES, missions: false });
        getTokenMock.mockResolvedValue({ userId: 'u-sa', sub: 'google-oauth-sub-sa', ulId: 'ul-1', roles: ['SUPER_ADMIN'] });

        for (const path of ['/missions', '/missions/new', '/missions/abc/edit', '/missions/photos']) {
            const res = await run(req(path)) as Response;
            expect(res.status).toBe(307);
            expect(new URL(res.headers.get('location')!).pathname).toBe('/vehicles');
            expect(authMock).not.toHaveBeenCalled();
        }
    });

    it('renvoie 403 avec message explicite pour les API d\'un module désactivé (dont stats frais et budgets)', async () => {
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES, expenses: false });

        for (const path of ['/api/expenses', '/api/expense-budgets', '/api/stats/expenses', '/api/stats/expenses/csv']) {
            const res = await run(req(path)) as Response;
            expect(res.status).toBe(403);
            const body = await res.json();
            expect(body.error).toContain('Notes de frais');
        }
    });

    it('laisse toujours passer Véhicules et /api/stats sans interroger la DB des fonctionnalités', async () => {
        getUlFeaturesMock.mockResolvedValue({ expenses: false, missions: false, inventory: false, uniforms: false });

        expect(await run(req('/vehicles'))).toBe('auth-called');
        expect(((await run(req('/api/vehicles'))) as Response).status).toBe(200);
        expect(((await run(req('/api/stats'))) as Response).status).toBe(200);
        expect(getUlFeaturesMock).not.toHaveBeenCalled();
    });

    it('applique la restriction globale MenuSetting même si la fonctionnalité est activée sur l\'UL', async () => {
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES });
        getGlobalMenuVisibilityMock.mockResolvedValue('super_admin_only');
        resolveSessionRolesMock.mockResolvedValue(['ADMIN']);

        const apiRes = await run(req('/api/uniforms/items')) as Response;
        expect(apiRes.status).toBe(403);
        expect(resolveSessionRolesMock).toHaveBeenCalledWith(expect.anything(), 'u1', 'ul-1');

        const pageRes = await run(req('/uniforms')) as Response;
        expect(pageRes.status).toBe(307);
        expect(new URL(pageRes.headers.get('location')!).pathname).toBe('/vehicles');
    });

    it('lit token.userId (distinct de token.sub) pour résoudre les rôles DB en admin_only / super_admin_only', async () => {
        getTokenMock.mockResolvedValue({
            userId: 'db-user-42',
            sub: 'google-oauth-999999',
            email: 'admin@croix-rouge.fr',
            ulId: 'ul-1',
            roles: ['ADMIN'],
        });
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES });
        getGlobalMenuVisibilityMock.mockResolvedValue('admin_only');
        resolveSessionRolesMock.mockImplementation(async (_client: unknown, uid: string) =>
            uid === 'db-user-42' ? ['ADMIN'] : [],
        );

        const apiRes = await run(req('/api/expenses')) as Response;
        expect(apiRes.status).toBe(200);
        expect(resolveSessionRolesMock).toHaveBeenCalledWith(expect.anything(), 'db-user-42', 'ul-1');

        const pageRes = await run(req('/expenses'));
        expect(pageRes).toBe('auth-called');
    });

    it('conserve token.roles sans appeler resolveSessionRoles pour une session @dev.local', async () => {
        getTokenMock.mockResolvedValue({
            userId: 'dev-user-1',
            sub: 'dev-sub-1',
            email: 'superadmin@dev.local',
            ulId: 'ul-1',
            roles: ['SUPER_ADMIN', 'CHVL'],
        });
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES });
        getGlobalMenuVisibilityMock.mockResolvedValue('super_admin_only');
        resolveSessionRolesMock.mockResolvedValue([]);

        const apiRes = await run(req('/api/uniforms/items')) as Response;
        expect(apiRes.status).toBe(200);
        expect(resolveSessionRolesMock).not.toHaveBeenCalled();

        const pageRes = await run(req('/uniforms'));
        expect(pageRes).toBe('auth-called');
        expect(resolveSessionRolesMock).not.toHaveBeenCalled();
    });

    it('donne priorité à la désactivation par UL même si le réglage global est available', async () => {
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES, inventory: false });
        getGlobalMenuVisibilityMock.mockResolvedValue('available');

        const apiRes = await run(req('/api/inventory')) as Response;
        expect(apiRes.status).toBe(403);
        expect((await apiRes.json()).error).toContain('Inventaire');
    });

    it('garde le comportement DT prioritaire sur la garde fonctionnalités', async () => {
        getTokenMock.mockResolvedValue({ userId: 'u1', sub: 'google-oauth-sub-dt', ulId: 'ul-dt-1', dtId: 'dt-75', roles: ['DT'] });
        const res = await run(req('/api/expenses')) as Response;
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'Non disponible depuis une direction territoriale' });
        expect(getUlFeaturesMock).not.toHaveBeenCalled();
    });

    it('applique la garde aux appels API portant une assertion MCP', async () => {
        verifyMcpAssertionMock.mockReturnValue({ tokenId: 'tok-1', userId: 'u1', scope: 'read' });
        loadMcpPrincipalMock.mockResolvedValue({ userId: 'u1', ulId: 'ul-1', roles: ['ADMIN'] });
        getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES, missions: false });

        const res = await run(req('/api/missions', 'GET', null, { 'x-crf-mcp-assertion': 'valid.sig' })) as Response;
        expect(res.status).toBe(403);
        expect((await res.json()).error).toContain('Missions');
    });

    it('passe prodDb (et non le client démo) à resolveSessionRoles en mode démo pour admin_only et super_admin_only', async () => {
        vi.stubEnv('TURSO_DATABASE_URL', 'libsql://prod.turso.io');
        vi.stubEnv('TURSO_DEMO_DATABASE_URL', 'libsql://demo.turso.io');
        getDemoClientMock.mockReturnValue(demoDbMock);
        const demoCookie = `${SESSION}; crf_demo_mode=1`;

        try {
            for (const visibility of ['admin_only', 'super_admin_only'] as const) {
                vi.clearAllMocks();
                getDemoClientMock.mockReturnValue(demoDbMock);
                getTokenMock.mockResolvedValue({ userId: 'u1', sub: 'google-oauth-sub-1', ulId: 'ul-1', roles: ['SUPER_ADMIN'] });
                getUlFeaturesMock.mockResolvedValue({ ...DEFAULT_UL_FEATURES });
                getGlobalMenuVisibilityMock.mockResolvedValue(visibility);
                resolveSessionRolesMock.mockResolvedValue(['SUPER_ADMIN']);

                const res = await run(req('/api/expenses', 'GET', demoCookie)) as Response;
                expect(res.status).toBe(200);
                expect(getUlFeaturesMock).toHaveBeenCalledWith('ul-1', demoDbMock);
                expect(getGlobalMenuVisibilityMock).toHaveBeenCalledWith('expenses', demoDbMock);
                expect(resolveSessionRolesMock).toHaveBeenCalledWith(prodDbMock, 'u1', 'ul-1');
            }
        } finally {
            vi.unstubAllEnvs();
        }
    });
});
