import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageVehicles } from '@/lib/roles';
import { getBackingDtId } from '@/lib/dt/backing';
import { isOutsideUlForRead } from '@/lib/dt/readScope';
import { recalcVehicleStatus } from '@/lib/vehicleStatusRecalc';
import { withAudit } from '@/lib/audit/log';
import { DEFAULT_MIN_FUEL_RETURN_PERCENT } from '@/lib/maintenanceUtils';
import { listVehicleDocuments, deleteVehicleDocuments } from '@/lib/vehicleDocuments/server';
import { vehicleTypeSchema, vehicleMetadataFields, vehicleDueFields, optionalIsoDateSchema, vinSchema } from '@/lib/vehicleMetadata';
import { isVpspVehicleType } from '@/lib/mission-types';
import { canonicalVehicleType } from '@/lib/vehicleTypes';
import { getTripsMechanicalChecks, getVehicleMechanicalCheckStatus } from '@/lib/mechanicalCheckServer';

export const dynamic = 'force-dynamic';

const updateVehicleSchema = z.object({
    name: z.string().trim().min(1).optional(),
    type: vehicleTypeSchema.optional(),
    plate: z.string().min(1).optional(),
    status: z.enum(['AVAILABLE', 'IN_USE', 'MAINTENANCE']).optional(),
    parkingSpot: z.string().optional().nullable(),
    fuelLevel: z.number().min(0).max(100).optional(),
    mileage: z.number().min(0).optional(),
    hasDSA: z.boolean().optional(),
    desinfTracking: z.boolean().optional(),
    desinfIntervalMonths: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    /** VPSP uniquement : lot et type demandés à chaque retour, en plus de la désinfection périodique. Forcé à `false` pour un autre type. */
    desinfOnReturn: z.boolean().optional(),
    /** Vérification mécanique mensuelle demandée au 1er emprunt du mois. */
    mechanicalCheckEnabled: z.boolean().optional(),
    notes: z.string().optional().nullable(),
    fuelType: z.string().optional().nullable(),
    transmission: z.enum(['Manuelle', 'Automatique']).optional().nullable(),
    maxFuelCapacity: z.number().int().min(1).optional().nullable(),
    maxBatteryCapacityKwh: z.number().int().min(1).optional().nullable(),
    firstRegistrationDate: optionalIsoDateSchema,
    revisionKmInterval: z.number().int().positive().optional().nullable(),
    revisionYearInterval: z.number().int().positive().optional().nullable(),
    ...vehicleMetadataFields,
    ...vehicleDueFields,
    vin: vinSchema,
});

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const { id } = await params;

        // Fetch vehicle by name since [id] is now the vehicle name
        const vehicleResult = await db.execute({
            sql: `SELECT * FROM Vehicle WHERE name = ?`,
            args: [id]
        });

        if (vehicleResult.rows.length === 0) {
            return NextResponse.json(
                { error: 'Véhicule non trouvé' },
                { status: 404 }
            );
        }

        const row = vehicleResult.rows[0];

        // Pas de fuite d'existence inter-UL : un véhicule d'une autre UL renvoie
        // un 404 identique à "non trouvé" (l'accès via QR code reste séparé, cf. /api/qr/[token]/vehicle)
        if (await isOutsideUlForRead(session.user.roles || [], session.user.ulId, row.ulId, session.user.dtUlIds, row.assignedUlId)) {
            return NextResponse.json(
                { error: 'Véhicule non trouvé' },
                { status: 404 }
            );
        }

        // Lecture d'une autre UL de la DT (vue globale) : pas d'e-mail ni de détail d'erreur
        // des membres d'une autre UL (l'e-mail du lecteur lui-même reste visible).
        const crossUl = isOutsideVehicleAccess(session.user.roles || [], session.user.ulId, row.ulId, row.assignedUlId, session.user.dtUlIds);
        const ownEmail = (session.user.email ?? '').toLowerCase();
        const visibleEmail = (email: unknown): string | null =>
            !email ? null : (!crossUl || String(email).toLowerCase() === ownEmail ? String(email) : null);

        // Règles d'emprunt de l'UL qui gère le véhicule : l'UL attributaire s'il est attribué, sinon son UL.
        const rulesUlId = (row.assignedUlId as string | null) ?? row.ulId;
        const ulRes = rulesUlId
            ? await db.execute({ sql: `SELECT minFuelReturnPercent, checkoutPhotosRequired FROM UniteLocale WHERE id = ?`, args: [rulesUlId] })
            : null;
        // Nom de l'UL attributaire (badge, contrôle d'attribution).
        const assignedUlName = row.assignedUlId
            ? ((await db.execute({ sql: `SELECT name FROM UniteLocale WHERE id = ?`, args: [row.assignedUlId] })).rows[0]?.name as string | undefined) ?? null
            : null;
        const minFuelReturnPercent = (ulRes?.rows[0]?.minFuelReturnPercent as number | null | undefined)
            ?? DEFAULT_MIN_FUEL_RETURN_PERCENT;
        const checkoutPhotosRequired = Number(ulRes?.rows[0]?.checkoutPhotosRequired ?? 0) === 1;

        // Fetch trips using the actual vehicle UUID — JOIN User to get display name/email
        const tripsResult = await db.execute({
            sql: `SELECT t.*,
                         u.name  AS driverName,
                         u.email AS driverEmail,
                         u2.name  AS secondDriverName,
                         u2.email AS secondDriverEmail
                  FROM Trip t
                  JOIN "User" u ON u.id = t.driverId
                  LEFT JOIN "User" u2 ON u2.id = t.secondDriverId
                  WHERE t.vehicleId = ?
                  ORDER BY t.checkOutAt DESC LIMIT 20`,
            args: [row.id]
        });

        // Fetch active maintenance (started today or in the past, and not ended)
        const nowISO = new Date().toISOString();
        const todayDate = nowISO.split('T')[0];
        const maintenanceResult = await db.execute({
            sql: `SELECT id, startDate, endDate, reason
                  FROM "VehicleMaintenance"
                  WHERE vehicleId = ?
                    AND (
                      (startDate LIKE '%T%' AND startDate <= ?) OR
                      (startDate NOT LIKE '%T%' AND startDate <= ?)
                    )
                    AND (
                      endDate IS NULL OR
                      (endDate LIKE '%T%' AND endDate > ?) OR
                      (endDate NOT LIKE '%T%' AND endDate >= ?)
                    )
                  ORDER BY createdAt DESC LIMIT 1`,
            args: [row.id, nowISO, todayDate, nowISO, todayDate]
        });
        const activeMaint = maintenanceResult.rows[0] ?? null;

        // Connexion marque : exposée ici avec `lastError` car la route est déjà bornée à l'UL du véhicule
        const connectionResult = await db.execute({
            sql: `SELECT brand, status, lastError, connectedAt FROM "VehicleConnection" WHERE vehicleId = ?`,
            args: [row.id]
        });
        const connectionRow = connectionResult.rows[0] ?? null;

        const effectiveStatus = await recalcVehicleStatus(
            row.id as string,
            { currentStatus: row.status as string, hasActiveMaintenance: Boolean(activeMaint) },
        );

        const mechanicalCheckEnabled = Number(row.mechanicalCheckEnabled ?? 0) === 1;
        const [mechanicalCheckStatus, tripMechanicalChecks] = await Promise.all([
            getVehicleMechanicalCheckStatus(String(row.id), mechanicalCheckEnabled),
            getTripsMechanicalChecks(tripsResult.rows.map(tRow => String(tRow.id))),
        ]);

        const vehicle = {
            id: row.id,
            name: row.name,
            type: row.type,
            plate: row.plate,
            ulId: row.ulId as string | null,
            // Véhicule propre d'une DT (UL d'appui) : réservable et empruntable par tout chauffeur éligible.
            isDtOwned: (await getBackingDtId(row.ulId)) !== null,
            status: effectiveStatus,
            parkingSpot: row.parkingSpot,
            fuelLevel: row.fuelLevel,
            mileage: row.mileage,
            hasDSA: !!row.hasDSA,
            desinfTracking: !!row.desinfTracking,
            desinfIntervalMonths: (row.desinfIntervalMonths as number | null) ?? 3,
            desinfOnReturn: isVpspVehicleType(row.type as string | null) && Number(row.desinfOnReturn ?? 0) === 1,
            mechanicalCheckEnabled,
            mechanicalCheckStatus,
            minFuelReturnPercent,
            checkoutPhotosRequired,
            notes: row.notes,
            vin: row.vin,
            connection: connectionRow ? {
                brand: connectionRow.brand as string,
                status: connectionRow.status as string,
                lastError: crossUl ? null : connectionRow.lastError as string | null,
                connectedAt: connectionRow.connectedAt as string,
            } : null,
            fuelType: row.fuelType,
            transmission: row.transmission as string | null,
            maxFuelCapacity: row.maxFuelCapacity as number | null,
            maxBatteryCapacityKwh: row.maxBatteryCapacityKwh as number | null,
            lastDesinfDate: row.lastDesinfDate as string | null,
            nextDesinfMaxDate: row.nextDesinfMaxDate as string | null,
            firstRegistrationDate: row.firstRegistrationDate as string | null,
            revisionKmInterval: row.revisionKmInterval as number | null,
            revisionYearInterval: row.revisionYearInterval as number | null,
            brand: (row.brand as string | null) ?? null,
            model: (row.model as string | null) ?? null,
            seats: (row.seats as number | null) ?? null,
            insurance: (row.insurance as string | null) ?? null,
            // N° Série BAUS : propre aux VPSP.
            bausSerialNumber: isVpspVehicleType(row.type as string | null)
                ? (row.bausSerialNumber as string | null) ?? null
                : null,
            pollutionTracking: Number(row.pollutionTracking ?? 0) === 1,
            nextCtDateOverride: (row.nextCtDateOverride as string | null) ?? null,
            nextPollutionDateOverride: (row.nextPollutionDateOverride as string | null) ?? null,
            assignedUlId: (row.assignedUlId as string | null) ?? null,
            assignedUlName,
            // Documents liés — métadonnées seulement, jamais la clé R2 (servie par /documents/[documentId]).
            documents: await listVehicleDocuments(row.id as string),
            // Version de la photo — jamais la clé R2, servie par /photo.
            photoUpdatedAt: row.photoR2Key ? row.photoUpdatedAt as string | null : null,
            createdAt: new Date(row.createdAt as string),
            updatedAt: new Date(row.updatedAt as string),
            // La maintenance est un flag parallèle au statut : elle survit à `IN_USE`
            // (un véhicule parti en mission reste en maintenance et doit l'afficher).
            activeMaintenance: activeMaint ? {
                id: activeMaint.id as string,
                startDate: activeMaint.startDate as string,
                endDate: activeMaint.endDate as string | null,
                reason: activeMaint.reason as string,
            } : null,
            trips: tripsResult.rows.map((tRow) => ({
                id: tRow.id,
                vehicleId: tRow.vehicleId,
                driverId: tRow.driverId,
                secondDriverId: tRow.secondDriverId || null,
                driverName: tRow.driverName || null,
                driverEmail: visibleEmail(tRow.driverEmail),
                secondDriverName: tRow.secondDriverName || null,
                secondDriverEmail: visibleEmail(tRow.secondDriverEmail),
                missionType: tRow.missionType,
                missionName: tRow.missionName,
                missionLeadName: (tRow.missionLeadName as string | null) || null,
                photosSkipped: Number(tRow.photosSkipped ?? 0) === 1,
                photosSkippedIn: Number(tRow.photosSkippedIn ?? 0) === 1,
                checkOutAt: new Date(tRow.checkOutAt as string),
                mileageOut: tRow.mileageOut,
                fuelOut: tRow.fuelOut,
                conditionOut: tRow.conditionOut,
                cleanlinessOut: tRow.cleanlinessOut || null,
                parkingOut: tRow.parkingOut,
                dsaChecked: !!tRow.dsaChecked,
                commentsOut: tRow.commentsOut,
                checkInAt: tRow.checkInAt ? new Date(tRow.checkInAt as string) : null,
                mileageIn: tRow.mileageIn,
                fuelIn: tRow.fuelIn,
                conditionIn: tRow.conditionIn,
                cleanlinessIn: tRow.cleanlinessIn || null,
                parkingIn: tRow.parkingIn,
                incident: tRow.incident,
                commentsIn: tRow.commentsIn,
                parkingPhoto: tRow.parkingPhoto,
                driveFolderId: tRow.driveFolderId || null,
                renaultDataValidated: tRow.renaultDataValidated ?? null,
                renaultLastCheckedAt: tRow.renaultLastCheckedAt || null,
                desinfResponsable: tRow.desinfResponsable as string | null ?? null,
                desinfLotNumber: tRow.desinfLotNumber as string | null ?? null,
                desinfType: tRow.desinfType as string | null ?? null,
                desinfResponsableId: tRow.desinfResponsableId as string | null ?? null,
                mechanicalCheck: tripMechanicalChecks.get(String(tRow.id)) ?? null,
                createdAt: new Date(tRow.createdAt as string),
            }))
        };

        return NextResponse.json(vehicle);
    } catch (error) {
        console.error('Error fetching vehicle:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la récupération du véhicule' },
            { status: 500 }
        );
    }
}

async function patchHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!canManageVehicles(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const { id } = await params;
        const body = await request.json();
        const data = updateVehicleSchema.parse(body);

        // Fetch the current vehicle state (UUID, name, plate, hasDSA)
        const currentVehicleRes = await db.execute({
            sql: `SELECT id, name, type, plate, hasDSA, ulId, assignedUlId FROM Vehicle WHERE name = ?`,
            args: [id]
        });
        if (currentVehicleRes.rows.length === 0) {
            return NextResponse.json(
                { error: 'Véhicule non trouvé' },
                { status: 404 }
            );
        }
        const currentVehicle = currentVehicleRes.rows[0];

        if (isOutsideVehicleAccess(session?.user?.roles || [], session?.user?.ulId, currentVehicle.ulId, currentVehicle.assignedUlId, session?.user?.dtUlIds)) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const vehicleUuid = currentVehicle.id as string;
        const previousHasDSA = !!currentVehicle.hasDSA;

        // VIN : saisi à la main tant qu'aucune connexion constructeur n'existe (même règle que le
        // kilométrage, cf. metrics/route.ts). Connecté, le VIN est la clé de la connexion : refus.
        if (data.vin !== undefined) {
            const connection = await db.execute({
                sql: `SELECT 1 FROM "VehicleConnection" WHERE vehicleId = ?`,
                args: [vehicleUuid],
            });
            if (connection.rows.length > 0) {
                return NextResponse.json(
                    { error: 'Le VIN d\'un véhicule connecté est géré par sa connexion constructeur.' },
                    { status: 400 }
                );
            }
        }

        // Check if updating name and another vehicle already uses that name
        if (data.name !== undefined && data.name.toUpperCase() !== String(currentVehicle.name).toUpperCase()) {
            const existingName = await db.execute({
                sql: `SELECT id FROM Vehicle WHERE UPPER(TRIM(name)) = UPPER(?) AND id != ?`,
                args: [data.name, vehicleUuid]
            });
            if (existingName.rows.length > 0) {
                return NextResponse.json(
                    { error: 'Un véhicule avec ce nom existe déjà.' },
                    { status: 400 }
                );
            }
        }

        // Check if updating plate and another vehicle already uses that plate
        if (data.plate !== undefined && data.plate.trim().toUpperCase() !== String(currentVehicle.plate).toUpperCase()) {
            const existingPlate = await db.execute({
                sql: `SELECT id FROM Vehicle WHERE UPPER(plate) = UPPER(?) AND id != ?`,
                args: [data.plate.trim(), vehicleUuid]
            });
            if (existingPlate.rows.length > 0) {
                return NextResponse.json(
                    { error: "Un véhicule avec cette plaque d'immatriculation existe déjà." },
                    { status: 400 }
                );
            }
        }

        // N° Série BAUS : propre aux VPSP. Jugé sur le type final (après ce PATCH) : pour tout
        // autre type, une valeur fournie est ignorée et un changement de type l'efface.
        const finalType = data.type ?? (currentVehicle.type as string | null);
        if (!isVpspVehicleType(finalType) && (data.type !== undefined || data.bausSerialNumber !== undefined)) {
            data.bausSerialNumber = null;
        }

        // Désinfection à chaque retour : propre aux VPSP (les autres types utilisent desinfTracking).
        // Même règle que le BAUS : un changement vers un autre type l'efface.
        if (!isVpspVehicleType(finalType) && (data.type !== undefined || data.desinfOnReturn !== undefined)) {
            data.desinfOnReturn = false;
        }

        // Suivi pollution : jamais sur une remorque (type final). Même règle que le BAUS.
        if (canonicalVehicleType(finalType) === 'Remorque' && (data.type !== undefined || data.pollutionTracking !== undefined)) {
            data.pollutionTracking = false;
        }

        const setClauses = [];
        const args = [];
        for (const [key, value] of Object.entries(data)) {
            if (value !== undefined) {
                setClauses.push(`${key} = ?`);
                args.push(typeof value === 'boolean' ? (value ? 1 : 0) : value);
            }
        }
        // Périodicité modifiée : l'échéance suit dans le même UPDATE (reste inchangée, donc NULL,
        // tant qu'aucune désinfection n'est enregistrée)
        if (data.desinfIntervalMonths !== undefined) {
            setClauses.push(`nextDesinfMaxDate = CASE WHEN lastDesinfDate IS NOT NULL THEN date(lastDesinfDate, '+' || ? || ' months') ELSE nextDesinfMaxDate END`);
            args.push(data.desinfIntervalMonths);
        }

        let vehicle = null;
        if (setClauses.length > 0) {
            const timestamp = new Date().toISOString();
            setClauses.push(`updatedAt = ?`);
            args.push(timestamp);
            args.push(vehicleUuid);

            const statements = [{
                sql: `UPDATE Vehicle SET ${setClauses.join(', ')} WHERE id = ?`,
                args
            }];

            // Renommage : l'emplacement d'inventaire du véhicule qui portait l'ancien nom
            // le suit dans la même transaction (seulement si le module inventaire existe).
            const previousName = String(currentVehicle.name);
            if (data.name !== undefined && data.name !== previousName) {
                const invTable = await db.execute({
                    sql: `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
                    args: ['InvLocation']
                });
                if (invTable.rows.length > 0) {
                    statements.push({
                        sql: `UPDATE "InvLocation" SET name = ? WHERE type = 'VEHICLE' AND vehicleId = ? AND name = ?`,
                        args: [data.name, vehicleUuid, previousName]
                    });
                }
            }

            await db.batch(statements, 'write');

            vehicle = { id, ...data, updatedAt: timestamp };
        }

        // Sync DSA checklist items when hasDSA changes
        if (vehicleUuid && data.hasDSA !== undefined && data.hasDSA !== previousHasDSA) {
            const now = new Date().toISOString();
            if (data.hasDSA) {
                // hasDSA changed false → true: insert DSA checkout checklist item (optional)
                const dsaId = `dsa-checkout-${vehicleUuid}`;
                const exists = await db.execute({
                    sql: `SELECT 1 FROM "VehicleChecklistItem" WHERE id = ?`,
                    args: [dsaId]
                });
                if (exists.rows.length === 0) {
                    await db.execute({
                        sql: `INSERT INTO "VehicleChecklistItem" (id, vehicleId, label, type, required, "order", createdAt)
                              VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        args: [dsaId, vehicleUuid, "J'ai vérifié le DSA", 'checkout', 0, 0, now]
                    });
                }
            } else {
                // hasDSA changed true → false: remove DSA checkout checklist item
                await db.execute({
                    sql: `DELETE FROM "VehicleChecklistItem" WHERE id = ?`,
                    args: [`dsa-checkout-${vehicleUuid}`]
                });
            }
        }

        return NextResponse.json(vehicle);
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Données invalides', details: error.issues },
                { status: 400 }
            );
        }
        console.error('Error updating vehicle:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la mise à jour du véhicule' },
            { status: 500 }
        );
    }
}

import { deleteMediaRefIfUnshared } from '@/lib/media/server';
import { unauthorizedResponse, forbiddenResponse, isOutsideUl, isOutsideVehicleAccess, isAssignedUlSession } from '@/lib/apiAuth';

async function deleteHandler(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!canManageVehicles(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const { id } = await params;

        // Find the vehicle by name first to get its UUID
        const vehicleResult = await db.execute({
            sql: `SELECT id, ulId, assignedUlId, photoR2Key FROM Vehicle WHERE name = ?`,
            args: [id]
        });

        if (vehicleResult.rows.length === 0) {
            return NextResponse.json(
                { error: 'Véhicule non trouvé' },
                { status: 404 }
            );
        }

        if (isOutsideUl(session?.user?.roles || [], session?.user?.ulId, vehicleResult.rows[0].ulId, session?.user?.dtUlIds)) {
            // L'UL attributaire gère le véhicule au quotidien mais ne peut pas le supprimer.
            if (isAssignedUlSession(session?.user?.ulId, vehicleResult.rows[0].assignedUlId)) {
                return forbiddenResponse('Ce véhicule appartient à la DT : seule la DT peut le supprimer.');
            }
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const realId = vehicleResult.rows[0].id;

        // Fetch trips to delete their associated Drive folders
        const tripsRes = await db.execute({
            sql: `SELECT driveFolderId FROM Trip WHERE vehicleId = ?`,
            args: [realId]
        });

        const foldersToDelete = tripsRes.rows
            .map(row => row.driveFolderId as string)
            .filter(Boolean);

        // Déclarations d'incident du véhicule : leurs photos partent avec lui (les lignes
        // relèvent du `ON DELETE CASCADE` du schéma, non appliqué sur la connexion).
        const incidentsRes = await db.execute({
            sql: `SELECT id, driveFolderId FROM IncidentReport WHERE vehicleId = ?`,
            args: [realId]
        });
        const incidentIds = incidentsRes.rows.map(row => String(row.id));
        const incidentFolders = incidentsRes.rows
            .map(row => row.driveFolderId as string)
            .filter(Boolean);

        // Delete all mechanical checks and trips associated with the vehicle first
        await db.execute({
            sql: `DELETE FROM "VehicleMechanicalCheck" WHERE vehicleId = ?`,
            args: [realId]
        });
        await db.execute({
            sql: `DELETE FROM Trip WHERE vehicleId = ?`,
            args: [realId]
        });

        // Then delete the vehicle
        await db.execute({
            sql: `DELETE FROM Vehicle WHERE id = ?`,
            args: [realId]
        });

        // Documents liés : lignes puis objets R2, après la suppression du véhicule
        // (un échec R2 est journalisé, un orphelin est inoffensif).
        // Le véhicule est déjà supprimé : une erreur ici ne doit ni répondre 500 ni
        // sauter le nettoyage de la photo.
        await deleteVehicleDocuments(realId as string).catch((e: unknown) =>
            console.error(`[vehicle-document] nettoyage des documents du véhicule ${String(realId)} impossible :`, e instanceof Error ? e.message : String(e)));

        // Photos des trajets et des incidents : après la suppression, en best-effort,
        // seulement si aucun autre enregistrement (hors incidents de ce véhicule) ne
        // référence le même dossier.
        for (const folderId of new Set([...foldersToDelete, ...incidentFolders])) {
            await deleteMediaRefIfUnshared(folderId, 'folder', [{ table: 'IncidentReport', rowIds: incidentIds }]);
        }

        // Photo : même règle.
        const photoKey = vehicleResult.rows[0].photoR2Key as string | null;
        if (photoKey) {
            const { deleteObject } = await import('@/lib/r2');
            await deleteObject(photoKey).catch((e: unknown) =>
                console.error(`[vehicle-photo] suppression de la photo ${photoKey} impossible :`, e instanceof Error ? e.message : String(e)));
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting vehicle:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la suppression du véhicule' },
            { status: 500 }
        );
    }
}

export const PATCH = withAudit(patchHandler, { action: "Modification d'un véhicule", entityType: 'vehicle' });
export const DELETE = withAudit(deleteHandler, { action: "Suppression d'un véhicule", entityType: 'vehicle' });
