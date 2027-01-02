import { DT_AVAILABILITY_STATUSES, type DtAvailabilityStatus } from '@/lib/dtAvailability';
import { countsAsMaintenance } from '@/lib/fleetStats';
import { CONTROL_SOON_DAYS, addDays, formatControlDay } from '@/lib/fleetTracking/controls';
import type { FleetTableColumn } from '@/lib/fleetView/preference';
import type { DashboardVehicle } from './types';

/**
 * Vue tableau de la flotte (`/vehicles`) — module **pur** : définition des colonnes,
 * valeur affichée, tri. Colonnes et règles : `spec-vehicle-table-view/table-columns.md`.
 */

export type SortDirection = 'asc' | 'desc';
export interface FleetTableSort {
    column: FleetTableColumn;
    direction: SortDirection;
}

type SortKind = 'text' | 'number' | 'date' | 'status';
type CellValue = string | number | null;

export interface FleetColumnDef {
    id: FleetTableColumn;
    label: string;
    kind: SortKind;
    /** Valeur brute triée (texte, nombre, `YYYY-MM-DD`, ou rang de statut). `null` : cellule vide. */
    value: (v: DashboardVehicle, ctx: { isDtView: boolean }) => CellValue;
    /** Colonne d'échéance : mise en évidence si dépassée ou proche. */
    deadline?: boolean;
    /** Aligné à droite (nombres). */
    numeric?: boolean;
}

const STATUS_RANK: Record<DtAvailabilityStatus, number> = Object.fromEntries(
    DT_AVAILABILITY_STATUSES.map((s, i) => [s, i]),
) as Record<DtAvailabilityStatus, number>;

/**
 * Statut affiché : disponibilité calculée sur la période en Vue DT ; sinon statut Martine,
 * maintenance prioritaire (même prédicat que le filtre « Maintenance » et les compteurs).
 */
export function fleetStatusOf(v: DashboardVehicle, isDtView: boolean): DtAvailabilityStatus {
    if (isDtView && v.availability) return v.availability.status;
    if (countsAsMaintenance(v)) return 'MAINTENANCE';
    if (v.status === 'IN_USE') return 'IN_USE';
    return 'AVAILABLE';
}

const text = (s: string | null | undefined): string | null => (s && s.trim() !== '' ? s : null);
const num = (n: number | null | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) ? n : null);

export const FLEET_COLUMN_DEFS: Record<FleetTableColumn, FleetColumnDef> = {
    ul: { id: 'ul', label: 'UL', kind: 'text', value: v => text(v.ulName) },
    name: { id: 'name', label: 'Indicatif', kind: 'text', value: v => text(v.name) },
    plate: { id: 'plate', label: 'Immat', kind: 'text', value: v => text(v.plate) },
    type: { id: 'type', label: 'Type', kind: 'text', value: v => text(v.type) },
    status: { id: 'status', label: 'Statut', kind: 'status', value: (v, ctx) => STATUS_RANK[fleetStatusOf(v, ctx.isDtView)] },
    nextCtDate: { id: 'nextCtDate', label: 'Prochain CT', kind: 'date', deadline: true, value: v => v.fleetTable?.nextCtDate ?? null },
    nextPollutionDate: { id: 'nextPollutionDate', label: 'Prochain pollution', kind: 'date', deadline: true, value: v => v.fleetTable?.nextPollutionDate ?? null },
    nextRevisionDate: { id: 'nextRevisionDate', label: 'Prochaine révision', kind: 'date', deadline: true, value: v => v.fleetTable?.nextRevisionDate ?? null },
    nextDesinfDate: { id: 'nextDesinfDate', label: 'Prochaine désinf.', kind: 'date', deadline: true, value: v => v.fleetTable?.nextDesinfDate ?? null },
    lastMechanicalCheckDate: { id: 'lastMechanicalCheckDate', label: 'Dernière vérif. méca.', kind: 'date', value: v => v.fleetTable?.lastMechanicalCheckDate ?? null },
    brand: { id: 'brand', label: 'Marque', kind: 'text', value: v => text(v.fleetTable?.brand) },
    model: { id: 'model', label: 'Modèle', kind: 'text', value: v => text(v.fleetTable?.model) },
    firstRegistrationDate: { id: 'firstRegistrationDate', label: 'Date MEC', kind: 'date', value: v => text(v.fleetTable?.firstRegistrationDate)?.slice(0, 10) ?? null },
    seats: { id: 'seats', label: 'Places', kind: 'number', numeric: true, value: v => num(v.fleetTable?.seats) },
    mileage: { id: 'mileage', label: 'Kilométrage', kind: 'number', numeric: true, value: v => num(v.mileage) },
    fuelLevel: { id: 'fuelLevel', label: 'Carburant', kind: 'number', numeric: true, value: v => num(v.fuelLevel) },
    parkingSpot: { id: 'parkingSpot', label: 'Stationnement', kind: 'text', value: v => text(v.parkingSpot) },
    insurance: { id: 'insurance', label: 'Assurance', kind: 'text', value: v => text(v.fleetTable?.insurance) },
    bausSerialNumber: { id: 'bausSerialNumber', label: 'N° BAUS', kind: 'text', value: v => text(v.fleetTable?.bausSerialNumber) },
    vin: { id: 'vin', label: 'VIN', kind: 'text', value: v => text(v.vin) },
};

/** Colonnes à afficher : préférence filtrée, colonne UL seulement en Vue DT / Vue globale. */
export function displayedColumns(visible: readonly FleetTableColumn[], isDtView: boolean): FleetColumnDef[] {
    return visible.filter(c => isDtView || c !== 'ul').map(c => FLEET_COLUMN_DEFS[c]);
}

/** Tri par défaut : Indicatif ; UL puis Indicatif en Vue DT. */
export function defaultFleetSort(isDtView: boolean): FleetTableSort {
    return { column: isDtView ? 'ul' : 'name', direction: 'asc' };
}

/** Clic sur un en-tête : même colonne → sens inversé ; autre colonne → ascendant. */
export function nextSort(current: FleetTableSort, column: FleetTableColumn): FleetTableSort {
    return current.column === column
        ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { column, direction: 'asc' };
}

// Insensible à la casse et aux accents, numérique-naturel (« VPSP 9 » avant « VPSP 10 »).
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function compareValues(a: CellValue, b: CellValue, kind: SortKind): number {
    if (kind === 'text') return collator.compare(String(a), String(b));
    if (kind === 'date') return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
    return Number(a) - Number(b);
}

/**
 * Véhicules triés selon `sort` ; cellules vides toujours en fin de liste, quel que soit le
 * sens ; égalité départagée par l'Indicatif (ascendant). Ne modifie pas `vehicles`.
 */
export function sortFleetVehicles(
    vehicles: readonly DashboardVehicle[],
    sort: FleetTableSort,
    isDtView: boolean,
): DashboardVehicle[] {
    const def = FLEET_COLUMN_DEFS[sort.column];
    const ctx = { isDtView };
    const sign = sort.direction === 'asc' ? 1 : -1;
    const byName = (x: DashboardVehicle, y: DashboardVehicle) => collator.compare(x.name, y.name);
    return [...vehicles].sort((x, y) => {
        const a = def.value(x, ctx);
        const b = def.value(y, ctx);
        if (a === null && b === null) return byName(x, y);
        if (a === null) return 1;
        if (b === null) return -1;
        return sign * compareValues(a, b, def.kind) || byName(x, y);
    });
}

export type DeadlineLevel = 'overdue' | 'soon' | null;

/**
 * Échéance dépassée (avant aujourd'hui) ou proche (sous 30 jours), mêmes seuils que
 * Suivi technique › Contrôles. Révision : kilométrage restant ≤ 0 compte comme dépassée.
 * `today` : jour Europe/Paris `YYYY-MM-DD`.
 */
export function deadlineLevel(date: string | null, today: string, remainingKm: number | null = null): DeadlineLevel {
    if (!date) return null;
    if (date < today || (remainingKm !== null && remainingKm <= 0)) return 'overdue';
    if (date <= addDays(today, CONTROL_SOON_DAYS)) return 'soon';
    return null;
}

/** `YYYY-MM-DD` → `jj/mm/aaaa` ; valeur illisible renvoyée telle quelle. */
export function formatFleetDay(day: string): string {
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? formatControlDay(day) : day;
}
