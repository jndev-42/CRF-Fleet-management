/**
 * Contrôle quotidien des papiers (GET /api/cron/daily-alerts) et notifications N29 à N32.
 * DB réelle, push.ts et mail/send.ts réels ; `nodemailer`, `web-push` et `after()` mockés.
 * L'horloge est simulée (Date seule) : chaque `check(jour)` est un passage de 6h UTC.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/demo/server', () => ({ isDemoRequest: vi.fn(async () => false) }));

const { afterTasks, sendMail, sendPush } = vi.hoisted(() => ({
    afterTasks: [] as (() => Promise<void>)[],
    sendMail: vi.fn(),
    sendPush: vi.fn(),
}));
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: vi.fn((task: () => Promise<void>) => { afterTasks.push(task); }),
}));
vi.mock('nodemailer', () => ({ createTransport: () => ({ sendMail, close: vi.fn() }) }));
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification: sendPush } }));
vi.mock('@/lib/push', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/lib/push')>();
    return { ...original, notifyUsers: vi.fn(original.notifyUsers) };
});

import { auth } from '@/auth';
import { GET as runCron } from '@/app/api/cron/daily-alerts/route';
import { GET as licenseCheck } from '@/app/api/me/license-check/route';
import { DELETE as revokePapers, PATCH as validatePapers } from '@/app/api/users/[email]/validate-papers/route';
import { addDays } from '@/lib/alerts/detect';
import { checkPapers, PAPERS_NOTICES_PER_RUN, sendPapersReminders, type PapersReminder } from '@/lib/alerts/papersCheck';
import { isDemoRequest } from '@/lib/demo/server';
import { isLicenseBlocked } from '@/lib/licenseGuard';
import { applyDriverRoleTransition } from '@/lib/licenseLifecycle';
import { notifyUsers } from '@/lib/push';
import { db, seedInvItem, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL, seedVehicle } from './setup';

const UL = 'ul-paris-18';
/** Jour de mise en service des tests, loin d'un changement d'heure. */
const D = '2027-01-10';
const day = (n: number) => addDays(D, n);

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const mockedNotify = vi.mocked(notifyUsers);

async function check(date: string): Promise<Response> {
    at(`${date}T06:00:00Z`);
    return runCron(new Request('http://localhost/api/cron/daily-alerts'));
}

type Papers = { papiers_valides?: number; last_validation?: string | null; start_date_invalidation_process?: string | null };
async function seedDriver(id: string, papers: Papers, roles = ['CHVL']) {
    await seedUser({ id, email: `${id}@test.com`, papiers_valides: 1, last_validation: null, start_date_invalidation_process: null, ...papers });
    for (const role of roles) await seedUserRole(id, role);
    await seedUserUL({ userId: id, ulId: UL, isHome: true, roles });
}
const inGrace = (start: string): Papers => ({ papiers_valides: 0, last_validation: null, start_date_invalidation_process: start });
const EXPIRED: Papers = { papiers_valides: 1, last_validation: addDays(D, -183) };

/** Titres reçus dans l'appli, dans l'ordre d'envoi, puis remis à zéro. */
async function received(id = 'u1'): Promise<string[]> {
    const res = await db.execute({ sql: `SELECT title FROM "Notification" WHERE userId = ? ORDER BY rowid`, args: [id] });
    await db.execute({ sql: `DELETE FROM "Notification" WHERE userId = ?`, args: [id] });
    return res.rows.map(r => r.title as string);
}
async function startOf(id = 'u1') {
    const row = (await db.execute({ sql: `SELECT papiers_valides, start_date_invalidation_process FROM "User" WHERE id = ?`, args: [id] })).rows[0];
    return [Number(row.papiers_valides), row.start_date_invalidation_process];
}
async function visit(id = 'u1') {
    vi.mocked(auth).mockResolvedValue({ user: { id, email: `${id}@test.com`, roles: ['CHVL'], ulId: UL } } as never);
    return (await licenseCheck()).json();
}
async function validate(id = 'u1') {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'admin', email: 'admin@test.com', name: 'Camille Durand', roles: ['ADMIN'], ulId: UL } } as never);
    return validatePapers(new Request('http://localhost', { method: 'PATCH' }), { params: Promise.resolve({ email: id }) });
}
async function revoke(id = 'u1') {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'admin', email: 'admin@test.com', name: 'Camille Durand', roles: ['ADMIN'], ulId: UL } } as never);
    return revokePapers(new Request('http://localhost', { method: 'DELETE' }), { params: Promise.resolve({ email: id }) });
}

const EXPIRED_TITLE = 'Papiers à faire revalider';
const SOON_TITLE = 'Papiers : blocage dans 3 jours';
const BLOCKED_TITLE = 'Emprunt bloqué';

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(`${D}T06:00:00Z`);
    afterTasks.length = 0;
    sendMail.mockReset().mockResolvedValue({ accepted: [] });
    sendPush.mockReset().mockResolvedValue({});
    mockedNotify.mockClear();
    vi.mocked(isDemoRequest).mockResolvedValue(false);
    vi.stubEnv('CRON_SECRET', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await seedRoles(['SUPER_ADMIN', 'ADMIN', 'CADRE', 'CHVL', 'CHVPSP', 'INACTIF', 'GUEST']);
    await seedUniteLocale({ id: UL });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('expiration normale', () => {
    it('du dernier jour valide au blocage : mêmes dates pour le bandeau, l\'emprunt et les rappels', async () => {
        await seedDriver('u1', { last_validation: addDays(D, -182) });
        await check(D);
        expect(await visit()).toMatchObject({ validated: true });
        expect(await received()).toEqual([]);

        // Le lendemain, avant le contrôle : invalide, sans date, emprunt ouvert.
        at(`${day(1)}T05:00:00Z`);
        expect(await visit()).toEqual({ required: true, validated: false, daysLeft: null, blocked: false });
        expect(await isLicenseBlocked('u1')).toBe(false);
        expect(await startOf()).toEqual([1, null]);

        await check(day(1));
        expect(await startOf()).toEqual([0, day(1)]);
        const [{ message }] = (await db.execute(`SELECT message FROM "Notification"`)).rows as unknown as { message: string }[];
        expect(message).toContain('à partir du 25/01/2027');
        expect(day(15)).toBe('2027-01-25');

        const timeline: Record<number, string[]> = {};
        for (let n = 1; n <= 20; n++) {
            if (n > 1) await check(day(n));
            const titles = await received();
            if (titles.length > 0) timeline[n] = titles;
            const status = await visit();
            expect(status.daysLeft).toBe(Math.max(0, 15 - n));
            expect(status.blocked).toBe(n >= 15);
            expect(await isLicenseBlocked('u1')).toBe(n >= 15);
        }
        expect(timeline).toEqual({ 1: [EXPIRED_TITLE], 12: [SOON_TITLE], 15: [BLOCKED_TITLE] });
        expect(await startOf()).toEqual([0, day(1)]);
    });

    it('le blocage commence à minuit, heure de Paris', async () => {
        await seedDriver('u1', inGrace(day(-14)));
        at(`${day(-1)}T22:59:00Z`);
        expect(await isLicenseBlocked('u1')).toBe(false);
        at(`${day(-1)}T23:01:00Z`);
        expect(await isLicenseBlocked('u1')).toBe(true);
    });

    it('visites de l\'appli : aucune écriture, à aucun moment', async () => {
        await seedDriver('u1', EXPIRED);
        await visit();
        expect(await startOf()).toEqual([1, null]);
        await check(D);
        at(`${day(5)}T12:00:00Z`);
        await visit();
        expect(await startOf()).toEqual([0, D]);
    });

    it('contrôle sauté le jour de l\'expiration : le délai démarre au suivant', async () => {
        await seedDriver('u1', EXPIRED);
        await check(day(3));
        expect(await startOf()).toEqual([0, day(3)]);
        expect(await received()).toEqual([EXPIRED_TITLE]);
    });

    it('contrôle sauté le jour d\'un seuil : le seul rappel vrai part, avec le bon nombre de jours', async () => {
        await seedDriver('u1', EXPIRED);
        await check(D);
        await received();
        await check(day(12));
        expect(await received()).toEqual(['Papiers : blocage dans 2 jours']);
        await check(day(13));
        expect(await received()).toEqual([]);
        await check(day(16));
        expect(await received()).toEqual([BLOCKED_TITLE]);
    });

    it('tous les contrôles sautés entre N29 et le blocage : N31 seul, jamais « dans 3 jours »', async () => {
        await seedDriver('u1', EXPIRED);
        await check(D);
        await received();
        await check(day(15));
        expect(await received()).toEqual([BLOCKED_TITLE]);
    });

    it('contrôle relancé ou doublé : un seul envoi, même date', async () => {
        await seedDriver('u1', EXPIRED);
        await Promise.all([check(D), check(D)]);
        await check(D);
        expect(await received()).toEqual([EXPIRED_TITLE]);
        expect(await startOf()).toEqual([0, D]);
    });
});

describe('mise en service', () => {
    it('délai jamais démarré : N29 au premier contrôle, bloqué 14 jours plus tard', async () => {
        await seedDriver('jamais-valide', { papiers_valides: 1, last_validation: null });
        await seedDriver('efface', { papiers_valides: 0, last_validation: null });
        await check(D);
        for (const id of ['jamais-valide', 'efface']) {
            expect(await received(id)).toEqual([EXPIRED_TITLE]);
            expect(await startOf(id)).toEqual([0, D]);
        }
    });

    it.each([
        ['5 jours de grâce écoulés', -5, { 6: SOON_TITLE, 9: BLOCKED_TITLE }],
        ['2 jours avant le blocage : N30 déjà passé', -12, { 2: BLOCKED_TITLE }],
        ['bloqué la veille', -15, {}],
        ['bloqué depuis des mois', -200, {}],
    ])('%s : rien pour l\'état présent, puis les seuils franchis', async (_label, offset, expected) => {
        await seedDriver('u1', inGrace(day(offset)));
        const timeline: Record<number, string> = {};
        for (let n = 0; n <= 14; n++) {
            await check(day(n));
            for (const title of await received()) timeline[n] = title;
        }
        expect(timeline).toEqual(expected);
        expect(await startOf()).toEqual([0, day(offset)]);
    });

    it.each([0, 1, 3])('bloqué avant la mise en service : toujours rien si le premier contrôle a %i jour(s) de retard, même relancé', async (late) => {
        await seedDriver('u1', inGrace(day(-20)));
        await check(day(late));
        await check(day(late));
        await check(day(late + 2));
        expect(await received()).toEqual([]);
        expect(await startOf()).toEqual([0, day(-20)]);
    });

    it('en grâce, puis contrôle sauté le jour du blocage : N31 part le lendemain', async () => {
        await seedDriver('u1', inGrace(day(-12)));
        await check(D);
        await check(day(3));
        expect(await received()).toEqual([BLOCKED_TITLE]);
    });

    it('nouveau chauffeur (rôle attribué) : pas de N29, mais N30 et N31', async () => {
        await seedDriver('u1', {});
        await applyDriverRoleTransition(db, 'u1', false, true, D);
        const timeline: Record<number, string[]> = {};
        for (let n = 0; n <= 16; n++) {
            await check(day(n));
            const titles = await received();
            if (titles.length > 0) timeline[n] = titles;
        }
        expect(timeline).toEqual({ 11: [SOON_TITLE], 14: [BLOCKED_TITLE] });
        expect(await startOf()).toEqual([0, D]);
    });
});

describe('qui est concerné', () => {
    it('non-chauffeur, INACTIF et GUEST : ni délai, ni notification', async () => {
        await seedDriver('cadre', EXPIRED, ['CADRE']);
        await seedDriver('inactif', EXPIRED, ['CHVL', 'INACTIF']);
        await seedDriver('guest', EXPIRED, ['CHVPSP', 'GUEST']);
        await seedDriver('inactif-bloque', inGrace(day(-14)), ['CHVL', 'INACTIF']);
        await seedDriver('ul-seule', EXPIRED, []);
        await db.execute(`UPDATE "UserUL" SET roles = 'CHVL' WHERE userId = 'ul-seule'`);
        await check(D);
        expect((await db.execute(`SELECT 1 FROM "Notification"`)).rows).toEqual([]);
        for (const id of ['cadre', 'inactif', 'guest', 'ul-seule']) expect(await startOf(id)).toEqual([1, null]);
    });

    it('INACTIF dans son UL de rattachement seulement : le délai court, rien n\'est envoyé', async () => {
        await seedDriver('u1', EXPIRED);
        await db.execute(`UPDATE "UserUL" SET roles = 'CHVL,INACTIF' WHERE userId = 'u1'`);
        await check(D);
        expect(await startOf()).toEqual([0, D]);
        expect(await received()).toEqual([]);
        await validate();
        expect(await received()).toEqual([]);
    });

    it('la notification est rangée dans l\'UL de rattachement, où la cloche l\'affiche', async () => {
        await seedDriver('u1', EXPIRED, ['CHVPSP']);
        await check(D);
        expect((await db.execute(`SELECT ulId, url FROM "Notification"`)).rows[0]).toMatchObject({ ulId: UL, url: '/' });
    });
});

describe('validation (N32)', () => {
    it('pendant la grâce : N32, plus de rappel, puis un nouveau cycle complet', async () => {
        await seedDriver('u1', EXPIRED);
        await check(D);
        await received();
        at(`${day(5)}T10:00:00Z`);
        expect((await validate()).status).toBe(200);
        expect(await received()).toEqual(['Papiers validés']);
        for (const n of [6, 11, 14, 15, 187]) await check(day(n));
        expect(await received()).toEqual([]);

        await check(day(188));
        expect(await startOf()).toEqual([0, day(188)]);
        await check(day(199));
        await check(day(202));
        expect(await received()).toEqual([EXPIRED_TITLE, SOON_TITLE, BLOCKED_TITLE]);
    });

    it('bloqué puis validé : emprunt rouvert et N32', async () => {
        await seedDriver('u1', inGrace(day(-30)));
        await validate();
        expect(await isLicenseBlocked('u1')).toBe(false);
        expect(await received()).toEqual(['Papiers validés']);
    });

    it('second clic le même jour, non-chauffeur, INACTIF, auteur lui-même : rien', async () => {
        await seedDriver('u1', inGrace(D));
        await validate();
        await received();
        expect((await validate()).status).toBe(200);
        expect(await received()).toEqual([]);

        await seedDriver('cadre', inGrace(D), ['CADRE']);
        await seedDriver('inactif', inGrace(D), ['CHVL', 'INACTIF']);
        await seedDriver('admin', inGrace(D), ['CHVL']);
        await validate('cadre');
        await validate('inactif');
        expect((await validate('admin')).status).toBe(403);
        expect((await db.execute(`SELECT 1 FROM "Notification"`)).rows).toEqual([]);
    });

    it('envoi en erreur : la validation répond normalement', async () => {
        await seedDriver('u1', inGrace(D));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedNotify.mockRejectedValueOnce(new Error('boom'));
        expect((await validate()).status).toBe(200);
        expect(await startOf()).toEqual([1, null]);
    });

    it('validé entre le contrôle et l\'envoi : le rappel est abandonné', async () => {
        await seedDriver('u1', EXPIRED);
        const { due } = await checkPapers(D);
        expect(due).toHaveLength(1);
        await validate();
        await received();
        expect(await sendPapersReminders(due)).toMatchObject({ sent: 0, failures: 0 });
        expect(await received()).toEqual([]);
    });
});

describe('annulation (N42)', () => {
    const VALID: Papers = { papiers_valides: 1, last_validation: addDays(D, -10) };

    it('message immédiat avec la date de blocage, puis N30 et N31 seulement', async () => {
        await seedDriver('u1', VALID);
        at(`${D}T10:00:00Z`);
        expect((await revoke()).status).toBe(200);
        expect(await visit()).toEqual({ required: true, validated: false, daysLeft: 14, blocked: false });
        const [{ title, message }] = (await db.execute(`SELECT title, message FROM "Notification"`)).rows as unknown as { title: string; message: string }[];
        expect(title).toBe(EXPIRED_TITLE);
        expect(message).toContain('a été annulée');
        expect(message).toContain('à partir du 24/01/2027');
        await received();

        const timeline: Record<number, string[]> = {};
        for (let n = 1; n <= 16; n++) {
            await check(day(n));
            const titles = await received();
            if (titles.length > 0) timeline[n] = titles;
            expect(await isLicenseBlocked('u1')).toBe(n >= 14);
        }
        expect(timeline).toEqual({ 11: [SOON_TITLE], 14: [BLOCKED_TITLE] });
    });

    it('annulé, validé puis annulé le même jour : le délai repart sans erreur, la validation l\'arrête', async () => {
        await seedDriver('u1', VALID);
        await revoke();
        await check(D);
        await validate();
        expect(await startOf()).toEqual([1, null]);
        expect((await revoke()).status).toBe(200);
        expect(await startOf()).toEqual([0, D]);
        await received();
        expect((await check(day(1))).status).toBe(200);
        expect(await received()).toEqual([]);
    });

    it('annulation refusée ou chauffeur INACTIF dans son UL : aucun message', async () => {
        await seedDriver('grace', inGrace(day(-3)));
        expect((await revoke('grace')).status).toBe(409);
        await seedDriver('u1', VALID);
        await db.execute(`UPDATE "UserUL" SET roles = 'CHVL,INACTIF' WHERE userId = 'u1'`);
        expect((await revoke()).status).toBe(200);
        expect((await db.execute(`SELECT 1 FROM "Notification"`)).rows).toEqual([]);
    });

    it('envoi en erreur : l\'annulation répond normalement', async () => {
        await seedDriver('u1', VALID);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedNotify.mockRejectedValueOnce(new Error('boom'));
        expect((await revoke()).status).toBe(200);
        expect(await startOf()).toEqual([0, D]);
    });
});

describe('échecs', () => {
    beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

    it.each([
        ['refusé', () => mockedNotify.mockResolvedValueOnce(false)],
        ['en exception', () => mockedNotify.mockRejectedValueOnce(new Error('boom'))],
    ])('N29 %s : le délai reste, l\'envoi est rejoué au contrôle suivant', async (_label, fail) => {
        await seedDriver('u1', EXPIRED);
        fail();
        expect((await check(D)).status).toBe(200);
        expect(await received()).toEqual([]);
        expect(await startOf()).toEqual([0, D]);

        await check(day(1));
        expect(await startOf()).toEqual([0, D]);
        expect(mockedNotify.mock.lastCall![0].mail).toEqual({ kind: 'papers-expired', blockDate: day(14) });
        expect(await received()).toEqual([EXPIRED_TITLE]);
    });

    it('un chauffeur en erreur n\'arrête ni les autres, ni la désinfection, ni le stock', async () => {
        await seedDriver('u1', EXPIRED);
        await seedDriver('u2', EXPIRED);
        await seedUser({ id: 'chef', email: 'chef@test.com' });
        await seedUserUL({ userId: 'chef', ulId: UL, roles: ['ADMIN'] });
        await seedVehicle({ id: 'v1', name: 'VPSP 1', type: 'VPSP', ulId: UL, desinfTracking: 1, nextDesinfMaxDate: day(3) });
        await seedInvItem({ id: 'i1', name: 'Gants', ulId: UL, quantity: 0, minStock: 5 });
        // Écriture impossible pour u1 seulement.
        await db.execute(`CREATE TRIGGER papers_boom BEFORE UPDATE ON "User" WHEN OLD.id = 'u1' BEGIN SELECT RAISE(ABORT, 'boom'); END`);
        try {
            // 500 : un délai non démarré doit se voir, les autres alertes sont parties quand même.
            expect((await check(D)).status).toBe(500);
        } finally {
            await db.execute(`DROP TRIGGER papers_boom`);
        }
        expect(await received('u1')).toEqual([]);
        expect(await startOf('u1')).toEqual([1, null]);
        expect(await received('u2')).toEqual([EXPIRED_TITLE]);
        expect(await received('chef')).toHaveLength(2);

        // Rien n'est à moitié écrit : le contrôle suivant démarre u1 normalement.
        await check(day(1));
        expect(await startOf('u1')).toEqual([0, day(1)]);
        expect(await received('u1')).toEqual([EXPIRED_TITLE]);
    });

    it('désinfection et stock en panne : le contrôle des papiers a lieu, le cron répond 500', async () => {
        await seedDriver('u1', EXPIRED);
        await db.execute(`ALTER TABLE "InvItem" RENAME TO "InvItemKo"`);
        try {
            expect((await check(D)).status).toBe(500);
        } finally {
            await db.execute(`ALTER TABLE "InvItemKo" RENAME TO "InvItem"`);
        }
        expect(await received()).toEqual([EXPIRED_TITLE]);
    });
});

describe('volume', () => {
    it('au-delà du plafond, le surplus attend, les plus urgents d\'abord', async () => {
        const reminder = (i: number): PapersReminder => ({ userId: `x${i}`, ulId: UL, start: D, stage: 'expired', blockDate: day(14), daysLeft: 14 });
        const due = Array.from({ length: PAPERS_NOTICES_PER_RUN + 7 }, (_, i) => reminder(i));
        expect(await sendPapersReminders(due)).toMatchObject({ postponed: 7 });

        await seedDriver('grace', EXPIRED);
        await seedDriver('bientot', inGrace(day(-11)));
        await seedDriver('bloque', inGrace(day(-14)));
        expect((await checkPapers(D)).due.map(r => r.userId)).toEqual(['bloque', 'bientot', 'grace']);
    });

    it('un cycle en cours garde ses clés au-delà de la rétention : aucun rappel ne repart', async () => {
        await seedDriver('u1', inGrace(day(-500)));
        await check(D);
        await db.execute(`UPDATE "ScheduledAlert" SET sentAt = datetime('now', '-450 days')`);
        await check(day(1));
        await check(day(2));
        expect(await received()).toEqual([]);
        expect((await db.execute(`SELECT 1 FROM "ScheduledAlert"`)).rows).toHaveLength(4);
    });
});

describe('canaux et environnements', () => {
    beforeEach(async () => {
        vi.stubEnv('AUTH_SECRET', 'secret-de-test');
        vi.stubEnv('GMAIL_USER', 'expediteur@example.test');
        vi.stubEnv('GMAIL_APP_PASSWORD', 'mot-de-passe-factice');
        vi.stubEnv('VAPID_PUBLIC_KEY', 'pub');
        vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
        vi.stubEnv('VAPID_SUBJECT', 'mailto:test@example.test');
        await seedDriver('u1', EXPIRED);
        await db.execute(`INSERT INTO "PushSubscription" (id, userId, endpoint, p256dh, auth) VALUES ('s1', 'u1', 'https://push.example/1', 'p', 'a')`);
    });
    const asEnv = (vercelEnv: string) => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('VERCEL_ENV', vercelEnv);
        vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'flotte.example');
    };
    const runAfter = () => Promise.all(afterTasks.splice(0).map(task => task()));

    it('production : appli, push et mail portent le même texte et la même date', async () => {
        asEnv('production');
        await check(D);
        await runAfter();
        const inApp = (await db.execute(`SELECT title, message FROM "Notification"`)).rows[0];
        const push = JSON.parse(sendPush.mock.calls[0][1]);
        const mail = sendMail.mock.calls[0][0];
        expect(push).toMatchObject({ title: inApp.title, body: inApp.message, url: '/' });
        expect(mail).toMatchObject({ subject: inApp.title, to: { address: 'u1@test.com' } });
        expect(mail.text).toContain(inApp.message);
        expect(mail.text).toContain('24/01/2027');
        expect(day(14)).toBe('2027-01-24');
    });

    it('N32 : aucun nom dans le mail', async () => {
        asEnv('production');
        await validate();
        await runAfter();
        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(sendMail.mock.calls[0][0])).not.toContain('Camille');
    });

    it('N42 : push et mail portent la date de blocage, aucun nom', async () => {
        asEnv('production');
        await revoke();
        await runAfter();
        expect(JSON.parse(sendPush.mock.calls[0][1]).body).toContain('24/01/2027');
        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(sendMail.mock.calls[0][0].text).toContain('24/01/2027');
        expect(JSON.stringify(sendMail.mock.calls[0][0])).not.toContain('Camille');
    });

    it.each(['preview', 'development'])('%s : le contrôle n\'envoie ni mail ni push', async (env) => {
        asEnv(env);
        await check(D);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
        expect(sendPush).not.toHaveBeenCalled();
    });

    it('mode démo : ni mail ni push', async () => {
        asEnv('production');
        vi.mocked(isDemoRequest).mockResolvedValue(true);
        await check(D);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
        expect(sendPush).not.toHaveBeenCalled();
    });
});
