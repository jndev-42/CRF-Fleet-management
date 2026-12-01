/**
 * Liste canonique des types de véhicules, partagée par les formulaires, l'API et les
 * filtres (`/vehicles`, Vue globale). L'ordre fixe celui des options et des puces.
 *
 * La règle de conduite (`getBorrowEligibility`, `src/lib/vehicleBorrowEligibility.ts`, et
 * la garde de `POST /api/trips`) ne dépend pas de cette liste : seul `VPSP` exige `CHVPSP`,
 * tous les autres types relèvent de `CHVL`.
 */
export const VEHICLE_TYPES = ['VPSP', 'VL', 'Utilitaire', 'Moto', 'Minibus', 'Remorque', 'PCM', 'Quad'] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** Libellés des options de type dans les modales Ajouter / Éditer. */
export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
    VPSP: 'VPSP (Ambulance)',
    VL: 'VL (Véhicule Léger)',
    Utilitaire: 'Utilitaire',
    Moto: 'Moto',
    Minibus: 'Minibus',
    Remorque: 'Remorque',
    PCM: 'PCM (Poste de Commandement Mobile)',
    Quad: 'Quad',
};

export const INSURANCE_OPTIONS = ['Tous risques', 'Tiers'] as const;

export type InsuranceOption = (typeof INSURANCE_OPTIONS)[number];

/**
 * Graphie canonique d'un type (espaces superflus retirés, insensible à la casse),
 * ou `null` si le type n'appartient pas à la liste.
 */
export function canonicalVehicleType(type: string | null | undefined): VehicleType | null {
    const collapsed = (type ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!collapsed) return null;
    return VEHICLE_TYPES.find((t) => t.toUpperCase() === collapsed) ?? null;
}
