/**
 * Schémas Zod des métadonnées véhicule partagés par `POST /api/vehicles` et
 * `PATCH /api/vehicles/[id]` (type canonique, marque, modèle, places, assurance, BAUS).
 */
import { z } from 'zod';
import { VEHICLE_TYPES, INSURANCE_OPTIONS, canonicalVehicleType, type VehicleType } from '@/lib/vehicleTypes';

/** Type de véhicule : accepté sans tenir compte de la casse, renvoyé dans sa graphie canonique. */
export const vehicleTypeSchema = z.string().transform((value, ctx): VehicleType => {
    const canonical = canonicalVehicleType(value);
    if (!canonical) {
        ctx.addIssue({
            code: 'custom',
            message: `Type de véhicule inconnu. Types acceptés : ${VEHICLE_TYPES.join(', ')}`,
        });
        return z.NEVER;
    }
    return canonical;
});

/** Texte libre facultatif : espaces retirés, chaîne vide enregistrée comme `null`. */
function optionalText(max: number, label: string) {
    return z.string()
        .trim()
        .max(max, `${label} : ${max} caractères maximum`)
        .nullable()
        .optional()
        .transform((v) => (v === '' ? null : v));
}

/** Date `YYYY-MM-DD` facultative ; chaîne vide enregistrée comme `null`. */
export const optionalIsoDateSchema = z.union([z.iso.date({ message: 'Date attendue au format AAAA-MM-JJ' }), z.literal('')])
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

export const vehicleMetadataFields = {
    brand: optionalText(80, 'Marque'),
    model: optionalText(120, 'Modèle'),
    seats: z.number()
        .int('Nombre de places : entier attendu')
        .min(0, 'Nombre de places : 0 minimum')
        .max(99, 'Nombre de places : 99 maximum')
        .nullable()
        .optional(),
    insurance: z.enum(INSURANCE_OPTIONS, { message: `Assurance : ${INSURANCE_OPTIONS.join(' ou ')}` }).nullable().optional(),
    /** Enregistré uniquement pour un VPSP, forcé à `null` pour les autres types. */
    bausSerialNumber: optionalText(64, 'N° Série BAUS'),
    /** Information libre facultative affichée sur la fiche véhicule. */
    test: optionalText(255, 'Test'),
};

/**
 * VIN saisi à la main (`PATCH /api/vehicles/[id]`) : 32 caractères au plus, sans contrôle de
 * clé ; vide → `null`. Refusé côté route dès qu'une connexion constructeur existe (le VIN est
 * alors la clé de la connexion et n'est écrit que par son flux).
 */
export const vinSchema = optionalText(32, 'VIN');

/** Date `YYYY-MM-DD` ou `null` (surcharge manuelle d'une échéance ; `null` = calcul automatique). */
export const overrideDateSchema = z.iso.date({ message: 'Date attendue au format AAAA-MM-JJ' }).nullable().optional();

/**
 * Suivi pollution et surcharges manuelles des échéances CT / pollution (domain-model § 3.4) —
 * modifiables par `canManageVehicles` via `PATCH /api/vehicles/[id]`.
 */
export const vehicleDueFields = {
    pollutionTracking: z.boolean().optional(),
    nextCtDateOverride: overrideDateSchema,
    nextPollutionDateOverride: overrideDateSchema,
};
