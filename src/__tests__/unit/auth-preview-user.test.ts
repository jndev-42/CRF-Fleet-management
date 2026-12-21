import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Configuration NextAuth capturée à l'import de `@/auth` (providers construits au chargement).
const captured = vi.hoisted(() => ({ config: null as null | { providers: Array<Record<string, unknown>> } }));
vi.mock('next-auth', () => ({
    default: vi.fn((config: { providers: Array<Record<string, unknown>> }) => {
        captured.config = config;
        return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() };
    }),
}));
// Providers réduits à leur configuration, pour appeler `authorize` directement.
vi.mock('next-auth/providers/credentials', () => ({ default: (cfg: Record<string, unknown>) => ({ type: 'credentials', ...cfg }) }));
vi.mock('next-auth/providers/google', () => ({ default: (cfg: Record<string, unknown>) => ({ id: 'google', ...cfg }) }));

const mockExecute = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({
    db: { execute: vi.fn(async () => { throw new Error('db aiguillé utilisé par auth.ts'); }) },
    prodDb: { execute: (arg: unknown) => mockExecute(arg) },
}));
vi.mock('@/lib/audit/log', () => ({ recordAudit: vi.fn(async () => undefined) }));

const PREVIEW_ENV = {
    NEXT_PUBLIC_APP_ENV: 'preview',
    VERCEL_ENV: 'preview',
    TURSO_DATABASE_URL: 'libsql://crf-fleet-management-pr-217-jndev.turso.io',
};

type Authorize = (c: Record<string, unknown>) => Promise<unknown>;

async function loadAuth(env: Record<string, string | undefined>) {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
    vi.resetModules();
    captured.config = null;
    const mod = await import('@/auth');
    const provider = captured.config!.providers.find(p => p.id === 'preview-user');
    return { mod, authorize: provider?.authorize as Authorize | undefined };
}

type SignInArg = Parameters<NonNullable<Awaited<ReturnType<typeof loadAuth>>['mod']['authCallbacks']['signIn']>>[0];
const signInArg = (provider: string) => ({
    user: { email: 'jean.dupont@croix-rouge.fr' },
    account: { provider },
    profile: undefined,
    email: undefined,
    credentials: undefined,
}) as unknown as SignInArg;

describe('provider preview-user', () => {
    beforeEach(() => { mockExecute.mockReset(); });
    afterEach(() => { vi.unstubAllEnvs(); });

    it('ouvre une session pour un compte existant de la base de preview', async () => {
        const { authorize } = await loadAuth(PREVIEW_ENV);
        expect(authorize).toBeDefined();
        mockExecute.mockResolvedValueOnce({ rows: [{ email: 'jean.dupont@croix-rouge.fr', name: 'Jean Dupont' }] });
        expect(await authorize!({ email: 'Jean.Dupont@croix-rouge.fr' })).toEqual({
            id: 'jean.dupont@croix-rouge.fr', email: 'jean.dupont@croix-rouge.fr', name: 'Jean Dupont',
        });
    });

    it("refuse un compte absent ou hors domaine, sans rôle injecté", async () => {
        const { authorize } = await loadAuth(PREVIEW_ENV);
        mockExecute.mockResolvedValueOnce({ rows: [] });
        expect(await authorize!({ email: 'inconnu@croix-rouge.fr' })).toBeNull();
        expect(await authorize!({ email: 'externe@gmail.com' })).toBeNull();
        expect(await authorize!({})).toBeNull();
    });

    it("refuse si l'environnement cesse d'être une preview après le chargement", async () => {
        const { authorize, mod } = await loadAuth(PREVIEW_ENV);
        vi.stubEnv('VERCEL_ENV', 'production');
        expect(await authorize!({ email: 'jean.dupont@croix-rouge.fr' })).toBeNull();
        expect(mockExecute).not.toHaveBeenCalled();
        expect(await mod.authCallbacks.signIn!(signInArg('preview-user'))).toBe('/login?error=AccessDenied');
    });

    it('accepte le callback signIn en preview active', async () => {
        const { mod } = await loadAuth(PREVIEW_ENV);
        expect(await mod.authCallbacks.signIn!(signInArg('preview-user'))).toBe(true);
    });

    it("n'existe pas en production", async () => {
        const { authorize, mod } = await loadAuth({ ...PREVIEW_ENV, NEXT_PUBLIC_APP_ENV: '', VERCEL_ENV: 'production' });
        expect(authorize).toBeUndefined();
        expect(await mod.authCallbacks.signIn!(signInArg('preview-user'))).toBe('/login?error=AccessDenied');
    });

    it("n'existe pas en preview branchée sur la base de prod", async () => {
        const { authorize } = await loadAuth({ ...PREVIEW_ENV, TURSO_DATABASE_URL: 'libsql://cr-chauffeur-jndev.turso.io' });
        expect(authorize).toBeUndefined();
    });

    it("n'existe pas en dev local", async () => {
        const { authorize } = await loadAuth({ ...PREVIEW_ENV, NEXT_PUBLIC_APP_ENV: '', VERCEL_ENV: '' });
        expect(authorize).toBeUndefined();
    });
});
