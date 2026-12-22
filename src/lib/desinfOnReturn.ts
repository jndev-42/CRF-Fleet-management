/**
 * Désinfection « à chaque retour » : n° de lot et type (simple / complète) demandés au retour,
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

/** Types de désinfection : les deux seuls affichés dans l'historique. */
export const DESINF_TYPES = ['simple', 'complète'] as const;
export type DesinfType = (typeof DESINF_TYPES)[number];

/** Retour validé sans désinfection : noté sur le trajet, absent de l'historique. */
export const NO_DESINF = 'aucune' as const;

/** Valeurs acceptées pour `desinfType` au retour d'un véhicule suivi. */
export const DESINF_RETURN_CHOICES = [...DESINF_TYPES, NO_DESINF] as const;
export type DesinfReturnChoice = (typeof DESINF_RETURN_CHOICES)[number];

/** Libellés des choix au retour. */
export const DESINF_RETURN_CHOICE_LABELS: Record<DesinfReturnChoice, string> = {
    simple: '🧼 Simple',
    complète: '✨ Complète',
    aucune: '🚫 Pas de désinf',
};

/**
 * Choix proposés (et acceptés par le serveur) au retour, selon le type de véhicule.
 * Sur un VPSP, la désinfection complète se fait par la mission « Désinfection » : seuls
 * « simple » et « aucune » sont proposés.
 */
export function allowedDesinfChoicesAtReturn(vehicleType: string | null | undefined): readonly DesinfReturnChoice[] {
    return isVpspVehicleType(vehicleType) ? ['simple', NO_DESINF] : DESINF_RETURN_CHOICES;
}

/**
 * Type de désinfection à afficher pour un trajet : une mission « Désinfection » compte
 * comme une désinfection complète ; sinon la valeur saisie au retour (inchangée).
 */
export function displayDesinfType(missionType: string | null | undefined, desinfType: string | null | undefined): string | null {
    if (missionType === DESINFECTION_MISSION_TYPE) return 'complète';
    return desinfType ?? null;
}
