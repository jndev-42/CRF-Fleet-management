import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { JWT } from 'next-auth/jwt';

vi.mock('next-auth', () => ({
    default: vi.fn(() => ({ handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() })),
}));
vi.mock('@/lib/db', () => ({
    db: { execute: vi.fn() },
    prodDb: {
        execute: vi.fn(async (arg: { sql: string }) => ({ rows: arg.sql.includes('FROM "User"') ? [{ id: 'u-dt' }] : [] })),
    },
}));
vi.mock('@/lib/audit/log', () => ({ recordAudit: vi.fn(async () => undefined) }));

const DTS = [{ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-17' }];
const fetchUserDTs = vi.hoisted(() => vi.fn());
const fetchUserULs = vi.hoisted(() => vi.fn());
const fetchDtUlIds = vi.hoisted(() => vi.fn());
vi.mock('@/lib/user-uls', async () => {
    const actual = await vi.importActual<typeof import('@/lib/user-uls')>('@/lib/user-uls');
    return { ...actual, fetchUserULs, fetchUserDTs, fetchDtUlIds };
});
const resolveSessionRoles = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session-roles', () => ({ resolveSessionRoles }));

import { authCallbacks } from '@/auth';

const jwtFn = authCallbacks.jwt!;

const ULS = [
    { id: 'ul-18', name: 'Paris 18', slug: 'paris-18', isHome: true },
    { id: 'ul-17', name: 'Paris 17', slug: 'paris-17', isHome: false },
];

function baseToken(extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        originalEmail: 'dt@dev.local',
        email: 'dt@dev.local',
        userId: 'u-dt',
        devRoles: ['DT'],
        roles: ['DT'],
        ulId: 'ul-18',
        availableULs: ULS,
        availableDTs: DTS,
        ...extra,
    };
}

async function callJwt(token: Record<string, unknown>, session?: unknown): Promise<JWT> {
    const result = await jwtFn({ token, trigger: session ? 'update' : undefined, session } as never);
    return result as JWT;
}

beforeEach(() => {
    fetchUserDTs.mockReset().mockResolvedValue(DTS);
    fetchUserULs.mockReset().mockResolvedValue(ULS);
    fetchDtUlIds.mockReset().mockResolvedValue(['ul-17', 'ul-18', 'ul-dt-dt-75']);
    resolveSessionRoles.mockReset().mockResolvedValue(['DT']);
});

describe('jwt — bascule sur une DT', () => {
    it('update({ dtId }) valide : ulId = UL d\'appui de la DT (jamais l\'id de la DT), rôles de l\'UL porteuse, périmètre', async () => {
        const token = await callJwt(baseToken(), { dtId: 'dt-dt-75' });
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(token.dtAnchorUlId).toBe('ul-17');
        expect(token.dtUlIds).toEqual(['ul-17', 'ul-18', 'ul-dt-dt-75']);
        expect(resolveSessionRoles).toHaveBeenCalledWith(expect.anything(), 'u-dt', 'ul-17');
    });

    it('update({ dtId }) d\'une DT non portée : ignoré', async () => {
        const token = await callJwt(baseToken(), { dtId: 'dt-autre' });
        expect(token.dtId).toBeUndefined();
        expect(token.ulId).toBe('ul-18');
    });

    it('update({ ulId }) quitte la DT', async () => {
        const token = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17', dtUlIds: ['ul-17'] }), { ulId: 'ul-18' });
        expect(token.dtId).toBeUndefined();
        expect(token.dtAnchorUlId).toBeUndefined();
        expect(token.dtUlIds).toBeUndefined();
        expect(token.ulId).toBe('ul-18');
    });

    it('update({ dtId: null }) retombe en vue UL', async () => {
        const token = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }), { dtId: null });
        expect(token.dtId).toBeUndefined();
    });

    it('une DT active qui n\'est plus sélectionnable (rôle retiré) est abandonnée', async () => {
        fetchUserDTs.mockResolvedValue([]);
        const token = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }));
        expect(token.dtId).toBeUndefined();
        expect(token.availableDTs).toEqual([]);
    });

    it('SUPER_ADMIN : l\'UL d\'appui de la DT (hors availableULs) est conservée tant que la DT est active', async () => {
        const dt = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-ailleurs' };
        fetchUserDTs.mockResolvedValue([dt]);
        const token = await callJwt(baseToken({ roles: ['SUPER_ADMIN'], devRoles: ['SUPER_ADMIN'], availableDTs: [dt], dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75' }));
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(token.dtAnchorUlId).toBe('ul-ailleurs');
        expect(token.dtId).toBe('dt-dt-75');
    });
});

describe('jwt — branche production (compte non @dev.local)', () => {
    const prodToken = (extra: Record<string, unknown> = {}) => baseToken({
        originalEmail: 'dt@croix-rouge.fr',
        email: 'dt@croix-rouge.fr',
        devRoles: undefined,
        ...extra,
    });

    it('expose availableDTs et garde dtId / UL d\'appui tant que la DT reste sélectionnable', async () => {
        resolveSessionRoles.mockResolvedValue(['DT']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17' }));
        expect(token.availableDTs).toEqual(DTS);
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(token.dtUlIds).toEqual(['ul-17', 'ul-18', 'ul-dt-dt-75']);
    });

    it('SUPER_ADMIN : l\'UL d\'appui de la DT survit au rafraîchissement, rôles lus sur l\'UL porteuse', async () => {
        const dt = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-ailleurs' };
        fetchUserDTs.mockResolvedValue([dt]);
        resolveSessionRoles.mockResolvedValue(['SUPER_ADMIN']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-ailleurs', availableDTs: [dt] }));
        expect(fetchUserDTs).toHaveBeenCalledWith(expect.anything(), 'u-dt', true);
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(resolveSessionRoles).toHaveBeenLastCalledWith(expect.anything(), 'u-dt', 'ul-ailleurs');
        expect(token.dtId).toBe('dt-dt-75');
    });

    it('DT abandonnée et UL d\'appui hors availableULs : repli sur l\'UL de rattachement, rôles recalculés', async () => {
        fetchUserDTs.mockResolvedValue([]);
        resolveSessionRoles.mockResolvedValue(['CHVL']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-ailleurs', dtUlIds: ['ul-dt-dt-75'] }));
        expect(token.dtId).toBeUndefined();
        expect(token.dtAnchorUlId).toBeUndefined();
        expect(token.dtUlIds).toBeUndefined();
        expect(token.ulId).toBe('ul-18');
        expect(resolveSessionRoles).toHaveBeenLastCalledWith(expect.anything(), 'u-dt', 'ul-18');
    });

    it('UL porteuse du rôle DT changée : ancre mise à jour, rôles recalculés sur la nouvelle UL, ulId inchangé', async () => {
        fetchUserDTs.mockResolvedValue([{ ...DTS[0], ulId: 'ul-18' }]);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17' }));
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(token.dtAnchorUlId).toBe('ul-18');
        expect(resolveSessionRoles).toHaveBeenLastCalledWith(expect.anything(), 'u-dt', 'ul-18');
    });

    it('panne de lecture des DT : availableDTs et DT active conservées', async () => {
        fetchUserDTs.mockResolvedValue(null);
        fetchDtUlIds.mockResolvedValue(null);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17', dtUlIds: ['ul-17', 'ul-dt-dt-75'] }));
        expect(token.availableDTs).toEqual(DTS);
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-dt-dt-75');
        expect(token.dtUlIds).toEqual(['ul-17', 'ul-dt-dt-75']);
    });
});

describe('jwt — périmètre vide', () => {
    it('update({ dtId }) : fetchDtUlIds vide → périmètre réduit à l\'UL d\'appui', async () => {
        fetchDtUlIds.mockResolvedValue([]);
        const token = await callJwt(baseToken(), { dtId: 'dt-dt-75' });
        expect(token.dtUlIds).toEqual(['ul-dt-dt-75']);
    });

    it('rafraîchissement : fetchDtUlIds vide ou en panne → périmètre précédent conservé, à défaut l\'UL d\'appui', async () => {
        fetchDtUlIds.mockResolvedValue([]);
        const kept = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17', dtUlIds: ['ul-17', 'ul-dt-dt-75'] }));
        expect(kept.dtUlIds).toEqual(['ul-17', 'ul-dt-dt-75']);
        const fresh = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17' }));
        expect(fresh.dtUlIds).toEqual(['ul-dt-dt-75']);
    });
});

describe('session — propagation des DT', () => {
    it('expose availableDTs et dtId (null en vue UL)', async () => {
        const run = (token: Record<string, unknown>) => authCallbacks.session!({
            session: { user: { email: 'dt@dev.local' }, expires: '' },
            token,
        } as never) as unknown as Promise<{ user: { dtId: string | null; availableDTs: unknown[]; ulId: string; dtUlIds: string[] } }>;

        const active = await run({ ...baseToken(), dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17', dtUlIds: ['ul-17', 'ul-dt-dt-75'] });
        expect(active.user.dtId).toBe('dt-dt-75');
        expect(active.user.availableDTs).toEqual(DTS);
        expect(active.user.ulId).toBe('ul-dt-dt-75');
        expect(active.user.dtUlIds).toEqual(['ul-17', 'ul-dt-dt-75']);

        const plain = await run({ ...baseToken(), dtUlIds: ['reste'] });
        expect(plain.user.dtId).toBeNull();
        expect(plain.user.dtUlIds).toEqual([]);
    });
});

describe('session — rôles d\'une DT active', () => {
    const runProd = (token: Record<string, unknown>) => authCallbacks.session!({
        session: { user: { email: 'dt@croix-rouge.fr' }, expires: '' },
        token: { ...token, originalEmail: 'dt@croix-rouge.fr' },
    } as never) as unknown as Promise<{ user: { roles: string[] } }>;

    it('DT active : rôles lus sur l\'UL porteuse du rôle DT, pas sur l\'UL d\'appui', async () => {
        resolveSessionRoles.mockResolvedValue(['DT', 'CHVL']);
        const s = await runProd({ userId: 'u-dt', dtId: 'dt-dt-75', ulId: 'ul-dt-dt-75', dtAnchorUlId: 'ul-17' });
        expect(s.user.roles).toEqual(['DT', 'CHVL']);
        expect(resolveSessionRoles).toHaveBeenCalledWith(expect.anything(), 'u-dt', 'ul-17');
    });

    it('vue UL : rôles lus sur l\'UL active', async () => {
        await runProd({ userId: 'u-dt', ulId: 'ul-18', dtAnchorUlId: 'ul-17' });
        expect(resolveSessionRoles).toHaveBeenCalledWith(expect.anything(), 'u-dt', 'ul-18');
    });
});
