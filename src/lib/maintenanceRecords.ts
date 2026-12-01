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
