/**
 * Désinfection « à chaque retour » : n° de lot et type (simple / complète) demandés au retour.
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
