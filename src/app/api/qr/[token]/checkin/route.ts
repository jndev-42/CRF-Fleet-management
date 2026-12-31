import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isQrBlocked, canManageVehicles } from '@/lib/roles';
import { getRenaultVehicleData, isConnectedInDb } from '@/lib/vehicle-connection';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import {
    MAX_KM_PER_DAY,
    checkMileageAnomaly,
    elapsedDays,
    formatElapsed,
    negativeMileageMessage,
} from '@/lib/utils/mileageAnomaly';
import { withAudit } from '@/lib/audit/log';
import { freezeChecklistLabels } from '@/lib/checklistLabels';
import { MAINTENANCE_MISSION_TYPE } from '@/lib/mission-types';
import { requiresDesinfOnReturn, DESINF_RETURN_CHOICES, NO_DESINF } from '@/lib/desinfOnReturn';
import { completedMaintenanceSchema, insertCompletedMaintenance } from '@/lib/maintenanceRecords';
import { parisDay } from '@/lib/maintenanceUtils';
import { checkInMechanicalCheckSchema, type MechanicalCheckRecord } from '@/lib/mechanicalCheck';
import {
    MechanicalCheckAlreadyCompletedError,
    hasCompletedMechanicalCheckForTrip,
    insertMechanicalCheck,
    isMechanicalCheckDue,
    sendMechanicalCheckNotification,
} from '@/lib/mechanicalCheckServer';

/**
 * POST /api/qr/[token]/checkin
 *
 * Checks in the active trip for the vehicle identified by a QR token.
 * Access : le conducteur, le second conducteur ou un administrateur — aucun contrôle
 * d'UL. Le prédicat QR (`isQrBlocked`) ne refuse que les comptes portant INACTIF/GUEST.
 */

const checkInSchema = z.object({
    mileageIn: z.number().min(0).optional(),
    fuelIn: z.number().min(0).max(100).optional(),
    parkingIn: z.string().optional(),
    conditionIn: z.string().min(1, "L'état du véhicule est requis"),
    cleanlinessIn: z.string().optional(),
    incident: z.string().optional(),
    commentsIn: z.string().optional(),
    checklistIn: z.record(z.string(), z.boolean()).optional(),
    desinfResponsable: z.string().optional(),
    desinfLotNumber: z.string().optional(),
    desinfType: z.enum(DESINF_RETURN_CHOICES).optional(),
    /** Confirmation explicite d'un kilométrage inhabituel (cf. src/lib/utils/mileageAnomaly.ts). */
    confirmMileageAnomaly: z.boolean().optional(),
    /** Trajet « Révision / Contrôle technique » : opérations effectuées (ignoré sinon). */
    completedMaintenance: completedMaintenanceSchema.optional(),
    /** Vérification mécanique mensuelle au retour (complétée ou esquivée avec motif). */
    mechanicalCheck: checkInMechanicalCheckSchema.optional(),
});

async function postHandler(
    request: Request,
    { params }: { params: Promise<{ token: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        if (isQrBlocked(session.user.roles || [])) {
            return forbiddenResponse('Compte inactif — accès refusé');
        }

        const { token } = await params;
        const body = await request.json();
        const data = checkInSchema.parse(body);

        // Resolve token → vehicle
        const vehicleRes = await db.execute({
            sql: `SELECT * FROM Vehicle WHERE qrToken = ?`,
            args: [token],
        });

        if (vehicleRes.rows.length === 0) {
            return NextResponse.json({ error: 'QR Code invalide ou expiré' }, { status: 404 });
        }

        const vehicle = vehicleRes.rows[0];

        // Find active trip for this vehicle
        const tripRes = await db.execute({
            sql: `SELECT * FROM Trip WHERE vehicleId = ? AND checkInAt IS NULL LIMIT 1`,
            args: [vehicle.id],
        });

        if (tripRes.rows.length === 0) {
            return NextResponse.json({ error: 'Aucun emprunt actif pour ce véhicule' }, { status: 404 });
        }

        const trip = tripRes.rows[0];

        // Authorization: driver, second driver, or admin
        const userId = session.user.id;
        const isAdmin = canManageVehicles(session.user.roles || []);
        const isFirstDriver = userId === trip.driverId;
        const isSecondDriver = userId === trip.secondDriverId;

        if (!isAdmin && !isFirstDriver && !isSecondDriver) {
            return forbiddenResponse("Vous n'êtes pas autorisé à rendre ce véhicule. Seul l'emprunteur peut le faire via ce QR Code.");
        }

        // Fetch live Renault data if connected and data not supplied
        let finalMileageIn = data.mileageIn;
        let finalFuelIn = data.fuelIn;
        const vehicleId = vehicle.id as string;
        const isConnected = await isConnectedInDb(vehicleId);

        const VALIDATION_WINDOW_MS = 5 * 60 * 1000;
        let cockpitTimestampMs: number | null = null;

        if (isConnected && (finalMileageIn === undefined || finalFuelIn === undefined)) {
            try {
                const rData = await getRenaultVehicleData(vehicleId);
                if (finalMileageIn === undefined && rData.totalMileage !== null) {
                    finalMileageIn = rData.totalMileage;
                }
                if (finalFuelIn === undefined) {
                    if (rData.isElectric && rData.batteryLevel !== null) {
                        finalFuelIn = rData.batteryLevel;
                    } else if (!rData.isElectric && rData.fuelQuantity !== null) {
                        finalFuelIn = Math.min(
                            Math.round((rData.fuelQuantity / (Number(vehicle.maxFuelCapacity) || 50)) * 100),
                            100
                        );
                    }
                }
                if (rData.cockpitTimestamp) {
                    cockpitTimestampMs = new Date(rData.cockpitTimestamp).getTime();
                }
            } catch (e) {
                console.error('Failed to get live Renault data during QR checkin:', e);
            }
        }

        if (finalMileageIn === undefined || finalFuelIn === undefined) {
            return NextResponse.json(
                { error: 'Données manquantes : kilométrage et niveau de carburant requis' },
                { status: 400 }
            );
        }

        // Contrôle de plausibilité du kilométrage — bloc strictement identique à celui de
        // src/app/api/trips/[id]/checkin/route.ts (mêmes messages, même code, mêmes champs).
        // Invariant : data.mileageIn !== undefined ⇔ saisie manuelle
        // (cf. CheckInForm.tsx, qui n'envoie mileageIn que si !isConnected).
        // Ne pas remplacer par finalMileageIn : les km remontés par Renault ne sont pas contrôlés.
        // trip.mileageOut est NULLABLE en base et Number(null) === 0, d'où le garde explicite.
        if (data.mileageIn !== undefined && trip.mileageOut !== null) {
            const mileageOut = Number(trip.mileageOut);
            const checkOutAt = String(trip.checkOutAt);
            const anomaly = checkMileageAnomaly(data.mileageIn, mileageOut, checkOutAt);

            if (anomaly === 'negative') {
                return NextResponse.json(
                    { error: negativeMileageMessage(mileageOut) },
                    { status: 400 }
                );
            }

            if (anomaly === 'excessive' && !data.confirmMileageAnomaly) {
                return NextResponse.json({
                    error: 'Kilométrage inhabituel, confirmation requise.',
                    code: 'MILEAGE_CONFIRM_REQUIRED',
                    delta: data.mileageIn - mileageOut,
                    maxKm: MAX_KM_PER_DAY * elapsedDays(checkOutAt),
                    durationLabel: formatElapsed(checkOutAt),
                }, { status: 400 });
            }
        }

        // Désinfection à chaque retour (non-VPSP : desinfTracking ; VPSP : desinfOnReturn) : même
        // garde que PATCH /api/trips/[id]/checkin, hors mission Désinfection.
        const desinfAtReturn = requiresDesinfOnReturn({
            type: vehicle.type as string | null,
            desinfTracking: vehicle.desinfTracking as number | null,
            desinfOnReturn: vehicle.desinfOnReturn as number | null,
        }, trip.missionType as string | null);
        // « Pas de désinf » (aucune) : ni lot ni responsable, rien dans l'historique.
        const noDesinfAtReturn = desinfAtReturn && data.desinfType === NO_DESINF;
        if (desinfAtReturn) {
            if (!data.desinfType || (!noDesinfAtReturn && !data.desinfLotNumber?.trim())) {
                return NextResponse.json(
                    { error: 'Le numéro de lot et le type de désinfection sont requis pour ce véhicule (suivi activé)' },
                    { status: 400 }
                );
            }
        }

        // Vérification mécanique mensuelle : si due au moment du retour et pas déjà complétée sur cette sortie
        // (cas d'une sortie à cheval sur un changement de mois), obligatoire (complétée ou esquivée avec motif).
        const mechanicalCheckEnabled = Number(vehicle.mechanicalCheckEnabled ?? 0) === 1;
        const alreadyCompletedForTrip = mechanicalCheckEnabled
            ? await hasCompletedMechanicalCheckForTrip(db, String(trip.id))
            : false;
        const mechanicalCheckDue = !alreadyCompletedForTrip
            && await isMechanicalCheckDue(db, vehicleId, mechanicalCheckEnabled);
        if (mechanicalCheckDue && !data.mechanicalCheck) {
            return NextResponse.json(
                { error: 'La vérification mécanique mensuelle est attendue au retour (complétez-la ou indiquez un motif).' },
                { status: 400 }
            );
        }

        const timestamp = new Date().toISOString();
        const checkInTimeMs = new Date(timestamp).getTime();

        let renaultDataValidated: number | null = null;
        if (isConnected) {
            renaultDataValidated = (cockpitTimestampMs !== null &&
                cockpitTimestampMs >= checkInTimeMs - VALIDATION_WINDOW_MS) ? 1 : 0;
        }

        const tx = await db.transaction('write');
        let recordedMechanicalCheck: MechanicalCheckRecord | null = null;
        try {
            const checklistInLabels = await freezeChecklistLabels(tx, vehicleId, data.checklistIn);

            await tx.execute({
                sql: `UPDATE Trip SET
                        checkInAt = ?, mileageIn = ?, fuelIn = ?, parkingIn = ?,
                        conditionIn = ?, cleanlinessIn = ?, incident = ?, commentsIn = ?,
                        checklistIn = ?, checklistInLabels = ?, renaultDataValidated = ?, renaultLastCheckedAt = ?,
                        desinfResponsable = ?, desinfLotNumber = ?, desinfType = ?
                      WHERE id = ?`,
                args: [
                    timestamp,
                    finalMileageIn,
                    finalFuelIn,
                    data.parkingIn || null,
                    data.conditionIn,
                    data.cleanlinessIn || null,
                    data.incident || null,
                    data.commentsIn || null,
                    data.checklistIn ? JSON.stringify(data.checklistIn) : null,
                    checklistInLabels,
                    renaultDataValidated,
                    renaultDataValidated !== null ? timestamp : null,
                    // Désinfection au rendu : le responsable est toujours l'utilisateur qui rend le véhicule
                    // (pris dans la session, jamais dans la requête).
                    noDesinfAtReturn
                        ? null
                        : desinfAtReturn
                            ? (session.user.name || session.user.email || null)
                            : (data.desinfResponsable || null),
                    noDesinfAtReturn ? null : (data.desinfLotNumber || null),
                    // Une mission Désinfection n'enregistre pas de type : « Trimestrielle » se déduit de la mission.
                    desinfAtReturn ? (data.desinfType || null) : null,
                    trip.id,
                ],
            });

            await tx.execute({
                sql: `UPDATE Vehicle SET status = 'AVAILABLE', mileage = ?, fuelLevel = ?, parkingSpot = ?, updatedAt = ? WHERE id = ?`,
                args: [
                    finalMileageIn,
                    finalFuelIn,
                    data.parkingIn || vehicle.parkingSpot,
                    timestamp,
                    vehicle.id,
                ],
            });

            if (trip.missionType === 'Désinfection') {
                await tx.execute({
                    sql: `UPDATE Vehicle SET lastDesinfDate = date('now'), nextDesinfMaxDate = date('now', '+' || COALESCE(desinfIntervalMonths, 3) || ' months') WHERE id = ?`,
                    args: [vehicle.id],
                });
            }

            // Passage au garage : passages d'entretien déclarés au retour (domain-model § 5)
            if (trip.missionType === MAINTENANCE_MISSION_TYPE) {
                await insertCompletedMaintenance(tx, {
                    vehicleId: String(vehicle.id),
                    vehicleType: vehicle.type as string | null,
                    pollutionTracking: !!Number(vehicle.pollutionTracking),
                    completed: data.completedMaintenance,
                    date: parisDay(),
                    mileage: finalMileageIn,
                });
            }

            if (mechanicalCheckDue && data.mechanicalCheck) {
                const performedByName = session.user.name || session.user.email || null;
                recordedMechanicalCheck = data.mechanicalCheck.mode === 'COMPLETED'
                    ? await insertMechanicalCheck(tx, {
                        mode: 'COMPLETED',
                        vehicleId,
                        tripId: String(trip.id),
                        stage: 'CHECKIN',
                        performedById: userId,
                        performedByName,
                        items: data.mechanicalCheck.items,
                    })
                    : await insertMechanicalCheck(tx, {
                        mode: 'SKIPPED',
                        vehicleId,
                        tripId: String(trip.id),
                        stage: 'CHECKIN',
                        performedById: userId,
                        performedByName,
                        reason: data.mechanicalCheck.reason,
                    });
            }

            await tx.commit();
        } catch (e) {
            await tx.rollback();
            if (e instanceof MechanicalCheckAlreadyCompletedError) {
                return NextResponse.json({ error: e.message }, { status: 400 });
            }
            throw e;
        }

        if (recordedMechanicalCheck) {
            await sendMechanicalCheckNotification({
                check: recordedMechanicalCheck,
                vehicleName: String(vehicle.name),
                vehicleUlId: (vehicle.ulId as string | null) ?? null,
                excludeUserId: userId,
            });
        }

        return NextResponse.json({ success: true, checkInAt: timestamp });

    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error during QR checkin:', error);
        return NextResponse.json({ error: 'Erreur lors du retour du véhicule' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Restitution d'un véhicule via QR code", entityType: 'trip' });
