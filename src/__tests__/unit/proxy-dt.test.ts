/**
 * Proxy — garde « DT active » : API hors liste blanche véhicules → 403, pages hors
 * `/vehicles/**` → redirection `/vehicles`. Le JWT n'est lu que pour les routes non autorisées.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const authMock = vi.hoisted(() => vi.fn(() => 'auth-called'));
const getTokenMock = vi.hoisted(() => vi.fn());
vi.mock('next-auth', () => ({ default: () => ({ auth: authMock }) }));
vi.mock('next-auth/jwt', () => ({ getToken: getTokenMock }));
vi.mock('@/auth.config', () => ({ authConfig: {} }));

import { NextRequest } from 'next/server';
import proxy from '@/proxy';

const SESSION = 'authjs.session-token=abc';
function req(path: string, method = 'GET', cookie: string | null = SESSION) {
    return new NextRequest(`http://localhost${path}`, { method, headers: cookie ? { cookie } : {} });
}
const run = (r: NextRequest) => (proxy as unknown as (r: NextRequest, c: unknown) => Response | string | Promise<Response | string>)(r, {});

beforeEach(() => {
    authMock.mockClear();
    getTokenMock.mockReset();
});

describe('proxy — DT active', () => {
    beforeEach(() => getTokenMock.mockResolvedValue({ dtId: 'dt-dt-75' }));

    it('API d\'un autre module : 403', async () => {
        const res = await run(req('/api/expenses')) as Response;
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'Non disponible depuis une direction territoriale' });
    });

    it('API : une écriture sur /api/ul est refusée, la lecture passe', async () => {
        expect(((await run(req('/api/ul', 'PATCH'))) as Response).status).toBe(403);
        expect(((await run(req('/api/ul', 'GET'))) as Response).status).toBe(200);
    });

    it('listes de chauffeurs (?vehicleType=) et QR publics : passent sans lire le JWT', async () => {
        expect(((await run(req('/api/users?vehicleType=VL'))) as Response).status).toBe(200);
        expect(((await run(req('/api/qr-ul/t/drivers'))) as Response).status).toBe(200);
        expect(getTokenMock).not.toHaveBeenCalled();
        expect(((await run(req('/api/users'))) as Response).status).toBe(403);
    });

    it('stats véhicules : /stats et les 4 API passent, les stats de frais restent 403', async () => {
        for (const path of ['/api/stats', '/api/stats/trips']) {
            expect(((await run(req(path))) as Response).status).toBe(200);
        }
        for (const path of ['/api/stats/csv', '/api/stats/pdf']) {
            expect(((await run(req(path, 'POST'))) as Response).status).toBe(200);
        }
        expect(await run(req('/stats'))).toBe('auth-called');
        for (const path of ['/api/stats/expenses', '/api/stats/expenses/csv']) {
            expect(((await run(req(path))) as Response).status).toBe(403);
        }
    });

    it('API véhicules : passe sans lire le JWT', async () => {
        const res = await run(req('/api/vehicles/VL1', 'PATCH')) as Response;
        expect(res.status).toBe(200);
        expect(getTokenMock).not.toHaveBeenCalled();
    });

    it('page hors /vehicles : redirigée vers /vehicles', async () => {
        const res = await run(req('/expenses')) as Response;
        expect(res.status).toBe(307);
        expect(new URL(res.headers.get('location')!).pathname).toBe('/vehicles');
        expect(authMock).not.toHaveBeenCalled();
    });

    it('page /vehicles/** : déléguée à NextAuth, JWT non lu', async () => {
        expect(await run(req('/vehicles/VL186'))).toBe('auth-called');
        expect(getTokenMock).not.toHaveBeenCalled();
    });
});

describe('proxy — DT non active', () => {
    it('API d\'un autre module : passe', async () => {
        getTokenMock.mockResolvedValue({ roles: ['ADMIN'] });
        expect(((await run(req('/api/expenses'))) as Response).status).toBe(200);
    });

    it('page d\'un autre module : déléguée à NextAuth', async () => {
        getTokenMock.mockResolvedValue({});
        expect(await run(req('/expenses'))).toBe('auth-called');
    });

    it('JWT illisible ou absent : la route gère elle-même', async () => {
        getTokenMock.mockRejectedValue(new Error('bad jwt'));
        expect(((await run(req('/api/expenses'))) as Response).status).toBe(200);
        getTokenMock.mockResolvedValue(null);
        expect(await run(req('/expenses'))).toBe('auth-called');
    });

    it('sans cookie de session : aucune lecture de JWT', () => {
        const res = run(req('/api/expenses', 'GET', null)) as Response;
        expect(res.status).toBe(200);
        expect(getTokenMock).not.toHaveBeenCalled();
        expect(run(req('/expenses', 'GET', null))).toBe('auth-called');
    });

    it('cookie sécurisé : getToken reçoit secureCookie', async () => {
        getTokenMock.mockResolvedValue({});
        await run(req('/api/expenses', 'GET', '__Secure-authjs.session-token=abc'));
        expect(getTokenMock).toHaveBeenCalledWith(expect.objectContaining({ secureCookie: true }));
    });
});
