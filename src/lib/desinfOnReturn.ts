/**
 * Désinfection « à chaque retour » : n° de lot et niveau (simple / complète) demandés au retour,
 * ou « Pas de désinf » (`aucune`, sans lot).
 *
 * - Non-VPSP : option `desinfTracking`.
 * - VPSP : option `desinfOnReturn`, en plus de la désinfection périodique (mission
 *   « Désinfection », échéance `nextDesinfMaxDate`) qui ne dépend pas de cette option.
 * - Un retour de mission « Désinfection » ne demande jamais ces champs : la mission saisit
 *   déjà le lot.
 *
 * Règle unique partagée par les formulaires de retour (appli et QR), la garde serveur de
 * `PATCH /api/trips/[id]/checkin`, l'historique des désinfections et le badge.
 */

import { DESINFECTION_MISSION_TYPE, isVpspVehicleType } from '@/lib/mission-types';

export interface DesinfOnReturnVehicle {
    type: string | null | undefined;
    desinfTracking?: boolean | number | null;
    desinfOnReturn?: boolean | number | null;
}

/** Option « désinfection à chaque retour » active pour ce véhicule, quel que soit le trajet. */
export function hasDesinfOnReturnOption(vehicle: DesinfOnReturnVehicle): boolean {
    return isVpspVehicleType(vehicle.type) ? !!Number(vehicle.desinfOnReturn ?? 0) : !!Number(vehicle.desinfTracking ?? 0);
}

/** Lot et type de désinfection obligatoires au retour de ce trajet. */
export function requiresDesinfOnReturn(vehicle: DesinfOnReturnVehicle, missionType?: string | null): boolean {
    if (missionType === DESINFECTION_MISSION_TYPE) return false;
    return hasDesinfOnReturnOption(vehicle);
}

/** Niveaux saisis au retour, quels que soient le type de véhicule, la mission et l'UL. */
export const DESINF_TYPES = ['simple', 'complète'] as const;
export type DesinfType = (typeof DESINF_TYPES)[number];

/** Retour validé sans désinfection : noté sur le trajet, absent de l'historique. */
export const NO_DESINF = 'aucune' as const;

/** Valeurs acceptées pour `desinfType` au retour d'un véhicule suivi. */
export const DESINF_RETURN_CHOICES = [...DESINF_TYPES, NO_DESINF] as const;
export type DesinfReturnChoice = (typeof DESINF_RETURN_CHOICES)[number];

/**
 * Désinfection périodique d'un VPSP : jamais saisie ni enregistrée dans `desinfType`, déduite
 * de la mission « Désinfection » (cf. `displayDesinfType`).
 */
export const QUARTERLY_DESINF = 'trimestrielle' as const;

/** Libellés, identiques dans les formulaires, la fiche, l'historique et le carnet de bord. */
const DESINF_LABELS: Record<DesinfReturnChoice | typeof QUARTERLY_DESINF, { icon: string; label: string }> = {
    simple: { icon: '🧼', label: 'Simple' },
    complète: { icon: '✨', label: 'Complète (quotidienne)' },
    trimestrielle: { icon: '📅', label: 'Trimestrielle' },
    aucune: { icon: '🚫', label: 'Pas de désinf' },
};

/** Libellé d'un type de désinfection ; une valeur inconnue est rendue telle quelle. */
export function desinfTypeLabel(type: string, { icon = false }: { icon?: boolean } = {}): string {
    const entry = Object.hasOwn(DESINF_LABELS, type) ? DESINF_LABELS[type as keyof typeof DESINF_LABELS] : null;
    if (!entry) return type;
    return icon ? `${entry.icon} ${entry.label}` : entry.label;
}

/**
 * Type de désinfection à afficher pour un trajet : une mission « Désinfection » est la
 * désinfection trimestrielle ; sinon la valeur saisie au retour (inchangée).
 */
export function displayDesinfType(missionType: string | null | undefined, desinfType: string | null | undefined): string | null {
    if (missionType === DESINFECTION_MISSION_TYPE) return QUARTERLY_DESINF;
    return desinfType ?? null;
}
