import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Session } from 'next-auth';
import type { JWT } from 'next-auth/jwt';

// Mock next-auth to avoid next/server import crash
vi.mock('next-auth', () => {
    return {
        default: vi.fn(() => ({
            handlers: {},
            signIn: vi.fn(),
            signOut: vi.fn(),
            auth: vi.fn(),
        })),
    };
});

// Mock DB — deux clients DISTINCTS : `src/auth.ts` lit l'identité (utilisateur, rôles,
// UL) dans `prodDb`, toujours la prod. Le `db` aiguillé (démo possible) ne doit jamais servir.
const mockExecute = vi.fn();
const routedExecute = vi.hoisted(() => vi.fn(async (_arg?: unknown) => { void _arg; throw new Error('db aiguillé utilisé par auth.ts'); }));
vi.mock('@/lib/db', () => ({
    db: { execute: (arg: unknown) => routedExecute(arg) },
    prodDb: { execute: (arg: { sql: string; args?: unknown[] }) => mockExecute(arg) },
}));

// Journal d'audit : mocké pour ne pas consommer les réponses DB ordonnées ci-dessous.
vi.mock('@/lib/audit/log', () => ({ recordAudit: vi.fn(async () => undefined) }));

import { authCallbacks } from '@/auth';
import { recordAudit } from '@/lib/audit/log';

// `NextAuthConfig["callbacks"]` déclare `jwt` et `session` optionnels, et `jwt` peut
// renvoyer `null`. On fige les références une fois pour toutes et on centralise ici la
// conversion des charges de test partielles, plutôt que de la répéter à chaque appel.
const jwtCallback = authCallbacks.jwt;
const sessionCallback = authCallbacks.session;
if (!jwtCallback || !sessionCallback) {
    throw new Error('authCallbacks.jwt et authCallbacks.session doivent être définis');
}
// Références au type non optionnel : le rétrécissement ci-dessus ne traverse pas les
// frontières de fonction, les helpers ci-dessous s'appuient donc sur ces alias typés.
const jwtFn: NonNullable<typeof authCallbacks.jwt> = jwtCallback;
const sessionFn: NonNullable<typeof authCallbacks.session> = sessionCallback;

type JwtArgs = Parameters<typeof jwtFn>[0];
type SessionArgs = Parameters<typeof sessionFn>[0];

/** Appelle le callback `jwt` et garantit un retour non nul. */
async function callJwt(args: {
    token: Record<string, unknown>;
    user?: unknown;
    trigger?: 'signIn' | 'signUp' | 'update';
    session?: unknown;
}): Promise<JWT> {
    const result = await jwtFn(args as unknown as JwtArgs);
    if (!result) throw new Error('Le callback jwt a renvoyé null');
    return result;
}

/** Appelle le callback `session` et restreint le retour élargi de next-auth à `Session`. */
async function callSession(args: { session: Session; token: JWT }): Promise<Session> {
    return (await sessionFn(args as unknown as SessionArgs)) as Session;
}

describe('NextAuth Callbacks — Impersonation', () => {
    afterEach(() => {
        // Identité toujours lue en prod : le client aiguillé n'est jamais appelé.
        expect(routedExecute).not.toHaveBeenCalled();
        routedExecute.mockClear();
    });

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('jwt callback', () => {
        it('should set originalEmail on first sign in', async () => {
            const token = {};
            const user = { email: 'user@croix-rouge.fr' };

            // Mock DB lookup for user id, UL list, and roles
            mockExecute.mockResolvedValueOnce({
                rows: [{ id: 'user-id-1' }]
            }).mockResolvedValueOnce({
                rows: [] // no ULs
            }).mockResolvedValueOnce({
                rows: [{ name: 'CHVL' }]
            });

            const result = await callJwt({ token, user, trigger: undefined, session: undefined });

            expect(result.originalEmail).toBe('user@croix-rouge.fr');
            expect(result.email).toBe('user@croix-rouge.fr');
            expect(result.userId).toBe('user-id-1');
            expect(result.roles).toContain('CHVL');

            // Utilisateur, UL et rôles : tous lus via `prodDb`.
            const sqls = mockExecute.mock.calls.map(([arg]) => (arg as { sql: string }).sql);
            expect(sqls.some((sql) => /FROM\s+"?User"?\b/.test(sql))).toBe(true);
            expect(sqls.some((sql) => sql.includes('UserUL'))).toBe(true);
            expect(sqls.some((sql) => sql.includes('UserRole'))).toBe(true);
        });

        it('connexion sans UL : pose ulLookupPending ; avec UL : pas de drapeau', async () => {
            mockExecute.mockResolvedValueOnce({ rows: [{ id: 'u1' }] }).mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });
            const noUl = await callJwt({ token: {}, user: { email: 'new@croix-rouge.fr' } });
            expect(noUl.ulLookupPending).toBe(true);

            mockExecute.mockReset();
            mockExecute
                .mockResolvedValueOnce({ rows: [{ id: 'u1' }] })
                .mockResolvedValueOnce({ rows: [{ id: 'ul-1', name: 'UL', slug: 'ul', dtId: null, dtName: null, is_home: 1, roles: null }] })
                .mockResolvedValue({ rows: [] });
            const withUl = await callJwt({ token: {}, user: { email: 'old@croix-rouge.fr' } });
            expect(withUl.ulLookupPending).toBeUndefined();
        });

        it('ulLookupPending : conservé hors connexion, levé par update({ ulLookupDone })', async () => {
            const base = { originalEmail: 'new@croix-rouge.fr', email: 'new@croix-rouge.fr', ulLookupPending: true };
            mockExecute.mockResolvedValue({ rows: [] });
            mockExecute.mockResolvedValueOnce({ rows: [{ id: 'u1' }] });
            const kept = await callJwt({ token: { ...base } });
            expect(kept.ulLookupPending).toBe(true);

            mockExecute.mockReset();
            mockExecute.mockResolvedValue({ rows: [] });
            mockExecute.mockResolvedValueOnce({ rows: [{ id: 'u1' }] });
            const cleared = await callJwt({ token: { ...base }, trigger: 'update', session: { ulLookupDone: true } });
            expect(cleared.ulLookupPending).toBeUndefined();
        });

        it('compte dev : id utilisateur et UL lus via prodDb, rôles depuis le JWT', async () => {
            mockExecute
                .mockResolvedValueOnce({ rows: [{ id: 'dev-user-1' }] })
                .mockResolvedValueOnce({
                    rows: [{ id: 'ul-1', name: 'UL Test', slug: 'ul-test', dtCode: null, is_home: 1, roles: null }],
                });

            const result = await callJwt({
                token: { originalEmail: 'admin@dev.local', devRoles: ['ADMIN'] },
            });

            expect(result.userId).toBe('dev-user-1');
            expect(result.roles).toEqual(['ADMIN']);
            expect(result.availableULs).toEqual([
                expect.objectContaining({ id: 'ul-1', isHome: true }),
            ]);
            expect(result.ulId).toBe('ul-1');
            const sqls = mockExecute.mock.calls.map(([arg]) => (arg as { sql: string }).sql);
            expect(sqls.some((sql) => sql.includes('UserUL'))).toBe(true);
        });

        it('should allow jeannoel.durand@croix-rouge.fr to impersonate another user and switch active ulId', async () => {
            const token = {
                originalEmail: 'jeannoel.durand@croix-rouge.fr',
                email: 'jeannoel.durand@croix-rouge.fr',
                ulId: 'ul-paris-18', // Active UL prior to impersonation
            };

            // Mock DB lookup for target user: id, UL list (UL Paris 17), and roles
            mockExecute.mockResolvedValueOnce({
                rows: [{ id: 'target-user-id' }]
            }).mockResolvedValueOnce({
                rows: [{ id: 'ul-paris-17', name: 'UL Paris 17', slug: 'paris-17', is_home: 1, roles: 'CHVL' }]
            }).mockResolvedValueOnce({
                rows: [{ name: 'CHVL' }]
            }).mockResolvedValueOnce({
                rows: [{ roles: 'CHVL' }]
            });

            const result = await callJwt({
                token,
                user: undefined,
                trigger: 'update',
                session: { impersonateEmail: 'target@croix-rouge.fr' }
            });

            expect(result.impersonatedEmail).toBe('target@croix-rouge.fr');
            expect(recordAudit).toHaveBeenCalledWith(expect.objectContaining({
                actorEmail: 'jeannoel.durand@croix-rouge.fr',
                action: "Début d'impersonation",
                entityType: 'user',
                entityId: 'target@croix-rouge.fr',
            }));
            expect(result.email).toBe('target@croix-rouge.fr');
            expect(result.userId).toBe('target-user-id');
            expect(result.ulId).toBe('ul-paris-17');
            expect(result.roles).toContain('CHVL');
        });

        it('should NOT allow other users to impersonate', async () => {
            vi.mocked(recordAudit).mockClear();
            const token = {
                originalEmail: 'other-admin@croix-rouge.fr',
                email: 'other-admin@croix-rouge.fr',
            };

            // Mock DB lookup for original user
            mockExecute.mockResolvedValueOnce({
                rows: [{ id: 'other-admin-id' }]
            }).mockResolvedValueOnce({
                rows: [] // no ULs
            }).mockResolvedValueOnce({
                rows: [{ name: 'SUPER_ADMIN' }]
            });

            const result = await callJwt({
                token,
                user: undefined,
                trigger: 'update',
                session: { impersonateEmail: 'target@croix-rouge.fr' }
            });

            expect(result.impersonatedEmail).toBeUndefined();
            expect(recordAudit).not.toHaveBeenCalled();
            expect(result.email).toBe('other-admin@croix-rouge.fr');
            expect(result.userId).toBe('other-admin-id');
            expect(result.roles).toContain('SUPER_ADMIN');
        });

        it('should allow jeannoel to stop impersonating and restore original home ulId', async () => {
            const token = {
                originalEmail: 'jeannoel.durand@croix-rouge.fr',
                impersonatedEmail: 'target@croix-rouge.fr',
                email: 'target@croix-rouge.fr',
                ulId: 'ul-paris-17', // Active UL during impersonation
            };

            // Mock DB lookup for original user (jeannoel)
            mockExecute.mockResolvedValueOnce({
                rows: [{ id: 'jeannoel-id' }]
            }).mockResolvedValueOnce({
                rows: [{ id: 'ul-paris-18', name: 'UL Paris 18', slug: 'paris-18', is_home: 1, roles: 'SUPER_ADMIN' }]
            }).mockResolvedValueOnce({
                rows: [{ name: 'SUPER_ADMIN' }]
            }).mockResolvedValueOnce({
                rows: [{ roles: 'SUPER_ADMIN' }]
            });

            const result = await callJwt({
                token,
                user: undefined,
                trigger: 'update',
                session: { impersonateEmail: null }
            });

            expect(result.impersonatedEmail).toBeNull();
            expect(recordAudit).toHaveBeenCalledWith(expect.objectContaining({
                actorEmail: 'jeannoel.durand@croix-rouge.fr',
                action: "Fin d'impersonation",
                entityType: 'user',
                entityId: 'target@croix-rouge.fr',
            }));
            expect(result.email).toBe('jeannoel.durand@croix-rouge.fr');
            expect(result.userId).toBe('jeannoel-id');
            expect(result.ulId).toBe('ul-paris-18');
            expect(result.roles).toContain('SUPER_ADMIN');
        });
    });

    describe('session callback', () => {
        it('should propagate originalEmail and impersonatedEmail from token to session', async () => {
            const session = {
                user: {
                    email: 'target@croix-rouge.fr',
                },
                expires: '9999',
            };
            const token = {
                originalEmail: 'jeannoel.durand@croix-rouge.fr',
                impersonatedEmail: 'target@croix-rouge.fr',
                userId: 'target-id',
                roles: ['CHVL'],
            };

            // Les rôles viennent de la BASE (rôles globaux + lignes UserUL), jamais du
            // token : `resolveSessionRoles` émet ces deux requêtes, dans cet ordre.
            mockExecute
                .mockResolvedValueOnce({ rows: [{ name: 'CHVL' }] })
                .mockResolvedValueOnce({ rows: [] });

            const result = await callSession({
                session: session as unknown as Session,
                token: token as unknown as JWT,
            });

            expect(result.user.id).toBe('target-id');
            expect(result.user.originalEmail).toBe('jeannoel.durand@croix-rouge.fr');
            expect(result.user.impersonatedEmail).toBe('target@croix-rouge.fr');
            expect(result.user.roles).toContain('CHVL');
        });

        it('ne se replie PAS sur token.roles quand la base ne renvoie plus aucun rôle', async () => {
            // Révocation : un administrateur retire tous les rôles. L'ancien 3ᵉ repli
            // de la cascade (`token.roles`) rendait les rôles collants — le compte
            // serait resté CHVL indéfiniment, et la révocation n'aurait jamais eu lieu.
            const session = { user: { email: 'revoque@croix-rouge.fr' }, expires: '9999' };
            const token = {
                originalEmail: 'revoque@croix-rouge.fr',
                userId: 'revoque-id',
                roles: ['CHVL'],
            };

            mockExecute
                .mockResolvedValueOnce({ rows: [] })
                .mockResolvedValueOnce({ rows: [] });

            const result = await callSession({
                session: session as unknown as Session,
                token: token as unknown as JWT,
            });

            expect(result.user.roles).toEqual([]);
        });

        it('sert la dernière valeur connue du token quand la base est injoignable (repli de PANNE)', async () => {
            // La distinction est la correction : repli de panne, pas repli de cascade.
            const session = { user: { email: 'panne@croix-rouge.fr' }, expires: '9999' };
            const token = {
                originalEmail: 'panne@croix-rouge.fr',
                userId: 'panne-id',
                roles: ['CHVL'],
            };

            mockExecute.mockRejectedValue(new Error('base injoignable'));
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

            const result = await callSession({
                session: session as unknown as Session,
                token: token as unknown as JWT,
            });

            expect(result.user.roles).toEqual(['CHVL']);
            consoleError.mockRestore();
        });
    });

    describe('signIn callback — Auto-création de compte', () => {
        it('should auto-create a user in DB if email is @croix-rouge.fr and user does not exist', async () => {
            const user = { email: 'nouveau.benevole@croix-rouge.fr', name: 'Nouveau Bénévoles' };
            const account = { provider: 'google' };

            // Mock user query returning no rows (user does not exist)
            mockExecute.mockResolvedValueOnce({ rows: [] }); // SELECT
            mockExecute.mockResolvedValueOnce({ rows: [] }); // INSERT

            const result = await authCallbacks.signIn!({
                user: user as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['user'],
                account: account as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['account'],
                profile: undefined,
                email: undefined,
                credentials: undefined,
            });

            expect(result).toBe(true);
            expect(mockExecute).toHaveBeenCalledTimes(2);
            expect(mockExecute.mock.calls[0][0].sql).toContain('SELECT id FROM "User" WHERE email = ?');
            expect(mockExecute.mock.calls[0][0].args).toEqual(['nouveau.benevole@croix-rouge.fr']);
            expect(mockExecute.mock.calls[1][0].sql).toContain('INSERT INTO "User" (id, email, name)');
            expect(mockExecute.mock.calls[1][0].args[1]).toBe('nouveau.benevole@croix-rouge.fr');
            expect(mockExecute.mock.calls[1][0].args[2]).toBe('Nouveau Bénévoles');
        });

        it('should allow sign in without inserting if user already exists', async () => {
            const user = { email: 'existant@croix-rouge.fr', name: 'User Existant' };
            const account = { provider: 'google' };

            // Mock user query returning existing user row
            mockExecute.mockResolvedValueOnce({ rows: [{ id: 'existing-id' }] });

            const result = await authCallbacks.signIn!({
                user: user as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['user'],
                account: account as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['account'],
                profile: undefined,
                email: undefined,
                credentials: undefined,
            });

            expect(result).toBe(true);
            expect(mockExecute).toHaveBeenCalledTimes(1);
            expect(mockExecute.mock.calls[0][0].sql).toContain('SELECT id FROM "User" WHERE email = ?');
        });

        it('should deny sign in if email is not @croix-rouge.fr', async () => {
            const user = { email: 'externe@gmail.com', name: 'Externe' };
            const account = { provider: 'google' };

            const result = await authCallbacks.signIn!({
                user: user as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['user'],
                account: account as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['account'],
                profile: undefined,
                email: undefined,
                credentials: undefined,
            });

            expect(result).toBe('/login?error=AccessDenied');
            expect(mockExecute).not.toHaveBeenCalled();
        });

        it('should allow dev-credentials without checking email domain or DB', async () => {
            const account = { provider: 'dev-credentials' };

            const result = await authCallbacks.signIn!({
                user: { email: 'admin@dev.local' } as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['user'],
                account: account as unknown as Parameters<NonNullable<typeof authCallbacks.signIn>>[0]['account'],
                profile: undefined,
                email: undefined,
                credentials: undefined,
            });

            expect(result).toBe(true);
            expect(mockExecute).not.toHaveBeenCalled();
        });
    });
});
