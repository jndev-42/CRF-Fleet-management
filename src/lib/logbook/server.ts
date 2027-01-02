/** Lecture du carnet de bord — **serveur uniquement**, aucune écriture. */
import type { Row } from '@libsql/client';
import type { Session } from 'next-auth';
import { db } from '@/lib/db';
import { isOutsideVehicleAccess } from '@/lib/apiAuth';
import { readChecklist } from '@/lib/checklistLabels';
import { displayDesinfType, NO_DESINF } from '@/lib/desinfOnReturn';
import { isR2Ref } from '@/lib/media/refs';
import { canRevealIncidentAuthor, canViewIncident, type IncidentViewer } from '@/lib/incidentAccess';
import { getTripMechanicalCheck, getVehicleTripMechanicalSummaries } from '@/lib/mechanicalCheckServer';
import type { MechanicalCheckSummary } from '@/lib/mechanicalCheck';
import { calendarDay, parseParisLocal, parseUtc } from './time';
import { placeIncidents, type RawIncident } from './timeline';
import type { LogbookTripDetail, LogbookTripRow, LogbookUpkeep, LogbookVehicle } from './types';
import type { TripFlags } from './view';

const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown): string | null => {
    const ms = parseUtc(str(v));
    return ms === null ? null : new Date(ms).toISOString();
};

export interface AccessibleVehicle extends LogbookVehicle {
    ulId: string | null;
    assignedUlId: string | null;
    hasDSA: boolean;
    fuelType: string | null;
}

/**
 * Véhicule du carnet, dans le périmètre de gestion de la session. `ref` est l'identifiant du
 * véhicule (lien de la fiche) ou, à défaut, son nom : un nom n'est unique que dans son UL, donc un
 * homonyme hors périmètre est écarté et un nom qui reste ambigu ne désigne aucun véhicule.
 */
export async function findLogbookVehicle(ref: string, user: Session['user']): Promise<AccessibleVehicle | null> {
    const { rows } = await db.execute({
        sql: `SELECT v.id, v.name, v.plate, v.type, v.ulId, v.assignedUlId, v.hasDSA, v.fuelType,
                     ul.name AS ulName
              FROM Vehicle v LEFT JOIN UniteLocale ul ON ul.id = COALESCE(v.assignedUlId, v.ulId)
              WHERE v.id = ? OR v.name = ?`,
        args: [ref, ref],
    });
    const visible = rows.filter(r => !isOutsideVehicleAccess(user.roles || [], user.ulId, r.ulId, r.assignedUlId, user.dtUlIds));
    const row = visible.find(r => r.id === ref) ?? (visible.length === 1 ? visible[0] : null);
    if (!row) return null;
    return {
        id: String(row.id),
        name: String(row.name),
        plate: str(row.plate),
        type: str(row.type),
        ulName: str(row.ulName),
        ulId: str(row.ulId),
        assignedUlId: str(row.assignedUlId),
        hasDSA: Number(row.hasDSA ?? 0) === 1,
        fuelType: str(row.fuelType),
    };
}

/** Partie du véhicule envoyée au navigateur. */
export function publicVehicle({ id, name, plate, type, ulName }: AccessibleVehicle): LogbookVehicle {
    return { id, name, plate, type, ulName };
}

function distance(row: Row): number | null {
    const out = num(row.mileageOut);
    const back = num(row.mileageIn);
    return row.checkInAt && out !== null && back !== null ? back - out : null;
}

function toTripRow(row: Row, mechanicalCheck: MechanicalCheckSummary | null = null): LogbookTripRow {
    const points = [
        ...(readChecklist(str(row.checklistOut), null, {}) ?? []),
        ...(readChecklist(str(row.checklistIn), null, {}) ?? []),
    ];
    return {
        kind: 'trip',
        id: String(row.id),
        checkOutAt: iso(row.checkOutAt) ?? '',
        checkInAt: iso(row.checkInAt),
        driverName: str(row.driverName),
        secondDriverName: str(row.secondDriverName),
        missionType: str(row.missionType),
        missionName: str(row.missionName),
        distanceKm: distance(row),
        checklist: points.length > 0 ? { checked: points.filter(p => p.checked).length, total: points.length } : null,
        desinfType: row.checkInAt ? displayDesinfType(str(row.missionType), str(row.desinfType)) : null,
        mechanicalCheck,
    };
}

/** Sorties à vérifier ou désinfectées : seulement une fois le véhicule rendu. */
function tripFlags(row: Row, trip: LogbookTripRow): TripFlags {
    const returned = trip.checkInAt !== null;
    const hasIncidentText = Boolean(str(row.incident)?.trim());
    const mechToCheck = Boolean(
        trip.mechanicalCheck && (trip.mechanicalCheck.status === 'SKIPPED' || trip.mechanicalCheck.hasUnresolvedIssues),
    );
    return {
        hasIncidentText,
        toCheck: returned && (
            hasIncidentText
            || (trip.checklist !== null && trip.checklist.checked < trip.checklist.total)
            || row.conditionIn === 'Problème signalé'
            || Number(row.photosSkipped ?? 0) === 1
            || Number(row.photosSkippedIn ?? 0) === 1
            || mechToCheck
        ),
        disinfected: returned && trip.desinfType !== NO_DESINF && Boolean(trip.desinfType || str(row.desinfLotNumber)),
    };
}

/** Toutes les sorties du véhicule, et de quoi les filtrer. Ni photo ni commentaire. */
export async function listTrips(vehicleId: string): Promise<{ trips: LogbookTripRow[]; flags: Map<string, TripFlags> }> {
    const [{ rows }, mechSummaries] = await Promise.all([
        db.execute({
            sql: `SELECT t.id, t.checkOutAt, t.checkInAt, t.missionType, t.missionName, t.mileageOut, t.mileageIn,
                         t.checklistOut, t.checklistIn, t.desinfType, t.desinfLotNumber,
                         t.incident, t.conditionIn, t.photosSkipped, t.photosSkippedIn,
                         COALESCE(u.name, u.email) AS driverName, COALESCE(u2.name, u2.email) AS secondDriverName
                  FROM Trip t
                  LEFT JOIN "User" u ON u.id = t.driverId
                  LEFT JOIN "User" u2 ON u2.id = t.secondDriverId
                  WHERE t.vehicleId = ?`,
            args: [vehicleId],
        }),
        getVehicleTripMechanicalSummaries(vehicleId),
    ]);
    const trips = rows.map(row => toTripRow(row, mechSummaries.get(String(row.id)) ?? null));
    return { trips, flags: new Map(trips.map((trip, i) => [trip.id, tripFlags(rows[i], trip)])) };
}

/** Incidents du véhicule (tous, ou ceux liés à une sortie), selon les règles d'`incidentAccess`. */
export async function listIncidents(vehicle: AccessibleVehicle, user: Session['user'], tripId?: string): Promise<RawIncident[]> {
    const { rows } = await db.execute({
        sql: `SELECT ir.id, ir.userId, ir.tripId, ir.type, ir.status, ir.occurredAt, ir.createdAt, ir.location,
                     COALESCE(u.name, u.email) AS authorName
              FROM IncidentReport ir LEFT JOIN "User" u ON u.id = ir.userId
              WHERE ir.vehicleId = ? ${tripId ? 'AND ir.tripId = ?' : ''}`,
        args: tripId ? [vehicle.id, tripId] : [vehicle.id],
    });
    const viewer: IncidentViewer = { userId: user.id, ulId: user.ulId, dtUlIds: user.dtUlIds, roles: user.roles || [] };
    return rows.flatMap(row => {
        const subject = {
            authorId: String(row.userId),
            vehicleUlId: vehicle.ulId,
            vehicleAssignedUlId: vehicle.assignedUlId,
            status: String(row.status),
        };
        if (!canViewIncident(viewer, subject)) return [];
        const occurred = parseParisLocal(str(row.occurredAt));
        return [{
            kind: 'incident' as const,
            id: String(row.id),
            type: str(row.type),
            status: row.status === 'SUBMITTED' ? 'SUBMITTED' as const : 'DRAFT' as const,
            at: new Date(occurred ?? parseUtc(str(row.createdAt)) ?? 0).toISOString(),
            atIsDeclaration: occurred === null,
            location: str(row.location),
            authorName: canRevealIncidentAuthor(viewer, subject) ? str(row.authorName) : null,
            tripId: str(row.tripId),
        }];
    });
}

/** Passages d'entretien et immobilisations du véhicule. */
export async function listUpkeep(vehicleId: string): Promise<LogbookUpkeep[]> {
    const [records, periods] = await Promise.all([
        db.execute({ sql: `SELECT id, date, type, mileage FROM "VehicleMaintenanceRecord" WHERE vehicleId = ?`, args: [vehicleId] }),
        db.execute({ sql: `SELECT id, startDate, endDate, reason FROM "VehicleMaintenance" WHERE vehicleId = ?`, args: [vehicleId] }),
    ]);
    return [
        ...records.rows.flatMap((r): LogbookUpkeep[] => {
            const day = calendarDay(str(r.date));
            return day ? [{ kind: 'maintenance', id: String(r.id), type: String(r.type), day, mileage: num(r.mileage) }] : [];
        }),
        ...periods.rows.flatMap((r): LogbookUpkeep[] => {
            const day = calendarDay(str(r.startDate));
            return day ? [{ kind: 'immobilisation', id: String(r.id), reason: String(r.reason), day, endDay: calendarDay(str(r.endDate)) }] : [];
        }),
    ];
}

/** Détail complet d'une sortie du véhicule, ou `null` si elle n'est pas de ce véhicule. */
export async function getTripDetail(vehicle: AccessibleVehicle, tripId: string, user: Session['user']): Promise<LogbookTripDetail | null> {
    const [tripRes, itemsRes, incidents, mechanicalCheck] = await Promise.all([
        db.execute({
            sql: `SELECT t.*, COALESCE(u.name, u.email) AS driverName, COALESCE(u2.name, u2.email) AS secondDriverName
                  FROM Trip t
                  LEFT JOIN "User" u ON u.id = t.driverId
                  LEFT JOIN "User" u2 ON u2.id = t.secondDriverId
                  WHERE t.id = ? AND t.vehicleId = ?`,
            args: [tripId, vehicle.id],
        }),
        db.execute({ sql: `SELECT id, label FROM "VehicleChecklistItem" WHERE vehicleId = ?`, args: [vehicle.id] }),
        listIncidents(vehicle, user, tripId),
        getTripMechanicalCheck(tripId),
    ]);
    const row = tripRes.rows[0];
    if (!row) return null;

    const currentLabels = Object.fromEntries(itemsRes.rows.map(r => [String(r.id), String(r.label)]));
    const returned = Boolean(row.checkInAt);
    const desinfType = returned ? displayDesinfType(str(row.missionType), str(row.desinfType)) : null;
    const lot = str(row.desinfLotNumber);
    const responsable = str(row.desinfResponsable);

    return {
        id: String(row.id),
        driverName: str(row.driverName),
        secondDriverName: str(row.secondDriverName),
        missionType: str(row.missionType),
        missionName: str(row.missionName),
        missionLeadName: str(row.missionLeadName),
        fuelLabel: vehicle.fuelType === 'Électrique' ? 'Batterie' : 'Carburant',
        out: {
            at: iso(row.checkOutAt),
            mileage: num(row.mileageOut),
            fuel: num(row.fuelOut),
            condition: str(row.conditionOut),
            cleanliness: str(row.cleanlinessOut),
            parking: str(row.parkingOut),
            comments: str(row.commentsOut),
            withoutPhoto: Number(row.photosSkipped ?? 0) === 1,
            checklist: readChecklist(str(row.checklistOut), str(row.checklistOutLabels), currentLabels),
        },
        in: {
            at: iso(row.checkInAt),
            mileage: num(row.mileageIn),
            fuel: num(row.fuelIn),
            condition: str(row.conditionIn),
            cleanliness: str(row.cleanlinessIn),
            parking: str(row.parkingIn),
            comments: str(row.commentsIn),
            withoutPhoto: Number(row.photosSkippedIn ?? 0) === 1,
            checklist: readChecklist(str(row.checklistIn), str(row.checklistInLabels), currentLabels),
        },
        distanceKm: distance(row),
        pendingValidation: returned && num(row.renaultDataValidated) === 0,
        dsaChecked: vehicle.hasDSA ? Number(row.dsaChecked ?? 0) === 1 : null,
        desinfection: desinfType || lot || responsable ? { type: desinfType, lot, responsable } : null,
        mechanicalCheck,
        incidents: placeIncidents([toTripRow(row)], incidents, Date.now()).sort((a, b) => a.at.localeCompare(b.at)),
        incidentText: str(row.incident),
        photosRef: isR2Ref(str(row.driveFolderId)) ? str(row.driveFolderId) : null,
        parkingPhoto: str(row.parkingPhoto),
    };
}
