/**
 * Résumé quotidien des contrôles proches ou dépassés (GET /api/cron/daily-alerts, N33 et N34).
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
    return { ...original, sendPushNotification: vi.fn(original.sendPushNotification) };
});
vi.mock('@/lib/fleetTracking/controlsStore', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/lib/fleetTracking/controlsStore')>();
    return { ...original, loadUlControls: vi.fn(original.loadUlControls) };
});

import { auth } from '@/auth';
import { GET as runCron } from '@/app/api/cron/daily-alerts/route';
import { GET as listControls } from '@/app/api/fleet-tracking/controls/route';
import { addDays } from '@/lib/alerts/detect';
import { loadUlControls } from '@/lib/fleetTracking/controlsStore';
import type { ControlRow } from '@/lib/fleetTracking/controls';
import { sendPushNotification } from '@/lib/push';
import {
    db, seedDirectionTerritoriale, seedDtBackingUl, seedInvItem, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL, seedVehicle,
} from './setup';

const A = 'ul-a';
const B = 'ul-b';
const BACKING = 'ul-dt-dt-75';
const D = '2027-01-10';
const day = (n: number) => addDays(D, n);
const mockedPush = vi.mocked(sendPushNotification);
const mockedLoad = vi.mocked(loadUlControls);

async function check(date: string): Promise<Response> {
    vi.setSystemTime(new Date(`${date}T06:00:00Z`));
    return runCron(new Request('http://localhost/api/cron/daily-alerts'));
}

async function seedMember(id: string, ulId: string, roles: string[]) {
    await seedUser({ id, email: `${id}@test.com` });
    for (const role of roles) await seedUserRole(id, role);
    await seedUserUL({ userId: id, ulId, isHome: true, roles });
}
const setVehicle = (id: string, column: string, value: string | number | null) =>
    db.execute({ sql: `UPDATE "Vehicle" SET ${column} = ? WHERE id = ?`, args: [value, id] });
async function seedCt(id: string, dueDate: string, ulId = A, name = id) {
    await seedVehicle({ id, name, plate: id, type: 'VL', ulId });
    await setVehicle(id, 'nextCtDateOverride', dueDate);
}
const setAppointment = (vehicleId: string, date: string) => db.execute({
    sql: `INSERT INTO "FleetControlAppointment" (id, ulId, vehicleId, controlType, appointmentDate, createdAt, updatedAt)
          VALUES (?, ?, ?, 'CT', ?, 't', 't')
          ON CONFLICT ("vehicleId", "controlType") DO UPDATE SET appointmentDate = excluded.appointmentDate`,
    args: [`rdv-${vehicleId}`, A, vehicleId, date],
});
const removeAppointment = (vehicleId: string) =>
    db.execute({ sql: `DELETE FROM "FleetControlAppointment" WHERE vehicleId = ?`, args: [vehicleId] });
const seedRevision = (vehicleId: string, date: string, mileage: number) => db.execute({
    sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, 'REVISION', ?)`,
    args: [`${vehicleId}-${date}`, vehicleId, date, mileage],
});

/** Messages reçus dans l'appli, puis remis à zéro. */
async function received(id = 'resp-a'): Promise<string[]> {
    const res = await db.execute({ sql: `SELECT message FROM "Notification" WHERE userId = ? ORDER BY rowid`, args: [id] });
    await db.execute({ sql: `DELETE FROM "Notification" WHERE userId = ?`, args: [id] });
    return res.rows.map(r => r.message as string);
}
const keys = async () => (await db.execute(`SELECT "key" FROM "ScheduledAlert" ORDER BY "key"`)).rows.map(r => r.key as string);

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    afterTasks.length = 0;
    sendMail.mockReset().mockResolvedValue({ accepted: [] });
    sendPush.mockReset().mockResolvedValue({});
    mockedPush.mockClear();
    mockedLoad.mockClear();
    vi.stubEnv('CRON_SECRET', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await seedRoles();
    await seedRoles(['DT']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: A, name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: B, name: 'Paris 15', slug: 'paris-15', dtId: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-75');
    await seedMember('resp-a', A, ['RESP_VEHICULE']);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('seuils et cycle', () => {
    it('un CT entre une fois à 30 jours, une fois à son dépassement', async () => {
        await seedCt('VL 18', day(31));
        const timeline: Record<number, string[]> = {};
        for (let n = 0; n <= 35; n++) {
            await check(day(n));
            const messages = await received();
            if (messages.length > 0) timeline[n] = messages;
        }
        expect(timeline).toEqual({
            1: ['1 contrôle à prévoir sous 30 jours : VL 18 (contrôle technique, 10/02/2027).'],
            32: ['1 contrôle dépassé : VL 18 (contrôle technique, 10/02/2027).'],
        });
    });

    it('aucun responsable ce jour-là : rien n\'est marqué, le responsable nommé ensuite est prévenu', async () => {
        await seedCt('VL 15', day(-3), B);
        await check(D);
        expect(await keys()).toEqual([]);
        await seedMember('resp-b', B, ['RESP_VEHICULE']);
        await check(day(1));
        expect(await received('resp-b')).toHaveLength(1);
        await check(day(2));
        expect(await received('resp-b')).toEqual([]);
    });

    it('les jours sont ceux de Paris', async () => {
        await seedCt('VL 18', day(30));
        vi.setSystemTime(new Date(`${day(-1)}T22:30:00Z`));
        await runCron(new Request('http://localhost/api/cron/daily-alerts'));
        expect(await received()).toEqual([]);
        vi.setSystemTime(new Date(`${day(-1)}T23:30:00Z`));
        await runCron(new Request('http://localhost/api/cron/daily-alerts'));
        expect(await received()).toHaveLength(1);
    });

    it('contrôles sautés : le seul état vrai part', async () => {
        await seedCt('VL 18', day(31));
        await seedCt('VL 20', day(5));
        await check(day(9));
        expect(await received()).toEqual([
            '1 contrôle dépassé : VL 20 (contrôle technique, 15/01/2027). 1 contrôle à prévoir sous 30 jours : VL 18 (contrôle technique, 10/02/2027).',
        ]);
    });

    it('relancé ou doublé : un seul envoi', async () => {
        await seedCt('VL 18', day(-1));
        await Promise.all([check(D), check(D)]);
        await check(D);
        expect(await received()).toHaveLength(1);
    });

    it('nouvelle échéance : le cycle recommence', async () => {
        await seedCt('VL 18', day(-1));
        await check(D);
        await setVehicle('VL 18', 'nextCtDateOverride', day(60));
        await check(day(1));
        expect(await received()).toHaveLength(1);
        await check(day(30));
        await check(day(61));
        expect(await received()).toEqual([expect.stringContaining('à prévoir'), expect.stringContaining('dépassé')]);
    });

    it('CT, pollution et révision, dépassés à la mise en service : un seul résumé, sans la désinfection', async () => {
        await seedVehicle({
            id: 'v', name: 'VPSP 1', type: 'VPSP', ulId: A, firstRegistrationDate: '2025-01-05', revisionYearInterval: 2,
            desinfTracking: 1, nextDesinfMaxDate: day(60),
        });
        await setVehicle('v', 'pollutionTracking', 1);
        await seedCt('VL 18', day(-400));
        await check(D);
        const [message, ...others] = await received();
        expect(others).toEqual([]);
        expect(message).toContain('4 contrôles dépassés : VL 18 (');
        for (const label of ['contrôle technique', 'contrôle pollution', 'révision']) expect(message).toContain(`VPSP 1 (${label}`);
        expect(message).not.toContain('désinfection');
    });
});

describe('rendez-vous', () => {
    it('fixé avant 30 jours : rien, puis « dépassé »', async () => {
        await seedCt('VL 18', day(20));
        await setAppointment('VL 18', day(25));
        await check(D);
        expect(await received()).toEqual([]);
        await check(day(21));
        expect(await received()).toEqual([expect.stringContaining('1 contrôle dépassé')]);
    });

    it('déplacé : toujours rien ; retiré sans avoir été annoncé : « à prévoir » part', async () => {
        await seedCt('VL 18', day(20));
        await setAppointment('VL 18', day(5));
        await check(D);
        await setAppointment('VL 18', day(8));
        await check(day(6));
        expect(await received()).toEqual([]);
        await removeAppointment('VL 18');
        await check(day(7));
        expect(await received()).toEqual([expect.stringContaining('1 contrôle à prévoir')]);
    });

    it('fixé puis retiré après l\'annonce : pas de second envoi', async () => {
        await seedCt('VL 18', day(20));
        await check(D);
        await setAppointment('VL 18', day(10));
        await check(day(1));
        await removeAppointment('VL 18');
        await check(day(2));
        expect(await received()).toHaveLength(1);
    });
});

describe('révision au kilométrage', () => {
    beforeEach(async () => {
        await seedVehicle({ id: 'v', name: 'VL 18', type: 'VL', ulId: A, mileage: 24_000, revisionKmInterval: 15_000, revisionYearInterval: 1 });
        await seedRevision('v', '2026-09-01', 10_000);
    });

    it('un seul envoi au seuil, même si le véhicule roule puis que la date passe ; nouvelle révision, nouveau cycle', async () => {
        await check(D);
        expect(await received()).toEqual([]);
        for (const [n, km] of [[1, 25_000], [2, 25_400], [3, 27_000]]) {
            await setVehicle('v', 'mileage', km);
            await check(day(n));
        }
        await check('2027-09-02');
        expect(await received()).toEqual(['1 contrôle dépassé : VL 18 (révision, kilométrage atteint).']);

        await seedRevision('v', '2027-09-05', 27_000);
        await check('2027-09-06');
        expect(await received()).toEqual([]);
        await setVehicle('v', 'mileage', 42_000);
        await check('2027-12-01');
        expect(await received()).toHaveLength(1);
    });

    it('faux dépassement corrigé : le vrai est encore annoncé', async () => {
        await setVehicle('v', 'mileage', 240_000);
        await check(D);
        await setVehicle('v', 'mileage', 24_100);
        await check(day(1));
        expect(await received()).toHaveLength(1);
        await setVehicle('v', 'mileage', 25_100);
        await check(day(2));
        expect(await received()).toHaveLength(1);
    });
});

describe('destinataires', () => {
    it('Admins et responsables véhicule de l\'UL, une fois chacun ; pas les autres', async () => {
        await seedMember('cumul', A, ['ADMIN', 'RESP_VEHICULE', 'CHVPSP']);
        await seedMember('super', A, ['SUPER_ADMIN']);
        await seedMember('president', A, ['PRESIDENT']);
        await seedMember('chauffeur', A, ['CHVPSP']);
        await seedMember('inactif', A, ['ADMIN', 'INACTIF']);
        await seedMember('resp-b', B, ['RESP_VEHICULE']);
        // Papiers à jour : les chauffeurs recevraient sinon leur rappel.
        await db.execute({ sql: `UPDATE "User" SET papiers_valides = 1, last_validation = ?`, args: [D] });
        await seedCt('VL 18', day(3));
        await check(D);
        for (const id of ['resp-a', 'cumul', 'super']) expect(await received(id)).toHaveLength(1);
        for (const id of ['president', 'chauffeur', 'inactif', 'resp-b']) expect(await received(id)).toEqual([]);
        expect(mockedPush.mock.calls[0][0]).toMatchObject({ url: '/vehicles?vue=suivi&onglet=controles', ulId: A });
    });

    it('véhicule propre de DT : le porteur du rôle DT ; attribué à une UL : cette UL seule, sans doublon', async () => {
        await seedMember('dt', B, ['DT', 'ADMIN']);
        await seedCt('DT 1', day(3), BACKING);
        await seedCt('DT 2', day(3), BACKING);
        await setVehicle('DT 2', 'assignedUlId', B);
        await check(D);
        // La même personne reçoit les deux résumés, sur des véhicules différents.
        const messages = await received('dt');
        expect(messages.map(m => m.match(/DT \d/g))).toEqual(expect.arrayContaining([['DT 1'], ['DT 2']]));
        expect(messages).toHaveLength(2);
        expect(await received('resp-a')).toEqual([]);
    });

    it('véhicule attribué ensuite à une autre UL : pas de second envoi pour la même échéance', async () => {
        await seedMember('dt', A, ['DT']);
        await seedMember('resp-b', B, ['RESP_VEHICULE']);
        await seedCt('DT 1', day(3), BACKING);
        await check(D);
        expect(await received('dt')).toHaveLength(1);
        await setVehicle('DT 1', 'assignedUlId', B);
        await check(day(1));
        expect(await received('resp-b')).toEqual([]);
        await check(day(4));
        expect(await received('resp-b')).toEqual([expect.stringContaining('dépassé')]);
        expect(await received('dt')).toEqual([]);
    });

    it('véhicule sans UL ou d\'UL « default » : rien', async () => {
        await seedCt('V1', day(-3));
        await seedCt('V2', day(-3), 'default');
        await setVehicle('V1', 'ulId', null);
        await check(D);
        expect(mockedPush).not.toHaveBeenCalled();
    });

    it('cite les contrôles de l\'onglet Contrôles', async () => {
        await seedCt('VL 18', day(-3));
        await seedCt('VL 20', day(12));
        await seedCt('VL 22', day(45));
        await check(D);
        vi.mocked(auth).mockResolvedValue({ user: { id: 'resp-a', roles: ['RESP_VEHICULE'], ulId: A } } as never);
        const { controls } = await (await listControls()).json() as { controls: ControlRow[] };
        const { mail } = mockedPush.mock.calls[0][0];
        expect(mail).toEqual({
            kind: 'controls-digest',
            digest: {
                overdue: controls.filter(c => c.state === 'OVERDUE').map(c => ({ vehicle: c.vehicle.name, controlType: 'CT', dueDate: c.dueDate })),
                soon: controls.filter(c => c.soon && c.state !== 'OVERDUE').map(c => ({ vehicle: c.vehicle.name, controlType: 'CT', dueDate: c.dueDate })),
            },
        });
        expect(controls).toHaveLength(3);
    });
});

describe('échecs', () => {
    beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

    it.each([
        ['refusé', () => mockedPush.mockResolvedValueOnce(false)],
        ['en exception', () => mockedPush.mockRejectedValueOnce(new Error('boom'))],
    ])('envoi %s : les clés sont libérées, nouvel essai au contrôle suivant', async (_label, fail) => {
        await seedCt('VL 18', day(3));
        fail();
        expect((await check(D)).status).toBe(200);
        expect(await keys()).toEqual([]);
        await check(day(1));
        expect(await received()).toHaveLength(1);
    });

    it('une UL illisible n\'arrête ni les autres UL, ni la désinfection, le stock et les papiers ; aucune purge', async () => {
        await seedMember('resp-b', B, ['RESP_VEHICULE']);
        await seedMember('admin-b', B, ['ADMIN']);
        await seedMember('chauffeur', B, ['CHVL']);
        await seedCt('VL 18', day(3));
        await seedCt('VL 15', day(3), B);
        await seedVehicle({ id: 'vpsp', name: 'VPSP 1', plate: 'P', type: 'VPSP', ulId: B, desinfTracking: 1, nextDesinfMaxDate: day(3) });
        await seedInvItem({ id: 'i1', name: 'Gants', ulId: B, quantity: 0, minStock: 5 });
        await db.execute(`INSERT INTO "ScheduledAlert" ("key", "sentAt") VALUES ('vieux', datetime('now', '-900 days'))`);
        const load = mockedLoad.getMockImplementation()!;
        mockedLoad.mockImplementation(async (ulId, ...rest) => {
            if (ulId === A) throw new Error('boom');
            return load(ulId, ...rest);
        });
        try {
            const res = await check(D);
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, desinfAlerts: 1, stockDigests: 1 });
        } finally {
            mockedLoad.mockImplementation(load);
        }
        expect(await received('resp-a')).toEqual([]);
        expect(await received('resp-b')).toEqual([expect.any(String), expect.stringContaining('VL 15')]);
        expect(await received('admin-b')).toHaveLength(3);
        expect(await received('chauffeur')).toHaveLength(1);
        expect(await keys()).toContain('vieux');

        await check(day(1));
        expect(await received('resp-a')).toHaveLength(1);
        expect(await keys()).not.toContain('vieux');
    });

    it('étape entièrement en panne : les papiers partent, le cron répond 500', async () => {
        await seedMember('chauffeur', B, ['CHVL']);
        await db.execute(`ALTER TABLE "Vehicle" RENAME COLUMN assignedUlId TO assignedUlIdKo`);
        try {
            expect((await check(D)).status).toBe(500);
        } finally {
            await db.execute(`ALTER TABLE "Vehicle" RENAME COLUMN assignedUlIdKo TO assignedUlId`);
        }
        expect(await received('chauffeur')).toHaveLength(1);
    });

    it('une échéance en cours garde ses clés au-delà de la rétention', async () => {
        await seedCt('VL 18', day(-1));
        await check(D);
        await db.execute(`UPDATE "ScheduledAlert" SET sentAt = datetime('now', '-900 days')`);
        await check(day(1));
        await check(day(2));
        expect(await received()).toHaveLength(1);
        expect(await keys()).toEqual([`control-overdue:VL 18:CT:${day(-1)}`]);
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
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'flotte.example');
        await db.execute(`INSERT INTO "PushSubscription" (id, userId, endpoint, p256dh, auth) VALUES ('s1', 'resp-a', 'https://push.example/1', 'p', 'a')`);
        await seedCt('VL 18', day(3));
    });
    const runAfter = () => Promise.all(afterTasks.splice(0).map(task => task()));

    it('production : appli, push et mail portent le même résumé et le lien de l\'onglet', async () => {
        vi.stubEnv('VERCEL_ENV', 'production');
        await check(D);
        await runAfter();
        const inApp = (await db.execute(`SELECT title, message, ulId FROM "Notification"`)).rows[0];
        expect(inApp).toMatchObject({ title: 'Contrôles des véhicules : alertes du jour (Paris 18)', ulId: A });
        expect(JSON.parse(sendPush.mock.calls[0][1])).toMatchObject({ body: inApp.message, url: '/vehicles?vue=suivi&onglet=controles' });
        expect(sendMail).toHaveBeenCalledTimes(1);
        const mail = sendMail.mock.calls[0][0];
        expect(mail).toMatchObject({ subject: 'Contrôles des véhicules : alertes du jour', to: { address: 'resp-a@test.com' } });
        expect(mail.text).toContain(inApp.message);
        expect(mail.text).toContain('https://flotte.example/vehicles?vue=suivi&onglet=controles');
    });

    it.each(['preview', 'development'])('%s : ni mail ni push', async (env) => {
        vi.stubEnv('VERCEL_ENV', env);
        await check(D);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
        expect(sendPush).not.toHaveBeenCalled();
    });
});
