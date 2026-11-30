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
vi.mock('@/lib/user-uls', async () => {
    const actual = await vi.importActual<typeof import('@/lib/user-uls')>('@/lib/user-uls');
    return { ...actual, fetchUserULs, fetchUserDTs };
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
    resolveSessionRoles.mockReset().mockResolvedValue(['DT']);
});

describe('jwt — bascule sur une DT', () => {
    it('update({ dtId }) valide : dtId posé et ulId = UL réelle de la DT (jamais un id de DT)', async () => {
        const token = await callJwt(baseToken(), { dtId: 'dt-dt-75' });
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-17');
    });

    it('update({ dtId }) d\'une DT non portée : ignoré', async () => {
        const token = await callJwt(baseToken(), { dtId: 'dt-autre' });
        expect(token.dtId).toBeUndefined();
        expect(token.ulId).toBe('ul-18');
    });

    it('update({ ulId }) quitte la DT', async () => {
        const token = await callJwt(baseToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }), { ulId: 'ul-18' });
        expect(token.dtId).toBeUndefined();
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

    it('SUPER_ADMIN : l\'UL d\'appui hors availableULs est conservée tant que la DT est active', async () => {
        const dt = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-ailleurs' };
        fetchUserDTs.mockResolvedValue([dt]);
        const token = await callJwt(baseToken({ roles: ['SUPER_ADMIN'], devRoles: ['SUPER_ADMIN'], availableDTs: [dt], dtId: 'dt-dt-75', ulId: 'ul-ailleurs' }));
        expect(token.ulId).toBe('ul-ailleurs');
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

    it('expose availableDTs et garde dtId / ulId tant que la DT reste sélectionnable', async () => {
        resolveSessionRoles.mockResolvedValue(['DT']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }));
        expect(token.availableDTs).toEqual(DTS);
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-17');
    });

    it('SUPER_ADMIN : l\'UL d\'appui hors availableULs survit au rafraîchissement', async () => {
        const dt = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-ailleurs' };
        fetchUserDTs.mockResolvedValue([dt]);
        resolveSessionRoles.mockResolvedValue(['SUPER_ADMIN']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-ailleurs', availableDTs: [dt] }));
        expect(fetchUserDTs).toHaveBeenCalledWith(expect.anything(), 'u-dt', true);
        expect(token.ulId).toBe('ul-ailleurs');
        expect(token.dtId).toBe('dt-dt-75');
    });

    it('DT abandonnée et UL d\'appui hors availableULs : repli sur l\'UL de rattachement, rôles recalculés', async () => {
        fetchUserDTs.mockResolvedValue([]);
        resolveSessionRoles.mockResolvedValue(['CHVL']);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-ailleurs' }));
        expect(token.dtId).toBeUndefined();
        expect(token.ulId).toBe('ul-18');
        expect(resolveSessionRoles).toHaveBeenLastCalledWith(expect.anything(), 'u-dt', 'ul-18');
    });

    it('UL d\'appui de la DT changée : ulId ré-ancré, rôles recalculés sur la nouvelle UL', async () => {
        fetchUserDTs.mockResolvedValue([{ ...DTS[0], ulId: 'ul-18' }]);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }));
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-18');
        expect(resolveSessionRoles).toHaveBeenLastCalledWith(expect.anything(), 'u-dt', 'ul-18');
    });

    it('panne de lecture des DT : availableDTs et DT active conservées', async () => {
        fetchUserDTs.mockResolvedValue(null);
        const token = await callJwt(prodToken({ dtId: 'dt-dt-75', ulId: 'ul-17' }));
        expect(token.availableDTs).toEqual(DTS);
        expect(token.dtId).toBe('dt-dt-75');
        expect(token.ulId).toBe('ul-17');
    });
});

describe('session — propagation des DT', () => {
    it('expose availableDTs et dtId (null en vue UL)', async () => {
        const run = (token: Record<string, unknown>) => authCallbacks.session!({
            session: { user: { email: 'dt@dev.local' }, expires: '' },
            token,
        } as never) as unknown as Promise<{ user: { dtId: string | null; availableDTs: unknown[]; ulId: string } }>;

        const active = await run({ ...baseToken(), dtId: 'dt-dt-75', ulId: 'ul-17' });
        expect(active.user.dtId).toBe('dt-dt-75');
        expect(active.user.availableDTs).toEqual(DTS);
        expect(active.user.ulId).toBe('ul-17');

        const plain = await run(baseToken());
        expect(plain.user.dtId).toBeNull();
    });
});
