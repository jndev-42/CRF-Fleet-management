/**
 * Repères des rappels quotidiens, rangés dans `ScheduledAlert` (serveur uniquement) : ce que la base ne
 * garde pas ailleurs. Aucune de ces écritures ne lève : au pire, un rappel est perdu ou part plus tôt.
 */
import { db } from '@/lib/db';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';
import { getErrorMessage } from '@/lib/utils/error';

/** `trip-return:<sortie>:<conducteur>:<fin>` : fin d'une réservation validée effacée alors que la sortie dure. */
export const TRIP_RETURN_PREFIX = 'trip-return:';
export const tripReturnPrefix = (tripId: string, driverId: string) => `${TRIP_RETURN_PREFIX}${tripId}:${driverId}:`;

/** `reservation-since:<réservation>:<instant>` : dernier changement de dates, qui a remis la demande en attente. */
export const RESERVATION_SINCE_PREFIX = 'reservation-since:';

/**
 * Sorties en cours et réservations validées de leur conducteur sur le même véhicule. Le conducteur
 * (`Trip.driverId`) est reconnu par l'adresse unique de son compte, sans la casse ; une réservation finie
 * avant la prise ne compte pas, « Chauffeur non décidé » non plus (son adresse est celle du gestionnaire).
 */
export const HELD_RESERVATIONS_SQL = `
    FROM "Reservation" r
    JOIN "User" u ON LOWER(u.email) = LOWER(r.userEmail)
    JOIN "Trip" t ON t.vehicleId = r.vehicleId AND t.driverId = u.id AND t.checkInAt IS NULL
    WHERE r.status = 'VALIDATED' AND r.userName != '${UNASSIGNED_DRIVER_NAME}'
      AND julianday(r.endTime) > julianday(t.checkOutAt)`;

/** À la prise : retient la fin des réservations que l'emprunt vient d'effacer. */
export async function rememberTripReturn(tripId: string, driverId: string, ends: string[]): Promise<void> {
    if (ends.length === 0) return;
    try {
        await db.batch(ends.map(end => ({
            sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") VALUES (?)`,
            args: [`${tripReturnPrefix(tripId, driverId)}${end}`],
        })), 'write');
    } catch (e: unknown) {
        console.error('[rappels] fin de réservation non retenue à la prise :', getErrorMessage(e));
    }
}

/** Avant le nettoyage de nuit : retient les réservations terminées avant `now` dont le véhicule est encore sorti. */
export async function rememberEndedReservations(now: string): Promise<void> {
    try {
        await db.execute({
            sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key")
                  SELECT ? || t.id || ':' || t.driverId || ':' || r.endTime ${HELD_RESERVATIONS_SQL} AND r.endTime < ?`,
            args: [TRIP_RETURN_PREFIX, now],
        });
    } catch (e: unknown) {
        console.error('[rappels] réservations terminées non retenues :', getErrorMessage(e));
    }
}

/** Après un changement de dates : l'attente de la demande repart de maintenant. */
export async function rememberPendingSince(reservationId: string, now: Date = new Date()): Promise<void> {
    try {
        await db.execute({
            sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") VALUES (?)`,
            args: [`${RESERVATION_SINCE_PREFIX}${reservationId}:${now.toISOString()}`],
        });
    } catch (e: unknown) {
        console.error('[rappels] remise en attente non retenue :', getErrorMessage(e));
    }
}
