/**
 * Rappels et retards (N35 à N39) : GET /api/cron/daily-alerts, avec le nettoyage de nuit, la prise de
 * véhicule et le changement de dates qui posent les repères. DB, push.ts et mail/send.ts réels ;
 * `nodemailer`, `web-push` et `after()` mockés. Horloge simulée (Date seule), passage à 6h UTC.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db, prodDb: db, demoDb: null };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/demo/server', () => ({ isDemoRequest: vi.fn(async () => false) }));
vi.mock('@/lib/demo/refresh', () => ({ refreshDemoDatabase: vi.fn(async () => ({})) }));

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
    return { ...original, sendPushNotification: vi.fn(original.sendPushNotification), notifyUsers: vi.fn(original.notifyUsers) };
});

import { auth } from '@/auth';
import { GET as morning } from '@/app/api/cron/daily-alerts/route';
import { GET as nightly } from '@/app/api/cron/daily-mileage-check/route';
import { PATCH as patchReservation } from '@/app/api/reservations/[id]/route';
import { POST as checkout } from '@/app/api/trips/route';
import { addDays } from '@/lib/alerts/detect';
import { DEFERRABLE_RECIPIENTS_PER_RUN } from '@/lib/alerts/remindersCheck';
import { notifyUsers, sendPushNotification } from '@/lib/push';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';
import {
    db, seedDirectionTerritoriale, seedDtBackingUl, seedExpenseReport, seedRoles, seedTrip, seedUniteLocale, seedUser, seedUserRole, seedUserUL, seedVehicle,
} from './setup';

const A = 'ul-a';
const B = 'ul-b';
const D = '2027-01-10';
const day = (n: number) => addDays(D, n);
const mail = (id: string) => `${id}@test.com`;

const call = (route: (request: Request) => Promise<Response>, iso: string) => {
    vi.setSystemTime(new Date(iso));
    return route(new Request('http://localhost/api/cron'));
};
const check = (date: string) => call(morning, `${date}T06:00:00Z`);
const night = (date: string) => call(nightly, `${date}T23:59:00Z`);
const run = (sql: string, ...args: (string | number | null)[]) => db.execute({ sql, args });

async function member(id: string, roles: string[], ulId = A) {
    // Papiers à jour : aucun rappel de papiers ne se mêle aux autres.
    await seedUser({ id, email: mail(id), name: `Nom ${id}`, last_validation: `${D}T00:00:00.000Z` });
    for (const role of roles) await seedUserRole(id, role);
    await seedUserUL({ userId: id, ulId, isHome: true, roles });
}
interface Received { userId: string; title: string; message: string; url: string }
/** Notifications reçues, puis remises à zéro. */
async function received(): Promise<Received[]> {
    const res = await db.execute(`SELECT userId, title, message, url FROM "Notification" ORDER BY userId, rowid`);
    await db.execute(`DELETE FROM "Notification"`);
    return res.rows.map(r => ({ userId: String(r.userId), title: String(r.title), message: String(r.message), url: String(r.url) }));
}
const who = async () => (await received()).map(n => n.userId);
const keys = async (prefix = '') =>
    (await run(`SELECT "key" FROM "ScheduledAlert" WHERE "key" LIKE ? ORDER BY "key"`, `${prefix}%`)).rows.map(r => String(r.key));

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${D}T06:00:00Z`));
    afterTasks.length = 0;
    sendMail.mockReset().mockResolvedValue({ accepted: [] });
    sendPush.mockReset().mockResolvedValue({});
    vi.mocked(sendPushNotification).mockClear();
    vi.mocked(notifyUsers).mockClear();
    vi.stubEnv('CRON_SECRET', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await seedRoles();
    await seedRoles(['DT', 'GUEST']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: A, name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: B, name: 'Paris 15', slug: 'paris-15', dtId: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-75');
    await seedVehicle({ id: 'v1', name: 'VL 18', plate: 'v1', ulId: A });
    await run(`UPDATE "Vehicle" SET nextCtDateOverride = ? WHERE id = 'v1'`, day(200));
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

async function task(id: string, dueDate: string | null, assignees: string[], { status = 'TODO', ulId = A } = {}) {
    await run(`INSERT INTO "FleetTask" (id, ulId, title, status, dueDate, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 't', 't')`,
        id, ulId, `Titre ${id}`, status, dueDate);
    for (const userId of assignees) await run(`INSERT INTO "FleetTaskAssignee" (taskId, userId, assignedAt) VALUES (?, ?, 't')`, id, userId);
}

describe('N35 : tâche à faire demain', () => {
    beforeEach(async () => {
        await member('lea', ['RESP_VEHICULE']);
        await member('tom', ['ADMIN']);
    });

    it('la veille seulement, une fois, aux assignés ; titre dans l\'appli, pas dans le mail', async () => {
        await task('t1', day(3), ['lea']);
        const got: Record<number, Received[]> = {};
        for (let n = 0; n <= 5; n++) {
            await check(day(n));
            const list = await received();
            if (list.length) got[n] = list;
        }
        expect(got).toEqual({
            2: [{
                userId: 'lea', title: 'Tâche pour demain', message: 'La tâche « Titre t1 » est à faire pour demain, le 13/01/2027.',
                url: '/vehicles?vue=suivi&onglet=taches&tache=t1',
            }],
        });
        expect(vi.mocked(notifyUsers).mock.calls[0][0].mail).toEqual({ kind: 'task-due-tomorrow', count: 1, dueDate: day(3) });
    });

    it('jours de Paris, et second passage muet', async () => {
        await task('t1', day(2), ['lea']);
        await call(morning, `${day(0)}T22:30:00Z`);
        expect(await who()).toEqual([]);
        await call(morning, `${day(0)}T23:30:00Z`);
        expect(await who()).toEqual(['lea']);
        await Promise.all([check(day(1)), check(day(1))]);
        expect(await who()).toEqual([]);
    });

    it('un message par personne, même pour plusieurs tâches', async () => {
        await task('t1', day(1), ['lea', 'tom']);
        await task('t2', day(1), ['lea']);
        await check(D);
        const list = await received();
        expect(list.map(n => [n.userId, n.title, n.url])).toEqual([
            ['lea', '2 tâches pour demain', '/vehicles?vue=suivi&onglet=taches'],
            ['tom', 'Tâche pour demain', '/vehicles?vue=suivi&onglet=taches&tache=t1'],
        ]);
    });

    it('terminée, sans date, sans assigné ou assigné inactif : rien', async () => {
        await member('parti', ['INACTIF']);
        await task('fait', day(1), ['lea'], { status: 'DONE' });
        await task('sans-date', null, ['lea']);
        await task('seule', day(1), []);
        await task('inactif', day(1), ['parti']);
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('date déplacée : nouveau rappel ; envoi raté : repris', async () => {
        await task('t1', day(1), ['lea']);
        vi.mocked(notifyUsers).mockResolvedValueOnce(false);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect((await check(D)).status).toBe(200);
        expect(await keys('task-due:')).toEqual([]);
        await check(D);
        expect(await who()).toEqual(['lea']);
        await run(`UPDATE "FleetTask" SET dueDate = ? WHERE id = 't1'`, day(5));
        await check(day(4));
        expect(await who()).toEqual(['lea']);
    });
});

describe('N36 : rendez-vous demain', () => {
    beforeEach(async () => {
        await member('lea', ['RESP_VEHICULE']);
        await member('tom', ['ADMIN']);
        await member('chauffeur', ['CHVL']);
    });
    const appointment = (date: string, taskId: string | null = null, vehicleId = 'v1', type = 'CT') => run(
        `INSERT INTO "FleetControlAppointment" (id, ulId, vehicleId, controlType, appointmentDate, taskId, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, 't', 't')`, `rdv-${vehicleId}-${type}`, A, vehicleId, type, date, taskId);

    it('la veille, aux admins et responsables véhicule', async () => {
        await appointment(day(2));
        await check(D);
        expect(await who()).toEqual([]);
        await check(day(1));
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(['lea', 'tom']);
        expect(list[0]).toMatchObject({
            title: 'Rendez-vous garage demain', message: 'Rendez-vous demain, le 12/01/2027 : VL 18 (contrôle technique).',
            url: '/vehicles?vue=suivi&onglet=controles',
        });
        await check(day(1));
        await check(day(2));
        expect(await who()).toEqual([]);
    });

    it('personne à prévenir dans l\'UL : rien n\'est marqué, le responsable nommé ensuite est prévenu', async () => {
        await run(`DELETE FROM "UserUL" WHERE userId IN ('lea', 'tom')`);
        await appointment(day(1));
        await check(D);
        expect(await keys('appointment-tomorrow:')).toEqual([]);
        await member('noe', ['RESP_VEHICULE']);
        await check(D);
        expect(await who()).toEqual(['noe']);
    });

    it('tâche liée sans assigné : N36 ; avec assigné : N35 seul, même si sa date diffère', async () => {
        await task('t1', day(1), []);
        await appointment(day(1), 't1');
        await check(D);
        expect(await who()).toEqual(['lea', 'tom']);

        await run(`DELETE FROM "ScheduledAlert"`);
        await run(`INSERT INTO "FleetTaskAssignee" (taskId, userId, assignedAt) VALUES ('t1', 'lea', 't')`);
        await check(D);
        expect((await received()).map(n => [n.userId, n.title])).toEqual([['lea', 'Tâche pour demain']]);

        await run(`DELETE FROM "ScheduledAlert"`);
        await run(`UPDATE "FleetTask" SET dueDate = ? WHERE id = 't1'`, day(3));
        await check(D);
        expect(await who()).toEqual([]);
        await check(day(2));
        expect(await who()).toEqual(['lea']);
    });

    it('échéance de la tâche effacée : son assigné est prévenu à la date du rendez-vous', async () => {
        await task('t1', null, ['lea']);
        await appointment(day(1), 't1');
        await check(D);
        expect(await who()).toEqual(['lea']);
    });

    it('tâche terminée, rendez-vous effacé ou contrôle plus suivi : rien', async () => {
        await task('t1', day(1), [], { status: 'DONE' });
        await appointment(day(1), 't1');
        await appointment(day(1), null, 'v1', 'POLLUTION');
        await check(D);
        expect(await who()).toEqual([]);
        await run(`DELETE FROM "FleetControlAppointment"`);
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('véhicule de la DT : son UL d\'attribution, sinon la DT', async () => {
        await member('dt', ['DT'], B);
        await seedVehicle({ id: 'v2', name: 'VPSP 1', plate: 'v2', ulId: 'ul-dt-dt-75' });
        await run(`UPDATE "Vehicle" SET nextCtDateOverride = ? WHERE id = 'v2'`, day(200));
        await appointment(day(1), null, 'v2');
        await run(`UPDATE "Vehicle" SET assignedUlId = ? WHERE id = 'v2'`, A);
        await check(D);
        expect(await who()).toEqual(['lea', 'tom']);
        await run(`DELETE FROM "ScheduledAlert"`);
        await run(`UPDATE "Vehicle" SET assignedUlId = NULL WHERE id = 'v2'`);
        await check(D);
        expect(await who()).toEqual(['dt']);
    });
});

async function reservation(id: string, start: string, end: string, over: Partial<{
    user: string; name: string; status: string; group: string | null; createdAt: string; vehicleId: string;
}> = {}) {
    const r = { user: 'max', name: '', status: 'VALIDATED', group: null, createdAt: `${day(-20)} 08:00:00`, vehicleId: 'v1', ...over };
    await run(`INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status, recurrenceGroupId, createdAt)
               VALUES (?,?,?,?,?,?,?,?,?)`, id, r.vehicleId, mail(r.user), r.name || `Nom ${r.user}`, start, end, r.status, r.group, r.createdAt);
}
const json = (method: string, body: object) => new Request('http://localhost/api', {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const as = (id: string, roles: string[]) => vi.mocked(auth).mockResolvedValue({
    user: { id, email: mail(id), name: `Nom ${id}`, roles, ulId: A },
} as never);

describe('N37 : véhicule non rendu', () => {
    const start = `${day(-1)}T08:00:00.000Z`;
    const end = `${day(-1)}T17:00:00.000Z`;
    const out = (id = 'sortie', over: Parameters<typeof seedTrip>[0] = {}) =>
        seedTrip({ id, vehicleId: 'v1', driverId: 'max', checkOutAt: `${day(-1)}T08:05:00.000Z`, ...over });
    const back = (id = 'sortie') => run(`UPDATE "Trip" SET checkInAt = ? WHERE id = ?`, new Date().toISOString(), id);

    beforeEach(async () => {
        await member('max', ['CHVL']);
        await member('zoe', ['CHVL']);
        await member('lea', ['RESP_VEHICULE']);
        await member('tom', ['ADMIN']);
    });

    it('réservation effacée la nuit : conducteur et responsable véhicule, une fois', async () => {
        await reservation('r', start, end);
        await out();
        const res = await night(day(-1));
        expect(await res.json()).toMatchObject({ success: true, reservationsDeleted: 1 });
        await check(D);
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(['lea', 'max']);
        expect(list[1]).toMatchObject({
            title: 'Véhicule non rendu : VL 18', url: '/vehicles/VL%2018',
            message: "La réservation de VL 18 s'est terminée le 09/01/2027, mais le retour du véhicule n'est pas enregistré dans l'appli.",
        });
        await check(D);
        await night(D);
        await check(day(1));
        expect(await who()).toEqual([]);
    });

    it('le conducteur est aussi responsable véhicule : un seul message', async () => {
        await reservation('r', start, end, { user: 'lea' });
        await out('sortie', { driverId: 'lea' });
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual(['lea']);
    });

    it('réservation finie entre la nuit et le matin', async () => {
        await reservation('r', start, `${D}T04:00:00.000Z`);
        await out();
        await night(day(-1));
        expect(await keys('trip-return:')).toEqual([]);
        await check(D);
        expect(await who()).toEqual(['lea', 'max']);
        await night(D);
        await check(day(1));
        expect(await who()).toEqual([]);
    });

    it('rendu : rien, et le repère est effacé', async () => {
        await reservation('r', start, end);
        await out();
        await night(day(-1));
        expect(await keys('trip-return:')).toHaveLength(1);
        await back();
        await check(D);
        expect(await who()).toEqual([]);
        expect(await keys('trip-return:')).toEqual([]);
    });

    it('rendu puis repris par un autre : rien, même avec un second conducteur', async () => {
        await reservation('r', start, end);
        await out();
        await night(day(-1));
        await back();
        await out('suivante', { driverId: 'zoe', secondDriverId: 'max', checkOutAt: `${D}T01:00:00.000Z` });
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('réservation du second conducteur : ne déclenche rien', async () => {
        await reservation('r', start, end, { user: 'zoe' });
        await out('sortie', { secondDriverId: 'zoe' });
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('autre réservation enchaînée le même jour : reportée à la fin de celle-ci', async () => {
        await reservation('r', start, end);
        await reservation('suite', `${D}T08:00:00.000Z`, `${D}T17:00:00.000Z`);
        await out();
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual([]);
        await night(D);
        await check(day(1));
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(['lea', 'max']);
        expect(list[0].message).toContain('10/01/2027');
    });

    it('sans réservation, jamais validée, ou « Chauffeur non décidé » non consommée : rien', async () => {
        await out();
        await reservation('attente', start, end, { status: 'PENDING' });
        await reservation('indecis', start, end, { name: UNASSIGNED_DRIVER_NAME });
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('réservation finie avant la prise : rien', async () => {
        await reservation('r', start, `${day(-1)}T08:01:00.000Z`);
        await out();
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual([]);
    });

    it.each([
        ['à son nom', {}],
        ['« Chauffeur non décidé », faite par un gestionnaire', { user: 'tom', name: UNASSIGNED_DRIVER_NAME }],
    ])('réservation %s effacée dès la prise : son emprunteur est prévenu', async (_label, over) => {
        await reservation('r', start, end, over);
        vi.setSystemTime(new Date(`${day(-1)}T09:00:00Z`));
        as('max', ['CHVL']);
        const res = await checkout(json('POST', {
            vehicleId: 'v1', missionType: 'Logistique', conditionOut: 'BON', dsaChecked: false,
        }));
        expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
        expect((await run(`SELECT id FROM "Reservation"`)).rows).toEqual([]);
        expect(await keys('trip-return:')).toEqual([expect.stringMatching(/^trip-return:[^:]+:max:/)]);
        await received();
        await night(day(-1));
        await check(D);
        expect(await who()).toEqual(['lea', 'max']);
    });

    it('retenue impossible : le nettoyage de nuit et le reste du cron continuent', async () => {
        await reservation('r', start, end);
        await out();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        await run(`ALTER TABLE "ScheduledAlert" RENAME TO "Absente"`);
        try {
            const res = await night(day(-1));
            expect(res.status).toBe(200);
            expect(await res.json()).toMatchObject({ success: true, reservationsDeleted: 1 });
            expect(error).toHaveBeenCalledWith(expect.stringContaining('non retenues'), expect.any(String));
        } finally {
            await run(`ALTER TABLE "Absente" RENAME TO "ScheduledAlert"`);
        }
    });
});

describe('N38 : réservation sans réponse', () => {
    const far = [`${day(20)}T08:00:00.000Z`, `${day(20)}T17:00:00.000Z`] as const;
    const pending = (id: string, over: Parameters<typeof reservation>[3] = {}, dates: readonly [string, string] = far) =>
        reservation(id, dates[0], dates[1], { status: 'PENDING', ...over });

    beforeEach(async () => {
        await member('max', ['CHVL']);
        for (const [id, role] of [['adm', 'ADMIN'], ['cad', 'CADRE'], ['pre', 'PRESIDENT'], ['veh', 'RESP_VEHICULE']]) await member(id, [role]);
        await member('ailleurs', ['ADMIN'], B);
    });
    const VALIDATORS = ['adm', 'cad', 'pre', 'veh'];

    it('après 48 heures, une seule fois, aux valideurs de l\'UL', async () => {
        await pending('r', { createdAt: `${D} 06:30:00` });
        await check(day(1));
        await check(day(2));
        expect(await who()).toEqual([]);
        await check(day(3));
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(VALIDATORS);
        expect(list[0]).toMatchObject({
            url: '/vehicles/VL%2018',
            message: 'La demande de réservation de VL 18, du 30/01/2027 au 30/01/2027, attend toujours une validation.',
        });
        for (const n of [3, 4, 18, 19]) await check(day(n));
        expect(await who()).toEqual([]);
    });

    it('commence demain : sans attendre 48 heures ; commencée ou validée : rien', async () => {
        await pending('demain', { createdAt: `${D} 05:00:00` }, [`${day(1)}T08:00:00.000Z`, `${day(1)}T10:00:00.000Z`]);
        await check(D);
        expect(await who()).toEqual(VALIDATORS);
        await run(`DELETE FROM "Reservation"`);
        await pending('commencee', {}, [`${D}T05:00:00.000Z`, `${D}T10:00:00.000Z`]);
        await reservation('validee', far[0], far[1]);
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('une série et une demande simple du même véhicule : un seul message', async () => {
        for (const [i, n] of [10, 17, 24].entries()) {
            await pending(`s${i}`, { group: 'g' }, [`${day(n)}T08:00:00.000Z`, `${day(n)}T10:00:00.000Z`]);
        }
        await pending('seule');
        await check(D);
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(VALIDATORS);
        expect(list[0].message).toContain('2 demandes de réservation de VL 18');
        expect(list[0].message).toContain('du 20/01/2027 au 03/02/2027 (3 créneaux)');
        expect(await keys('reservation-waiting:')).toHaveLength(2);
        await check(day(12));
        expect(await who()).toEqual([]);
    });

    it('dates changées : l\'attente repart de ce moment, avec un nouveau rappel', async () => {
        await pending('r');
        await check(D);
        expect(await who()).toEqual(VALIDATORS);
        as('max', ['CHVL']);
        vi.setSystemTime(new Date(`${D}T10:00:00Z`));
        const res = await patchReservation(json('PATCH', { startTime: `${day(25)}T08:00:00.000Z`, endTime: `${day(25)}T17:00:00.000Z` }), { params: Promise.resolve({ id: 'r' }) });
        expect(res.status).toBe(200);
        await received();
        await check(day(2));
        expect(await who()).toEqual([]);
        await check(day(3));
        expect(await who()).toEqual(VALIDATORS);
        await run(`UPDATE "Reservation" SET status = 'VALIDATED'`);
        await check(day(4));
        expect(await keys('reservation-since:')).toEqual([]);
    });
});

describe('N39 : note de frais en attente', () => {
    beforeEach(async () => {
        await member('ben', ['CHVL']);
        await member('res', ['RESPO']);
        await member('pre', ['PRESIDENT']);
        await member('tre', ['TRESORIER']);
        await member('adm', ['ADMIN']);
    });
    const note = async (id: string, submitted: number, userId = 'ben', workflowVersion = 2, ulId = A) => {
        await seedExpenseReport({ id, userId, ulId, submittedAt: `${day(submitted)}T10:00:00.000Z` });
        await run(`UPDATE "ExpenseReport" SET workflowVersion = ? WHERE id = ?`, workflowVersion, id);
    };

    it('au septième jour de chaque étape, à ses seuls acteurs', async () => {
        await note('n', 0);
        const timeline: Record<number, string[]> = {};
        for (let n = 5; n <= 30; n++) {
            if (n === 10) await run(`UPDATE "ExpenseReport" SET status = 'valide_respo', respoValidatedAt = ?`, `${day(9)}T10:00:00.000Z`);
            if (n === 20) await run(`UPDATE "ExpenseReport" SET status = 'en_attente_paiement', validatedAt = ?`, `${day(19)}T10:00:00.000Z`);
            await check(day(n));
            const ids = await who();
            if (ids.length) timeline[n] = ids;
        }
        expect(timeline).toEqual({ 7: ['pre', 'res'], 16: ['pre'], 26: ['tre'] });
    });

    it('un message par personne, avec son compte ; jamais l\'auteur ; ancien circuit sans responsable d\'activité', async () => {
        await note('a', -10);
        await note('b', -9, 'pre');
        await note('ancienne', -30, 'ben', 1);
        await check(D);
        const list = await received();
        expect(list.map(n => [n.userId, n.message])).toEqual([
            ['pre', '2 notes de frais attendent votre validation depuis au moins 7 jours.'],
            ['res', '2 notes de frais attendent votre validation depuis au moins 7 jours.'],
        ]);
        expect(list[0].url).toBe('/expenses');
        await check(D);
        expect(await who()).toEqual([]);
    });

    it('mail : au responsable d\'activité, pas au président, qui garde sa notification', async () => {
        await note('n', -10);
        await check(D);
        expect(await who()).toEqual(['pre', 'res']);
        expect(vi.mocked(notifyUsers).mock.calls.map(([call]) => call.mailUserIds)).toEqual([['res']]);
    });

    it('notes à payer sans trésorier : président et admins, une fois ; le trésorier nommé ensuite reçoit le rappel ordinaire', async () => {
        await run(`DELETE FROM "UserUL" WHERE userId = 'tre'`);
        await member('sup', ['SUPER_ADMIN']);
        await note('n', -20);
        await run(`UPDATE "ExpenseReport" SET status = 'en_attente_paiement', validatedAt = ?`, `${day(-10)}T10:00:00.000Z`);
        await check(D);
        const list = await received();
        expect(list.map(n => n.userId)).toEqual(['adm', 'pre']);
        expect(list[0]).toMatchObject({ title: 'Note de frais en attente : trésorier à définir', url: '/users' });
        await check(day(1));
        expect(await who()).toEqual([]);
        await member('neuf', ['TRESORIER']);
        await check(day(2));
        expect(await who()).toEqual(['neuf']);
    });

    it('personne pour agir : rien n\'est marqué comme envoyé', async () => {
        await note('n', -10, 'pre', 1);
        await check(D);
        expect(await who()).toEqual([]);
        expect(await keys('expense-waiting:')).toEqual([]);
    });

    it('au-delà de la place du jour : le reste part le lendemain', async () => {
        for (let i = 0; i < DEFERRABLE_RECIPIENTS_PER_RUN; i++) await member(`p${i}`, ['PRESIDENT']);
        await member('pre-b', ['PRESIDENT'], B);
        // Sans responsable d'activité, le mail va aux présidents : ce sont eux qui prennent la place du jour.
        await run(`DELETE FROM "UserUL" WHERE userId = 'res'`);
        await note('vieille', -20);
        await note('recente', -10, 'ben', 2, B);
        await check(D);
        expect(await who()).not.toContain('pre-b');
        await check(day(1));
        expect(await who()).toEqual(['pre-b']);
    });
});

describe('isolement des étapes', () => {
    it('une étape en échec : 500, les autres partent, aucune purge', async () => {
        await member('lea', ['RESP_VEHICULE']);
        await task('t1', day(1), ['lea']);
        await run(`INSERT INTO "ScheduledAlert" ("key", "sentAt") VALUES ('vieux', '2020-01-01 00:00:00')`);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await run(`ALTER TABLE "ExpenseReport" RENAME TO "Absente"`);
        try {
            expect((await check(D)).status).toBe(500);
        } finally {
            await run(`ALTER TABLE "Absente" RENAME TO "ExpenseReport"`);
        }
        expect(await who()).toEqual(['lea']);
        expect(await keys('vieux')).toEqual(['vieux']);
        expect((await check(D)).status).toBe(200);
        expect(await keys('vieux')).toEqual([]);
    });

    it('purge : une clé de plus de 400 jours est gardée tant que sa note attend', async () => {
        await member('pre', ['PRESIDENT']);
        await member('ben', ['CHVL']);
        await seedExpenseReport({ id: 'n', userId: 'ben', ulId: A, submittedAt: `${day(-10)}T10:00:00.000Z` });
        await check(D);
        expect(await who()).toEqual(['pre']);
        await run(`UPDATE "ScheduledAlert" SET "sentAt" = '2020-01-01 00:00:00'`);
        await check(day(1));
        await check(day(2));
        expect(await who()).toEqual([]);
    });

    it('le mail part à chaque destinataire, neutre', async () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('VERCEL_ENV', 'production');
        vi.stubEnv('NEXT_PUBLIC_APP_ENV', '');
        vi.stubEnv('GMAIL_USER', 'appli@test.com');
        vi.stubEnv('GMAIL_APP_PASSWORD', 'secret-de-test');
        vi.stubEnv('AUTH_SECRET', 'secret-de-test');
        vi.stubEnv('CRON_SECRET', 'x');
        await member('lea', ['RESP_VEHICULE']);
        await task('t1', day(1), ['lea']);
        vi.setSystemTime(new Date(`${D}T06:00:00Z`));
        await morning(new Request('http://localhost/api/cron', { headers: { authorization: 'Bearer x' } }));
        for (const pendingTask of afterTasks.splice(0)) await pendingTask();
        expect(sendMail).toHaveBeenCalledTimes(1);
        const sent = JSON.stringify(sendMail.mock.calls[0][0]);
        expect(sent).toContain(mail('lea'));
        expect(sent).toContain('Une tâche du suivi technique qui vous est attribuée');
        expect(sent).not.toContain('Titre t1');
    });
});
