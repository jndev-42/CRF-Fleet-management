/**
 * Notifications d'une réservation créée ou modifiée par un tiers (N25 à N28 du catalogue).
 *
 * Règles :
 * - une personne reçoit au plus une notification par action, jamais pour la sienne ;
 * - « Chauffeur non décidé » n'a pas de détenteur : personne n'est prévenu à ce titre ;
 * - une réservation terminée ne prévient personne, comme à l'annulation ;
 * - rien ici ne lève : une notification perdue ne change pas la réponse de la route.
 */
import { db } from '@/lib/db';
import { RESERVATION_STATE_TEXT, type ReservationState } from '@/lib/mail/notices';
import { isUnassignedDriverName } from '@/lib/reservationDriver';
import { ROLES } from '@/lib/roles';

/** Valideurs prévenus d'une demande (N1, N2) ou d'une réservation à revalider (N28). */
export const RESERVATION_VALIDATOR_ROLES: string[] = [ROLES.ADMIN, ROLES.PRESIDENT, ROLES.CADRE, ROLES.RESP_VEHICULE];

export interface ReservationSnapshot {
    start: Date;
    end: Date;
    reason: string | null;
    userEmail: string;
    userName: string;
    status: string;
}

/** Auteur de l'action (la session). */
export interface ReservationActor {
    id?: string;
    email?: string | null;
    name?: string | null;
}

export interface ReservationChanges {
    dates: boolean;
    reason: boolean;
}

/** Qui prévenir après une modification ; les e-mails désignent des chauffeurs. */
export interface ReservationUpdatePlan {
    /** N25 : chauffeur nouvellement désigné. */
    assigned: string | null;
    /** N26 : chauffeur inchangé, réservation modifiée. */
    modified: string | null;
    /** N27 : ancien chauffeur. */
    withdrawn: string | null;
    /** N28 : une réservation validée est repassée en attente. */
    revalidate: boolean;
    changes: ReservationChanges;
}

const normalize = (email: string | null | undefined) => (email ?? '').toLowerCase();

/** E-mail du chauffeur désigné, `null` pour « Chauffeur non décidé » (l'e-mail est alors celui du gestionnaire). */
function driverOf(r: Pick<ReservationSnapshot, 'userEmail' | 'userName'>): string | null {
    return isUnassignedDriverName(r.userName) || !r.userEmail ? null : r.userEmail;
}

/** Compare la réservation avant et après écriture, et décide qui prévenir. */
export function planReservationUpdate(
    before: ReservationSnapshot,
    after: ReservationSnapshot,
    actorEmail: string | null | undefined,
    now: Date = new Date(),
): ReservationUpdatePlan {
    const oldDriver = driverOf(before);
    const newDriver = driverOf(after);
    const driverChanged = normalize(oldDriver) !== normalize(newDriver);
    const changes: ReservationChanges = {
        dates: before.start.getTime() !== after.start.getTime() || before.end.getTime() !== after.end.getTime(),
        reason: (before.reason || null) !== (after.reason || null),
    };
    const thirdParty = (email: string | null) => (email && normalize(email) !== normalize(actorEmail) ? email : null);
    const wasUpcoming = before.end > now;
    const isUpcoming = after.end > now;

    return {
        assigned: driverChanged && isUpcoming ? thirdParty(newDriver) : null,
        modified: !driverChanged && (changes.dates || changes.reason) && isUpcoming ? thirdParty(newDriver) : null,
        withdrawn: driverChanged && wasUpcoming ? thirdParty(oldDriver) : null,
        revalidate: changes.dates && isUpcoming && before.status === 'VALIDATED' && after.status === 'PENDING',
        changes,
    };
}

const PARIS = { timeZone: 'Europe/Paris' } as const;
const day = (date: Date) => date.toLocaleDateString('fr-FR', PARIS);
const dayAndTime = (date: Date) => `${day(date)} à ${date.toLocaleTimeString('fr-FR', { ...PARIS, hour: '2-digit', minute: '2-digit' })}`;
const days = (r: { start: Date; end: Date }) => `du ${day(r.start)} au ${day(r.end)}`;
/** Les heures comptent quand ce sont elles qui ont changé. */
const daysAndTimes = (r: { start: Date; end: Date }) => `du ${dayAndTime(r.start)} au ${dayAndTime(r.end)}`;

const stateOf = (status: string): ReservationState => (status === 'VALIDATED' ? 'validated' : 'pending');

async function findVehicle(vehicleId: string) {
    const res = await db.execute({ sql: `SELECT name, ulId FROM "Vehicle" WHERE id = ?`, args: [vehicleId] });
    const name = (res.rows[0]?.name as string) || '';
    return {
        name,
        ulId: (res.rows[0]?.ulId as string) || 'ul-paris-18',
        url: `/vehicles/${encodeURIComponent(name)}`,
    };
}

/** Compte du chauffeur, ou `null` (journalisé) s'il n'en a pas. */
async function findDriverId(email: string | null): Promise<string | null> {
    if (!email) return null;
    const res = await db.execute({ sql: `SELECT id FROM "User" WHERE email = ?`, args: [email] });
    if (res.rows.length === 0) {
        console.warn('Reservation notification: driver account not found');
        return null;
    }
    return res.rows[0].id as string;
}

/**
 * N25 à la création d'une réservation ou d'une série par un tiers. `slots` : nombre de créneaux
 * créés (série seulement) ; `start` et `end` couvrent alors toute la série.
 */
export async function notifyReservationCreated({ vehicleId, reservation, actor, slots }: {
    vehicleId: string;
    reservation: Omit<ReservationSnapshot, 'reason'>;
    actor: ReservationActor;
    slots?: number;
}): Promise<void> {
    try {
        const driver = driverOf(reservation);
        if (!driver || normalize(driver) === normalize(actor.email) || reservation.end <= new Date()) return;
        const driverId = await findDriverId(driver);
        if (!driverId) return;

        const vehicle = await findVehicle(vehicleId);
        const { start, end } = reservation;
        const state = stateOf(reservation.status);
        const what = slots === undefined
            ? `Une réservation de ${vehicle.name}`
            : `Une réservation récurrente de ${vehicle.name} (${slots} créneau${slots > 1 ? 'x' : ''})`;
        const { notifyUsers } = await import('@/lib/push');
        await notifyUsers({
            userIds: [driverId],
            title: '📅 Réservation faite à votre nom',
            message: `${what} ${days(reservation)} a été faite à votre nom. ${RESERVATION_STATE_TEXT[state]}`,
            mail: slots === undefined
                ? { kind: 'reservation-assigned', vehicle: vehicle.name, start, end, state }
                : { kind: 'recurrence-assigned', vehicle: vehicle.name, start, end, slots, state },
            url: vehicle.url,
            ulId: vehicle.ulId,
            excludeUserId: actor.id,
        });
    } catch (error) {
        console.error('Failed to send reservation creation notification:', error);
    }
}

/** N25 à N28 après la modification d'une réservation. À appeler une fois l'écriture réussie. */
export async function notifyReservationUpdated({ vehicleId, before, after, actor }: {
    vehicleId: string;
    before: ReservationSnapshot;
    after: ReservationSnapshot;
    actor: ReservationActor;
}): Promise<void> {
    try {
        const plan = planReservationUpdate(before, after, actor.email);
        if (!plan.assigned && !plan.modified && !plan.withdrawn && !plan.revalidate) return;

        const vehicle = await findVehicle(vehicleId);
        const { notifyUsers, sendPushNotification } = await import('@/lib/push');
        const common = { url: vehicle.url, ulId: vehicle.ulId };
        const period = { vehicle: vehicle.name, start: after.start, end: after.end };

        const assignedId = await findDriverId(plan.assigned);
        if (assignedId) {
            const state = stateOf(after.status);
            await notifyUsers({
                ...common,
                userIds: [assignedId],
                title: '📅 Réservation faite à votre nom',
                message: `Une réservation de ${vehicle.name} ${days(after)} a été faite à votre nom. ${RESERVATION_STATE_TEXT[state]}`,
                mail: { kind: 'reservation-assigned', ...period, state },
                excludeUserId: actor.id,
            });
        }

        const modifiedId = await findDriverId(plan.modified);
        if (modifiedId) {
            const state = plan.revalidate ? 'reopened' : stateOf(after.status);
            const { dates, reason } = plan.changes;
            const what = dates
                ? `Les dates${reason ? ' et le motif' : ''} de votre réservation de ${vehicle.name} ont été ${reason ? 'modifiés' : 'modifiées'} : elle va désormais ${daysAndTimes(after)}.`
                : `Le motif de votre réservation de ${vehicle.name} ${days(after)} a été modifié.`;
            await notifyUsers({
                ...common,
                userIds: [modifiedId],
                title: '✏️ Réservation modifiée',
                message: `${what} ${RESERVATION_STATE_TEXT[state]}`,
                mail: { kind: 'reservation-modified', ...period, state },
                excludeUserId: actor.id,
            });
        }

        const withdrawnId = await findDriverId(plan.withdrawn);
        if (withdrawnId) {
            // Dates d'avant l'écriture : ce sont celles que l'ancien chauffeur connaît.
            await notifyUsers({
                ...common,
                userIds: [withdrawnId],
                title: '↩️ Réservation retirée',
                message: `Vous n'êtes plus le chauffeur de la réservation de ${vehicle.name} ${days(before)}.`,
                mail: { kind: 'reservation-withdrawn', vehicle: vehicle.name, start: before.start, end: before.end },
                excludeUserId: actor.id,
            });
        }

        if (plan.revalidate) {
            const actorName = actor.name || actor.email || '';
            // Un valideur déjà prévenu comme chauffeur ne reçoit pas une seconde notification.
            const alreadyNotified = [actor.id, assignedId, modifiedId, withdrawnId].filter((id): id is string => !!id);
            await sendPushNotification({
                ...common,
                roles: RESERVATION_VALIDATOR_ROLES,
                headings: { fr: '📋 Réservation à revalider', en: '📋 Reservation to re-approve' },
                contents: {
                    fr: `${actorName} a modifié les dates d'une réservation de ${vehicle.name} (${after.userName}), désormais ${daysAndTimes(after)}. En attente de validation.`,
                    en: `${actorName} changed the dates of a reservation of ${vehicle.name} (${after.userName}). Pending validation.`,
                },
                mail: { kind: 'reservation-to-revalidate', ...period },
                excludeUserId: alreadyNotified,
            });
        }
    } catch (error) {
        console.error('Failed to send reservation update notification:', error);
    }
}
