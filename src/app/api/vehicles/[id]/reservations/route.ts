import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageReservations } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { isOutsideUlForRead } from '@/lib/dt/readScope';
import { resolveDriverScope } from '@/lib/dt/driverScope';
import { canReserveForSelf } from '@/lib/vehicleReservationEligibility';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';
import { notifyReservationCreated, RESERVATION_VALIDATOR_ROLES } from '@/lib/reservationNotifications';
import { withAudit } from '@/lib/audit/log';

/** Validates incoming POST body for creating a reservation */
const createReservationSchema = z.object({
    startTime: z.string().datetime({ message: 'startTime doit être une date ISO valide' }),
    endTime: z.string().datetime({ message: 'endTime doit être une date ISO valide' }),
    reason: z.string().max(500).optional(),
    onBehalfOfUserId: z.string().min(1).optional(),
    isUnassignedDriver: z.boolean().optional(),
}).refine(data => new Date(data.endTime) > new Date(data.startTime), {
    message: 'endTime doit être après startTime',
    path: ['endTime'],
}).refine(data => new Date(data.startTime) > new Date(), {
    message: 'La réservation ne peut pas être dans le passé',
    path: ['startTime'],
});

/** Schema for a recurrence payload */
const recurrenceSchema = z.object({
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1, 'Au moins un jour de la semaine est requis'),
    startHour: z.string().regex(/^\d{2}:\d{2}$/, { message: 'startHour doit être au format HH:mm' }),
    endHour: z.string().regex(/^\d{2}:\d{2}$/, { message: 'endHour doit être au format HH:mm' }),
    recurrenceEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'recurrenceEndDate doit être au format YYYY-MM-DD' }),
    firstOccurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'firstOccurrenceDate doit être au format YYYY-MM-DD' }),
    reason: z.string().max(500).optional(),
    onBehalfOfUserId: z.string().min(1).optional(),
    isUnassignedDriver: z.boolean().optional(),
});

/**
 * Lecture (GET) : même cloisonnement que les autres routes (404 si inconnu ou hors UL), plus la
 * vue globale des véhicules de la même DT. `cross` = véhicule d'une autre UL de la DT.
 */
async function getReadScope(
    roles: string[],
    sessionUlId: string | undefined,
    dtUlIds: readonly string[] | undefined,
    vehicleId: string,
): Promise<'hidden' | 'cross' | 'own'> {
    const res = await db.execute({ sql: `SELECT ulId, assignedUlId FROM "Vehicle" WHERE id = ?`, args: [vehicleId] });
    if (res.rows.length === 0) return 'hidden';
    const ulId = res.rows[0].ulId;
    if (!isOutsideVehicleAccess(roles, sessionUlId, ulId, res.rows[0].assignedUlId, dtUlIds)) return 'own';
    return (await isOutsideUlForRead(roles, sessionUlId, ulId, dtUlIds)) ? 'hidden' : 'cross';
}

/**
 * Type du véhicule et rôles à retenir pour décider, ou `null` s'il est inconnu / hors UL (même
 * 404). Type absent → `''`. Un véhicule propre d'une DT est réservable par tout chauffeur
 * éligible : `roles` ne garde alors que ses rôles de chauffeur (valider, réserver pour autrui
 * reviennent aux porteurs DT en session DT active).
 */
async function getVisibleVehicle(
    roles: string[],
    sessionUlId: string | undefined,
    dtUlIds: readonly string[] | undefined,
    vehicleId: string,
): Promise<{ type: string; roles: string[] } | null> {
    const res = await db.execute({ sql: `SELECT ulId, assignedUlId, type FROM "Vehicle" WHERE id = ?`, args: [vehicleId] });
    if (res.rows.length === 0) return null;
    const scope = await resolveDriverScope(roles, sessionUlId, res.rows[0].ulId, dtUlIds, res.rows[0].assignedUlId);
    if (scope.outside) return null;
    return { type: (res.rows[0].type as string | null) ?? '', roles: scope.roles };
}

const SELF_RESERVATION_FORBIDDEN =
    'Votre rôle ne vous permet pas de réserver à votre propre nom ce type de véhicule. Choisissez un chauffeur ou « Chauffeur non décidé ».';

/** Le compte cible est le sien (comparaison d'e-mails insensible à la casse). */
function isOwnEmail(targetEmail: string, sessionEmail: string | null | undefined): boolean {
    return !!sessionEmail && targetEmail.toLowerCase() === sessionEmail.toLowerCase();
}

/** Réservation à son propre nom : ni « non décidé », ni autre chauffeur (ou soi-même explicitement). */
function isForSelf(
    d: { onBehalfOfUserId?: string; isUnassignedDriver?: boolean },
    sessionUserId: string | undefined,
): boolean {
    if (d.isUnassignedDriver || d.onBehalfOfUserId === 'UNASSIGNED') return false;
    return !d.onBehalfOfUserId || d.onBehalfOfUserId === sessionUserId;
}

/** Generates all occurrence dates for a recurrence rule */
function generateOccurrenceDates(
    firstOccurrenceDate: string,
    recurrenceEndDate: string,
    daysOfWeek: number[]
): string[] {
    const occurrences: string[] = [];
    const start = new Date(`${firstOccurrenceDate}T00:00:00`);
    const end = new Date(`${recurrenceEndDate}T23:59:59`);

    const current = new Date(start);
    current.setHours(0, 0, 0, 0);

    while (current <= end) {
        const dayOfWeek = current.getDay(); // 0=Sun, 1=Mon, ...
        if (daysOfWeek.includes(dayOfWeek)) {
            const yyyy = current.getFullYear();
            const mm = String(current.getMonth() + 1).padStart(2, '0');
            const dd = String(current.getDate()).padStart(2, '0');
            occurrences.push(`${yyyy}-${mm}-${dd}`);
        }
        current.setDate(current.getDate() + 1);
    }

    return occurrences;
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const params = await props.params;
        const vehicleId = params.id;

        const scope = await getReadScope(session.user.roles || [], session.user.ulId, session.user.dtUlIds, vehicleId);
        if (scope === 'hidden') {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const result = await db.execute({
            sql: `
                SELECT r.id, r.vehicleId, r.userEmail, r.userName, r.startTime, r.endTime, r.reason, r.status, r.createdAt, r.recurrenceGroupId
                FROM "Reservation" r
                WHERE r.vehicleId = ?
                ORDER BY r.startTime ASC
            `,
            args: [vehicleId]
        });

        const reservations = result.rows.map(row => ({
            id: row.id as string,
            vehicleId: row.vehicleId as string,
            // Vue globale : l'e-mail d'un membre d'une autre UL n'est pas communiqué (le sien reste visible).
            userEmail: scope === 'cross' && String(row.userEmail).toLowerCase() !== (session.user.email ?? '').toLowerCase()
                ? ''
                : row.userEmail as string,
            userName: row.userName as string,
            startTime: row.startTime as string,
            endTime: row.endTime as string,
            reason: row.reason as string | null,
            status: (row.status as string) || 'PENDING',
            createdAt: row.createdAt as string,
            recurrenceGroupId: (row.recurrenceGroupId as string | null) || null,
        }));

        return NextResponse.json(reservations);
    } catch (error) {
        console.error('Failed to fetch reservations:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

async function postHandler(request: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const params = await props.params;
        const vehicleId = params.id;

        const visible = await getVisibleVehicle(session.user.roles || [], session.user.ulId, session.user.dtUlIds, vehicleId);
        if (visible === null) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }
        const vehicleType = visible.type;

        const body = await request.json();

        // ADMIN, RESP_VEHICULE, CADRE, PRESIDENT voient leurs réservations auto-validées
        const userRoles: string[] = visible.roles;
        const isValidator = canManageReservations(userRoles);
        const status = isValidator ? 'VALIDATED' : 'PENDING';
        const canManageDriver = isValidator;

        // ── Récurrence ────────────────────────────────────────────────────────────
        if (body.recurrence) {
            let recurrenceData: z.infer<typeof recurrenceSchema>;
            try {
                recurrenceData = recurrenceSchema.parse(body.recurrence);
            } catch (zodErr) {
                if (zodErr instanceof z.ZodError) {
                    return NextResponse.json({ error: 'Données de récurrence invalides', details: zodErr.issues }, { status: 400 });
                }
                throw zodErr;
            }

            // Vérification limite 6 mois
            const maxEndDate = new Date();
            maxEndDate.setMonth(maxEndDate.getMonth() + 6);
            const recEnd = new Date(recurrenceData.recurrenceEndDate);
            if (recEnd > maxEndDate) {
                return NextResponse.json({
                    error: 'La récurrence ne peut pas dépasser 6 mois à partir d\'aujourd\'hui.',
                }, { status: 400 });
            }

            // Vérification du premier jour dans le futur
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const firstDate = new Date(`${recurrenceData.firstOccurrenceDate}T00:00:00`);
            if (firstDate < today) {
                return NextResponse.json({
                    error: 'La date de début de la récurrence ne peut pas être dans le passé.',
                }, { status: 400 });
            }

            if ((recurrenceData.onBehalfOfUserId || recurrenceData.isUnassignedDriver) && !canManageDriver) {
                return forbiddenResponse('Seul un responsable peut réserver au nom d\'un autre chauffeur ou déclarer "Chauffeur non décidé".');
            }

            if (isForSelf(recurrenceData, session.user.id) && !canReserveForSelf(userRoles, vehicleType)) {
                return forbiddenResponse(SELF_RESERVATION_FORBIDDEN);
            }

            // Résolution du chauffeur
            let userEmail = session.user.email as string;
            let userName = session.user.name || session.user.email as string;

            if (recurrenceData.isUnassignedDriver || recurrenceData.onBehalfOfUserId === 'UNASSIGNED') {
                userName = UNASSIGNED_DRIVER_NAME;
                userEmail = session.user.email as string;
            } else if (recurrenceData.onBehalfOfUserId) {
                const targetResult = await db.execute({
                    sql: `SELECT id, name, email FROM "User" WHERE id = ?`,
                    args: [recurrenceData.onBehalfOfUserId],
                });
                if (targetResult.rows.length === 0) {
                    return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
                }
                userEmail = targetResult.rows[0].email as string;
                userName = (targetResult.rows[0].name as string) || userEmail;
                if (isOwnEmail(userEmail, session.user.email) && !canReserveForSelf(userRoles, vehicleType)) {
                    return forbiddenResponse(SELF_RESERVATION_FORBIDDEN);
                }
            }

            // Génération des occurrences
            const occurrenceDates = generateOccurrenceDates(
                recurrenceData.firstOccurrenceDate,
                recurrenceData.recurrenceEndDate,
                recurrenceData.daysOfWeek
            );

            if (occurrenceDates.length === 0) {
                return NextResponse.json({
                    error: 'Aucune occurrence générée avec ces paramètres. Vérifiez les jours sélectionnés et la période.',
                }, { status: 400 });
            }

            const groupId = crypto.randomUUID();
            const created: string[] = [];
            const skipped: string[] = [];
            let firstStart: string | null = null;
            let lastEnd = '';

            for (const dateStr of occurrenceDates) {
                const startISO = new Date(`${dateStr}T${recurrenceData.startHour}:00`).toISOString();
                const endISO = new Date(`${dateStr}T${recurrenceData.endHour}:00`).toISOString();

                // Vérification de conflit pour cette occurrence
                const conflicts = await db.execute({
                    sql: `
                        SELECT id, status
                        FROM "Reservation"
                        WHERE vehicleId = ?
                        AND status IN ('VALIDATED', 'PENDING')
                        AND (startTime < ? AND endTime > ?)
                    `,
                    args: [vehicleId, endISO, startISO],
                });

                if (conflicts.rows.length > 0) {
                    skipped.push(dateStr);
                    continue;
                }

                const id = crypto.randomUUID();
                await db.execute({
                    sql: `
                        INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, reason, status, recurrenceGroupId)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `,
                    args: [
                        id,
                        vehicleId,
                        userEmail,
                        userName,
                        startISO,
                        endISO,
                        recurrenceData.reason || null,
                        status,
                        groupId,
                    ],
                });
                created.push(dateStr);
                firstStart ??= startISO;
                lastEnd = endISO;
            }

            if (created.length === 0) {
                return NextResponse.json({
                    error: 'Aucune occurrence n\'a pu être créée : tous les créneaux sont déjà réservés.',
                    skipped,
                }, { status: 409 });
            }

            // Notification groupée si en attente (une seule notif pour le groupe)
            if (status === 'PENDING') {
                try {
                    const vehicleResult = await db.execute({
                        sql: `SELECT name, ulId FROM "Vehicle" WHERE id = ?`,
                        args: [vehicleId],
                    });
                    const vehicleName = vehicleResult.rows[0]?.name as string || vehicleId;
                    const vehicleUlId = vehicleResult.rows[0]?.ulId as string || 'ul-paris-18';
                    const requesterName = session.user.name || session.user.email;

                    const { sendPushNotification } = await import('@/lib/push');

                    const notifMsg = {
                        fr: `${requesterName} demande ${vehicleName} en récurrence (${created.length} créneaux). En attente de validation.`,
                        en: `${requesterName} requests ${vehicleName} as recurring reservation (${created.length} slots). Pending validation.`,
                    };

                    await sendPushNotification({
                        roles: RESERVATION_VALIDATOR_ROLES,
                        headings: { fr: `📋 Nouvelle réservation récurrente`, en: `📋 New recurring reservation` },
                        contents: notifMsg,
                        mail: { kind: 'recurrence-requested', vehicle: vehicleName, slots: created.length },
                        url: `/vehicles/${encodeURIComponent(vehicleName)}`,
                        ulId: vehicleUlId,
                    });
                } catch (notifErr) {
                    console.error('Failed to send recurrence notification:', notifErr);
                }
            }

            // Série faite pour un autre chauffeur : une seule notification pour le groupe
            if (firstStart) {
                await notifyReservationCreated({
                    vehicleId,
                    reservation: { start: new Date(firstStart), end: new Date(lastEnd), userEmail, userName, status },
                    actor: session.user,
                    slots: created.length,
                });
            }

            return NextResponse.json({
                success: true,
                groupId,
                status,
                created: created.length,
                skipped,
            }, { status: 201 });
        }

        // ── Réservation simple (comportement original) ────────────────────────────
        let data: z.infer<typeof createReservationSchema>;
        try {
            data = createReservationSchema.parse(body);
        } catch (zodErr) {
            if (zodErr instanceof z.ZodError) {
                return NextResponse.json({ error: 'Données invalides', details: zodErr.issues }, { status: 400 });
            }
            throw zodErr;
        }

        if ((data.onBehalfOfUserId || data.isUnassignedDriver) && !canManageDriver) {
            return forbiddenResponse('Seul un responsable peut réserver au nom d\'un autre chauffeur ou déclarer "Chauffeur non décidé".');
        }

        if (isForSelf(data, session.user.id) && !canReserveForSelf(userRoles, vehicleType)) {
            return forbiddenResponse(SELF_RESERVATION_FORBIDDEN);
        }

        const start = new Date(data.startTime);
        const end = new Date(data.endTime);

        // Vérification de chevauchement : une seule requête pour VALIDATED et PENDING
        const conflicts = await db.execute({
            sql: `
                SELECT id, status
                FROM "Reservation"
                WHERE vehicleId = ?
                AND status IN ('VALIDATED', 'PENDING')
                AND (startTime < ? AND endTime > ?)
            `,
            args: [vehicleId, end.toISOString(), start.toISOString()]
        });

        const hasValidated = conflicts.rows.some(r => r.status === 'VALIDATED');
        const hasPending   = conflicts.rows.some(r => r.status === 'PENDING');

        // Tout le monde est bloqué par une réservation VALIDÉE
        if (hasValidated) {
            return NextResponse.json({ error: 'Ce créneau chevauche une réservation déjà validée.' }, { status: 409 });
        }
        // Tout le monde est bloqué par une réservation EN ATTENTE
        if (hasPending) {
            return NextResponse.json({ error: 'Ce créneau chevauche une demande de réservation déjà en attente.' }, { status: 409 });
        }

        let userEmail = session.user.email as string;
        let userName = session.user.name || session.user.email as string;

        if (data.isUnassignedDriver || data.onBehalfOfUserId === 'UNASSIGNED') {
            userName = UNASSIGNED_DRIVER_NAME;
            userEmail = session.user.email as string;
        } else if (data.onBehalfOfUserId) {
            const targetResult = await db.execute({
                sql: `SELECT id, name, email FROM "User" WHERE id = ?`,
                args: [data.onBehalfOfUserId]
            });
            if (targetResult.rows.length === 0) {
                return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
            }
            userEmail = targetResult.rows[0].email as string;
            userName = (targetResult.rows[0].name as string) || userEmail;
            if (isOwnEmail(userEmail, session.user.email) && !canReserveForSelf(userRoles, vehicleType)) {
                return forbiddenResponse(SELF_RESERVATION_FORBIDDEN);
            }
        }

        const id = crypto.randomUUID();

        await db.execute({
            sql: `
                INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, reason, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `,
            args: [
                id,
                vehicleId,
                userEmail,
                userName,
                start.toISOString(),
                end.toISOString(),
                data.reason || null,
                status
            ]
        });

        // Si la réservation est en attente, notifier les ADMIN, présidents et cadres
        if (status === 'PENDING') {
            try {
                const vehicleResult = await db.execute({
                    sql: `SELECT name, ulId FROM "Vehicle" WHERE id = ?`,
                    args: [vehicleId]
                });
                const vehicleName = vehicleResult.rows[0]?.name as string || vehicleId;
                const vehicleUlId = vehicleResult.rows[0]?.ulId as string || 'ul-paris-18';
                const requesterName = session.user.name || session.user.email;

                const { sendPushNotification } = await import('@/lib/push');

                // Un seul envoi pour ADMIN, présidents, cadres et responsables véhicule : qui cumule plusieurs rôles ne reçoit qu'une notification
                await sendPushNotification({
                    roles: RESERVATION_VALIDATOR_ROLES,
                    headings: { fr: `📋 Nouvelle demande de réservation`, en: `📋 New reservation request` },
                    contents: {
                        fr: `${requesterName} demande ${vehicleName} du ${start.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} au ${end.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}. En attente de validation.`,
                        en: `${requesterName} requests ${vehicleName} from ${start.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} to ${end.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}. Pending validation.`
                    },
                    mail: { kind: 'reservation-requested', vehicle: vehicleName, start, end },
                    url: `/vehicles/${encodeURIComponent(vehicleName)}`,
                    ulId: vehicleUlId
                });
            } catch (notifErr) {
                console.error('Failed to send reservation notification:', notifErr);
            }
        }

        // Réservation faite pour un autre chauffeur : il est prévenu
        await notifyReservationCreated({
            vehicleId,
            reservation: { start, end, userEmail, userName, status },
            actor: session.user,
        });

        return NextResponse.json({ success: true, id, status }, { status: 201 });
    } catch (error) {
        console.error('Failed to create reservation:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Réservation d'un véhicule", entityType: 'reservation' });
