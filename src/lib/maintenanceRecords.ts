/**
 * Écriture d'un passage d'entretien (`VehicleMaintenanceRecord`) — **serveur uniquement**.
 *
 * Point d'entrée unique pour tout ajout de passage (carte Entretien, retour d'emprunt
 * « Révision / Contrôle technique ») : insère la ligne puis efface les surcharges manuelles
 * d'échéance que ce passage rend caduques (domain-model § 3.4) :
 *   - `CT` / `CT_REVISION` → `nextCtDateOverride = NULL` ; sur un VPSP, aussi
 *     `nextPollutionDateOverride = NULL` (son contrôle pollution suit le CT) ;
 *   - `POLLUTION` → `nextPollutionDateOverride = NULL` ;
 *   - `REVISION` → aucune surcharge touchée.
 *
 * `exec` est `db` ou une transaction (`db.transaction('write')`) : l'appelant qui doit
 * écrire atomiquement passe sa transaction et la valide lui-même.
 */
import type { InStatement, ResultSet } from '@libsql/client';
import { z } from 'zod';
import { isVpspVehicleType } from '@/lib/mission-types';

export const MAINTENANCE_RECORD_TYPES = ['CT', 'REVISION', 'CT_REVISION', 'POLLUTION'] as const;
export type MaintenanceRecordType = typeof MAINTENANCE_RECORD_TYPES[number];

export interface SqlExecutor {
    execute(stmt: InStatement): Promise<ResultSet>;
}

export interface NewMaintenanceRecord {
    vehicleId: string;
    /** Type du véhicule (décide si un CT efface aussi la surcharge pollution). */
    vehicleType: string | null | undefined;
    /** `YYYY-MM-DD`. */
    date: string;
    type: MaintenanceRecordType;
    mileage?: number | null;
}

/** Colonnes de surcharge remises à `NULL` par un passage de ce type. */
export function overridesClearedBy(type: MaintenanceRecordType, vehicleType: string | null | undefined): ('nextCtDateOverride' | 'nextPollutionDateOverride')[] {
    if (type === 'CT' || type === 'CT_REVISION') {
        return isVpspVehicleType(vehicleType)
            ? ['nextCtDateOverride', 'nextPollutionDateOverride']
            : ['nextCtDateOverride'];
    }
    if (type === 'POLLUTION') return ['nextPollutionDateOverride'];
    return [];
}

/** Insère le passage et efface les surcharges concernées ; renvoie l'id créé. */
export async function insertMaintenanceRecord(exec: SqlExecutor, record: NewMaintenanceRecord): Promise<string> {
    const id = crypto.randomUUID();
    await exec.execute({
        sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage)
              VALUES (?, ?, ?, ?, ?)`,
        args: [id, record.vehicleId, record.date, record.type, record.mileage ?? null],
    });
    const cleared = overridesClearedBy(record.type, record.vehicleType);
    if (cleared.length > 0) {
        await exec.execute({
            sql: `UPDATE "Vehicle" SET ${cleared.map(c => `${c} = NULL`).join(', ')} WHERE id = ?`,
            args: [record.vehicleId],
        });
    }
    return id;
}

/**
 * Opérations déclarées au retour d'un trajet « Révision / Contrôle technique »
 * (`PATCH /api/trips/[id]/checkin`, `POST /api/qr/[token]/checkin`) : une seule
 * définition partagée par les deux routes.
 */
export const completedMaintenanceSchema = z.object({
    ct: z.boolean().optional(),
    revision: z.boolean().optional(),
    pollution: z.boolean().optional(),
});
export type CompletedMaintenance = z.infer<typeof completedMaintenanceSchema>;

/**
 * Types de passage à créer pour les opérations déclarées (domain-model § 5.3, pur) :
 * CT + révision → `CT_REVISION` ; CT seul → `CT` ; révision seule → `REVISION` ;
 * pollution → `POLLUTION` seulement si le suivi pollution du véhicule est actif.
 */
export function recordsFromCompletedMaintenance(
    completed: CompletedMaintenance | null | undefined,
    pollutionTracking: boolean,
): MaintenanceRecordType[] {
    if (!completed) return [];
    const types: MaintenanceRecordType[] = [];
    if (completed.ct && completed.revision) types.push('CT_REVISION');
    else if (completed.ct) types.push('CT');
    else if (completed.revision) types.push('REVISION');
    if (completed.pollution && pollutionTracking) types.push('POLLUTION');
    return types;
}

/**
 * Crée, dans `exec` (la transaction du retour), les passages correspondant aux
 * opérations déclarées, datés de `date` au kilométrage `mileage` ; chacun efface les
 * surcharges qu'il rend caduques. Renvoie les types créés (vide si rien n'est coché).
 */
export async function insertCompletedMaintenance(exec: SqlExecutor, input: {
    vehicleId: string;
    vehicleType: string | null | undefined;
    pollutionTracking: boolean;
    completed: CompletedMaintenance | null | undefined;
    date: string;
    mileage: number | null;
}): Promise<MaintenanceRecordType[]> {
    const types = recordsFromCompletedMaintenance(input.completed, input.pollutionTracking);
    for (const type of types) {
        await insertMaintenanceRecord(exec, {
            vehicleId: input.vehicleId,
            vehicleType: input.vehicleType,
            date: input.date,
            type,
            mileage: input.mileage,
        });
    }
    return types;
}
