/**
 * Migration production — tables de liaison multi-véhicules et multi-chauffeurs
 * sur les comptes rendus de mission (`mission_report_vehicles`, `mission_report_drivers`).
 *
 *   1. table `mission_report_vehicles` + index `mission_report_vehicles_report_id_idx` ;
 *   2. table `mission_report_drivers` + index `mission_report_drivers_report_id_idx`
 *      et `mission_report_drivers_driver_id_idx` ;
 *   3. backfill idempotent (`INSERT OR IGNORE`) depuis `mission_reports.vehicle_id`
 *      et `mission_reports.driver_id` (position 0).
 *
 * À exécuter AVANT le déploiement : les routes GET/POST/PATCH/DELETE de
 * `/api/missions` et DELETE `/api/users/[email]` interrogent ces deux tables.
 *
 * Idempotente : ne crée que ce qui manque et ignore les lignes déjà reprises.
 *
 * Usage :
 *   npx tsx scripts/add-mission-report-crew.ts                        # .env, dry-run
 *   npx tsx scripts/add-mission-report-crew.ts --apply                # .env, applique
 *   npx tsx scripts/add-mission-report-crew.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import {
    MISSION_REPORT_DRIVERS_BACKFILL_SQL,
    MISSION_REPORT_DRIVERS_DDL,
    MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL,
    MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME,
    MISSION_REPORT_DRIVERS_INDEX_DDL,
    MISSION_REPORT_DRIVERS_INDEX_NAME,
    MISSION_REPORT_DRIVERS_TABLE,
    MISSION_REPORT_VEHICLES_BACKFILL_SQL,
    MISSION_REPORT_VEHICLES_DDL,
    MISSION_REPORT_VEHICLES_INDEX_DDL,
    MISSION_REPORT_VEHICLES_INDEX_NAME,
    MISSION_REPORT_VEHICLES_TABLE,
} from '../src/lib/missions/crew-schema';

// Cible l'environnement passé en `--env` (défaut : .env).
const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

async function hasObject(db: ReturnType<typeof createClient>, type: 'table' | 'index', name: string): Promise<boolean> {
    const res = await db.execute({
        sql: `SELECT name FROM sqlite_master WHERE type = ? AND name = ?`,
        args: [type, name],
    });
    return res.rows.length > 0;
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : ${MISSION_REPORT_VEHICLES_TABLE} + ${MISSION_REPORT_DRIVERS_TABLE} ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    const cols = await db.execute(`PRAGMA table_info("mission_reports")`);
    if (cols.rows.length === 0) {
        console.error('❌ Table "mission_reports" introuvable — migration impossible');
        process.exit(1);
    }

    const hasVehiclesTable = await hasObject(db, 'table', MISSION_REPORT_VEHICLES_TABLE);
    const hasVehiclesIdx = await hasObject(db, 'index', MISSION_REPORT_VEHICLES_INDEX_NAME);
    const hasDriversTable = await hasObject(db, 'table', MISSION_REPORT_DRIVERS_TABLE);
    const hasDriversIdx = await hasObject(db, 'index', MISSION_REPORT_DRIVERS_INDEX_NAME);
    const hasDriversDriverIdx = await hasObject(db, 'index', MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME);

    console.log(`  table ${MISSION_REPORT_VEHICLES_TABLE} : ${hasVehiclesTable ? 'présente' : 'ABSENTE'}`);
    console.log(`  index ${MISSION_REPORT_VEHICLES_INDEX_NAME} : ${hasVehiclesIdx ? 'présent' : 'ABSENT'}`);
    console.log(`  table ${MISSION_REPORT_DRIVERS_TABLE} : ${hasDriversTable ? 'présente' : 'ABSENTE'}`);
    console.log(`  index ${MISSION_REPORT_DRIVERS_INDEX_NAME} : ${hasDriversIdx ? 'présent' : 'ABSENT'}`);
    console.log(`  index ${MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME} : ${hasDriversDriverIdx ? 'présent' : 'ABSENT'}`);

    let pendingVehicleBackfill = 0;
    if (hasVehiclesTable) {
        const res = await db.execute(`
            SELECT COUNT(*) AS n FROM "mission_reports" mr
            WHERE mr.vehicle_id IS NOT NULL AND TRIM(mr.vehicle_id) != ''
              AND NOT EXISTS (
                  SELECT 1 FROM "${MISSION_REPORT_VEHICLES_TABLE}" mrv
                  WHERE mrv.report_id = mr.id AND mrv.vehicle_id = mr.vehicle_id
              )
        `);
        pendingVehicleBackfill = Number(res.rows[0]?.n ?? 0);
    } else {
        const res = await db.execute(`SELECT COUNT(*) AS n FROM "mission_reports" WHERE vehicle_id IS NOT NULL AND TRIM(vehicle_id) != ''`);
        pendingVehicleBackfill = Number(res.rows[0]?.n ?? 0);
    }

    let pendingDriverBackfill = 0;
    if (hasDriversTable) {
        const res = await db.execute(`
            SELECT COUNT(*) AS n FROM "mission_reports" mr
            WHERE mr.driver_id IS NOT NULL AND TRIM(mr.driver_id) != ''
              AND NOT EXISTS (
                  SELECT 1 FROM "${MISSION_REPORT_DRIVERS_TABLE}" mrd
                  WHERE mrd.report_id = mr.id AND mrd.driver_id = mr.driver_id
              )
        `);
        pendingDriverBackfill = Number(res.rows[0]?.n ?? 0);
    } else {
        const res = await db.execute(`SELECT COUNT(*) AS n FROM "mission_reports" WHERE driver_id IS NOT NULL AND TRIM(driver_id) != ''`);
        pendingDriverBackfill = Number(res.rows[0]?.n ?? 0);
    }

    console.log(`  backfill véhicules à reprendre : ${pendingVehicleBackfill}`);
    console.log(`  backfill chauffeurs à reprendre : ${pendingDriverBackfill}`);

    const plan: string[] = [
        ...(hasVehiclesTable ? [] : [MISSION_REPORT_VEHICLES_DDL]),
        ...(hasVehiclesIdx ? [] : [MISSION_REPORT_VEHICLES_INDEX_DDL]),
        ...(hasDriversTable ? [] : [MISSION_REPORT_DRIVERS_DDL]),
        ...(hasDriversIdx ? [] : [MISSION_REPORT_DRIVERS_INDEX_DDL]),
        ...(hasDriversDriverIdx ? [] : [MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL]),
        ...(pendingVehicleBackfill > 0 ? [MISSION_REPORT_VEHICLES_BACKFILL_SQL] : []),
        ...(pendingDriverBackfill > 0 ? [MISSION_REPORT_DRIVERS_BACKFILL_SQL] : []),
    ];

    if (plan.length === 0) {
        console.log('⚠️ Rien à faire — base déjà à jour');
        return;
    }

    if (!apply) {
        console.log('\nPlan (aucune écriture) :');
        for (const stmt of plan) console.log(`  ${stmt.replace(/\s+/g, ' ')}`);
        console.log('\nRelancer avec --apply pour exécuter.');
        return;
    }

    for (const stmt of plan) {
        await db.execute(stmt);
    }

    // Vérification explicite après exécution.
    for (const [type, name] of [
        ['table', MISSION_REPORT_VEHICLES_TABLE],
        ['index', MISSION_REPORT_VEHICLES_INDEX_NAME],
        ['table', MISSION_REPORT_DRIVERS_TABLE],
        ['index', MISSION_REPORT_DRIVERS_INDEX_NAME],
        ['index', MISSION_REPORT_DRIVERS_DRIVER_INDEX_NAME],
    ] as const) {
        if (!(await hasObject(db, type, name))) {
            console.error(`❌ ${type} ${name} absent après exécution — migration NON valide`);
            process.exit(1);
        }
    }

    console.log('✅ Tables mission_report_vehicles, mission_report_drivers, index et backfill confirmés');
}

main().catch((error: unknown) => {
    console.error('❌ Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
