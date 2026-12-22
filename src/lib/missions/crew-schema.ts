/**
 * DDL des tables de liaison multi-véhicules et multi-chauffeurs des comptes rendus
 * de mission — partagé par la migration prod (`scripts/add-mission-report-crew.ts`),
 * la base de dev (`scripts/setup-dev.ts`) et les tests d'intégration, pour que les
 * trois ne divergent jamais.
 *
 * Les colonnes historiques `mission_reports.vehicle_id` et `mission_reports.driver_id`
 * restent synchronisées avec le premier élément de chaque liste (position 0) pour
 * garantir la rétrocompatibilité sans coupure.
 */

export const MISSION_REPORT_VEHICLES_TABLE = 'mission_report_vehicles';
export const MISSION_REPORT_DRIVERS_TABLE = 'mission_report_drivers';

export const MISSION_REPORT_VEHICLES_DDL = `CREATE TABLE IF NOT EXISTS "${MISSION_REPORT_VEHICLES_TABLE}" (
    "report_id"  TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
    "vehicle_id" TEXT NOT NULL,
    "position"   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("report_id", "vehicle_id")
)`;

export const MISSION_REPORT_VEHICLES_INDEX_NAME = 'mission_report_vehicles_report_id_idx';

export const MISSION_REPORT_VEHICLES_INDEX_DDL =
    `CREATE INDEX IF NOT EXISTS "${MISSION_REPORT_VEHICLES_INDEX_NAME}" ON "${MISSION_REPORT_VEHICLES_TABLE}"("report_id")`;

export const MISSION_REPORT_DRIVERS_DDL = `CREATE TABLE IF NOT EXISTS "${MISSION_REPORT_DRIVERS_TABLE}" (
    "report_id" TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
    "driver_id" TEXT NOT NULL REFERENCES "User"(id),
    "position"  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("report_id", "driver_id")
)`;

export const MISSION_REPORT_DRIVERS_INDEX_NAME = 'mission_report_drivers_report_id_idx';

export const MISSION_REPORT_DRIVERS_INDEX_DDL =
    `CREATE INDEX IF NOT EXISTS "${MISSION_REPORT_DRIVERS_INDEX_NAME}" ON "${MISSION_REPORT_DRIVERS_TABLE}"("report_id")`;

export const MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME = 'mission_report_drivers_driver_id_idx';

export const MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL =
    `CREATE INDEX IF NOT EXISTS "${MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME}" ON "${MISSION_REPORT_DRIVERS_TABLE}"("driver_id")`;

/** Backfill idempotent depuis `mission_reports.vehicle_id` (position 0). */
export const MISSION_REPORT_VEHICLES_BACKFILL_SQL = `INSERT OR IGNORE INTO "${MISSION_REPORT_VEHICLES_TABLE}" (report_id, vehicle_id, position)
SELECT id, vehicle_id, 0 FROM "mission_reports"
WHERE vehicle_id IS NOT NULL AND TRIM(vehicle_id) != ''`;

/** Backfill idempotent depuis `mission_reports.driver_id` (position 0). */
export const MISSION_REPORT_DRIVERS_BACKFILL_SQL = `INSERT OR IGNORE INTO "${MISSION_REPORT_DRIVERS_TABLE}" (report_id, driver_id, position)
SELECT id, driver_id, 0 FROM "mission_reports"
WHERE driver_id IS NOT NULL AND TRIM(driver_id) != ''`;
