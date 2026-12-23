import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageReservations } from '@/lib/roles';
import { canReserveForSelf } from '@/lib/vehicleReservationEligibility';
import { withAudit } from '@/lib/audit/log';
import { isUnassignedDriverName } from '@/lib/reservationDriver';
import { notifyReservationUpdated } from '@/lib/reservationNotifications';
import { rememberPendingSince } from '@/lib/alerts/markers';

/** Comparaison d'e-mails insensible à la casse (comme la lecture des réservations). */
function sameEmail(a: unknown, b: unknown): boolean {
    return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase() && Boolean(a);
}

async function deleteHandler(request: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const params = await props.params;
        const reservationId = params.id;

        // Verify that the user owns the reservation or has manager rights
        const checkResult = await db.execute({
            sql: `
                SELECT r.userEmail, r.userName, r.vehicleId, r.startTime, r.endTime, v.ulId AS vehicleUlId, v.assignedUlId AS vehicleAssignedUlId
                FROM "Reservation" r
                LEFT JOIN "Vehicle" v ON v.id = r.vehicleId
                WHERE r.id = ?
            `,
            args: [reservationId]
        });

        // Cloisonnement UL : une réservation d'un véhicule d'une autre UL est
        // indiscernable d'une réservation inconnue (SUPER_ADMIN excepté).
        //
        // Véhicule propre d'une DT : tout chauffeur éligible y garde la main sur SA réservation
        // (CAP-8) ; les droits de gestion de son UL n'y valent rien (`scope.roles`).
        const scope = checkResult.rows.length === 0
            ? null
            : await resolveDriverScope(session.user.roles || [], session.user.ulId, checkResult.rows[0].vehicleUlId, session.user.dtUlIds, checkResult.rows[0].vehicleAssignedUlId);
        if (!scope || scope.outside || (scope.viaDtDriver && !sameEmail(checkResult.rows[0].userEmail, session.user.email))) {
            return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
        }

        const ownerEmail = checkResult.rows[0].userEmail as string;
        const userRoles: string[] = scope.roles;
        const canManage = canManageReservations(userRoles);

        if (!sameEmail(ownerEmail, session.user.email) && !canManage) {
            return forbiddenResponse();
        }

        await db.execute({
            sql: `
                DELETE FROM "Reservation"
                WHERE id = ?
            `,
            args: [reservationId]
        });

        // Suppression par un tiers (refus ou annulation) : le demandeur est prévenu, sauf si la
        // réservation est terminée ou n'a pas de chauffeur désigné.
        const reservation = checkResult.rows[0];
        const endTime = new Date(reservation.endTime as string);
        if (ownerEmail !== session.user.email
            && !isUnassignedDriverName(reservation.userName as string)
            && endTime.getTime() > Date.now()) {
            try {
                const vehicleResult = await db.execute({
                    sql: `SELECT name, ulId FROM "Vehicle" WHERE id = ?`,
                    args: [reservation.vehicleId as string]
                });
                const vehicleName = vehicleResult.rows[0]?.name as string || '';
                const vehicleUlId = vehicleResult.rows[0]?.ulId as string || 'ul-paris-18';
                const ownerResult = await db.execute({
                    sql: `SELECT id FROM "User" WHERE email = ?`,
                    args: [ownerEmail]
                });

                if (ownerResult.rows.length > 0) {
                    const start = new Date(reservation.startTime as string);
                    const { notifyUsers } = await import('@/lib/push');
                    await notifyUsers({
                        userIds: [ownerResult.rows[0].id as string],
                        title: `❌ Réservation annulée`,
                        message: `Votre réservation de ${vehicleName} du ${start.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} au ${endTime.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} a été annulée.`,
                        mail: { kind: 'reservation-cancelled', vehicle: vehicleName, start, end: endTime },
                        url: `/vehicles/${encodeURIComponent(vehicleName)}`,
                        ulId: vehicleUlId,
                        excludeUserId: session.user.id,
                    });
                } else {
                    console.warn('Reservation cancellation: requester not found for', ownerEmail);
                }
            } catch (notifErr) {
                console.error('Failed to send cancellation notification:', notifErr);
            }
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to delete reservation:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

import { z } from 'zod';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { resolveDriverScope } from '@/lib/dt/driverScope';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';

const updateReservationSchema = z.strictObject({
    startTime: z.string().datetime({ message: 'startTime doit être une date ISO valide' }).optional(),
    endTime: z.string().datetime({ message: 'endTime doit être une date ISO valide' }).optional(),
    reason: z.string().max(500).optional().nullable(),
    onBehalfOfUserId: z.string().optional().nullable(),
    isUnassignedDriver: z.boolean().optional(),
    action: z.enum(['validate', 'update']).optional(),
});

async function patchHandler(request: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const params = await props.params;
        const reservationId = params.id;

        const checkResult = await db.execute({
            sql: `
                SELECT r.id, r.userEmail, r.userName, r.vehicleId, r.startTime, r.endTime, r.reason, r.status,
                       v.ulId AS vehicleUlId, v.assignedUlId AS vehicleAssignedUlId, v.type AS vehicleType
                FROM "Reservation" r
                LEFT JOIN "Vehicle" v ON v.id = r.vehicleId
                WHERE r.id = ?
            `,
            args: [reservationId]
        });

        // Cloisonnement UL : cf. deleteHandler.
        const scope = checkResult.rows.length === 0
            ? null
            : await resolveDriverScope(session.user.roles || [], session.user.ulId, checkResult.rows[0].vehicleUlId, session.user.dtUlIds, checkResult.rows[0].vehicleAssignedUlId);
        if (!scope || scope.outside || (scope.viaDtDriver && !sameEmail(checkResult.rows[0].userEmail, session.user.email))) {
            return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
        }

        const reservation = checkResult.rows[0];
        const userRoles: string[] = scope.roles;
        const isOwner = sameEmail(session.user.email, reservation.userEmail);
        const canManageDriver = canManageReservations(userRoles);

        let body: Record<string, unknown> = {};
        try {
            const text = await request.text();
            if (text && text.trim() !== '') {
                body = JSON.parse(text);
            }
        } catch {
            // body remain empty object
        }

        // Un body vide (bouton "valider", cf. ReservationBlock.tsx) route vers la validation ;
        // tout body non vide est traité comme une édition et validé strictement par Zod
        // (un champ inconnu échoue proprement en 400 au lieu d'être silencieusement réinterprété comme une validation).
        const hasEditFields = Object.keys(body).length > 0 && body.action !== 'validate';

        if (hasEditFields) {
            // Check editing permissions: owner or manager
            if (!isOwner && !canManageDriver) {
                return forbiddenResponse();
            }

            let parsed: z.infer<typeof updateReservationSchema>;
            try {
                parsed = updateReservationSchema.parse(body);
            } catch (zodErr) {
                if (zodErr instanceof z.ZodError) {
                    return NextResponse.json({ error: 'Données invalides', details: zodErr.issues }, { status: 400 });
                }
                throw zodErr;
            }

            // Check if user is attempting to change driver without management role
            const isChangingDriver = parsed.isUnassignedDriver !== undefined || parsed.onBehalfOfUserId !== undefined;
            if (isChangingDriver && !canManageDriver) {
                return forbiddenResponse('Seul un responsable peut modifier le chauffeur de la réservation.');
            }

            // Réassignation à soi-même sans rôle de conduite du type : refusée (cf. POST).
            const reassignsToSelf = isChangingDriver
                && !parsed.isUnassignedDriver
                && !!parsed.onBehalfOfUserId
                && parsed.onBehalfOfUserId !== 'UNASSIGNED'
                && (parsed.onBehalfOfUserId === 'SELF' || parsed.onBehalfOfUserId === session.user.id);
            if (reassignsToSelf && !canReserveForSelf(userRoles, (reservation.vehicleType as string | null) ?? '')) {
                return forbiddenResponse('Votre rôle ne vous permet pas de vous attribuer ce type de véhicule. Choisissez un autre chauffeur ou « Chauffeur non décidé ».');
            }

            const newStartStr = parsed.startTime || (reservation.startTime as string);
            const newEndStr = parsed.endTime || (reservation.endTime as string);

            const newStart = new Date(newStartStr);
            const newEnd = new Date(newEndStr);

            if (newEnd <= newStart) {
                return NextResponse.json({ error: 'endTime doit être après startTime' }, { status: 400 });
            }

            // Check overlap with other reservations for the same vehicle
            const conflictCheck = await db.execute({
                sql: `
                    SELECT id, status FROM "Reservation"
                    WHERE vehicleId = ?
                    AND id != ?
                    AND status IN ('VALIDATED', 'PENDING')
                    AND (startTime < ? AND endTime > ?)
                `,
                args: [reservation.vehicleId, reservationId, newEnd.toISOString(), newStart.toISOString()]
            });

            if (conflictCheck.rows.length > 0) {
                const hasValidated = conflictCheck.rows.some(r => r.status === 'VALIDATED');
                const msg = hasValidated
                    ? 'Ce créneau chevauche une réservation déjà validée.'
                    : 'Ce créneau chevauche une demande de réservation déjà en attente.';
                return NextResponse.json({ error: msg }, { status: 409 });
            }

            const newReason = parsed.reason !== undefined ? parsed.reason : reservation.reason;
            let newUserName = reservation.userName as string;
            let newUserEmail = reservation.userEmail as string;

            if (isChangingDriver) {
                if (parsed.isUnassignedDriver || parsed.onBehalfOfUserId === 'UNASSIGNED') {
                    newUserName = UNASSIGNED_DRIVER_NAME;
                    newUserEmail = session.user.email as string;
                } else if (parsed.onBehalfOfUserId === 'SELF') {
                    newUserEmail = session.user.email as string;
                    newUserName = (session.user.name as string) || newUserEmail;
                } else if (parsed.onBehalfOfUserId) {
                    const targetResult = await db.execute({
                        sql: `SELECT id, name, email FROM "User" WHERE id = ?`,
                        args: [parsed.onBehalfOfUserId]
                    });
                    if (targetResult.rows.length === 0) {
                        return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
                    }
                    newUserEmail = targetResult.rows[0].email as string;
                    newUserName = (targetResult.rows[0].name as string) || newUserEmail;
                    if (newUserEmail.toLowerCase() === String(session.user.email ?? '').toLowerCase()
                        && !canReserveForSelf(userRoles, (reservation.vehicleType as string | null) ?? '')) {
                        return forbiddenResponse('Votre rôle ne vous permet pas de vous attribuer ce type de véhicule. Choisissez un autre chauffeur ou « Chauffeur non décidé ».');
                    }
                }
            }

            // Si les dates/heures ont été modifiées, la réservation repasse en attente de validation ('PENDING')
            const isDateChanged = newStart.getTime() !== new Date(reservation.startTime as string).getTime() ||
                newEnd.getTime() !== new Date(reservation.endTime as string).getTime();
            const newStatus = isDateChanged ? 'PENDING' : (reservation.status as string);

            const updateResult = await db.execute({
                sql: `
                    UPDATE "Reservation"
                    SET startTime = ?, endTime = ?, reason = ?, userName = ?, userEmail = ?, status = ?
                    WHERE id = ?
                `,
                args: [newStart.toISOString(), newEnd.toISOString(), newReason || null, newUserName, newUserEmail, newStatus, reservationId]
            });

            // Réservation supprimée entre la lecture et l'écriture : rien n'a changé, rien à annoncer.
            if (updateResult.rowsAffected > 0) {
                if (isDateChanged) await rememberPendingSince(reservationId);
                await notifyReservationUpdated({
                    vehicleId: reservation.vehicleId as string,
                    before: {
                        start: new Date(reservation.startTime as string),
                        end: new Date(reservation.endTime as string),
                        reason: reservation.reason as string | null,
                        userEmail: reservation.userEmail as string,
                        userName: reservation.userName as string,
                        status: reservation.status as string,
                    },
                    after: {
                        start: newStart,
                        end: newEnd,
                        reason: (newReason as string | null) || null,
                        userEmail: newUserEmail,
                        userName: newUserName,
                        status: newStatus,
                    },
                    actor: session.user,
                });
            }

            return NextResponse.json({ success: true, status: newStatus });
        } else {
            // Action is Validation (legacy or action === 'validate')
            if (!canManageDriver) {
                return forbiddenResponse();
            }

            if (reservation.status === 'VALIDATED') {
                return NextResponse.json({ error: 'Réservation déjà validée' }, { status: 409 });
            }

            // Check overlap with validated reservations
            const conflictCheck = await db.execute({
                sql: `
                    SELECT id FROM "Reservation"
                    WHERE vehicleId = ?
                    AND id != ?
                    AND status = 'VALIDATED'
                    AND (startTime < ? AND endTime > ?)
                `,
                args: [reservation.vehicleId, reservationId, reservation.endTime, reservation.startTime]
            });

            if (conflictCheck.rows.length > 0) {
                return NextResponse.json({ error: 'Ce créneau chevauche une réservation déjà validée.' }, { status: 409 });
            }

            await db.execute({
                sql: `UPDATE "Reservation" SET status = 'VALIDATED' WHERE id = ?`,
                args: [reservationId]
            });

            // Notifier le demandeur (in-app + push + mail), sauf s'il valide lui-même sa réservation
            try {
                const vehicleResult = await db.execute({
                    sql: `SELECT name, ulId FROM "Vehicle" WHERE id = ?`,
                    args: [reservation.vehicleId as string]
                });
                const vehicleName = vehicleResult.rows[0]?.name as string || '';
                const vehicleUlId = vehicleResult.rows[0]?.ulId as string || 'ul-paris-18';

                const userResult = await db.execute({
                    sql: `SELECT id FROM "User" WHERE email = ?`,
                    args: [reservation.userEmail as string]
                });

                if (userResult.rows.length > 0 && reservation.userEmail !== session.user.email
                    && !isUnassignedDriverName(reservation.userName as string)) {
                    const start = new Date(reservation.startTime as string);
                    const end = new Date(reservation.endTime as string);
                    const { notifyUsers } = await import('@/lib/push');
                    await notifyUsers({
                        userIds: [userResult.rows[0].id as string],
                        title: `✅ Réservation validée`,
                        message: `Votre réservation de ${vehicleName} du ${start.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} au ${end.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} a été validée.`,
                        mail: { kind: 'reservation-validated', vehicle: vehicleName, start, end },
                        url: `/vehicles/${encodeURIComponent(vehicleName)}`,
                        ulId: vehicleUlId,
                        excludeUserId: session.user.id,
                    });
                } else if (userResult.rows.length === 0 && !isUnassignedDriverName(reservation.userName as string)) {
                    console.warn('Reservation validation: requester not found for', reservation.userEmail);
                }
            } catch (notifErr) {
                console.error('Failed to send validation notification:', notifErr);
            }

            return NextResponse.json({ success: true });
        }
    } catch (error) {
        console.error('Failed to update reservation:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

async function putHandler(request: Request, props: { params: Promise<{ id: string }> }) {
    return patchHandler(request, props);
}

export const DELETE = withAudit(deleteHandler, { action: "Annulation d'une réservation", entityType: 'reservation' });
export const PATCH = withAudit(patchHandler, {
    action: "Modification d'une réservation",
    entityType: 'reservation',
    actionsByBodyAction: { validate: "Validation d'une réservation" },
    // Corps vide = bouton « valider » (cf. patchHandler) ; PUT délègue à patchHandler.
    emptyBodyAction: "Validation d'une réservation",
});
export const PUT = withAudit(putHandler, {
    action: "Modification d'une réservation",
    entityType: 'reservation',
    actionsByBodyAction: { validate: "Validation d'une réservation" },
    // Corps vide = bouton « valider » (cf. patchHandler) ; PUT délègue à patchHandler.
    emptyBodyAction: "Validation d'une réservation",
});
