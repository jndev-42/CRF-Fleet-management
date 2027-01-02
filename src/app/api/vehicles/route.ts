import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageVehicles } from '@/lib/roles';
import { computeEffectiveStatus } from '@/lib/vehicleStatusRecalc';
import { withAudit } from '@/lib/audit/log';
import { isVpspVehicleType } from '@/lib/mission-types';
import { vehicleTypeSchema, vehicleMetadataFields, optionalIsoDateSchema, vinSchema } from '@/lib/vehicleMetadata';
import { defaultPollutionTracking, parisDay } from '@/lib/maintenanceUtils';
import { canonicalVehicleType } from '@/lib/vehicleTypes';
import { computeVehicleDueDates, type ControlVehicle } from '@/lib/fleetTracking/controls';
import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';

export const dynamic = 'force-dynamic';

const createVehicleSchema = z.object({
    name: z.string().trim().min(1, "Nom requis"),
    type: vehicleTypeSchema,
    plate: z.string().min(1, "Plaque requise"),
    parkingSpot: z.string().optional().nullable(),
    fuelLevel: z.number().min(0).max(100),
    mileage: z.number().min(0),
    hasDSA: z.boolean().default(false),
    desinfTracking: z.boolean().default(false),
    desinfIntervalMonths: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(3),
    /** VPSP uniquement : lot et type demandés à chaque retour, en plus de la désinfection périodique. Forcé à `false` pour un autre type. */
    desinfOnReturn: z.boolean().default(false),
    /** Vérification mécanique mensuelle demandée au 1er emprunt du mois. */
    mechanicalCheckEnabled: z.boolean().default(false),
    notes: z.string().optional().nullable(),
    fuelType: z.string().optional().nullable(),
    transmission: z.enum(['Manuelle', 'Automatique']).optional().nullable(),
    maxFuelCapacity: z.number().int().min(1).optional().nullable(),
    maxBatteryCapacityKwh: z.number().int().min(1).optional().nullable(),
    firstRegistrationDate: optionalIsoDateSchema,
    revisionKmInterval: z.number().int().positive().optional().nullable(),
    revisionYearInterval: z.number().int().positive().optional().nullable(),
    ...vehicleMetadataFields,
    vin: vinSchema,
    /** Absent : valeur par défaut selon le type et le carburant (`defaultPollutionTracking`). */
    pollutionTracking: z.boolean().optional(),
});

import { canViewGlobalFleet, canUseFleetTable } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, vehicleUlScope } from '@/lib/apiAuth';
import {
    computeVehicleAvailability,
    parseDtWindow,
    type DtMaintenance,
    type DtReservation,
    type DtWindow,
} from '@/lib/dtAvailability';

/**
 * Ajoute `availability` à chaque véhicule de la DT, calculée sur la fenêtre demandée.
 * Deux requêtes groupées sur toute la DT (réservations, maintenances) ; le trajet ouvert
 * vient déjà de la jointure principale (`t.checkInAt IS NULL`).
 */
async function attachDtAvailability(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- même Map non typée que le GET (forme Prisma historique)
    vehiclesMap: Map<string, any>,
    rows: Array<Record<string, unknown>>,
    dtId: string,
    window: DtWindow,
    now: Date,
) {
    const startISO = window.start.toISOString();
    const endISO = window.end.toISOString();
    const dtVehicles = `v.ulId IN (SELECT id FROM "UniteLocale" WHERE dtId = ?)`;

    // Préfiltre large (bornes incluses) ; le chevauchement exact est tranché par
    // `computeVehicleAvailability`.
    const [resResult, maintResult] = await Promise.all([
        db.execute({
            sql: `SELECT r.id, r.vehicleId, r.userName, r.startTime, r.endTime, r.reason, r.status
                  FROM "Reservation" r
                  JOIN Vehicle v ON v.id = r.vehicleId
                  WHERE ${dtVehicles}
                    AND r.status IN ('PENDING', 'VALIDATED')
                    AND r.startTime <= ? AND r.endTime >= ?`,
            args: [dtId, endISO, startISO],
        }),
        // Même comparaison « jour vs ISO » que la jointure de maintenance du GET.
        db.execute({
            sql: `SELECT m.vehicleId, m.startDate, m.endDate
                  FROM VehicleMaintenance m
                  JOIN Vehicle v ON v.id = m.vehicleId
                  WHERE ${dtVehicles}
                    AND (
                      (m.startDate LIKE '%T%' AND m.startDate <= ?) OR
                      (m.startDate NOT LIKE '%T%' AND m.startDate <= ?)
                    )
                    AND (
                      m.endDate IS NULL OR
                      (m.endDate LIKE '%T%' AND m.endDate >= ?) OR
                      (m.endDate NOT LIKE '%T%' AND m.endDate >= ?)
                    )`,
            args: [dtId, endISO, endISO.split('T')[0], startISO, startISO.split('T')[0]],
        }),
    ]);

    const reservationsByVehicle = new Map<string, DtReservation[]>();
    for (const row of resResult.rows) {
        const list = reservationsByVehicle.get(row.vehicleId as string) ?? [];
        list.push({
            id: row.id as string,
            startTime: row.startTime as string,
            endTime: row.endTime as string,
            userName: row.userName as string,
            status: row.status as DtReservation['status'],
            reason: (row.reason as string | null) ?? null,
        });
        reservationsByVehicle.set(row.vehicleId as string, list);
    }

    const maintenancesByVehicle = new Map<string, DtMaintenance[]>();
    for (const row of maintResult.rows) {
        const list = maintenancesByVehicle.get(row.vehicleId as string) ?? [];
        list.push({ startDate: row.startDate as string, endDate: (row.endDate as string | null) ?? null });
        maintenancesByVehicle.set(row.vehicleId as string, list);
    }

    const openTripByVehicle = new Map<string, string>();
    for (const row of rows) {
        if (row.trip_id && row.trip_checkOutAt) {
            const checkOutAt = new Date(row.trip_checkOutAt as string);
            openTripByVehicle.set(
                row.id as string,
                Number.isNaN(checkOutAt.getTime()) ? String(row.trip_checkOutAt) : checkOutAt.toISOString(),
            );
        }
    }

    for (const [vehicleId, vehicle] of vehiclesMap) {
        const checkOutAt = openTripByVehicle.get(vehicleId);
        vehicle.availability = computeVehicleAvailability({
            reservations: reservationsByVehicle.get(vehicleId) ?? [],
            maintenances: maintenancesByVehicle.get(vehicleId) ?? [],
            openTrip: checkOutAt ? { checkOutAt } : null,
            windowStart: window.start,
            windowEnd: window.end,
            now,
        });
    }
}

const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const parisDayOrNull = (v: unknown): string | null => {
    const s = strOrNull(v);
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? s.slice(0, 10) : parisDay(d);
};

/**
 * Ajoute `fleetTable` (métadonnées, échéances et dernière vérification mécanique de la vue tableau) à chaque véhicule.
 * Réservé à `canUseFleetTable` : la réponse des autres rôles reste inchangée.
 * Échéances calculées par `computeVehicleDueDates`, mêmes règles que Suivi technique › Contrôles.
 * Deux requêtes groupées (passages d'entretien et dernière vérification mécanique effectuée), sur le même périmètre que la liste.
 */
async function attachFleetTableData(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- même Map non typée que le GET (forme Prisma historique)
    vehiclesMap: Map<string, any>,
    rows: Array<Record<string, unknown>>,
    whereClause: string,
    whereArgs: string[],
) {
    const [recordsRes, checksRes] = await Promise.all([
        db.execute({
            sql: `SELECT r.id, r.vehicleId, r.date, r.type, r.mileage, r.createdAt
                  FROM "VehicleMaintenanceRecord" r JOIN Vehicle v ON v.id = r.vehicleId
                  ${whereClause}`,
            args: whereArgs,
        }),
        db.execute({
            sql: `SELECT mc.vehicleId, MAX(mc.performedAt) AS lastPerformedAt
                  FROM "VehicleMechanicalCheck" mc JOIN Vehicle v ON v.id = mc.vehicleId
                  ${whereClause} AND mc.status = 'COMPLETED'
                  GROUP BY mc.vehicleId`,
            args: whereArgs,
        }),
    ]);
    const recordsByVehicle = new Map<string, MaintenanceRecord[]>();
    for (const r of recordsRes.rows) {
        const vehicleId = String(r.vehicleId);
        const list = recordsByVehicle.get(vehicleId) ?? [];
        list.push({
            id: String(r.id),
            vehicleId,
            date: String(r.date),
            type: String(r.type) as MaintenanceRecord['type'],
            mileage: numOrNull(r.mileage),
            createdAt: String(r.createdAt ?? ''),
        });
        recordsByVehicle.set(vehicleId, list);
    }
    const lastMechanicalCheckByVehicle = new Map<string, string>();
    for (const r of checksRes.rows) {
        const day = parisDayOrNull(r.lastPerformedAt);
        if (day) lastMechanicalCheckByVehicle.set(String(r.vehicleId), day);
    }

    const seen = new Set<string>();
    for (const row of rows) {
        const id = String(row.id);
        const vehicle = vehiclesMap.get(id);
        if (!vehicle || seen.has(id)) continue;
        seen.add(id);
        const control: ControlVehicle = {
            id,
            name: String(row.name),
            plate: strOrNull(row.plate),
            type: String(row.type ?? ''),
            mileage: numOrNull(row.mileage) ?? 0,
            firstRegistrationDate: strOrNull(row.firstRegistrationDate),
            revisionKmInterval: numOrNull(row.revisionKmInterval),
            revisionYearInterval: numOrNull(row.revisionYearInterval),
            desinfTracking: Number(row.desinfTracking) === 1,
            nextDesinfMaxDate: strOrNull(row.nextDesinfMaxDate),
            pollutionTracking: Number(row.pollutionTracking) === 1,
            nextCtDateOverride: strOrNull(row.nextCtDateOverride),
            nextPollutionDateOverride: strOrNull(row.nextPollutionDateOverride),
        };
        vehicle.fleetTable = {
            brand: strOrNull(row.brand),
            model: strOrNull(row.model),
            firstRegistrationDate: control.firstRegistrationDate,
            seats: numOrNull(row.seats),
            insurance: strOrNull(row.insurance),
            // N° BAUS : VPSP uniquement (règle des fiches véhicule).
            bausSerialNumber: isVpspVehicleType(control.type) ? strOrNull(row.bausSerialNumber) : null,
            lastMechanicalCheckDate: lastMechanicalCheckByVehicle.get(id) ?? null,
            ...computeVehicleDueDates(control, recordsByVehicle.get(id) ?? []),
        };
    }
}

export async function GET(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const ulId = session.user.ulId;

        // Un utilisateur sans UL ne voit aucun véhicule
        if (!ulId || ulId === 'default') {
            return NextResponse.json([]);
        }

        const urlStr = request?.url || 'http://localhost/api/vehicles';
        const { searchParams } = new URL(urlStr);
        const isDtView = searchParams.get('view') === 'dt';

        const userRoles = session.user.roles || [];

        let dtId: string | null = null;
        if (isDtView) {
            if (!canViewGlobalFleet(userRoles)) {
                return forbiddenResponse('Accès réservé aux chauffeurs et au rôle DT');
            }
            // DT de l'UL active
            const ulRes = await db.execute({
                sql: `SELECT dtId FROM "UniteLocale" WHERE id = ?`,
                args: [ulId],
            });
            dtId = (ulRes.rows[0]?.dtId as string) || null;
            if (!dtId) {
                return NextResponse.json({ error: 'Aucune DT de rattachement configurée pour cette UL' }, { status: 400 });
            }
        }

        const now = new Date();
        // Vue DT uniquement : fenêtre de disponibilité (instant présent sans `from`/`to`).
        // Hors Vue DT, ces paramètres sont ignorés.
        let dtWindow: DtWindow | null = null;
        if (isDtView) {
            const parsedWindow = parseDtWindow(searchParams.get('from'), searchParams.get('to'), now);
            if (!parsedWindow.ok) {
                return NextResponse.json({ error: parsedWindow.error }, { status: 400 });
            }
            dtWindow = parsedWindow.window;
        }

        const nowISO = now.toISOString();
        const todayDate = nowISO.split('T')[0];

        // Vue DT : filtre sur l'UL propriétaire seule (un véhicule attribué n'apparaît qu'une fois).
        // Vue UL : véhicules de l'UL + véhicules de DT attribués à l'UL (`vehicleUlScope`).
        const ulScope = vehicleUlScope('v', ulId);
        const whereClause = isDtView && dtId
            ? `WHERE v.ulId IN (SELECT id FROM "UniteLocale" WHERE dtId = ?)`
            : `WHERE ${ulScope.sql}`;
        const ulArgs = isDtView && dtId ? [dtId] : ulScope.args;

        const sql = `SELECT
                v.*,
                ul.name as ulName,
                ul.isDtStructure as ulIsDtStructure,
                aul.name as assignedUlName,
                t.id as trip_id, u.name as trip_driverName, u2.name as trip_secondDriverName, t.missionType as trip_missionType,
                u.email as trip_driverEmail, u2.email as trip_secondDriverEmail,
                t.checkOutAt as trip_checkOutAt,
                m.id as active_maint_id,
                vc.brand as connection_brand, vc.status as connection_status,
                vc.lastError as connection_lastError, vc.connectedAt as connection_connectedAt
            FROM Vehicle v
            LEFT JOIN "UniteLocale" ul ON ul.id = v.ulId
            LEFT JOIN "UniteLocale" aul ON aul.id = v.assignedUlId
            LEFT JOIN Trip t ON t.vehicleId = v.id AND t.checkInAt IS NULL
            LEFT JOIN User u ON u.id = t.driverId
            LEFT JOIN User u2 ON u2.id = t.secondDriverId
            LEFT JOIN VehicleConnection vc ON vc.vehicleId = v.id
            LEFT JOIN VehicleMaintenance m ON m.vehicleId = v.id
              AND (
                (m.startDate LIKE '%T%' AND m.startDate <= ?) OR
                (m.startDate NOT LIKE '%T%' AND m.startDate <= ?)
              )
              AND (
                m.endDate IS NULL OR
                (m.endDate LIKE '%T%' AND m.endDate > ?) OR
                (m.endDate NOT LIKE '%T%' AND m.endDate >= ?)
              )
            ${whereClause}
            ORDER BY v.name ASC`;

        const result = await db.execute({
            sql,
            args: [nowISO, todayDate, nowISO, todayDate, ...ulArgs],
        });

        // Group the results manually to match Prisma's output structure
        const vehiclesMap = new Map();
        for (const row of result.rows) {
            const vehicleId = row.id as string;
            if (!vehiclesMap.has(vehicleId)) {
                vehiclesMap.set(vehicleId, {
                    id: vehicleId,
                    name: row.name,
                    type: row.type,
                    plate: row.plate,
                    // Règle unique de statut effectif (pure, sans I/O) — cf. `@/lib/vehicleStatusRecalc`.
                    status: computeEffectiveStatus(row.status as string, Boolean(row.active_maint_id)),
                    // Flag parallèle au statut : un véhicule `IN_USE` peut porter une
                    // maintenance active, que la projection de `status` ci-dessus masque.
                    hasActiveMaintenance: Boolean(row.active_maint_id),
                    parkingSpot: row.parkingSpot,
                    fuelLevel: row.fuelLevel,
                    mileage: row.mileage,
                    hasDSA: !!row.hasDSA,
                    // VPSP : lot et type demandés à chaque retour, en plus de la désinfection périodique.
                    desinfOnReturn: isVpspVehicleType(row.type as string | null) && Number(row.desinfOnReturn ?? 0) === 1,
                    notes: row.notes,
                    vin: row.vin,
                    fuelType: row.fuelType,
                    transmission: row.transmission as string | null,
                    maxFuelCapacity: row.maxFuelCapacity as number | null,
                    maxBatteryCapacityKwh: row.maxBatteryCapacityKwh as number | null,
                    ulId: row.ulId as string | null,
                    ulName: row.ulName as string | null,
                    // Véhicule propre d'une DT (UL d'appui) : réservable et empruntable par tout chauffeur éligible.
                    isDtOwned: Number(row.ulIsDtStructure ?? 0) === 1,
                    // Attribution DT → UL : UL attributaire (badge « Attribué à l'UL … » côté DT) et
                    // drapeau « Attribué par la DT » quand la session est l'UL attributaire.
                    assignedUlId: (row.assignedUlId as string | null) ?? null,
                    assignedUlName: row.assignedUlId ? (row.assignedUlName as string | null) ?? null : null,
                    assignedByDt: Boolean(row.assignedUlId) && row.assignedUlId === ulId,
                    // Version de la photo (vignette de la carte) ; `photoR2Key` ne sort jamais de l'API.
                    photoUpdatedAt: (row.photoUpdatedAt as string | null) ?? null,
                    // Vue DT : renvoyée pour des véhicules d'autres ULs. Ce n'est pas une fuite de
                    // credential, mais `canManage` ne doit jamais en être dérivé (rôles + ulId seuls).
                    connection: row.connection_status ? {
                        brand: row.connection_brand as string,
                        status: row.connection_status as string,
                        lastError: row.connection_lastError as string | null,
                        connectedAt: row.connection_connectedAt as string,
                    } : null,
                    createdAt: new Date(row.createdAt as string),
                    updatedAt: new Date(row.updatedAt as string),
                    trips: []
                });
            }
            if (row.trip_id) {
                vehiclesMap.get(vehicleId).trips.push({
                    id: row.trip_id,
                    driverName: row.trip_driverName,
                    driverEmail: row.trip_driverEmail as string | null,
                    secondDriverName: row.trip_secondDriverName,
                    secondDriverEmail: row.trip_secondDriverEmail as string | null,
                    missionType: row.trip_missionType,
                    checkOutAt: new Date(row.trip_checkOutAt as string),
                });
            }
        }

        if (canUseFleetTable(userRoles)) {
            await attachFleetTableData(vehiclesMap, result.rows, whereClause, ulArgs);
        }

        if (dtWindow && dtId) {
            await attachDtAvailability(vehiclesMap, result.rows, dtId, dtWindow, now);
        }

        return NextResponse.json(Array.from(vehiclesMap.values()));
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('Error fetching vehicles:', errorMessage);
        return NextResponse.json(
            { error: 'Erreur lors de la récupération des véhicules', detail: errorMessage },
            { status: 500 }
        );
    }
}

async function postHandler(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!canManageVehicles(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const body = await request.json();
        const data = createVehicleSchema.parse(body);

        // Vérifie si un véhicule avec le même nom existe déjà
        const existingName = await db.execute({
            sql: `SELECT id FROM Vehicle WHERE UPPER(TRIM(name)) = UPPER(?)`,
            args: [data.name]
        });
        if (existingName.rows.length > 0) {
            return NextResponse.json(
                { error: 'Un véhicule avec ce nom existe déjà.' },
                { status: 400 }
            );
        }

        // Vérifie si un véhicule avec la même plaque d'immatriculation existe déjà
        const existingPlate = await db.execute({
            sql: `SELECT id FROM Vehicle WHERE UPPER(plate) = UPPER(?)`,
            args: [data.plate.trim()]
        });
        if (existingPlate.rows.length > 0) {
            return NextResponse.json(
                { error: 'Un véhicule avec cette plaque d\'immatriculation existe déjà.' },
                { status: 400 }
            );
        }

        // N° Série BAUS : propre aux VPSP, jamais enregistré pour un autre type.
        const bausSerialNumber = isVpspVehicleType(data.type) ? (data.bausSerialNumber ?? null) : null;
        // Désinfection à chaque retour d'un VPSP : sans objet pour un autre type (qui utilise desinfTracking).
        const desinfOnReturn = isVpspVehicleType(data.type) && data.desinfOnReturn;

        // Une remorque n'a pas de contrôle pollution : suivi toujours désactivé.
        const pollutionTracking = canonicalVehicleType(data.type) !== 'Remorque'
            && (data.pollutionTracking ?? defaultPollutionTracking(data.type, data.fuelType));

        const id = crypto.randomUUID();
        const timestamp = new Date().toISOString();
        const userUlId = session?.user?.ulId;
        const ulId = userUlId && userUlId !== 'default' ? userUlId : null;

        await db.execute({
            sql: `INSERT INTO Vehicle (id, name, type, plate, status, parkingSpot, fuelLevel, mileage, hasDSA, desinfTracking, desinfIntervalMonths, desinfOnReturn, mechanicalCheckEnabled, notes, vin, fuelType, transmission, maxFuelCapacity, maxBatteryCapacityKwh, firstRegistrationDate, revisionKmInterval, revisionYearInterval, brand, model, seats, insurance, bausSerialNumber, pollutionTracking, ulId, createdAt, updatedAt)
                  VALUES (?, ?, ?, ?, 'AVAILABLE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
                id,
                data.name,
                data.type,
                data.plate,
                data.parkingSpot ?? null,
                data.fuelLevel,
                data.mileage,
                data.hasDSA ? 1 : 0,
                data.desinfTracking ? 1 : 0,
                data.desinfIntervalMonths,
                desinfOnReturn ? 1 : 0,
                data.mechanicalCheckEnabled ? 1 : 0,
                data.notes ?? null,
                data.vin ?? null,
                data.fuelType ?? null,
                data.transmission ?? null,
                data.maxFuelCapacity ?? null,
                data.maxBatteryCapacityKwh ?? null,
                data.firstRegistrationDate ?? null,
                data.revisionKmInterval ?? null,
                data.revisionYearInterval ?? null,
                data.brand ?? null,
                data.model ?? null,
                data.seats ?? null,
                data.insurance ?? null,
                bausSerialNumber,
                pollutionTracking ? 1 : 0,
                ulId,
                timestamp,
                timestamp
            ]
        });

        // Match the Prisma return format
        const vehicle = {
            id,
            name: data.name,
            type: data.type,
            plate: data.plate,
            status: 'AVAILABLE',
            parkingSpot: data.parkingSpot || null,
            fuelLevel: data.fuelLevel,
            mileage: data.mileage,
            hasDSA: data.hasDSA,
            desinfTracking: data.desinfTracking,
            desinfIntervalMonths: data.desinfIntervalMonths,
            desinfOnReturn,
            mechanicalCheckEnabled: data.mechanicalCheckEnabled,
            notes: data.notes || null,
            vin: data.vin ?? null,
            fuelType: data.fuelType ?? null,
            transmission: data.transmission ?? null,
            maxFuelCapacity: data.maxFuelCapacity ?? null,
            maxBatteryCapacityKwh: data.maxBatteryCapacityKwh ?? null,
            firstRegistrationDate: data.firstRegistrationDate ?? null,
            brand: data.brand ?? null,
            model: data.model ?? null,
            seats: data.seats ?? null,
            insurance: data.insurance ?? null,
            bausSerialNumber,
            pollutionTracking,
            ulId,
            createdAt: timestamp,
            updatedAt: timestamp
        };

        return NextResponse.json(vehicle, { status: 201 });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Données invalides', details: error.issues },
                { status: 400 }
            );
        }
        console.error('Error creating vehicle:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la création du véhicule' },
            { status: 500 }
        );
    }
}

export const POST = withAudit(postHandler, { action: "Création d'un véhicule", entityType: 'vehicle' });
