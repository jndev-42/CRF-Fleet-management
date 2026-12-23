import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';
import { getRevisionDisplay } from '@/lib/maintenanceUtils';
import { computeControls, unknownDueControls, type ControlType, type ControlVehicle } from './controls';
import type { DossierStatus } from './dossiers';

/**
 * Vue « Points d'attention » de `/vehicles` — module **pur** (client-safe). Lecture seule : aucun
 * état propre, un point disparaît quand sa source change. Échéances et seuil : `./controls`.
 *
 * Niveaux : 1 contrôle dépassé (ou révision au kilométrage atteint), 2 incident au dossier ouvert,
 * 3 contrôle sous 30 jours, 4 contrôle suivi à date inconnue.
 */

export interface AttentionControl {
    kind: 'CONTROL';
    level: 1 | 3;
    controlType: ControlType;
    /** `YYYY-MM-DD`, jour de Paris. */
    dueDate: string;
    daysUntilDue: number;
    /** Kilomètres restants d'une révision, `null` si non applicable ou inconnus. */
    remainingKm: number | null;
    /** Rendez-vous à venir (aujourd'hui compris), `null` sinon. */
    appointmentDate: string | null;
}

export interface AttentionIncident {
    kind: 'INCIDENT';
    level: 2;
    /** Id de la déclaration (PDF : `/api/incidents/<id>/pdf`). */
    id: string;
    type: string | null;
    /** Instant ISO de l'incident, à défaut de sa déclaration. */
    at: string | null;
    /** Jour de Paris de `at`. */
    day: string | null;
    /** `at` est la date de déclaration : celle de l'incident n'est pas renseignée. */
    dayIsDeclaration: boolean;
    location: string | null;
    dossierStatus: DossierStatus;
}

export interface AttentionUnknownDue {
    kind: 'UNKNOWN';
    level: 4;
    controlType: ControlType;
    appointmentDate: string | null;
}

export type AttentionPoint = AttentionControl | AttentionIncident | AttentionUnknownDue;

export interface AttentionVehicle {
    id: string;
    name: string;
    plate: string | null;
    type: string;
    /**
     * Périmètre DT : UL propriétaire (`ulId` `null` = véhicule propre de la DT) et UL attributaire.
     * `null` hors périmètre DT.
     */
    owner: { ulId: string | null; assignedUlId: string | null } | null;
    /** Au moins un point, du plus au moins urgent. */
    points: AttentionPoint[];
}

export interface AttentionUl {
    id: string;
    name: string;
}

/** Réponse de `GET /api/fleet-tracking/attention`. */
export interface AttentionResponse {
    today: string;
    scope: 'ul' | 'dt';
    /** UL de la DT, sans son UL d'appui ; vide hors périmètre DT. */
    uls: AttentionUl[];
    vehicles: AttentionVehicle[];
}

export interface AttentionVehicleSource extends ControlVehicle {
    owner: AttentionVehicle['owner'];
}

export interface AttentionAppointment {
    vehicleId: string;
    controlType: ControlType;
    appointmentDate: string;
}

export interface AttentionSources {
    vehicles: AttentionVehicleSource[];
    records: MaintenanceRecord[];
    appointments: AttentionAppointment[];
    incidents: { vehicleId: string; incident: AttentionIncident }[];
}

const INCIDENT_TYPE_LABELS: Record<string, string> = { ACCIDENT: 'Accident', FLASH: 'Flash radar' };

export function incidentTypeLabel(type: string | null): string {
    return INCIDENT_TYPE_LABELS[type ?? ''] ?? 'Non défini';
}

/** Du plus au moins urgent : niveau, puis échéance la plus ancienne ou incident le plus récent. */
export function comparePoints(a: AttentionPoint, b: AttentionPoint): number {
    if (a.level !== b.level) return a.level - b.level;
    if (a.kind === 'CONTROL' && b.kind === 'CONTROL') return a.dueDate.localeCompare(b.dueDate);
    if (a.kind === 'INCIDENT' && b.kind === 'INCIDENT') return (b.at ?? '').localeCompare(a.at ?? '');
    return 0;
}

/** Entre véhicules : leur point le plus urgent, puis leur nom. */
function compareVehicles(a: AttentionVehicle, b: AttentionVehicle): number {
    return comparePoints(a.points[0], b.points[0]) || a.name.localeCompare(b.name, 'fr', { numeric: true });
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
    const groups = new Map<string, T[]>();
    for (const item of items) {
        const k = key(item);
        const group = groups.get(k);
        if (group) group.push(item);
        else groups.set(k, [item]);
    }
    return groups;
}

/** Véhicules ayant au moins un point d'attention, une fois chacun, du plus au moins urgent. */
export function buildAttention({ vehicles, records, appointments, incidents }: AttentionSources, today: string): AttentionVehicle[] {
    const recordsByVehicle = groupBy(records, r => r.vehicleId);
    const upcoming = new Map(appointments
        .filter(a => a.appointmentDate >= today)
        .map(a => [`${a.vehicleId}:${a.controlType}`, a.appointmentDate]));
    // Sans rendez-vous : il ne change pas le niveau, et `state` vaut alors « Dépassée » dès l'échéance passée.
    const controlsByVehicle = groupBy(computeControls(vehicles, records, [], today).filter(c => c.soon), c => c.vehicle.id);
    const incidentsByVehicle = groupBy(incidents, i => i.vehicleId);

    return vehicles.map((v): AttentionVehicle => {
        const own = recordsByVehicle.get(v.id) ?? [];
        const appointmentOf = (type: ControlType) => upcoming.get(`${v.id}:${type}`) ?? null;
        const points: AttentionPoint[] = [
            ...(controlsByVehicle.get(v.id) ?? []).map((c): AttentionControl => ({
                kind: 'CONTROL',
                level: c.state === 'OVERDUE' ? 1 : 3,
                controlType: c.controlType,
                dueDate: c.dueDate,
                daysUntilDue: c.daysUntilDue,
                // `computeControls` rend l'intervalle entier si le kilométrage de la dernière révision manque.
                remainingKm: c.remainingKm === null ? null : getRevisionDisplay(v, own)?.remainingKm ?? null,
                appointmentDate: appointmentOf(c.controlType),
            })),
            ...(incidentsByVehicle.get(v.id) ?? []).map(i => i.incident),
            ...unknownDueControls(v, own).map((controlType): AttentionUnknownDue => ({
                kind: 'UNKNOWN', level: 4, controlType, appointmentDate: appointmentOf(controlType),
            })),
        ];
        return { id: v.id, name: v.name, plate: v.plate, type: v.type, owner: v.owner, points: points.sort(comparePoints) };
    }).filter(v => v.points.length > 0).sort(compareVehicles);
}

/** Valeur du filtre « Véhicules de la DT ». */
export const DT_OWN_FILTER = 'dt';

/** Filtre demandé par l'URL, `null` (toutes) s'il ne désigne pas un choix proposé. */
export function resolveUlFilter(raw: string | null, response: Pick<AttentionResponse, 'scope' | 'uls'>): string | null {
    if (response.scope !== 'dt' || !raw) return null;
    return raw === DT_OWN_FILTER || response.uls.some(u => u.id === raw) ? raw : null;
}

/** Une UL retient ses véhicules et ceux que la DT lui a attribués ; `dt`, tous les véhicules propres. */
export function filterByUl(vehicles: AttentionVehicle[], filter: string | null): AttentionVehicle[] {
    if (!filter) return vehicles;
    if (filter === DT_OWN_FILTER) return vehicles.filter(v => v.owner?.ulId === null);
    return vehicles.filter(v => v.owner?.ulId === filter || v.owner?.assignedUlId === filter);
}
