/**
 * Rappels et retards du matin (N35 à N40 du catalogue, serveur uniquement), appelés par
 * `/api/cron/daily-alerts`. Règles et clés : `reminders.ts` ; repères posés ailleurs : `markers.ts`.
 *
 * Chaque rappel est réservé par une requête qui revérifie sa condition : rien ne part si l'action a
 * été faite entre-temps. Les étapes sont isolées, et dans chacune un envoi raté n'arrête pas les autres.
 */
import { db } from '@/lib/db';
import { HOME_INACTIVE_SQL, NOT_GLOBALLY_INACTIVE_SQL } from '@/lib/blockedAccounts';
import { findTreasurerNaming, USERS_URL } from '@/lib/expenses/missingTreasurer';
import { CONTROLS_TAB_URL, type ControlType } from '@/lib/fleetTracking/controls';
import { loadUlControls } from '@/lib/fleetTracking/controlsStore';
import { TASKS_TAB_URL, taskDeepLink } from '@/lib/fleetTracking/tasks';
import { parisDay } from '@/lib/maintenanceUtils';
import { resolveNotice, type MailNotice } from '@/lib/mail/notices';
import { RESERVATION_VALIDATOR_ROLES } from '@/lib/reservationNotifications';
import { ROLES } from '@/lib/roles';
import { getErrorMessage } from '@/lib/utils/error';
import { addDays } from './detect';
import { HELD_RESERVATIONS_SQL, RESERVATION_SINCE_PREFIX, TRIP_RETURN_PREFIX, tripReturnPrefix } from './markers';
import {
    appointmentKey,
    buildTasksMessage,
    expenseStep,
    notReturnedKey,
    notReturnedPrefix,
    overdueReturn,
    parseDbDate,
    taskDueKey,
    toPendingRequests,
    type ExpenseStep,
    type PendingRequest,
    type PendingReservation,
} from './reminders';
import { deleteKeys, sendOnce } from './store';

/**
 * Destinataires prévenus par mail et par passage pour ce qui peut attendre (demandes de réservation non imminentes,
 * notes de frais) : le surplus part les jours suivants. Avec les rappels des papiers (300), le premier
 * passage reste sous la limite de Gmail (environ 500 mails par jour).
 */
export const DEFERRABLE_RECIPIENTS_PER_RUN = 100;

/** Repli des routes pour une ligne sans UL. */
const DEFAULT_UL_ID = 'ul-paris-18';

export interface RemindersCheck {
    /** Clés dont la condition est toujours vraie, à ne pas purger. */
    activeKeys: Set<string>;
    /** `false` si une étape a échoué : `activeKeys` est alors incomplet. */
    complete: boolean;
    recipients: number;
    /** Envois reportés au contrôle suivant, faute de place. */
    postponed: number;
}

interface Run {
    now: Date;
    today: string;
    tomorrow: string;
    sentKeys: ReadonlySet<string>;
    result: RemindersCheck;
    /** Place restante pour ce qui peut attendre. */
    room: number;
}

async function isolated(label: string, task: () => Promise<unknown>): Promise<boolean> {
    try {
        await task();
        return true;
    } catch (e: unknown) {
        console.error(`[daily-alerts] ${label} :`, getErrorMessage(e));
        return false;
    }
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
    const groups = new Map<string, T[]>();
    for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
    return groups;
}

/** Même texte neutre dans l'appli, le push et le mail, sauf `message` fourni. */
async function notify(
    userIds: string[], mail: MailNotice, url: string, ulId: string,
    { message, mailUserIds }: { message?: string; mailUserIds?: string[] } = {},
): Promise<boolean> {
    const { subject, sentence } = resolveNotice(mail);
    const { notifyUsers } = await import('@/lib/push');
    return notifyUsers({ userIds, mailUserIds, title: subject, message: message ?? sentence, mail, url, ulId });
}

// ── N35 ──────────────────────────────────────────────────────────

const ACTIVE_ACCOUNT_SQL = `${NOT_GLOBALLY_INACTIVE_SQL} AND NOT ${HOME_INACTIVE_SQL}`;

/**
 * Tâches non terminées dues le jour donné et leurs assignés actifs. Une tâche de rendez-vous dont
 * l'échéance a été effacée prend la date du rendez-vous : N36 se tait pour elle.
 */
const DUE_TASKS_SQL = `
    FROM "FleetTask" t
    JOIN "FleetTaskAssignee" a ON a.taskId = t.id
    JOIN "User" u ON u.id = a.userId
    WHERE t.status != 'DONE' AND ${ACTIVE_ACCOUNT_SQL}
      AND COALESCE(NULLIF(substr(t.dueDate, 1, 10), ''),
          (SELECT MIN(substr(ap.appointmentDate, 1, 10)) FROM "FleetControlAppointment" ap WHERE ap.taskId = t.id)) = ?`;

/** N35 : un message par assigné et par UL, la veille de l'échéance. */
async function remindTasks({ tomorrow, sentKeys, result }: Run): Promise<void> {
    const res = await db.execute({
        sql: `SELECT t.id, t.title, t.ulId, a.userId ${DUE_TASKS_SQL} ORDER BY t.createdAt, t.id`,
        args: [tomorrow],
    });
    const tasks = res.rows.map(row => ({
        id: String(row.id),
        title: String(row.title),
        ulId: String(row.ulId),
        userId: String(row.userId),
        key: taskDueKey(String(row.id), tomorrow, String(row.userId)),
    }));
    tasks.forEach(task => result.activeKeys.add(task.key));

    for (const group of groupBy(tasks.filter(task => !sentKeys.has(task.key)), task => `${task.ulId}:${task.userId}`).values()) {
        await isolated('rappel de tâche non envoyé', async () => {
            const { userId, ulId } = group[0];
            const claims = group.map(task => ({
                key: task.key,
                condition: `SELECT 1 ${DUE_TASKS_SQL} AND t.id = ? AND a.userId = ?`,
                args: [tomorrow, task.id, userId],
            }));
            const sent = await sendOnce(claims, claimed => {
                const mine = group.filter(task => claimed.has(task.key));
                return notify(
                    [userId],
                    { kind: 'task-due-tomorrow', count: mine.length, dueDate: tomorrow },
                    mine.length === 1 ? taskDeepLink(mine[0].id) : TASKS_TAB_URL,
                    ulId,
                    { message: buildTasksMessage(mine.map(task => task.title), tomorrow) },
                );
            });
            if (sent) result.recipients++;
        });
    }
}

// ── N36 ──────────────────────────────────────────────────────────

/**
 * Rendez-vous du jour donné. Une tâche liée terminée, ou qui a un assigné actif, les tait quelle que soit
 * son échéance : l'assigné est prévenu par N35. L'UL prévenue est celle des résumés de contrôles.
 */
const APPOINTMENTS_SQL = `
    FROM "FleetControlAppointment" ap
    JOIN "Vehicle" v ON v.id = ap.vehicleId
    LEFT JOIN "UniteLocale" assigned ON assigned.id = v.assignedUlId
    WHERE substr(ap.appointmentDate, 1, 10) = ?
      AND COALESCE(assigned.id, v.ulId, 'default') != 'default'
      AND NOT EXISTS (
          SELECT 1 FROM "FleetTask" t
          WHERE t.id = ap.taskId AND t.ulId IN (v.ulId, v.assignedUlId)
            AND (t.status = 'DONE' OR EXISTS (
                SELECT 1 FROM "FleetTaskAssignee" a JOIN "User" u ON u.id = a.userId
                WHERE a.taskId = t.id AND ${ACTIVE_ACCOUNT_SQL})))`;

/** N36 : un message par UL, la veille. */
async function remindAppointments({ today, tomorrow, sentKeys, result }: Run): Promise<void> {
    const res = await db.execute({
        sql: `SELECT ap.id, ap.vehicleId, ap.controlType, v.name AS vehicle, COALESCE(assigned.id, v.ulId) AS ulId
              ${APPOINTMENTS_SQL} ORDER BY v.name COLLATE NOCASE, ap.controlType`,
        args: [tomorrow],
    });
    const appointments = res.rows.map(row => ({
        id: String(row.id),
        vehicleId: String(row.vehicleId),
        controlType: String(row.controlType) as ControlType,
        vehicle: String(row.vehicle),
        ulId: String(row.ulId),
        key: appointmentKey(String(row.vehicleId), String(row.controlType), tomorrow),
    }));
    appointments.forEach(appointment => result.activeKeys.add(appointment.key));

    for (const [ulId, group] of groupBy(appointments.filter(a => !sentKeys.has(a.key)), a => a.ulId)) {
        await isolated('rappel de rendez-vous non envoyé', async () => {
            const { findMailRecipients, findRoleRecipients, sendPushNotification } = await import('@/lib/push');
            const roles = [ROLES.ADMIN, ROLES.RESP_VEHICULE];
            if ((await findRoleRecipients(roles, ulId)).length === 0
                && (await findMailRecipients('appointment-tomorrow', roles, ulId)).length === 0) return;
            // Un contrôle qui n'est plus suivi garde son rendez-vous en base, mais l'onglet ne le montre plus.
            const shown = new Set((await loadUlControls(ulId, today)).flatMap(row => (row.appointment ? [row.appointment.id] : [])));
            const claims = group.filter(a => shown.has(a.id)).map(a => ({
                key: a.key,
                condition: `SELECT 1 ${APPOINTMENTS_SQL} AND ap.id = ?`,
                args: [tomorrow, a.id],
            }));
            const sent = await sendOnce(claims, claimed => {
                const mail: MailNotice = {
                    kind: 'appointment-tomorrow',
                    date: tomorrow,
                    appointments: group.filter(a => claimed.has(a.key)).map(({ vehicle, controlType }) => ({ vehicle, controlType })),
                };
                const { subject, sentence } = resolveNotice(mail);
                return sendPushNotification({
                    roles,
                    headings: { fr: subject, en: subject },
                    contents: { fr: sentence, en: sentence },
                    mail,
                    url: CONTROLS_TAB_URL,
                    ulId,
                });
            });
            if (sent) result.recipients++;
        });
    }
}

// ── N37 ──────────────────────────────────────────────────────────

/** N37 : un message par sortie dont la réservation est terminée, au conducteur et aux responsables véhicule. */
async function remindReturns({ now, sentKeys, result }: Run): Promise<void> {
    // Une seule lecture cohérente : un repère vu sans sa sortie en cours est périmé.
    const [tripsRes, slotsRes, markersRes] = await db.batch([
        `SELECT t.id, t.driverId, v.name AS vehicle, v.ulId FROM "Trip" t JOIN "Vehicle" v ON v.id = t.vehicleId
         WHERE t.checkInAt IS NULL AND t.driverId IS NOT NULL`,
        `SELECT t.id AS tripId, r.startTime, r.endTime ${HELD_RESERVATIONS_SQL}`,
        { sql: `SELECT "key" FROM "ScheduledAlert" WHERE "key" LIKE ?`, args: [`${TRIP_RETURN_PREFIX}%`] },
    ], 'read');
    const markers = markersRes.rows.map(row => String(row.key));
    const openTrips = new Set(tripsRes.rows.map(row => String(row.id)));
    await deleteKeys(markers.filter(key => !openTrips.has(key.slice(TRIP_RETURN_PREFIX.length).split(':')[0])));

    const slotsByTrip = groupBy(slotsRes.rows.flatMap(row => {
        const start = parseDbDate(row.startTime);
        const end = parseDbDate(row.endTime);
        return start && end ? [{ tripId: String(row.tripId), start, end }] : [];
    }), slot => slot.tripId);

    // Toutes les clés à garder d'abord : un envoi raté ne doit pas en laisser de côté.
    const trips = tripsRes.rows.map(row => {
        const id = String(row.id);
        const driverId = String(row.driverId);
        const prefix = tripReturnPrefix(id, driverId);
        const mine = markers.filter(key => key.startsWith(prefix));
        mine.forEach(key => result.activeKeys.add(key));
        sentKeys.forEach(key => { if (key.startsWith(notReturnedPrefix(id))) result.activeKeys.add(key); });
        const ends = mine.flatMap(key => parseDbDate(key.slice(prefix.length)) ?? []);
        return {
            id, driverId, vehicle: String(row.vehicle), ulId: String(row.ulId || DEFAULT_UL_ID),
            end: overdueReturn(ends, slotsByTrip.get(id) ?? [], now),
        };
    });

    for (const { id, driverId, vehicle, ulId, end } of trips) {
        if (!end || sentKeys.has(notReturnedKey(id, end))) continue;
        await isolated('rappel de retour non envoyé', async () => {
            const { sendPushNotification } = await import('@/lib/push');
            const mail: MailNotice = { kind: 'vehicle-not-returned', vehicle, end };
            const { subject, sentence } = resolveNotice(mail);
            const sent = await sendOnce([{
                key: notReturnedKey(id, end),
                condition: `SELECT 1 FROM "Trip" WHERE id = ? AND driverId = ? AND checkInAt IS NULL`,
                args: [id, driverId],
            }], () => sendPushNotification({
                roles: [ROLES.RESP_VEHICULE],
                userIds: [driverId],
                headings: { fr: subject, en: subject },
                contents: { fr: sentence, en: sentence },
                mail,
                url: `/vehicles/${encodeURIComponent(vehicle)}`,
                ulId,
            }));
            if (sent) result.recipients++;
        });
    }
}

// ── N38 ──────────────────────────────────────────────────────────

/**
 * N38 : un message par véhicule, qui réunit ses demandes sans réponse. Pas de résumé par UL : aucun
 * écran ne liste les demandes de plusieurs véhicules, et le lien doit mener à la validation.
 */
async function remindReservations(run: Run): Promise<void> {
    const { now, sentKeys, result } = run;
    const nowIso = now.toISOString();
    const [pendingRes, markersRes] = await db.batch([
        {
            sql: `SELECT r.id, r.vehicleId, r.recurrenceGroupId, r.createdAt, r.startTime, r.endTime, v.name AS vehicle, v.ulId
                  FROM "Reservation" r JOIN "Vehicle" v ON v.id = r.vehicleId
                  WHERE r.status = 'PENDING' AND julianday(r.startTime) > julianday(?)
                  ORDER BY julianday(r.startTime), r.id`,
            args: [nowIso],
        },
        { sql: `SELECT "key" FROM "ScheduledAlert" WHERE "key" LIKE ? ORDER BY "key"`, args: [`${RESERVATION_SINCE_PREFIX}%`] },
    ], 'read');

    // Triés par instant : le dernier changement de dates l'emporte.
    const reopened = new Map<string, Date>();
    const pendingIds = new Set(pendingRes.rows.map(row => String(row.id)));
    const stale: string[] = [];
    for (const row of markersRes.rows) {
        const key = String(row.key);
        const [id, ...instant] = key.slice(RESERVATION_SINCE_PREFIX.length).split(':');
        const since = parseDbDate(instant.join(':'));
        if (!since || !pendingIds.has(id)) {
            stale.push(key);
            continue;
        }
        reopened.set(id, since);
        result.activeKeys.add(key);
    }
    await deleteKeys(stale);

    const vehicles = Array.from(groupBy(pendingRes.rows as unknown as Record<string, unknown>[], row => String(row.vehicleId)).values(), rows => {
        const pending = rows.flatMap((row): PendingReservation[] => {
            const start = parseDbDate(row.startTime);
            const end = parseDbDate(row.endTime);
            return start && end ? [{
                id: String(row.id),
                groupId: row.recurrenceGroupId ? String(row.recurrenceGroupId) : null,
                createdAt: parseDbDate(row.createdAt),
                start,
                end,
            }] : [];
        });
        const requests = toPendingRequests(pending, reopened, now);
        requests.forEach(request => result.activeKeys.add(request.key));
        return {
            vehicle: String(rows[0].vehicle),
            ulId: String(rows[0].ulId || DEFAULT_UL_ID),
            requests: requests.filter(request => request.due && !sentKeys.has(request.key)),
        };
    }).filter(({ requests }) => requests.length > 0);
    const isUrgent = ({ requests }: { requests: PendingRequest[] }) => requests.some(request => request.urgent);
    vehicles.sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)));

    for (const group of vehicles) {
        if (run.room <= 0 && !isUrgent(group)) {
            result.postponed++;
            continue;
        }
        await isolated('rappel de réservation non envoyé', async () => {
            const { findMailRecipients, findRoleRecipients } = await import('@/lib/push');
            const { vehicle, ulId, requests } = group;
            const recipients = await findRoleRecipients(RESERVATION_VALIDATOR_ROLES, ulId);
            if (recipients.length === 0) return;
            const mailUserIds = await findMailRecipients('reservation-waiting', RESERVATION_VALIDATOR_ROLES, ulId);
            const claims = requests.map(({ key, target }) => ({
                key,
                condition: `SELECT 1 FROM "Reservation" WHERE ${target.column} = ? AND status = 'PENDING' AND julianday(startTime) > julianday(?)`,
                args: [target.value, nowIso],
            }));
            const sent = await sendOnce(claims, claimed => notify(
                recipients,
                {
                    kind: 'reservation-waiting',
                    vehicle,
                    requests: requests.filter(r => claimed.has(r.key)).map(({ start, end, slots }) => ({ start, end, slots })),
                },
                `/vehicles/${encodeURIComponent(vehicle)}`,
                ulId,
                { mailUserIds },
            ));
            if (!sent) return;
            result.recipients += recipients.length;
            run.room -= mailUserIds.length;
        });
    }
}

// ── N39 ──────────────────────────────────────────────────────────

interface WaitingExpense extends ExpenseStep {
    id: string;
    status: string;
    authorId: string;
    ulId: string;
}

/** Destinataires réunis par contenu identique : chacun ne compte que les notes qu'il peut traiter, jamais la sienne. */
function shareExpenses(expenses: WaitingExpense[], actors: ReadonlyMap<string, string[]>): { userIds: string[]; toValidate: number; toPay: number }[] {
    const counts = new Map<string, { toValidate: number; toPay: number }>();
    for (const expense of expenses) {
        for (const userId of actors.get(expense.key) ?? []) {
            const count = counts.get(userId) ?? { toValidate: 0, toPay: 0 };
            count[expense.action]++;
            counts.set(userId, count);
        }
    }
    return Array.from(
        groupBy(Array.from(counts), ([, count]) => `${count.toValidate}:${count.toPay}`).values(),
        same => ({ userIds: same.map(([userId]) => userId), ...same[0][1] }),
    );
}

/** Clé à part : le trésorier nommé ensuite reçoit le rappel ordinaire. */
const noTreasurerKey = (stepKey: string) => `${stepKey}:no-treasurer`;

/** N40 : notes à payer d'une UL sans trésorier, un message au président et aux admins. */
async function remindMissingTreasurer(ulId: string, expenses: WaitingExpense[], { sentKeys, result, ...run }: Run): Promise<number> {
    const toPay = expenses.filter(e => e.action === 'toPay' && !sentKeys.has(noTreasurerKey(e.key)));
    if (toPay.length === 0 || run.room <= 0) return 0;
    const recipients = await findTreasurerNaming(ulId);
    if (!recipients?.length) return 0;
    const sent = await sendOnce(toPay.map(({ key, id, status }) => ({
        key: noTreasurerKey(key),
        condition: `SELECT 1 FROM "ExpenseReport" WHERE id = ? AND status = ?`,
        args: [id, status],
    })), claimed => notify(recipients, { kind: 'expense-waiting-no-treasurer', count: claimed.size }, USERS_URL, ulId));
    if (!sent) return 0;
    result.recipients += recipients.length;
    return recipients.length;
}

/** N39 : un message par personne et par UL, qui compte les notes en attente de son action. */
async function remindExpenses(run: Run): Promise<void> {
    const { today, sentKeys, result } = run;
    const res = await db.execute(`
        SELECT id, userId, status, workflowVersion, ulId, submittedAt, respoValidatedAt, validatedAt
        FROM "ExpenseReport" WHERE status IN ('soumis', 'valide_respo', 'en_attente_paiement')`);
    const waiting = res.rows.flatMap((row): WaitingExpense[] => {
        const step = expenseStep(row as unknown as Record<string, unknown>, today);
        if (!step) return [];
        result.activeKeys.add(step.key);
        if (step.action === 'toPay') result.activeKeys.add(noTreasurerKey(step.key));
        return [{ ...step, id: String(row.id), status: String(row.status), authorId: String(row.userId), ulId: String(row.ulId || DEFAULT_UL_ID) }];
    }).filter(expense => expense.due && !sentKeys.has(expense.key))
        .sort((a, b) => a.since.getTime() - b.since.getTime());

    for (const [ulId, expenses] of groupBy(waiting, expense => expense.ulId)) {
        if (run.room <= 0) {
            result.postponed++;
            continue;
        }
        await isolated('rappel de trésorier à définir non envoyé', async () => {
            run.room -= await remindMissingTreasurer(ulId, expenses, run);
        });
        await isolated('rappel de notes de frais non envoyé', async () => {
            const { findMailRecipients, findRoleRecipients } = await import('@/lib/push');
            const byRoles = new Map<string, string[]>();
            const actors = new Map<string, string[]>();
            const mailed = new Map<string, string[]>();
            for (const { key, roles, step, authorId } of expenses) {
                const holders = byRoles.get(roles.join()) ?? await findRoleRecipients(roles, ulId);
                byRoles.set(roles.join(), holders);
                const byMail = await findMailRecipients(step, roles, ulId, authorId);
                mailed.set(key, byMail);
                // Celui qui remplace un responsable absent est prévenu partout.
                actors.set(key, Array.from(new Set([...holders.filter(id => id !== authorId), ...byMail])));
            }
            // Personne pour agir : la note reste à signaler, le jour où l'UL aura un responsable.
            const claims = expenses.filter(expense => actors.get(expense.key)?.length).map(({ key, id, status }) => ({
                key,
                condition: `SELECT 1 FROM "ExpenseReport" WHERE id = ? AND status = ?`,
                args: [id, status],
            }));
            await sendOnce(claims, async claimed => {
                let delivered = 0;
                const mine = expenses.filter(e => claimed.has(e.key));
                const mailedNow = new Set(mine.flatMap(e => mailed.get(e.key) ?? []));
                for (const { userIds, toValidate, toPay } of shareExpenses(mine, actors)) {
                    const mailUserIds = userIds.filter(id => mailedNow.has(id));
                    if (!(await notify(userIds, { kind: 'expense-waiting', toValidate, toPay }, '/expenses', ulId, { mailUserIds }))) continue;
                    delivered += userIds.length;
                    run.room -= mailUserIds.length;
                }
                result.recipients += delivered;
                // Un envoi partiel ne se rejoue pas : ceux qui l'ont reçu l'auraient deux fois.
                return delivered > 0;
            });
        });
    }
}

/** Envoie les rappels du jour, du plus daté au moins pressé. Ne lève jamais. */
export async function sendReminders(now: Date, sentKeys: ReadonlySet<string>): Promise<RemindersCheck> {
    const today = parisDay(now);
    const run: Run = {
        now,
        today,
        tomorrow: addDays(today, 1),
        sentKeys,
        result: { activeKeys: new Set(), complete: true, recipients: 0, postponed: 0 },
        room: DEFERRABLE_RECIPIENTS_PER_RUN,
    };
    const steps: [string, (run: Run) => Promise<void>][] = [
        ['rappels des tâches impossibles', remindTasks],
        ['rappels des rendez-vous impossibles', remindAppointments],
        ['rappels des retours impossibles', remindReturns],
        ['rappels des réservations impossibles', remindReservations],
        ['rappels des notes de frais impossibles', remindExpenses],
    ];
    for (const [label, step] of steps) {
        if (!(await isolated(label, () => step(run)))) run.result.complete = false;
    }
    return run.result;
}
