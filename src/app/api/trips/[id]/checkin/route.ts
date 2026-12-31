import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getRenaultVehicleData, isConnectedInDb } from '@/lib/vehicle-connection';
import { auth } from '@/auth';
import { canManageVehicles, ROLES } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { checkInSchema } from './schema';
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
import { requiresDesinfOnReturn, NO_DESINF } from '@/lib/desinfOnReturn';
import { insertCompletedMaintenance } from '@/lib/maintenanceRecords';
import { parisDay } from '@/lib/maintenanceUtils';
import { omitVehicleR2Keys } from '@/lib/vehiclePhoto';
import { isR2Ref } from '@/lib/media/refs';
import { assertRefBindable } from '@/lib/media/server';
import {
    MechanicalCheckAlreadyCompletedError,
    hasCompletedMechanicalCheckForTrip,
    insertMechanicalCheck,
    isMechanicalCheckDue,
    sendMechanicalCheckNotification,
} from '@/lib/mechanicalCheckServer';
import type { MechanicalCheckRecord } from '@/lib/mechanicalCheck';
// Increase duration limits for Vercel Serverless Functions
export const maxDuration = 30; // 30 seconds max duration

async function patchHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // 1. Auth check FIRST — before any DB query or body parsing
        const session = await auth();
        const userId = session?.user?.id;

        if (!userId) {
            return unauthorizedResponse();
        }

        const userRoles = session.user.roles || [];
        const isAdmin = canManageVehicles(userRoles);

        // 2. Parse & validate body
        const { id } = await params;
        const body = await request.json();
        const data = checkInSchema.parse(body);

        // 3. Fetch trip
        const tripResult = await db.execute({
            sql: `SELECT t.*, v.ulId AS vehicleUlId, v.assignedUlId AS vehicleAssignedUlId
                  FROM Trip t LEFT JOIN Vehicle v ON v.id = t.vehicleId
                  WHERE t.id = ?`,
            args: [id]
        });
        const trip = tripResult.rows.length > 0 ? tripResult.rows[0] : null;

        // Cloisonnement UL des gestionnaires : le conducteur et le second conducteur
        // rendent leur propre trajet quelle que soit l'UL (emprunt QR inter-UL) ; un
        // gestionnaire d'une autre UL ne voit qu'un trajet inconnu.
        const isTripDriver = !!trip && (userId === trip.driverId || userId === trip.secondDriverId);
        if (!trip || (!isTripDriver && isOutsideVehicleAccess(userRoles, session.user.ulId, trip.vehicleUlId, trip.vehicleAssignedUlId, session.user.dtUlIds))) {
            return NextResponse.json(
                { error: 'Sortie non trouvée' },
                { status: 404 }
            );
        }

        if (trip.checkInAt) {
            return NextResponse.json(
                { error: 'Ce véhicule a déjà été rendu' },
                { status: 400 }
            );
        }

        // 4. Authorization: only the driver, second driver, or admin can check in
        const isFirstDriver = userId === trip.driverId;
        const isSecondDriver = userId === trip.secondDriverId;

        if (!isAdmin && !isFirstDriver && !isSecondDriver) {
            return forbiddenResponse("Vous n'êtes pas autorisé à rendre ce véhicule. Seul l'emprunteur ou un administrateur peut le faire.");
        }

        // Dossier de photos : un préfixe R2 déjà en place est conservé ; un ancien id
        // Drive est REMPLACÉ par le préfixe R2 reçu (l'envoi du rendu y a recopié les
        // photos d'emprunt). La référence reçue doit être de l'UL du véhicule et n'être
        // portée par aucun autre enregistrement.
        const currentFolder = (trip.driveFolderId as string | null) || null;
        let nextDriveFolderId = currentFolder || data.driveFolderId || null;
        if (data.driveFolderId && data.driveFolderId !== currentFolder && (!currentFolder || !isR2Ref(currentFolder))) {
            const bindError = await assertRefBindable(data.driveFolderId, {
                type: 'trip-photos', table: 'Trip', rowId: id, ulIds: [trip.vehicleUlId as string | null],
            });
            if (bindError) {
                return NextResponse.json({ error: bindError }, { status: 400 });
            }
            nextDriveFolderId = currentFolder && !isR2Ref(data.driveFolderId) ? currentFolder : data.driveFolderId;
        }

        const vehicleResult = await db.execute({
            sql: `SELECT * FROM Vehicle WHERE id = ?`,
            args: [trip.vehicleId]
        });
        const vehicle = vehicleResult.rows[0];

        // Fetch live Renault data if vehicle is connected and data is missing
        let finalMileageIn = data.mileageIn;
        let finalFuelIn = data.fuelIn;
        const connectedVehicleId = vehicle.id as string;
        const isConnectedVehicle = await isConnectedInDb(connectedVehicleId);

        const VALIDATION_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
        let cockpitTimestampMs: number | null = null;

        if (isConnectedVehicle && (finalMileageIn === undefined || finalFuelIn === undefined)) {
            try {
                const rData = await getRenaultVehicleData(connectedVehicleId);
                if (finalMileageIn === undefined && rData.totalMileage !== null) {
                    finalMileageIn = rData.totalMileage;
                }
                if (finalFuelIn === undefined) {
                    if (rData.isElectric && rData.batteryLevel !== null) {
                        finalFuelIn = rData.batteryLevel;
                    } else if (!rData.isElectric && rData.fuelQuantity !== null) {
                        finalFuelIn = Math.min(Math.round((rData.fuelQuantity / (Number(vehicle.maxFuelCapacity) || 50)) * 100), 100);
                    }
                }
                if (rData.cockpitTimestamp) {
                    cockpitTimestampMs = new Date(rData.cockpitTimestamp).getTime();
                }
            } catch (e) {
                console.error('Failed to get live Renault data during checkin', e);
            }
        }

        if (finalMileageIn === undefined || finalFuelIn === undefined) {
            return NextResponse.json(
                { error: 'Données manquantes : kilométrage et niveau de carburant requis' },
                { status: 400 }
            );
        }

        // Contrôle de plausibilité du kilométrage — saisie manuelle uniquement.
        // Invariant : data.mileageIn !== undefined ⇔ saisie manuelle
        // (cf. CheckInModal.tsx et CheckInForm.tsx). Couplage par convention,
        // que rien d'autre ne protège : ne pas remplacer par finalMileageIn,
        // sinon les km remontés par Renault seraient contrôlés eux aussi.
        // trip.mileageOut est NULLABLE en base et Number(null) === 0 : sans le garde,
        // un trip sans km de départ déclencherait un « excessive » systématique.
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

        // Pour les missions Désinfection (VPSP), le responsable et le numéro de lot sont obligatoires
        if (trip.missionType === 'Désinfection') {
            if (!data.desinfResponsable || !data.desinfLotNumber) {
                return NextResponse.json(
                    { error: 'Le responsable de la désinfection et le numéro de lot sont requis pour une mission Désinfection' },
                    { status: 400 }
                );
            }
        }

        // Désinfection à chaque retour (non-VPSP : desinfTracking ; VPSP : desinfOnReturn) : lot et type
        // obligatoires, sauf au retour d'une mission Désinfection (qui saisit déjà le lot). N'avance
        // jamais l'échéance périodique : seule la mission Désinfection recalcule nextDesinfMaxDate.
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
            ? await hasCompletedMechanicalCheckForTrip(db, id)
            : false;
        const mechanicalCheckDue = !alreadyCompletedForTrip
            && await isMechanicalCheckDue(db, String(vehicle.id), mechanicalCheckEnabled);
        if (mechanicalCheckDue && !data.mechanicalCheck) {
            return NextResponse.json(
                { error: 'La vérification mécanique mensuelle est attendue au retour (complétez-la ou indiquez un motif).' },
                { status: 400 }
            );
        }

        // Mettre à jour le trip et le véhicule en transaction
        const tx = await db.transaction('write');
        const timestamp = new Date().toISOString();
        const checkInTimeMs = new Date(timestamp).getTime();
        let recordedMechanicalCheck: MechanicalCheckRecord | null = null;

        // Compute Renault data validation status for connected vehicles
        let renaultDataValidated: number | null = null;
        if (isConnectedVehicle) {
            if (cockpitTimestampMs !== null && cockpitTimestampMs >= checkInTimeMs - VALIDATION_WINDOW_MS) {
                renaultDataValidated = 1; // Validated: Renault data is fresh
            } else {
                renaultDataValidated = 0; // Pending: cockpit timestamp not fresh enough
            }
        }

        try {
            const checklistInLabels = await freezeChecklistLabels(tx, String(trip.vehicleId), data.checklistIn);

            await tx.execute({
                sql: `UPDATE Trip SET
                        checkInAt = ?, mileageIn = ?, fuelIn = ?, parkingIn = ?, conditionIn = ?, cleanlinessIn = ?,
                        incident = ?,
                        commentsIn = ?, parkingPhoto = ?, driveFolderId = ?, checklistIn = ?, checklistInLabels = ?,
                        renaultDataValidated = ?, renaultLastCheckedAt = ?,
                        desinfResponsable = ?, desinfLotNumber = ?, desinfType = ?,
                        photosSkippedIn = ?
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
                    data.parkingPhoto || null,
                    nextDriveFolderId,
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
                    // Dérogation « sans photo » : seulement si aucune photo n'est jointe au retour.
                    data.photosSkipped && !data.driveFolderId ? 1 : 0,
                    id
                ]
            });

            await tx.execute({
                sql: `UPDATE Vehicle SET
                        status = 'AVAILABLE', mileage = ?, fuelLevel = ?, parkingSpot = ?, updatedAt = ?
                      WHERE id = ?`,
                args: [
                    finalMileageIn,
                    finalFuelIn,
                    data.parkingIn || vehicle.parkingSpot,
                    timestamp,
                    trip.vehicleId
                ]
            });

            // Pour les missions Désinfection : mise à jour des dates de désinf. du véhicule au retour
            if (trip.missionType === 'Désinfection') {
                await tx.execute({
                    sql: `UPDATE Vehicle SET lastDesinfDate = date('now'), nextDesinfMaxDate = date('now', '+' || COALESCE(desinfIntervalMonths, 3) || ' months') WHERE id = ?`,
                    args: [trip.vehicleId]
                });
            }

            // Passage au garage : passages d'entretien déclarés au retour (domain-model § 5)
            if (trip.missionType === MAINTENANCE_MISSION_TYPE) {
                await insertCompletedMaintenance(tx, {
                    vehicleId: String(trip.vehicleId),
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
                        vehicleId: String(vehicle.id),
                        tripId: id,
                        stage: 'CHECKIN',
                        performedById: userId,
                        performedByName,
                        items: data.mechanicalCheck.items,
                    })
                    : await insertMechanicalCheck(tx, {
                        mode: 'SKIPPED',
                        vehicleId: String(vehicle.id),
                        tripId: id,
                        stage: 'CHECKIN',
                        performedById: userId,
                        performedByName,
                        reason: data.mechanicalCheck.reason,
                    });
            }

            await tx.commit();

            if (recordedMechanicalCheck) {
                await sendMechanicalCheckNotification({
                    check: recordedMechanicalCheck,
                    vehicleName: String(vehicle.name),
                    vehicleUlId: (vehicle.ulId as string | null) ?? null,
                    excludeUserId: userId,
                });
            }

            // Incident push notification (non-blocking, after commit)
            if (data.conditionIn === "Problème signalé" || data.incident) {
                try {
                    const { sendPushNotification } = await import('@/lib/push');
                    const vName = vehicle.name || 'Véhicule inconnu';

                    await sendPushNotification({
                        roles: ['PRESIDENT', ROLES.RESP_VEHICULE],
                        headings: { en: `Incident signalé au retour de ${vName}`, fr: `Incident signalé au retour de ${vName}` },
                        contents: {
                            en: `Un incident a été signalé lors du retour de ${vName}. Problème: ${data.incident || 'Non spécifié'}`,
                            fr: `Un incident a été signalé lors du retour de ${vName}. Problème: ${data.incident || 'Non spécifié'}`
                        },
                        mail: { kind: 'checkin-incident', vehicle: String(vName) },
                        url: `/vehicles/${encodeURIComponent(String(vName))}`,
                        ulId: vehicle.ulId as string || 'ul-paris-18',
                        excludeUserId: userId
                    });
                } catch (pushError) {
                    console.error('Erreur lors de l\'envoi de la notification Push Incident (Retour):', pushError);
                }
            }

            const updatedTrip = {
                ...trip,
                checkInAt: timestamp,
                mileageIn: finalMileageIn,
                fuelIn: finalFuelIn,
                parkingIn: data.parkingIn || null,
                conditionIn: data.conditionIn,
                incident: data.incident || null,
                commentsIn: data.commentsIn || null,
                parkingPhoto: data.parkingPhoto || null,
                vehicle: {
                    ...omitVehicleR2Keys(vehicle),
                    status: 'AVAILABLE',
                    mileage: finalMileageIn,
                    fuelLevel: finalFuelIn,
                    parkingSpot: data.parkingIn || vehicle.parkingSpot,
                    updatedAt: timestamp
                }
            };

            return NextResponse.json(updatedTrip);
        } catch (e) {
            await tx.rollback();
            if (e instanceof MechanicalCheckAlreadyCompletedError) {
                return NextResponse.json({ error: e.message }, { status: 400 });
            }
            throw e;
        }
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Données invalides', details: error.issues },
                { status: 400 }
            );
        }
        console.error('Error checking in:', error);
        return NextResponse.json(
            { error: 'Erreur lors du retour du véhicule' },
            { status: 500 }
        );
    }
}

export const PATCH = withAudit(patchHandler, { action: "Restitution d'un véhicule", entityType: 'trip' });
