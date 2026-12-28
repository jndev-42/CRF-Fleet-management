/**
 * Tests d'intégration — src/lib/push.ts (sendPushNotification).
 * DB réelle (notifications in-app + abonnements), `web-push` mocké (services push des navigateurs).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/lib/demo/server', () => ({ isDemoRequest: vi.fn(async () => false) }));
vi.mock('web-push', () => ({
    default: {
        setVapidDetails: vi.fn(),
        sendNotification: vi.fn(),
    },
}));

import webpush from 'web-push';
import { sendPushNotification, notifyUsers } from '@/lib/push';
import { isDemoRequest } from '@/lib/demo/server';
import { db, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL } from './setup';

const mockedSend = vi.mocked(webpush.sendNotification);
const mockedVapid = vi.mocked(webpush.setVapidDetails);

async function seedSubscription(id: string, userId: string, endpoint: string) {
    await db.execute({
        sql: `INSERT INTO "PushSubscription" (id, userId, endpoint, p256dh, auth) VALUES (?, ?, ?, 'p256dh-key', 'auth-key')`,
        args: [id, userId, endpoint],
    });
}

const baseArgs = {
    headings: { fr: 'Titre' },
    contents: { fr: 'Message' },
    mail: { kind: 'expense-submitted' as const },
};

describe('sendPushNotification', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        mockedSend.mockReset();
        mockedSend.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
        mockedVapid.mockReset();
        process.env.VAPID_PUBLIC_KEY = 'public-key';
        process.env.VAPID_PRIVATE_KEY = 'private-key';
        process.env.VAPID_SUBJECT = 'mailto:test@croix-rouge.fr';
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        vi.restoreAllMocks();
    });

    it('crée une notification in-app par utilisateur ciblé par rôle', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedUser({ id: 'user-1', email: 'user@test.com' });
        await seedUserRole('user-1', 'CHVL');

        const result = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        expect(result).toBe(true);
        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['admin-1']);
    });

    it('étend ADMIN vers SUPER_ADMIN ; RESPO ne vise que les responsables d\'activité', async () => {
        await seedRoles();
        for (const [id, role] of [['super-1', 'SUPER_ADMIN'], ['pres-1', 'PRESIDENT'], ['cadre-1', 'CADRE'], ['respo-1', 'RESPO'], ['chvl-1', 'CHVL']]) {
            await seedUser({ id, email: `${id}@test.com` });
            await seedUserRole(id, role);
        }

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN', 'RESPO'] });

        // RESPO n'est plus un alias de PRESIDENT + CADRE : c'est le rôle des notes de frais.
        const notifs = await db.execute(`SELECT userId FROM "Notification" ORDER BY userId`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['respo-1', 'super-1']);
    });

    it('filtre par UL quand ulId est fourni', async () => {
        await seedRoles();
        await seedUniteLocale({ id: 'ul-a', name: 'A', slug: 'a' });
        await seedUniteLocale({ id: 'ul-b', name: 'B', slug: 'b' });
        await seedUser({ id: 'admin-a', email: 'a@test.com' });
        await seedUser({ id: 'admin-b', email: 'b@test.com' });
        await seedUserUL({ userId: 'admin-a', ulId: 'ul-a', roles: ['ADMIN'] });
        await seedUserUL({ userId: 'admin-b', ulId: 'ul-b', roles: ['ADMIN'] });

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN'], ulId: 'ul-a' });

        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['admin-a']);
    });

    it('n\'envoie rien à un compte INACTIF (ou GUEST) de l\'UL, même cumulé au rôle visé', async () => {
        await seedRoles();
        await seedUniteLocale({ id: 'ul-a', name: 'A', slug: 'a' });
        await seedUser({ id: 'actif', email: 'actif@test.com' });
        await seedUser({ id: 'bloque', email: 'bloque@test.com' });
        await seedUser({ id: 'guest', email: 'guest@test.com' });
        await seedUserUL({ userId: 'actif', ulId: 'ul-a', roles: ['RESP_INVENTAIRE'] });
        await seedUserUL({ userId: 'bloque', ulId: 'ul-a', roles: ['RESP_INVENTAIRE', 'INACTIF'] });
        await seedUserUL({ userId: 'guest', ulId: 'ul-a', roles: ['ADMIN', 'GUEST'] });

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN', 'RESP_INVENTAIRE'], ulId: 'ul-a' });

        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['actif']);
    });

    it('sans rôles CSV dans l\'UL, exclut le compte porteur d\'INACTIF dans ses rôles globaux', async () => {
        await seedRoles();
        await seedUniteLocale({ id: 'ul-a', name: 'A', slug: 'a' });
        await seedUser({ id: 'actif', email: 'actif@test.com' });
        await seedUser({ id: 'bloque', email: 'bloque@test.com' });
        await seedUserUL({ userId: 'actif', ulId: 'ul-a', roles: [] });
        await seedUserUL({ userId: 'bloque', ulId: 'ul-a', roles: [] });
        await seedUserRole('actif', 'ADMIN');
        await seedUserRole('bloque', 'ADMIN');
        await seedUserRole('bloque', 'INACTIF');

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN'], ulId: 'ul-a' });
        await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['actif', 'actif']);
    });

    it('envoie un Web Push à chaque appareil abonné (2 admins, 3 appareils)', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedUser({ id: 'admin-2', email: 'a2@test.com' });
        await seedUserRole('admin-2', 'ADMIN');
        await seedSubscription('s1', 'admin-1', 'https://push.example/1');
        await seedSubscription('s2', 'admin-1', 'https://push.example/2');
        await seedSubscription('s3', 'admin-2', 'https://push.example/3');

        const result = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'], url: '/vehicles/VL186' });

        expect(result).toBe(true);
        const notifs = await db.execute(`SELECT id FROM "Notification"`);
        expect(notifs.rows).toHaveLength(2);
        expect(mockedSend).toHaveBeenCalledTimes(3);
        expect(mockedVapid).toHaveBeenCalledWith('mailto:test@croix-rouge.fr', 'public-key', 'private-key');
        const [subscription, body, options] = mockedSend.mock.calls[0];
        expect(subscription).toMatchObject({ keys: { p256dh: 'p256dh-key', auth: 'auth-key' } });
        expect(JSON.parse(body as string)).toEqual({ title: 'Titre', body: 'Message', url: '/vehicles/VL186' });
        expect(options).toMatchObject({ TTL: 86400, timeout: 10000 });
    });

    it('ne notifie pas les appareils des utilisateurs non ciblés', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedUser({ id: 'user-1', email: 'u1@test.com' });
        await seedUserRole('user-1', 'CHVL');
        await seedSubscription('s1', 'user-1', 'https://push.example/1');

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        expect(mockedSend).not.toHaveBeenCalled();
    });

    it('supprime l\'abonnement expiré (410/404) et poursuit les autres envois', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedSubscription('gone', 'admin-1', 'https://push.example/gone');
        await seedSubscription('missing', 'admin-1', 'https://push.example/missing');
        await seedSubscription('ok', 'admin-1', 'https://push.example/ok');
        mockedSend.mockImplementation(async (subscription) => {
            const endpoint = (subscription as { endpoint: string }).endpoint;
            if (endpoint.endsWith('/gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
            if (endpoint.endsWith('/missing')) throw Object.assign(new Error('Not found'), { statusCode: 404 });
            return { statusCode: 201, body: '', headers: {} };
        });

        const result = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        expect(result).toBe(true);
        expect(mockedSend).toHaveBeenCalledTimes(3);
        const remaining = await db.execute(`SELECT id FROM "PushSubscription"`);
        expect(remaining.rows.map(r => r.id)).toEqual(['ok']);
    });

    it('conserve l\'abonnement et retourne true sur une autre erreur (500 / réseau)', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedSubscription('s1', 'admin-1', 'https://push.example/1');
        mockedSend.mockRejectedValue(Object.assign(new Error('Server error'), { statusCode: 500 }));
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        expect(result).toBe(true);
        expect(errorSpy).toHaveBeenCalled();
        const remaining = await db.execute(`SELECT id FROM "PushSubscription"`);
        expect(remaining.rows).toHaveLength(1);
        const notifs = await db.execute(`SELECT id FROM "Notification"`);
        expect(notifs.rows).toHaveLength(1);
    });

    it('crée l\'in-app sans envoyer de push (warn) si les clés VAPID sont absentes', async () => {
        delete process.env.VAPID_PUBLIC_KEY;
        delete process.env.VAPID_PRIVATE_KEY;
        delete process.env.VAPID_SUBJECT;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedSubscription('s1', 'admin-1', 'https://push.example/1');
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const result = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });

        expect(result).toBe(true);
        expect(warnSpy).toHaveBeenCalled();
        expect(mockedSend).not.toHaveBeenCalled();
        const notifs = await db.execute(`SELECT id FROM "Notification"`);
        expect(notifs.rows).toHaveLength(1);
    });
});

describe('dédoublonnage et utilisateurs nommés', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        mockedSend.mockReset();
        mockedSend.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
        process.env.VAPID_PUBLIC_KEY = 'public-key';
        process.env.VAPID_PRIVATE_KEY = 'private-key';
        process.env.VAPID_SUBJECT = 'mailto:test@croix-rouge.fr';
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        vi.restoreAllMocks();
    });

    it('un utilisateur cumulant ADMIN et PRESIDENT reçoit une seule notification et un seul push par appareil', async () => {
        await seedRoles();
        await seedUser({ id: 'multi-1', email: 'multi@test.com' });
        await seedUserRole('multi-1', 'SUPER_ADMIN');
        await seedUserRole('multi-1', 'PRESIDENT');
        await seedSubscription('s1', 'multi-1', 'https://push.example/1');

        await sendPushNotification({ ...baseArgs, roles: ['ADMIN', 'PRESIDENT', 'CADRE'] });

        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows).toHaveLength(1);
        expect(mockedSend).toHaveBeenCalledTimes(1);
    });

    it('sendPushNotification : userIds nommés + rôles sont fusionnés sans doublon, excludeUserId écarte l\'auteur', async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'a1@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedUser({ id: 'named-1', email: 'n1@test.com' });
        await seedUser({ id: 'author-1', email: 'au@test.com' });
        await seedUserRole('author-1', 'ADMIN');

        await sendPushNotification({
            ...baseArgs, roles: ['ADMIN'], userIds: ['admin-1', 'named-1', 'author-1'], excludeUserId: 'author-1',
        });

        const notifs = await db.execute(`SELECT userId FROM "Notification" ORDER BY userId`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['admin-1', 'named-1']);
    });
});

describe('notifyUsers', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        mockedSend.mockReset();
        mockedSend.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
        process.env.VAPID_PUBLIC_KEY = 'public-key';
        process.env.VAPID_PRIVATE_KEY = 'private-key';
        process.env.VAPID_SUBJECT = 'mailto:test@croix-rouge.fr';
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        vi.restoreAllMocks();
    });

    it('crée une notification in-app et un Web Push pour chaque utilisateur nommé', async () => {
        await seedUser({ id: 'u1', email: 'u1@test.com' });
        await seedUser({ id: 'u2', email: 'u2@test.com' });
        await seedSubscription('s1', 'u1', 'https://push.example/1');

        const result = await notifyUsers({ userIds: ['u1', 'u2'], title: 'Titre', message: 'Message', mail: baseArgs.mail, url: '/expenses', ulId: 'ul-paris-18' });

        expect(result).toBe(true);
        const notifs = await db.execute(`SELECT userId, title, message, url, ulId FROM "Notification" ORDER BY userId`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['u1', 'u2']);
        expect(notifs.rows[0]).toMatchObject({ title: 'Titre', message: 'Message', url: '/expenses', ulId: 'ul-paris-18' });
        expect(mockedSend).toHaveBeenCalledTimes(1);
        expect(JSON.parse(mockedSend.mock.calls[0][1] as string)).toEqual({ title: 'Titre', body: 'Message', url: '/expenses' });
    });

    it('dédoublonne les identifiants', async () => {
        await seedUser({ id: 'u1', email: 'u1@test.com' });

        await notifyUsers({ userIds: ['u1', 'u1'], title: 'T', message: 'M', mail: baseArgs.mail });

        const notifs = await db.execute(`SELECT id FROM "Notification"`);
        expect(notifs.rows).toHaveLength(1);
    });

    it("n'envoie rien à l'auteur de l'action (excludeUserId)", async () => {
        await seedUser({ id: 'u1', email: 'u1@test.com' });
        await seedUser({ id: 'u2', email: 'u2@test.com' });
        await seedSubscription('s1', 'u1', 'https://push.example/1');

        await notifyUsers({ userIds: ['u1', 'u2'], title: 'T', message: 'M', mail: baseArgs.mail, excludeUserId: 'u1' });

        const notifs = await db.execute(`SELECT userId FROM "Notification"`);
        expect(notifs.rows.map(r => r.userId)).toEqual(['u2']);
        expect(mockedSend).not.toHaveBeenCalled();
    });

    it('ne lève jamais : retourne false si la base échoue', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const spy = vi.spyOn(db, 'execute').mockRejectedValueOnce(new Error('boom'));

        const result = await notifyUsers({ userIds: ['u1'], title: 'T', message: 'M', mail: baseArgs.mail });

        expect(result).toBe(false);
        spy.mockRestore();
    });
});

describe('taille du corps du push', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        mockedSend.mockReset();
        mockedSend.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
        process.env.VAPID_PUBLIC_KEY = 'public-key';
        process.env.VAPID_PRIVATE_KEY = 'private-key';
        process.env.VAPID_SUBJECT = 'mailto:test@croix-rouge.fr';
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        vi.restoreAllMocks();
    });

    it('tronque le corps du push mais garde le message in-app entier', async () => {
        await seedUser({ id: 'u1', email: 'u1@test.com' });
        await seedSubscription('s1', 'u1', 'https://push.example/1');
        const long = 'x'.repeat(5000);

        await notifyUsers({ userIds: ['u1'], title: 'T', message: long, mail: baseArgs.mail });

        const sent = JSON.parse(mockedSend.mock.calls[0][1] as string) as { body: string };
        expect(sent.body).toHaveLength(500);
        expect(sent.body.endsWith('…')).toBe(true);
        const notif = await db.execute(`SELECT message FROM "Notification"`);
        expect(notif.rows[0].message).toBe(long);
    });

    it('laisse intact un corps court', async () => {
        await seedUser({ id: 'u1', email: 'u1@test.com' });
        await seedSubscription('s1', 'u1', 'https://push.example/1');

        await notifyUsers({ userIds: ['u1'], title: 'T', message: 'court', mail: baseArgs.mail });

        expect((JSON.parse(mockedSend.mock.calls[0][1] as string) as { body: string }).body).toBe('court');
    });
});

describe('mode démo', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        mockedSend.mockReset();
        process.env.VAPID_PUBLIC_KEY = 'public-key';
        process.env.VAPID_PRIVATE_KEY = 'private-key';
        process.env.VAPID_SUBJECT = 'mailto:test@croix-rouge.fr';
        vi.mocked(isDemoRequest).mockResolvedValue(true);
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        vi.mocked(isDemoRequest).mockResolvedValue(false);
    });

    it("garde la notification in-app mais n'envoie aucun Web Push", async () => {
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedSubscription('sub-1', 'admin-1', 'https://push.example/1');

        const ok = await sendPushNotification({ ...baseArgs, roles: ['ADMIN'] });
        expect(ok).toBe(true);
        const notifs = await db.execute({ sql: `SELECT userId FROM "Notification" WHERE userId = ?`, args: ['admin-1'] });
        expect(notifs.rows).toHaveLength(1);
        expect(mockedSend).not.toHaveBeenCalled();
    });

    it("notifyUsers : in-app seulement", async () => {
        await seedUser({ id: 'user-1', email: 'user@test.com' });
        await seedSubscription('sub-1', 'user-1', 'https://push.example/1');

        await notifyUsers({ userIds: ['user-1'], title: 'T', message: 'M', mail: baseArgs.mail });
        const notifs = await db.execute({ sql: `SELECT userId FROM "Notification" WHERE userId = ?`, args: ['user-1'] });
        expect(notifs.rows).toHaveLength(1);
        expect(mockedSend).not.toHaveBeenCalled();
    });
});
