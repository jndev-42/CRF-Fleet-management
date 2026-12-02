import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';
import { canonicalVehicleType } from '@/lib/vehicleTypes';
import { isVpspVehicleType } from '@/lib/mission-types';

export interface VehicleForCt {
    type: string;
    firstRegistrationDate: string | null;
    /** Date (YYYY-MM-DD) du prochain CT saisie par un gestionnaire, prioritaire sur le calcul. */
    nextCtDateOverride?: string | null;
}

export interface VehicleForPollution extends VehicleForCt {
    /** Suivi du contrôle pollution activé sur ce véhicule. */
    pollutionTracking?: boolean | null;
    /** Date (YYYY-MM-DD) du prochain contrôle pollution saisie par un gestionnaire. */
    nextPollutionDateOverride?: string | null;
}

interface VehicleForRevision {
    mileage: number;
    firstRegistrationDate: string | null;
    revisionKmInterval: number | null;
    revisionYearInterval: number | null;
}

/** Échéance calculée (ou surchargée) : minuit UTC du jour `YYYY-MM-DD`, ou `null`. */
export interface DueSchedule {
    date: Date | null;
    /** La date provient d'une surcharge manuelle (`nextCtDateOverride` / `nextPollutionDateOverride`). */
    isManualOverride: boolean;
}

// ── Jours calendaires (Europe/Paris) ─────────────────────────────

const PARIS_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Jour calendaire Europe/Paris (`YYYY-MM-DD`) d'un instant. */
export function parisDay(date: Date = new Date()): string {
    return PARIS_DAY.format(date);
}

/** `YYYY-MM-DD` + n ans (un 29 février tombe au 1er mars). */
export function addYears(day: string, n: number): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + n);
    return d.toISOString().slice(0, 10);
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` réel (pas de 31 février). */
function isIsoDay(value: unknown): value is string {
    if (typeof value !== 'string' || !ISO_DAY_RE.test(value)) return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Jour d'une date de passage : `YYYY-MM-DD` tel quel, horodatage ramené à son jour Europe/Paris. */
function recordDay(value: string | null | undefined): string | null {
    if (!value) return null;
    if (isIsoDay(value)) return value;
    const t = new Date(value);
    return Number.isNaN(t.getTime()) ? null : parisDay(t);
}

function dayToDate(day: string): Date {
    return new Date(`${day}T00:00:00Z`);
}

/** Dernier jour de passage parmi les types donnés, ou `null`. */
export function lastRecordDay(records: MaintenanceRecord[], types: readonly MaintenanceRecord['type'][]): string | null {
    let last: string | null = null;
    for (const r of records) {
        if (!types.includes(r.type)) continue;
        const day = recordDay(r.date);
        if (day && (last === null || day > last)) last = day;
    }
    return last;
}

const CT_TYPES = ['CT', 'CT_REVISION'] as const;
const NO_DUE: DueSchedule = { date: null, isManualOverride: false };

type CtCategory = 'NONE' | 'VPSP' | 'TWO_WHEELER' | 'OTHER';

function ctCategory(type: string): CtCategory {
    const canonical = canonicalVehicleType(type);
    if (canonical === 'Remorque') return 'NONE';
    if (canonical === 'VPSP' || isVpspVehicleType(type)) return 'VPSP';
    if (canonical === 'Moto' || canonical === 'Quad') return 'TWO_WHEELER';
    return 'OTHER';
}

/**
 * Périodicités CT d'un type (domain-model § 3.1), en années : `first` = premier CT depuis la
 * MEC, `next` = après un CT. `null` pour une `Remorque` (aucun CT).
 */
export function ctCycleYears(type: string | null | undefined): { first: number; next: number } | null {
    const category = ctCategory(type ?? '');
    if (category === 'NONE') return null;
    if (category === 'VPSP') return { first: 1, next: 1 };
    if (category === 'TWO_WHEELER') return { first: 5, next: 3 };
    return { first: 4, next: 2 };
}

function isTrailer(type: string): boolean {
    return canonicalVehicleType(type) === 'Remorque';
}

/**
 * Prochain contrôle technique (domain-model § 3.1).
 *
 * - `Remorque` : aucun CT (`null`), même avec une date de mise en circulation ;
 * - surcharge `nextCtDateOverride` valide : prioritaire (`isManualOverride`) ;
 * - avec historique (`CT` / `CT_REVISION`) : VPSP + 1 an, Moto/Quad + 3 ans, autres + 2 ans ;
 * - sans historique : MEC + 1 an (VPSP), + 5 ans (Moto/Quad), + 4 ans (autres) ; `null` sans MEC.
 */
export function getCtSchedule(vehicle: VehicleForCt, records: MaintenanceRecord[]): DueSchedule {
    const cycles = ctCycleYears(vehicle.type);
    if (!cycles) return NO_DUE;

    if (isIsoDay(vehicle.nextCtDateOverride)) {
        return { date: dayToDate(vehicle.nextCtDateOverride), isManualOverride: true };
    }

    const lastCt = lastRecordDay(records, CT_TYPES);
    if (lastCt) return { date: dayToDate(addYears(lastCt, cycles.next)), isManualOverride: false };

    const mec = recordDay(vehicle.firstRegistrationDate);
    if (!mec) return NO_DUE;
    return { date: dayToDate(addYears(mec, cycles.first)), isManualOverride: false };
}

/** Date du prochain contrôle technique (voir `getCtSchedule`), ou `null`. */
export function getNextCtDate(
    vehicle: VehicleForCt,
    records: MaintenanceRecord[]
): Date | null {
    return getCtSchedule(vehicle, records).date;
}

/**
 * Suivi du contrôle pollution par défaut à la création (domain-model § 3.2) : actif pour
 * `Utilitaire`, `PCM` et `VPSP` thermiques (un carburant inconnu compte comme thermique),
 * inactif pour un électrique, un « Non applicable », une `Remorque` et les autres types.
 */
export function defaultPollutionTracking(vehicleType: string | null | undefined, fuelType: string | null | undefined): boolean {
    if (fuelType === 'Électrique' || fuelType === 'Non applicable') return false;
    const canonical = canonicalVehicleType(vehicleType);
    if (canonical === 'Remorque') return false;
    return canonical === 'Utilitaire' || canonical === 'PCM' || canonical === 'VPSP' || isVpspVehicleType(vehicleType);
}

/**
 * Prochain contrôle pollution (domain-model § 3.3).
 *
 * - suivi inactif ou `Remorque` : `null` ;
 * - surcharge `nextPollutionDateOverride` valide : prioritaire (`isManualOverride`) ;
 * - VPSP : dernier `POLLUTION` / `CT` / `CT_REVISION` + 1 an ; sans historique MEC + 1 an ;
 * - autres : avec un dernier CT, + 3 ans si un contrôle pollution a suivi ce CT, sinon + 1 an ;
 *   sans CT, dernier contrôle pollution + 2 ans, sinon MEC + 5 ans, sinon `null`.
 */
export function getPollutionSchedule(vehicle: VehicleForPollution, records: MaintenanceRecord[]): DueSchedule {
    if (!vehicle.pollutionTracking || isTrailer(vehicle.type)) return NO_DUE;

    if (isIsoDay(vehicle.nextPollutionDateOverride)) {
        return { date: dayToDate(vehicle.nextPollutionDateOverride), isManualOverride: true };
    }

    const mec = recordDay(vehicle.firstRegistrationDate);

    if (ctCategory(vehicle.type) === 'VPSP') {
        const lastEvent = lastRecordDay(records, ['POLLUTION', 'CT', 'CT_REVISION']);
        if (lastEvent) return { date: dayToDate(addYears(lastEvent, 1)), isManualOverride: false };
        return mec ? { date: dayToDate(addYears(mec, 1)), isManualOverride: false } : NO_DUE;
    }

    const lastCt = lastRecordDay(records, CT_TYPES);
    const lastPoll = lastRecordDay(records, ['POLLUTION']);
    if (lastCt) {
        const cycleDone = lastPoll !== null && lastPoll > lastCt;
        return { date: dayToDate(addYears(lastCt, cycleDone ? 3 : 1)), isManualOverride: false };
    }
    if (lastPoll) return { date: dayToDate(addYears(lastPoll, 2)), isManualOverride: false };
    if (mec) return { date: dayToDate(addYears(mec, 5)), isManualOverride: false };
    return NO_DUE;
}

/** Date du prochain contrôle pollution (voir `getPollutionSchedule`), ou `null`. */
export function getNextPollutionDate(vehicle: VehicleForPollution, records: MaintenanceRecord[]): Date | null {
    return getPollutionSchedule(vehicle, records).date;
}

/**
 * Calcule la prochaine révision selon les intervalles configurés.
 *
 * Règle : la première limite atteinte (date OU km) déclenche la révision.
 * Utilise le dernier enregistrement de type REVISION ou CT_REVISION comme point de départ.
 * Sans historique de révision, utilise la date de première immatriculation.
 *
 * Retourne null si aucune règle n'est configurée (revisionKmInterval et revisionYearInterval
 * sont tous les deux null).
 */
export function getNextRevision(
    vehicle: VehicleForRevision,
    records: MaintenanceRecord[]
): { nextDate: Date; remainingKm: number } | null {
    const { revisionKmInterval, revisionYearInterval } = vehicle;

    if (revisionKmInterval === null && revisionYearInterval === null) {
        return null;
    }

    // Find last revision record (REVISION or CT_REVISION)
    const revisionRecords = records.filter(r => r.type === 'REVISION' || r.type === 'CT_REVISION');
    revisionRecords.sort((a, b) => a.date.localeCompare(b.date));
    const lastRevision = revisionRecords.length > 0 ? revisionRecords[revisionRecords.length - 1] : null;

    // Base date: last revision date or first registration date
    let baseDate: Date | null = null;
    if (lastRevision) {
        baseDate = new Date(lastRevision.date);
    } else if (vehicle.firstRegistrationDate) {
        baseDate = new Date(vehicle.firstRegistrationDate);
    }

    // Base mileage: last revision mileage or current vehicle mileage as reference
    const baseMileage = lastRevision?.mileage ?? null;

    // Calculate next date from year interval
    let nextDate: Date | null = null;
    if (revisionYearInterval !== null && baseDate !== null) {
        nextDate = new Date(baseDate);
        nextDate.setFullYear(nextDate.getFullYear() + revisionYearInterval);
    }

    // Calculate remaining km from km interval
    let remainingKm = Infinity;
    if (revisionKmInterval !== null && baseMileage !== null) {
        remainingKm = revisionKmInterval - (vehicle.mileage - baseMileage);
    } else if (revisionKmInterval !== null && baseMileage === null) {
        // No base mileage — use full interval as remaining
        remainingKm = revisionKmInterval;
    }

    // We need at least a date to return
    if (nextDate === null && remainingKm === Infinity) {
        return null;
    }

    const today = new Date();
    const resolvedDate = nextDate ?? today;
    const resolvedRemainingKm = remainingKm === Infinity ? 0 : Math.round(remainingKm);

    return {
        nextDate: resolvedDate,
        remainingKm: resolvedRemainingKm,
    };
}

/**
 * Formate un nombre de jours en chaîne lisible en français :
 * - < 30 jours → "X jour(s)"
 * - < 365 jours → "X mois"
 * - >= 365 jours → "X an(s) et Y mois" (Y=0 est omis)
 */
export function formatDuration(days: number): string {
    const absDays = Math.abs(days);

    if (absDays < 30) {
        return `${absDays} jour${absDays > 1 ? 's' : ''}`;
    }

    if (absDays < 365) {
        const months = Math.floor(absDays / 30);
        return `${months} mois`;
    }

    const years = Math.floor(absDays / 365);
    const remainingDays = absDays - years * 365;
    const months = Math.floor(remainingDays / 30);

    const yearStr = `${years} an${years > 1 ? 's' : ''}`;
    if (months === 0) {
        return yearStr;
    }
    return `${yearStr} et ${months} mois`;
}

/**
 * Affichage de la prochaine révision, sans valeur inventée :
 * - la date n'existe que si un intervalle en années est configuré et qu'une base est connue
 *   (dernière révision, sinon première immatriculation) ;
 * - les km restants n'existent que si un intervalle en km est configuré et qu'une révision
 *   avec kilométrage connu existe.
 *
 * Retourne null si aucun des deux n'est calculable. N'altère pas `getNextRevision`.
 */
export function getRevisionDisplay(
    vehicle: VehicleForRevision,
    records: MaintenanceRecord[]
): { nextDate: Date | null; remainingKm: number | null } | null {
    const { revisionKmInterval, revisionYearInterval } = vehicle;

    const revisionRecords = records
        .filter(r => r.type === 'REVISION' || r.type === 'CT_REVISION')
        .sort((a, b) => a.date.localeCompare(b.date));
    const lastRevision = revisionRecords.length > 0 ? revisionRecords[revisionRecords.length - 1] : null;

    let nextDate: Date | null = null;
    if (revisionYearInterval !== null) {
        const base = lastRevision
            ? new Date(lastRevision.date)
            : vehicle.firstRegistrationDate ? new Date(vehicle.firstRegistrationDate) : null;
        if (base) {
            nextDate = new Date(base);
            nextDate.setFullYear(nextDate.getFullYear() + revisionYearInterval);
        }
    }

    let remainingKm: number | null = null;
    if (revisionKmInterval !== null && lastRevision && lastRevision.mileage !== null && lastRevision.mileage !== undefined) {
        remainingKm = Math.round(revisionKmInterval - (vehicle.mileage - lastRevision.mileage));
    }

    if (nextDate === null && remainingKm === null) return null;
    return { nextDate, remainingKm };
}

/** Seuil de carburant au retour appliqué quand l'UL n'en a pas défini. */
export const DEFAULT_MIN_FUEL_RETURN_PERCENT = 25;

const FUEL_FRACTIONS: Record<number, string> = { 25: '1/4', 50: '1/2', 75: '3/4' };

/** « 50 % (1/2) » ; la fraction n'est affichée que pour 25, 50 et 75. */
export function fuelThresholdLabel(percent: number): string {
    const fraction = FUEL_FRACTIONS[percent];
    return fraction ? `${percent} % (${fraction})` : `${percent} %`;
}
