/**
 * Tests d'intégration — réservation créée ou modifiée par un tiers (N25 à N28, CAP-5).
 * `@/lib/push` n'est PAS mocké : on lit les lignes `Notification` et ce qui est confié au mail.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/mail/send', () => ({ scheduleNotificationMail: vi.fn(async () => undefined) }));

import { POST } from '@/app/api/vehicles/[id]/reservations/route';
import { PATCH } from '@/app/api/reservations/[id]/route';
import { auth } from '@/auth';
import { scheduleNotificationMail } from '@/lib/mail/send';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';
import {
    db, seedDirectionTerritoriale, seedDtBackingUl, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL, seedVehicle,
} from './setup';

const UL = 'ul-paris-18';
const BACKING = 'ul-dt-dt-75';
const iso = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const OLD = { startTime: iso(48), endTime: iso(50) };
const NEW = { startTime: iso(72), endTime: iso(74) };
const REASON = 'Motif confidentiel';

const ASSIGNED = '📅 Réservation faite à votre nom';
const MODIFIED = '✏️ Réservation modifiée';
const WITHDRAWN = '↩️ Réservation retirée';
const REVALIDATE = '📋 Réservation à revalider';

/** Titres reçus par compte, toutes notifications confondues. */
async function received(): Promise<Record<string, string[]>> {
    const rows = (await db.execute(`SELECT userId, title FROM "Notification"`)).rows;
    const byUser: Record<string, string[]> = {};
    for (const row of rows) (byUser[row.userId as string] ??= []).push(row.title as string);
    return byUser;
}
const messageFor = async (userId: string) =>
    String((await db.execute({ sql: `SELECT message FROM "Notification" WHERE userId = ?`, args: [userId] })).rows[0]?.message);
const mails = () => vi.mocked(scheduleNotificationMail).mock.calls.map(([call]) => call);

function as(id: string, roles: string[], ulId = UL, dtUlIds?: string[]) {
    vi.mocked(auth).mockResolvedValue({
        user: { id, email: `${id}@dev.local`, name: `Nom ${id}`, roles, ulId, ...(dtUlIds ? { dtUlIds, dtId: 'dt-dt-75' } : {}) },
    } as never);
}
async function person(id: string, roles: string[], ulId = UL) {
    await seedUser({ id, email: `${id}@dev.local`, name: `Nom ${id}` });
    for (const role of roles) await seedUserRole(id, role);
    await seedUserUL({ userId: id, ulId, roles });
}
async function seedReservation(driver: string | null, { status = 'VALIDATED', vehicleId = 'VL001', dates = OLD } = {}) {
    await db.execute({
        sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, reason, status) VALUES ('r1',?,?,?,?,?,?,?)`,
        args: [vehicleId, `${driver ?? 'admin'}@dev.local`, driver ? `Nom ${driver}` : UNASSIGNED_DRIVER_NAME, dates.startTime, dates.endTime, 'Poste', status],
    });
}
const json = (method: string, body: object) => new Request('http://localhost/api', {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const patch = (body: object) => PATCH(json('PATCH', body), { params: Promise.resolve({ id: 'r1' }) });
const create = (body: object, vehicleId = 'VL001') => POST(json('POST', body), { params: Promise.resolve({ id: vehicleId }) });
const series = (extra: object = {}) => ({
    recurrence: {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: '09:00', endHour: '11:00',
        firstOccurrenceDate: iso(48).slice(0, 10), recurrenceEndDate: iso(120).slice(0, 10), reason: REASON, ...extra,
    },
});

let errorSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
    vi.mocked(scheduleNotificationMail).mockClear();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await seedRoles();
    await seedUniteLocale({ id: UL });
    await seedVehicle({ id: 'VL001', name: 'VL 186' });
    await person('driver', ['CHVL']);
    await person('other', ['CHVL']);
    await person('admin', ['ADMIN', 'CHVL']);
    await person('pres', ['PRESIDENT']);
    await person('cadre', ['CADRE']);
    await person('respveh', ['RESP_VEHICULE']);
    as('admin', ['ADMIN', 'CHVL']);
});
afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
});

/** Valideurs prévenus par N28 quand `admin` est l'auteur. */
const VALIDATORS = { pres: [REVALIDATE], cadre: [REVALIDATE], respveh: [REVALIDATE] };

describe('création par un responsable', () => {
    it('pour un chauffeur : une notification, sur les trois canaux, sans demande aux valideurs', async () => {
        const res = await create({ ...OLD, reason: REASON, onBehalfOfUserId: 'driver' });
        expect(res.status).toBe(201);
        expect(await received()).toEqual({ driver: [ASSIGNED] });
        expect(await messageFor('driver')).toMatch(/^Une réservation de VL 186 du .* a été faite à votre nom\. Elle est validée\.$/);
        expect(mails()).toEqual([expect.objectContaining({
            userIds: ['driver'], ulId: UL, url: '/vehicles/VL%20186',
            mail: { kind: 'reservation-assigned', vehicle: 'VL 186', start: new Date(OLD.startTime), end: new Date(OLD.endTime), state: 'validated' },
        })]);
    });

    it('série : une seule notification, avec le nombre de créneaux créés', async () => {
        const res = await create(series({ onBehalfOfUserId: 'driver' }));
        const { created } = await res.json();
        expect(created).toBeGreaterThan(1);
        expect(await received()).toEqual({ driver: [ASSIGNED] });
        expect(await messageFor('driver')).toContain(`(${created} créneaux)`);
        const [{ mail }] = mails();
        expect(mail).toMatchObject({ kind: 'recurrence-assigned', slots: created, state: 'validated' });
        const bounds = (await db.execute(`SELECT MIN(startTime) AS s, MAX(endTime) AS e FROM "Reservation"`)).rows[0];
        expect(mail).toMatchObject({ start: new Date(bounds.s as string), end: new Date(bounds.e as string) });
    });

    it.each([
        ['pour soi', {}],
        ['pour soi, désigné explicitement', { onBehalfOfUserId: 'admin' }],
        ['« Chauffeur non décidé »', { isUnassignedDriver: true }],
    ])('%s : personne, réservation simple ou série', async (_label, driver) => {
        expect((await create({ ...OLD, ...driver })).status).toBe(201);
        expect((await create(series(driver))).status).toBe(201);
        expect(await received()).toEqual({});
    });

    it('demande en attente d\'un chauffeur pour lui-même : N1 seulement ; pour autrui : refusée', async () => {
        as('driver', ['CHVL']);
        expect((await create({ ...NEW, onBehalfOfUserId: 'other' })).status).toBe(403);
        expect((await create(series({ onBehalfOfUserId: 'other' }))).status).toBe(403);
        expect(await received()).toEqual({});
        expect((await create(OLD)).status).toBe(201);
        const got = await received();
        expect(Object.keys(got).sort()).toEqual(['admin', 'cadre', 'pres', 'respveh']);
        expect(Object.values(got).every(titles => titles.length === 1 && titles[0].includes('Nouvelle demande'))).toBe(true);
    });
});

describe('modification', () => {
    it.each<[string, string | null, object, Record<string, string[]>]>([
        ['dates', 'driver', NEW, { driver: [MODIFIED], ...VALIDATORS }],
        ['motif', 'driver', { reason: REASON }, { driver: [MODIFIED] }],
        ['dates et motif', 'driver', { ...NEW, reason: REASON }, { driver: [MODIFIED], ...VALIDATORS }],
        ['chauffeur remplacé', 'driver', { onBehalfOfUserId: 'other' }, { other: [ASSIGNED], driver: [WITHDRAWN] }],
        ['chauffeur, dates et motif', 'driver', { ...NEW, reason: REASON, onBehalfOfUserId: 'other' }, { other: [ASSIGNED], driver: [WITHDRAWN], ...VALIDATORS }],
        ['chauffeur retiré', 'driver', { isUnassignedDriver: true }, { driver: [WITHDRAWN] }],
        ['chauffeur retiré et dates', 'driver', { ...NEW, onBehalfOfUserId: 'UNASSIGNED' }, { driver: [WITHDRAWN], ...VALIDATORS }],
        ['pris par l\'auteur', 'driver', { onBehalfOfUserId: 'SELF' }, { driver: [WITHDRAWN] }],
        ['chauffeur désigné', null, { onBehalfOfUserId: 'driver' }, { driver: [ASSIGNED] }],
        ['non décidé : motif', null, { reason: REASON }, {}],
        ['non décidé : dates', null, NEW, VALIDATORS],
        ['mêmes valeurs renvoyées', 'driver', { ...OLD, reason: 'Poste', onBehalfOfUserId: 'driver' }, {}],
        ['chauffeur aussi valideur, dates', 'pres', NEW, { pres: [MODIFIED], cadre: [REVALIDATE], respveh: [REVALIDATE] }],
        ['ancien et nouveau chauffeurs valideurs, dates', 'pres', { ...NEW, onBehalfOfUserId: 'cadre' }, { pres: [WITHDRAWN], cadre: [ASSIGNED], respveh: [REVALIDATE] }],
    ])('%s : au plus une notification par personne', async (_label, driver, body, expected) => {
        await seedReservation(driver);
        expect((await patch(body)).status).toBe(200);
        expect(await received()).toEqual(expected);
        // Mail neutre : ni nom, ni adresse, ni motif dans ce que la route transmet.
        const notices = JSON.stringify(mails().map(call => call.mail));
        for (const forbidden of ['Nom ', '@', REASON, 'Poste']) expect(notices).not.toContain(forbidden);
        // « À revalider » ne part par mail qu'au responsable véhicule ; un chauffeur reçoit toujours le sien.
        const mailed = Object.keys(expected).filter(id => id === 'respveh' || expected[id].some(title => title !== REVALIDATE));
        expect(mails().flatMap(call => call.userIds).sort()).toEqual(mailed.sort());
    });

    it('par le chauffeur : rien pour lui, valideurs prévenus si les dates changent', async () => {
        await seedReservation('driver');
        as('driver', ['CHVL']);
        await patch({ reason: REASON });
        expect(await received()).toEqual({});
        await patch(NEW);
        expect(await received()).toEqual({ admin: [REVALIDATE], ...VALIDATORS });
    });

    it('valideur modifiant sa propre réservation : exclu, les autres sont prévenus', async () => {
        await seedReservation('admin');
        await patch(NEW);
        expect(await received()).toEqual(VALIDATORS);
    });

    it('annonce l\'état réel : repassée en attente, encore en attente ou validée', async () => {
        await seedReservation('driver');
        await patch(NEW);
        expect(await messageFor('driver')).toMatch(/^Les dates de votre réservation de VL 186 ont été modifiées : elle va désormais du .+ à \d\d:\d\d au .+ à \d\d:\d\d\. Elle est repassée en attente de validation\.$/);
        expect(mails()[0].mail).toMatchObject({ kind: 'reservation-modified', state: 'reopened', start: new Date(NEW.startTime) });

        // Déjà en attente : nouvelle modification de dates, sans nouvelle demande aux valideurs.
        await db.execute(`DELETE FROM "Notification"`);
        await patch({ ...OLD, reason: REASON });
        expect(await received()).toEqual({ driver: [MODIFIED] });
        expect(await messageFor('driver')).toMatch(/^Les dates et le motif .* ont été modifiés : .* Elle est en attente de validation\.$/);

        await db.execute(`DELETE FROM "Notification"`);
        await db.execute(`UPDATE "Reservation" SET status = 'VALIDATED'`);
        await patch({ reason: 'Autre' });
        expect(await messageFor('driver')).toMatch(/^Le motif de votre réservation de VL 186 du .* a été modifié\. Elle est validée\.$/);
    });

    it('chauffeur désigné sur une réservation en attente : jamais annoncée validée ; l\'ancien voit ses dates', async () => {
        await seedReservation('driver');
        await patch({ ...NEW, onBehalfOfUserId: 'other' });
        expect(await messageFor('other')).toMatch(/Elle est en attente de validation\.$/);
        const byKind = Object.fromEntries(mails().map(({ mail }) => [mail.kind, mail]));
        expect(byKind['reservation-assigned']).toMatchObject({ state: 'pending', start: new Date(NEW.startTime) });
        expect(byKind['reservation-withdrawn']).toMatchObject({ start: new Date(OLD.startTime), end: new Date(OLD.endTime) });
    });

    it('réservation terminée : personne', async () => {
        await seedReservation('driver', { dates: { startTime: iso(-5), endTime: iso(-3) } });
        expect((await patch({ reason: REASON, onBehalfOfUserId: 'other' })).status).toBe(200);
        expect(await received()).toEqual({});
    });

    it('modification refusée : personne', async () => {
        await seedReservation('driver');
        expect((await patch({ startTime: NEW.endTime, endTime: NEW.startTime })).status).toBe(400);
        expect((await patch({ ...NEW, onBehalfOfUserId: 'inconnu' })).status).toBe(404);
        expect(await received()).toEqual({});
    });

    it('chauffeur sans compte : ignoré sans erreur, les autres sont prévenus', async () => {
        await seedReservation('parti');
        expect((await patch({ ...NEW, onBehalfOfUserId: 'other' })).status).toBe(200);
        expect(await received()).toEqual({ other: [ASSIGNED], ...VALIDATORS });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('échec de notification : réponse et écriture inchangées', async () => {
        await seedReservation('driver');
        vi.mocked(scheduleNotificationMail).mockRejectedValue(new Error('panne'));
        const res = await patch(NEW);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, status: 'PENDING' });
        expect((await create({ startTime: iso(100), endTime: iso(102), onBehalfOfUserId: 'driver' })).status).toBe(201);
        vi.mocked(scheduleNotificationMail).mockReset();
    });
});

describe('véhicule propre d\'une DT', () => {
    beforeEach(async () => {
        await seedRoles(['DT']);
        await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
        await seedDtBackingUl('dt-dt-75');
        await seedUniteLocale({ id: 'ul-b', name: 'UL B', slug: 'ul-b', dtId: 'dt-dt-75' });
        await seedVehicle({ id: 'DTV', name: 'DT VL', type: 'VL', plate: 'DT-001-VL', ulId: BACKING });
        await person('dt1', ['DT'], 'ul-b');
        await person('dt2', ['DT'], 'ul-b');
    });

    it('un porteur DT change les dates : le chauffeur dans son UL, les autres porteurs DT sous l\'UL d\'appui', async () => {
        await seedReservation('driver', { vehicleId: 'DTV' });
        as('dt1', ['DT'], BACKING, ['ul-b', BACKING]);
        expect((await patch(NEW)).status).toBe(200);
        expect(await received()).toEqual({ driver: [MODIFIED], dt2: [REVALIDATE] });
        const stored = (await db.execute(`SELECT userId, ulId FROM "Notification" ORDER BY userId`)).rows.map(r => [r.userId, r.ulId]);
        expect(stored).toEqual([['driver', UL], ['dt2', BACKING]]);
    });

    it('un porteur DT réserve pour un chauffeur ; le chauffeur change ses dates : tous les porteurs DT', async () => {
        as('dt1', ['DT'], BACKING, ['ul-b', BACKING]);
        expect((await create({ ...NEW, onBehalfOfUserId: 'driver' }, 'DTV')).status).toBe(201);
        expect(await received()).toEqual({ driver: [ASSIGNED] });

        await db.execute(`DELETE FROM "Notification"`);
        await db.execute(`UPDATE "Reservation" SET id = 'r1'`);
        as('driver', ['CHVL']);
        expect((await patch(OLD)).status).toBe(200);
        expect(await received()).toEqual({ dt1: [REVALIDATE], dt2: [REVALIDATE] });
    });
});
