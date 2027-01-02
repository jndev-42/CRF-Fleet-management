/**
 * Script d'initialisation de la base de données locale pour le développement.
 * Idempotent — peut être relancé sans risque.
 *
 * Usage : npm run dev:setup
 */
import { createClient } from '@libsql/client';
import crypto from 'crypto';
// Chemin relatif volontaire : ce script tourne hors du bundler Next, l'alias `@/` n'y est pas résolu.
import { DEFAULT_EXPENSE_BUDGETS, seedDefaultBudgets } from '../src/lib/expenses/budgets';
import { REFERENTIEL_FTS_DDL, REFERENTIEL_TABLES } from '../src/lib/referentiel/schema';
import { AUDIT_LOG_DDL, AUDIT_LOG_INDEXES, AUDIT_LOG_VIA_COLUMN_DDL } from '../src/lib/audit/schema';
import { MAIL_DAILY_COUNT_DDL } from '../src/lib/mail/dailyCountSchema';
import { MCP_TOKEN_DDL, MCP_TOKEN_INDEXES } from '../src/lib/mcp/schema';
import { SEASONAL_THEME_DDL, SEASONAL_THEME_UL_DDL } from '../src/lib/themes/schema';
import { PUSH_SUBSCRIPTION_DDL, PUSH_SUBSCRIPTION_USER_INDEX_DDL } from '../src/lib/push/schema';
import { SCHEDULED_ALERT_DDL } from '../src/lib/alerts/schema';
import { FLEET_DOSSIER_SOURCE_INDEX, FLEET_DOSSIER_V58_COLUMNS, FLEET_DOSSIER_VEHICLE_BACKFILL, FLEET_TRACKING_DDL } from '../src/lib/fleetTracking/schema';
import { VEHICLE_DOCUMENT_DDL, VEHICLE_DOCUMENT_INDEX_DDL } from '../src/lib/vehicleDocuments/schema';
import { MISSION_REPORT_ACCIDENT_COLUMNS, MISSION_REPORT_EDITS_DDL, MISSION_REPORT_EDITS_INDEX_DDL, MISSION_REPORT_SIGNED_MODE_COLUMNS } from '../src/lib/missions/edits-schema';
import {
    MISSION_REPORT_DRIVERS_BACKFILL_SQL,
    MISSION_REPORT_DRIVERS_DDL,
    MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL,
    MISSION_REPORT_DRIVERS_INDEX_DDL,
    MISSION_REPORT_VEHICLES_BACKFILL_SQL,
    MISSION_REPORT_VEHICLES_DDL,
    MISSION_REPORT_VEHICLES_INDEX_DDL,
} from '../src/lib/missions/crew-schema';
import { DT_TABLE_DDL, UL_DT_ID_COLUMN, UL_DT_ID_DDL, UL_DT_ID_INDEX, UL_IS_DT_STRUCTURE_COLUMN, UL_IS_DT_STRUCTURE_DDL } from '../src/lib/dt/schema';
import { backingUlId, backingUlName, backingUlSlug } from '../src/lib/dt/backing';
import { menuSettingNeedsRebuild, menuSettingTableDdl, rebuildMenuSettingTable } from '../src/lib/menu-settings-schema';

// DEV_DB_URL allows dev-db-init.ts to target the container sqld (http://localhost:8080).
// Defaults to file:./dev.db when run directly via npm run dev:setup.
const db = createClient({
    url: (process.env.DEV_DB_URL ?? process.env.TURSO_DATABASE_URL ?? 'file:./dev.db').trim(),
    authToken: (process.env.DEV_DB_TOKEN ?? process.env.TURSO_AUTH_TOKEN ?? '').trim(),
});

async function main() {
    console.log('🔧 Initialisation de la base de données dev...\n');

    // ── Rôles & Utilisateurs ──────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "Role" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "name" TEXT NOT NULL UNIQUE
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvBatch" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "itemId"     TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
            "quantity"   INTEGER NOT NULL DEFAULT 0,
            "expiryDate" TEXT, -- ISO date string YYYY-MM-DD
            "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "User" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "email" TEXT NOT NULL UNIQUE,
            "name" TEXT,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Idempotent: add license validation columns if they don't exist yet
    const userCols = await db.execute('PRAGMA table_info("User")');
    const colNames = userCols.rows.map(r => r.name as string);
    if (!colNames.includes('papiers_valides')) {
        await db.execute(`ALTER TABLE "User" ADD COLUMN "papiers_valides" INTEGER NOT NULL DEFAULT 1`);
    }
    if (!colNames.includes('last_validation')) {
        await db.execute(`ALTER TABLE "User" ADD COLUMN "last_validation" TEXT`);
    }
    if (!colNames.includes('start_date_invalidation_process')) {
        await db.execute(`ALTER TABLE "User" ADD COLUMN "start_date_invalidation_process" TEXT`);
    }
    if (!colNames.includes('validated_by')) {
        await db.execute(`ALTER TABLE "User" ADD COLUMN "validated_by" TEXT`);
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UserRole" (
            "userId" TEXT NOT NULL,
            "roleId" TEXT NOT NULL,
            PRIMARY KEY ("userId", "roleId"),
            FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE,
            FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE CASCADE
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UniteLocale" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "name" TEXT NOT NULL UNIQUE,
            "slug" TEXT NOT NULL UNIQUE,
            "phoneNumbers" TEXT,
            "defaultParkingSpots" TEXT,
            "stampImage" TEXT,
            "dtCode" TEXT,
            "qrToken" TEXT,
            "uniformQrToken" TEXT,
            "minFuelReturnPercent" INTEGER,
            "checkoutPhotosRequired" INTEGER,
            "enabledFeatures" TEXT,
            "dtId" TEXT,
            "isDtStructure" INTEGER NOT NULL DEFAULT 0
        )
    `);

    // Directions Territoriales : structure rattachant des UL (UniteLocale.dtId).
    await db.execute(DT_TABLE_DDL);

    const ulCols = await db.execute('PRAGMA table_info("UniteLocale")');
    if (!ulCols.rows.some(r => r.name === 'defaultParkingSpots')) {
        await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "defaultParkingSpots" TEXT`);
    }
    if (!ulCols.rows.some(r => r.name === 'stampImage')) {
        await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "stampImage" TEXT`);
    }
    if (!ulCols.rows.some(r => r.name === 'dtCode')) {
        await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "dtCode" TEXT`);
    }
    if (!ulCols.rows.some(r => r.name === UL_DT_ID_COLUMN)) {
        await db.execute(UL_DT_ID_DDL);
    }
    await db.execute(UL_DT_ID_INDEX);
    if (!ulCols.rows.some(r => r.name === UL_IS_DT_STRUCTURE_COLUMN)) {
        await db.execute(UL_IS_DT_STRUCTURE_DDL);
    }
    if (!ulCols.rows.some(r => r.name === 'qrToken')) {
        await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "qrToken" TEXT`);
    }
    if (!ulCols.rows.some(r => r.name === 'uniformQrToken')) {
        await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "uniformQrToken" TEXT`);
    }

    // Index partiel : deux UL ne peuvent pas porter le même token (un rapport
    // scanné se retrouverait rattaché à l'autre), mais autant d'UL qu'on veut
    // peuvent n'en porter aucun.
    await db.execute(`
        CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_qrToken_key"
            ON "UniteLocale"("qrToken") WHERE "qrToken" IS NOT NULL
    `);

    // Token QR « Uniformes » : distinct de `qrToken` (qui ouvre le rapport de
    // mission), même contrainte d'unicité partielle.
    await db.execute(`
        CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_uniformQrToken_key"
            ON "UniteLocale"("uniformQrToken") WHERE "uniformQrToken" IS NOT NULL
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UserUL" (
            "userId" TEXT NOT NULL,
            "ulId" TEXT NOT NULL,
            "is_home" INTEGER NOT NULL DEFAULT 0,
            "roles" TEXT,
            PRIMARY KEY ("userId", "ulId"),
            FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE,
            FOREIGN KEY ("ulId") REFERENCES "UniteLocale"("id") ON DELETE CASCADE
        )
    `);

    // Seed de l'UL par défaut
    const p18PhoneNumbers = JSON.stringify([
        { label: 'DLUS', number: '06 20 13 93 64' },
        { label: 'DLUSA', number: '06 05 49 99 67' },
        { label: 'MOT', number: '06 16 08 19 06' }
    ]);
    const p18ParkingSpots = JSON.stringify([
        "Baigneur (devant l'UL)",
        "Parking Aubervilliers"
    ]);
    await db.execute({
        sql: `INSERT OR IGNORE INTO "UniteLocale" (id, name, slug, phoneNumbers, defaultParkingSpots) VALUES (?, ?, ?, ?, ?)`,
        args: ['ul-paris-18', 'Paris 18', 'paris-18', p18PhoneNumbers, p18ParkingSpots]
    });
    await db.execute({
        sql: `UPDATE "UniteLocale" SET defaultParkingSpots = ? WHERE id = 'ul-paris-18' AND (defaultParkingSpots IS NULL OR defaultParkingSpots = '')`,
        args: [p18ParkingSpots]
    });

    // DT de démo rattachée à Paris 18
    await db.execute({
        sql: `INSERT OR IGNORE INTO "DirectionTerritoriale" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)`,
        args: ['dt-dt-75', 'DT 75', 'dt-75', new Date().toISOString()],
    });
    await db.execute({
        sql: `UPDATE "UniteLocale" SET dtId = 'dt-dt-75' WHERE id = 'ul-paris-18' AND dtId IS NULL`,
        args: [],
    });
    // UL d'appui de la DT de démo (porte les véhicules propres de la DT)
    await db.execute({
        sql: `INSERT OR IGNORE INTO "UniteLocale" (id, name, slug, dtId, isDtStructure) VALUES (?, ?, ?, ?, 1)`,
        args: [backingUlId('dt-dt-75'), backingUlName('DT 75'), backingUlSlug('dt-75'), 'dt-dt-75'],
    });

    // Seed des rôles
    const roles = ['SUPER_ADMIN', 'ADMIN', 'PRESIDENT', 'TRESORIER', 'RESPO', 'CADRE', 'RESP_VEHICULE', 'RESP_UNIFORME', 'RESP_INVENTAIRE', 'RESP_MISSION', 'RESP_COMMUNICATION', 'DT', 'CHVPSP', 'CHVL', 'CI/RPAPS', 'INACTIF'];
    for (const role of roles) {
        await db.execute({
            sql: `INSERT OR IGNORE INTO "Role" (id, name) VALUES (?, ?)`,
            // RESPO, RESP_VEHICULE, RESP_UNIFORME, RESP_INVENTAIRE, RESP_MISSION : même identifiant que le seed preview et les scripts
            // de migration (scripts/add-resp-vehicule-role.ts, scripts/add-resp-inventaire-role.ts,
            // scripts/add-mission-report-edits.ts).
            args: [
                role === 'RESPO' ? 'role-respo'
                    : role === 'RESP_VEHICULE' ? 'role-resp_vehicule'
                    : role === 'RESP_UNIFORME' ? 'role-resp_uniforme'
                    : role === 'RESP_INVENTAIRE' ? 'role-resp_inventaire'
                    : role === 'RESP_MISSION' ? 'role-resp_mission'
                    : role === 'RESP_COMMUNICATION' ? 'role-resp_communication'
                    : crypto.randomUUID(),
                role,
            ],
        });
    }

    const roleRows = await db.execute(`SELECT id, name FROM "Role"`);
    const roleIds: Record<string, string> = {};
    roleRows.rows.forEach(r => { roleIds[r.name as string] = r.id as string; });

    // ── Véhicules ─────────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "Vehicle" (
            "id"          TEXT NOT NULL PRIMARY KEY,
            "name"        TEXT NOT NULL,
            "type"        TEXT,
            "plate"       TEXT,
            "status"      TEXT NOT NULL DEFAULT 'AVAILABLE',
            "parkingSpot" TEXT,
            "fuelLevel"   INTEGER DEFAULT 100,
            "mileage"     INTEGER DEFAULT 0,
            "hasDSA"      INTEGER DEFAULT 0,
            "notes"       TEXT,
            "vin"              TEXT,
            "fuelType"              TEXT DEFAULT 'Essence',
            "transmission"          TEXT,
            "maxFuelCapacity"       INTEGER,
            "maxBatteryCapacityKwh" INTEGER,
            "lastDesinfDate"        TEXT,
            "nextDesinfMaxDate"     TEXT,
            "desinfIntervalMonths"  INTEGER NOT NULL DEFAULT 3,
            "desinfOnReturn"        INTEGER NOT NULL DEFAULT 0,
            "mechanicalCheckEnabled" INTEGER NOT NULL DEFAULT 0,
            "createdAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ── Sorties (Trip) ────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "Trip" (
            "id"                     TEXT NOT NULL PRIMARY KEY,
            "vehicleId"              TEXT NOT NULL,
            "driverId"               TEXT REFERENCES "User" ("id"),
            "secondDriverId"         TEXT REFERENCES "User" ("id"),
            "missionType"            TEXT,
            "missionName"            TEXT,
            "missionLeadName"        TEXT,
            "photosSkipped"          INTEGER,
            "photosSkippedIn"        INTEGER,
            "checkOutAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "checkInAt"              DATETIME,
            "mileageOut"             INTEGER,
            "mileageIn"              INTEGER,
            "fuelOut"                INTEGER,
            "fuelIn"                 INTEGER,
            "conditionOut"           TEXT,
            "conditionIn"            TEXT,
            "cleanlinessOut"         TEXT,
            "cleanlinessIn"          TEXT,
            "parkingOut"             TEXT,
            "parkingIn"              TEXT,
            "dsaChecked"             INTEGER DEFAULT 0,
            "incident"               TEXT,
            "commentsOut"            TEXT,
            "commentsIn"             TEXT,
            "checklistOut"           TEXT,
            "checklistIn"            TEXT,
            "checklistOutLabels"     TEXT,
            "checklistInLabels"      TEXT,
            "driveFolderId"          TEXT,
            "parkingPhoto"           TEXT,
            "renaultDataValidated"   INTEGER DEFAULT NULL,
            "renaultLastCheckedAt"   TEXT DEFAULT NULL,
            "desinfResponsable"      TEXT,
            "desinfLotNumber"        TEXT,
            "createdAt"              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE CASCADE
        )
    `);

    // Migrations idempotentes Vehicle pour DBs existantes
    const vehicleCols = await db.execute(`PRAGMA table_info("Vehicle")`);
    if (!vehicleCols.rows.some(r => r.name === 'maxFuelCapacity')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "maxFuelCapacity" INTEGER`);
        console.log('  ↳ Migration : colonne Vehicle.maxFuelCapacity ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'maxBatteryCapacityKwh')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "maxBatteryCapacityKwh" INTEGER`);
        console.log('  ↳ Migration : colonne Vehicle.maxBatteryCapacityKwh ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'lastDesinfDate')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "lastDesinfDate" TEXT`);
        console.log('  ↳ Migration : colonne Vehicle.lastDesinfDate ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'mechanicalCheckEnabled')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "mechanicalCheckEnabled" INTEGER NOT NULL DEFAULT 0`);
        console.log('  ↳ Migration : colonne Vehicle.mechanicalCheckEnabled ajoutée');
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "VehicleMechanicalCheck" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "vehicleId" TEXT NOT NULL,
            "tripId" TEXT,
            "month" TEXT NOT NULL,
            "status" TEXT NOT NULL CHECK ("status" IN ('COMPLETED', 'SKIPPED')),
            "stage" TEXT NOT NULL CHECK ("stage" IN ('CHECKOUT', 'DURING_TRIP', 'CHECKIN')),
            "performedById" TEXT,
            "performedByName" TEXT,
            "performedAt" TEXT NOT NULL,
            "items" TEXT,
            "hasIssues" INTEGER NOT NULL DEFAULT 0,
            "hasUnresolvedIssues" INTEGER NOT NULL DEFAULT 0,
            "skipReason" TEXT,
            "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_vehicle_month ON "VehicleMechanicalCheck" (vehicleId, month, performedAt DESC)`);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_trip ON "VehicleMechanicalCheck" (tripId)`);
    if (!vehicleCols.rows.some(r => r.name === 'nextDesinfMaxDate')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "nextDesinfMaxDate" TEXT`);
        console.log('  ↳ Migration : colonne Vehicle.nextDesinfMaxDate ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'desinfIntervalMonths')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "desinfIntervalMonths" INTEGER NOT NULL DEFAULT 3`);
        console.log('  ↳ Migration : colonne Vehicle.desinfIntervalMonths ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'desinfOnReturn')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "desinfOnReturn" INTEGER NOT NULL DEFAULT 0`);
        console.log('  ↳ Migration : colonne Vehicle.desinfOnReturn ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'firstRegistrationDate')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "firstRegistrationDate" TEXT`);
        console.log('  ↳ Migration : colonne Vehicle.firstRegistrationDate ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'revisionKmInterval')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "revisionKmInterval" INTEGER`);
        console.log('  ↳ Migration : colonne Vehicle.revisionKmInterval ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'revisionYearInterval')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "revisionYearInterval" INTEGER`);
        console.log('  ↳ Migration : colonne Vehicle.revisionYearInterval ajoutée');
    }
    if (!vehicleCols.rows.some(r => r.name === 'transmission')) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "transmission" TEXT`);
        console.log('  ↳ Migration : colonne Vehicle.transmission ajoutée');
    }
    for (const [col, type] of [['guideR2Key', 'TEXT'], ['guideFileName', 'TEXT'], ['guideSize', 'INTEGER'], ['guideUpdatedAt', 'TEXT'], ['photoR2Key', 'TEXT'], ['photoUpdatedAt', 'TEXT']] as const) {
        if (!vehicleCols.rows.some(r => r.name === col)) {
            await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "${col}" ${type}`);
            console.log(`  ↳ Migration : colonne Vehicle.${col} ajoutée`);
        }
    }
    // Métadonnées enrichies, suivi pollution, surcharges CT/pollution et attribution DT → UL
    for (const [col, type] of [
        ['brand', 'TEXT'],
        ['model', 'TEXT'],
        ['seats', 'INTEGER'],
        ['insurance', 'TEXT'],
        ['bausSerialNumber', 'TEXT'],
        ['pollutionTracking', 'INTEGER NOT NULL DEFAULT 0'],
        ['nextCtDateOverride', 'TEXT'],
        ['nextPollutionDateOverride', 'TEXT'],
        ['assignedUlId', 'TEXT REFERENCES "UniteLocale"("id") ON DELETE SET NULL'],
    ] as const) {
        if (!vehicleCols.rows.some(r => r.name === col)) {
            await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "${col}" ${type}`);
            console.log(`  ↳ Migration : colonne Vehicle.${col} ajoutée`);
        }
    }
    await db.execute(`CREATE INDEX IF NOT EXISTS "idx_Vehicle_assignedUlId" ON "Vehicle" ("assignedUlId")`);

    // Migrations idempotentes pour DBs existantes
    const tripCols = await db.execute(`PRAGMA table_info("Trip")`);
    const existingCols = new Set(tripCols.rows.map(r => r.name as string));
    const migrations: Array<[string, string]> = [
        ['cleanlinessOut',         'TEXT'],
        ['cleanlinessIn',          'TEXT'],
        ['incident',               'TEXT'],
        ['parkingPhoto',           'TEXT'],
        ['renaultDataValidated',   'INTEGER DEFAULT NULL'],
        ['renaultLastCheckedAt',   'TEXT DEFAULT NULL'],
        ['driverId',               'TEXT REFERENCES "User" ("id")'],
        ['secondDriverId',         'TEXT REFERENCES "User" ("id")'],
        ['desinfResponsable',      'TEXT'],
        ['desinfLotNumber',        'TEXT'],
    ];
    for (const [col, def] of migrations) {
        if (!existingCols.has(col)) {
            await db.execute(`ALTER TABLE "Trip" ADD COLUMN "${col}" ${def}`);
            console.log(`  ↳ Migration : colonne Trip.${col} ajoutée`);
        }
    }

    // Backfill driverId / secondDriverId from email for existing rows (only if old columns still exist)
    if (existingCols.has('driverEmail')) {
        await db.execute({
            sql: `UPDATE "Trip" SET driverId = (SELECT id FROM "User" WHERE email = Trip.driverEmail) WHERE driverId IS NULL AND driverEmail IS NOT NULL`,
            args: [],
        });
    }
    if (existingCols.has('secondDriverEmail')) {
        await db.execute({
            sql: `UPDATE "Trip" SET secondDriverId = (SELECT id FROM "User" WHERE email = Trip.secondDriverEmail) WHERE secondDriverId IS NULL AND secondDriverEmail IS NOT NULL`,
            args: [],
        });
    }

    // Drop old denormalized driver columns if they exist
    const dropCols = ['driverName', 'driverEmail', 'secondDriverName', 'secondDriverEmail', 'windowsClosed', 'vehicleInspected', 'dsaUsed'];
    for (const col of dropCols) {
        const colInfo = await db.execute({ sql: `PRAGMA table_info(Trip)`, args: [] });
        const colExists = colInfo.rows.some(r => r.name === col);
        if (colExists) {
            await db.execute({ sql: `ALTER TABLE "Trip" DROP COLUMN "${col}"`, args: [] });
            console.log(`  ↳ Migration : colonne Trip.${col} supprimée`);
        }
    }

    // ── Notifications ─────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "Notification" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "userId"    TEXT NOT NULL,
            "title"     TEXT NOT NULL,
            "message"   TEXT NOT NULL,
            "url"       TEXT,
            "isRead"    INTEGER NOT NULL DEFAULT 0,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "ulId"      TEXT,
            FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_idx"
        ON "Notification"("userId", "isRead")
    `);

    // ── Réservations ──────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "Reservation" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "vehicleId" TEXT NOT NULL,
            "userEmail" TEXT NOT NULL,
            "userName"  TEXT NOT NULL,
            "startTime" DATETIME NOT NULL,
            "endTime"   DATETIME NOT NULL,
            "reason"    TEXT,
            "status"    TEXT NOT NULL DEFAULT 'PENDING',
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE CASCADE
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS "Reservation_vehicleId_startTime_idx"
        ON "Reservation"("vehicleId", "startTime")
    `);

    // ── Checklist véhicule ────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "VehicleChecklistItem" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "vehicleId" TEXT NOT NULL,
            "label"     TEXT NOT NULL,
            "type"      TEXT NOT NULL CHECK ("type" IN ('checkout', 'checkin')),
            "required"  INTEGER NOT NULL DEFAULT 0,
            "order"     INTEGER NOT NULL DEFAULT 0,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE CASCADE
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS "VehicleChecklistItem_vehicleId_type_idx"
        ON "VehicleChecklistItem"("vehicleId", "type")
    `);

    // Remove DSA checkin checklist items (no longer used)
    await db.execute({ sql: `DELETE FROM "VehicleChecklistItem" WHERE id LIKE 'dsa-checkin-%'`, args: [] });

    // Make DSA checkout checklist items non-required
    await db.execute({ sql: `UPDATE "VehicleChecklistItem" SET required = 0 WHERE id LIKE 'dsa-checkout-%'`, args: [] });

    // ── Contrôle technique & Révisions ───────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "VehicleMaintenanceRecord" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"(id),
            "date"      TEXT NOT NULL,
            "type"      TEXT NOT NULL,
            "mileage"   INTEGER,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "VehicleMaintenance" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"(id),
            "startDate" TEXT NOT NULL,
            "endDate"   TEXT,
            "reason"    TEXT NOT NULL,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ── Session Renault ───────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "RenaultSession" (
            "id"        INTEGER PRIMARY KEY DEFAULT 1,
            "idToken"   TEXT NOT NULL,
            "accountId" TEXT NOT NULL,
            "expiresAt" INTEGER NOT NULL
        )
    `);

    // ── Inventaire ────────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvStockList" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "name"      TEXT NOT NULL,
            "ulId"      TEXT NOT NULL DEFAULT 'default',
            "isDefault" INTEGER NOT NULL DEFAULT 0,
            "qrToken"   TEXT,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Index partiel : deux stocks ne peuvent pas porter le même token, mais
    // autant de stocks qu'on veut peuvent n'en porter aucun.
    await db.execute(`
        CREATE UNIQUE INDEX IF NOT EXISTS "InvStockList_qrToken_key"
            ON "InvStockList"("qrToken") WHERE "qrToken" IS NOT NULL
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvItem" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "stockId"   TEXT REFERENCES "InvStockList"("id") ON DELETE CASCADE,
            "name"      TEXT NOT NULL,
            "category"  TEXT,
            "quantity"  INTEGER NOT NULL DEFAULT 0,
            "minStock"  INTEGER,
            "notes"     TEXT,
            "ulId"      TEXT,
            "orderedAt" DATETIME,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Bases de dev créées avant l'alignement sur la prod : colonnes manquantes.
    const invItemCols = await db.execute('PRAGMA table_info("InvItem")');
    if (!invItemCols.rows.some(r => r.name === 'quantity')) {
        await db.execute(`ALTER TABLE "InvItem" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 0`);
    }
    if (!invItemCols.rows.some(r => r.name === 'minStock')) {
        await db.execute(`ALTER TABLE "InvItem" ADD COLUMN "minStock" INTEGER`);
    }
    if (!invItemCols.rows.some(r => r.name === 'orderedAt')) {
        await db.execute(`ALTER TABLE "InvItem" ADD COLUMN "orderedAt" DATETIME`);
    }

    // Historique des mouvements de stock (ajustements, import, QR stock).
    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvStockLog" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "itemId"    TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
            "change"    INTEGER NOT NULL,
            "userName"  TEXT NOT NULL,
            "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "note"      TEXT
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvLocation" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "type"      TEXT NOT NULL CHECK (type IN ('STOCK_CENTRAL', 'PHARMA_TAMPON', 'VEHICLE', 'SAC')),
            "name"      TEXT NOT NULL,
            "vehicleId" TEXT REFERENCES "Vehicle"("id") ON DELETE CASCADE,
            "parentId"  TEXT REFERENCES "InvLocation"("id") ON DELETE CASCADE,
            "isSealed"  INTEGER NOT NULL DEFAULT 0,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE UNIQUE INDEX IF NOT EXISTS "InvLocation_singleton"
        ON "InvLocation"("type") WHERE type IN ('STOCK_CENTRAL', 'PHARMA_TAMPON')
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvStock" (
            "id"                TEXT NOT NULL PRIMARY KEY,
            "locationId"        TEXT NOT NULL REFERENCES "InvLocation"("id") ON DELETE CASCADE,
            "itemId"            TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE RESTRICT,
            "quantity"          INTEGER NOT NULL DEFAULT 0,
            "expiryDate"        TEXT,
            "status"            TEXT NOT NULL DEFAULT 'OK',
            "criticalThreshold" INTEGER,
            "createdAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE ("locationId", "itemId")
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvTemplate" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "locationId" TEXT NOT NULL REFERENCES "InvLocation"("id") ON DELETE CASCADE,
            "itemId"     TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
            "targetQty"  INTEGER NOT NULL DEFAULT 1,
            "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE ("locationId", "itemId")
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvGroupe" (
            "id"          TEXT NOT NULL PRIMARY KEY,
            "name"        TEXT NOT NULL,
            "description" TEXT,
            "createdAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvGroupeMember" (
            "groupeId"   TEXT NOT NULL REFERENCES "InvGroupe"("id") ON DELETE CASCADE,
            "locationId" TEXT NOT NULL REFERENCES "InvLocation"("id") ON DELETE CASCADE,
            PRIMARY KEY ("groupeId", "locationId")
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvTransfer" (
            "id"             TEXT NOT NULL PRIMARY KEY,
            "itemId"         TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE RESTRICT,
            "fromLocationId" TEXT REFERENCES "InvLocation"("id") ON DELETE SET NULL,
            "toLocationId"   TEXT NOT NULL REFERENCES "InvLocation"("id") ON DELETE RESTRICT,
            "qty"            INTEGER NOT NULL,
            "movedBy"        TEXT NOT NULL,
            "movedAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "note"           TEXT
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvBagTemplate" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "name"      TEXT NOT NULL UNIQUE,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "InvBagTemplateItem" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "templateId" TEXT NOT NULL REFERENCES "InvBagTemplate"("id") ON DELETE CASCADE,
            "itemId"     TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
            "targetQty"  INTEGER NOT NULL DEFAULT 1,
            UNIQUE ("templateId", "itemId")
        )
    `);

    // Migration idempotente : ajout de templateId sur InvLocation
    const invLocCols = await db.execute(`PRAGMA table_info("InvLocation")`);
    if (!invLocCols.rows.some(r => r.name === 'templateId')) {
        await db.execute(`ALTER TABLE "InvLocation" ADD COLUMN "templateId" TEXT REFERENCES "InvBagTemplate"("id") ON DELETE SET NULL`);
        console.log('  ↳ Migration : colonne InvLocation.templateId ajoutée');
    }

    // ── Comptes Rendus de Mission ─────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "mission_reports" (
            "id"                    TEXT PRIMARY KEY,
            "submitted_by"          TEXT NOT NULL REFERENCES "User"(id),
            "submitted_at"          TEXT NOT NULL,
            "mission_type"          TEXT NOT NULL,
            "mission_name"          TEXT NOT NULL,
            "mission_date"          TEXT NOT NULL,
            "location"              TEXT NOT NULL,
            "volunteers"            TEXT NOT NULL,
            "pegass_ok"             INTEGER NOT NULL DEFAULT 1,
            "vehicle_id"            TEXT REFERENCES "Vehicle"(id),
            "driver_id"             TEXT REFERENCES "User"(id),
            "victim_count"          INTEGER NOT NULL DEFAULT 0,
            "presence_ul"           INTEGER,
            "team_dynamics"         TEXT,
            "all_found_place"       INTEGER,
            "member_difficulties"   INTEGER,
            "free_comment"          TEXT,
            "had_acr"               INTEGER NOT NULL DEFAULT 0,
            "had_hemorrhage"        INTEGER NOT NULL DEFAULT 0,
            "had_complex_care"      INTEGER NOT NULL DEFAULT 0,
            "needs_followup"        INTEGER NOT NULL DEFAULT 0,
            "drive_folder_id"       TEXT,
            "mission_comment"       TEXT,
            "ulId"                  TEXT,
            "dt_code"               TEXT
        )
    `);

    // Idempotent: add drive_folder_id column for existing DBs
    const missionCols = await db.execute('PRAGMA table_info("mission_reports")');
    if (!missionCols.rows.some(r => r.name === 'drive_folder_id')) {
        await db.execute(`ALTER TABLE "mission_reports" ADD COLUMN "drive_folder_id" TEXT`);
        console.log('  ↳ Migration : colonne mission_reports.drive_folder_id ajoutée');
    }
    if (!missionCols.rows.some(r => r.name === 'mission_comment')) {
        await db.execute(`ALTER TABLE "mission_reports" ADD COLUMN "mission_comment" TEXT`);
        console.log('  ↳ Migration : colonne mission_reports.mission_comment ajoutée');
    }
    if (!missionCols.rows.some(r => r.name === 'signed_report_drive_id')) {
        await db.execute(`ALTER TABLE "mission_reports" ADD COLUMN "signed_report_drive_id" TEXT`);
        console.log('  ↳ Migration : colonne mission_reports.signed_report_drive_id ajoutée');
    }
    if (!missionCols.rows.some(r => r.name === 'presence_ul') && missionCols.rows.some(r => r.name === 'ul18_present')) {
        await db.execute(`ALTER TABLE "mission_reports" RENAME COLUMN "ul18_present" TO "presence_ul"`);
        console.log('  ↳ Migration : colonne mission_reports.ul18_present renommée en presence_ul');
    }
    // Rattachement explicite du rapport : soit ulId, soit dt_code (jamais les deux).
    // Équivalent local de scripts/add-mission-report-dt-code.ts.
    if (!missionCols.rows.some(r => r.name === 'dt_code')) {
        await db.execute(`ALTER TABLE "mission_reports" ADD COLUMN "dt_code" TEXT`);
        console.log('  ↳ Migration : colonne mission_reports.dt_code ajoutée');
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "mission_report_supplies" (
            "id"            TEXT PRIMARY KEY,
            "report_id"     TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
            "category"      TEXT NOT NULL,
            "item_name"     TEXT NOT NULL,
            "quantity_used" INTEGER NOT NULL DEFAULT 0
        )
    `);

    // Répartition du total « nombre d'intervention » (mission_reports.victim_count)
    // en deux grilles indépendantes. Équivalent local de
    // scripts/add-mission-report-interventions.ts.
    await db.execute(`
        CREATE TABLE IF NOT EXISTS "mission_report_interventions" (
            "id"        TEXT PRIMARY KEY,
            "report_id" TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
            "breakdown" TEXT NOT NULL CHECK ("breakdown" IN ('MODE', 'NATURE')),
            "category"  TEXT NOT NULL,
            "quantity"  INTEGER NOT NULL DEFAULT 0
        )
    `);

    await db.execute(`CREATE INDEX IF NOT EXISTS "mission_reports_submitted_by_idx" ON "mission_reports"("submitted_by")`);
    await db.execute(`CREATE INDEX IF NOT EXISTS "mission_reports_mission_date_idx" ON "mission_reports"("mission_date")`);
    await db.execute(`CREATE INDEX IF NOT EXISTS "mission_report_supplies_report_id_idx" ON "mission_report_supplies"("report_id")`);
    await db.execute(`CREATE INDEX IF NOT EXISTS "mission_report_interventions_report_id_idx" ON "mission_report_interventions"("report_id")`);

    // Accident bénévole + historique des modifications des comptes rendus.
    // Équivalent local de scripts/add-mission-report-edits.ts (DDL partagé).
    const missionColsAccident = await db.execute('PRAGMA table_info("mission_reports")');
    for (const col of MISSION_REPORT_ACCIDENT_COLUMNS) {
        if (!missionColsAccident.rows.some(r => r.name === col.name)) {
            await db.execute(col.ddl);
            console.log(`  ↳ Migration : colonne mission_reports.${col.name} ajoutée`);
        }
    }
    await db.execute(MISSION_REPORT_EDITS_DDL);
    await db.execute(MISSION_REPORT_EDITS_INDEX_DDL);

    // Rapport signé DPS/PAPS (mode, horaires, responsable, observations).
    // Équivalent local de scripts/add-mission-report-signed-mode.ts.
    const missionColsSigned = await db.execute('PRAGMA table_info("mission_reports")');
    for (const col of MISSION_REPORT_SIGNED_MODE_COLUMNS) {
        if (!missionColsSigned.rows.some(r => r.name === col.name)) {
            await db.execute(col.ddl);
            console.log(`  ↳ Migration : colonne mission_reports.${col.name} ajoutée`);
        }
    }

    // Tables de liaison multi-véhicules et multi-chauffeurs.
    // Équivalent local de scripts/add-mission-report-crew.ts (DDL partagé).
    await db.execute(MISSION_REPORT_VEHICLES_DDL);
    await db.execute(MISSION_REPORT_VEHICLES_INDEX_DDL);
    await db.execute(MISSION_REPORT_DRIVERS_DDL);
    await db.execute(MISSION_REPORT_DRIVERS_INDEX_DDL);
    await db.execute(MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL);
    await db.execute(MISSION_REPORT_VEHICLES_BACKFILL_SQL);
    await db.execute(MISSION_REPORT_DRIVERS_BACKFILL_SQL);

    // ── Uniformes ─────────────────────────────────────────────────
    // Le disponible d'une taille n'est JAMAIS stocké : il se dérive de
    // `quantity` moins les pièces non rendues et les pièces rendues sales non
    // encore lavées (cf. `src/lib/uniforms/catalog.ts`).

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UniformItem" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "ulId"       TEXT NOT NULL REFERENCES "UniteLocale"("id") ON DELETE CASCADE,
            "name"       TEXT NOT NULL,
            "archivedAt" DATETIME,
            "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformItem_ulId_idx" ON "UniformItem"("ulId")`);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UniformSize" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "itemId"     TEXT NOT NULL REFERENCES "UniformItem"("id") ON DELETE CASCADE,
            "label"      TEXT NOT NULL,
            "quantity"   INTEGER NOT NULL DEFAULT 0 CHECK ("quantity" >= 0),
            "archivedAt" DATETIME,
            "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformSize_itemId_idx" ON "UniformSize"("itemId")`);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UniformLoanBatch" (
            "id"            TEXT NOT NULL PRIMARY KEY,
            "ulId"          TEXT NOT NULL,
            "borrowerId"    TEXT NOT NULL,
            "borrowerName"  TEXT,
            "borrowerEmail" TEXT,
            "source"        TEXT NOT NULL DEFAULT 'app' CHECK ("source" IN ('app', 'qr')),
            "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoanBatch_borrowerId_idx" ON "UniformLoanBatch"("borrowerId")`);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "UniformLoan" (
            "id"            TEXT NOT NULL PRIMARY KEY,
            "batchId"       TEXT NOT NULL REFERENCES "UniformLoanBatch"("id") ON DELETE CASCADE,
            "sizeId"        TEXT NOT NULL REFERENCES "UniformSize"("id") ON DELETE CASCADE,
            "borrowerId"    TEXT NOT NULL,
            "borrowedAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "returnedAt"    DATETIME,
            "returnedClean" INTEGER,
            "returnComment" TEXT,
            "washedAt"      DATETIME,
            "washedBy"      TEXT,
            "washedByName"  TEXT
        )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_sizeId_idx" ON "UniformLoan"("sizeId")`);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_batchId_idx" ON "UniformLoan"("batchId")`);
    await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_borrowerId_returnedAt_idx" ON "UniformLoan"("borrowerId", "returnedAt")`);

    // ── Référentiel secourisme (chatbot) ──────────────────────────

    for (const table of REFERENTIEL_TABLES) await db.execute(table.ddl);
    await db.execute(REFERENTIEL_FTS_DDL);

    // ── Journal d'audit ───────────────────────────────────────────

    await db.execute(AUDIT_LOG_DDL);
    for (const index of AUDIT_LOG_INDEXES) await db.execute(index.ddl);
    const auditCols = await db.execute('PRAGMA table_info("AuditLog")');
    if (!auditCols.rows.some(r => r.name === 'via')) {
        await db.execute(AUDIT_LOG_VIA_COLUMN_DDL);
    }

    // ── Compteur journalier de mails ──────────────────────────────

    await db.execute(MAIL_DAILY_COUNT_DDL);

    // ── Jetons d'accès IA (serveur MCP) ───────────────────────────

    await db.execute(MCP_TOKEN_DDL);
    for (const index of MCP_TOKEN_INDEXES) await db.execute(index.ddl);

    // ── Thèmes saisonniers ────────────────────────────────────────

    await db.execute(SEASONAL_THEME_DDL);
    await db.execute(SEASONAL_THEME_UL_DDL);

    // ── Abonnements Web Push ──────────────────────────────────────

    await db.execute(PUSH_SUBSCRIPTION_DDL);
    await db.execute(PUSH_SUBSCRIPTION_USER_INDEX_DDL);

    // ── Alertes d'échéance quotidiennes ───────────────────────────

    await db.execute(SCHEDULED_ALERT_DDL);
    await db.execute(VEHICLE_DOCUMENT_DDL);
    await db.execute(VEHICLE_DOCUMENT_INDEX_DDL);

    // ── Suivi technique de la flotte (contacts prestataires…) ─────

    for (const ddl of FLEET_TRACKING_DDL) await db.execute(ddl);
    // Base de dev antérieure aux dossiers multi-véhicules : véhicule de chaque dossier repris.
    await db.execute(FLEET_DOSSIER_VEHICLE_BACKFILL);
    // Base de dev antérieure à la v5.58.0 : motif de clôture et origine des dossiers.
    const dossierCols = await db.execute('PRAGMA table_info("FleetDossier")');
    for (const { column, ddl } of FLEET_DOSSIER_V58_COLUMNS) {
        if (!dossierCols.rows.some(r => r.name === column)) {
            await db.execute(`ALTER TABLE "FleetDossier" ADD COLUMN "${column}" ${ddl}`);
        }
    }
    await db.execute(FLEET_DOSSIER_SOURCE_INDEX);

    // ── MenuSetting ───────────────────────────────────────────────

    await db.execute(menuSettingTableDdl());
    // Base de dev persistante créée avant l'option « Super admin uniquement » :
    // la contrainte CHECK doit être reconstruite (même logique que la migration
    // `scripts/update-menu-settings.ts`).
    if (await menuSettingNeedsRebuild(db)) await rebuildMenuSettingTable(db);

    // ── Rapports d'incidents ──────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "IncidentReport" (
            "id"              TEXT PRIMARY KEY,
            "vehicleId"       TEXT NOT NULL REFERENCES "Vehicle"("id") ON DELETE CASCADE,
            "userId"          TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "tripId"          TEXT REFERENCES "Trip"("id") ON DELETE SET NULL,
            "reservationId"   TEXT REFERENCES "Reservation"("id") ON DELETE SET NULL,
            "type"            TEXT, -- 'ACCIDENT', 'FLASH'
            "status"          TEXT NOT NULL DEFAULT 'DRAFT',
            "occurredAt"      TEXT, -- ISO Date
            "location"        TEXT,
            "flashDetails"    TEXT, -- JSON: { ficheInter, horsSamu }
            "accidentDetails" TEXT, -- JSON: { crfZones, thirdPartyZones, hasThirdParty, thirdPartyPhotos }
            "damages"         TEXT, -- JSON: { crf: boolean, thirdParty: boolean, urban: boolean, person: boolean }
            "victims"         TEXT, -- JSON: { crf: boolean, thirdParty: boolean, severity: boolean }
            "actions"         TEXT, -- JSON: { emergencyCalled: boolean, onyxContacted: boolean, reportMade: boolean }
            "context"         TEXT, -- JSON: { vehicleStopped: boolean, motion: 'forward' | 'backward' | 'none' }
            "description"     TEXT,
            "retrospection"   TEXT,
            "driveFolderId"   TEXT,
            "createdAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ── Notes de frais ────────────────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "ExpenseReport" (
            "id"                     TEXT NOT NULL PRIMARY KEY,
            "userId"                 TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "submittedAt"            TEXT NOT NULL,
            "status"                 TEXT NOT NULL DEFAULT 'soumis', -- 'brouillon', 'soumis', 'en_attente_paiement', 'traité', 'refusé'
            "imputation"             TEXT NOT NULL DEFAULT 'DLUS',
            "customImputation"       TEXT,
            "requestRefund"          INTEGER NOT NULL DEFAULT 1,
            "noReceiptDeclaration"   INTEGER NOT NULL DEFAULT 0,
            "driveFolderId"          TEXT,
            "total"                  REAL NOT NULL DEFAULT 0.0,
            "items"                  TEXT NOT NULL, -- JSON string: Array<{ label: string, amount: number }>
            "ulId"                   TEXT NOT NULL DEFAULT 'ul-paris-18',
            "missionName"            TEXT, -- Nom / objet de la mission (nullable : notes antérieures)
            "missionDate"            TEXT, -- Date de la mission (ISO yyyy-MM-dd), distincte de submittedAt
            "validatedAt"            TEXT,
            "validatedBy"            TEXT REFERENCES "User"("id") ON DELETE SET NULL,
            "rejectionComment"       TEXT,
            "rejectedAt"             TEXT,
            "rejectedBy"             TEXT REFERENCES "User"("id") ON DELETE SET NULL,
            "paidAt"                 TEXT,
            "paidBy"                 TEXT REFERENCES "User"("id") ON DELETE SET NULL,
            "userSignature"          TEXT, -- JSON { type, data, date, hash, name }
            "userFunction"           TEXT, -- Fonction / rôle du demandeur
            "validatorSignature"     TEXT, -- JSON { type, data, date, hash, name }
            "payerSignature"         TEXT, -- JSON { type, data, date, hash, name } — scellement #3
            "r2Key"                  TEXT, -- Clé Cloudflare R2 du PDF scellé courant
            "signatureRevisions"     TEXT, -- JSON: Array<{ step, signerId, signerName, role, signedAt, businessDate, r2Key }>
            "pendingReceiptKeys"     TEXT, -- JSON: clés R2 des justificatifs déposés (brouillon, avant premier scellement)
            "workflowVersion"        INTEGER DEFAULT 1, -- 1 : circuit à une validation (président) ; 2 : RESPO puis président
            "respoValidatedAt"       TEXT,
            "respoValidatedBy"       TEXT REFERENCES "User"("id") ON DELETE SET NULL,
            "respoSignature"         TEXT, -- JSON { type, data, date, hash, name } — étape responsable d'activité
            "createdAt"              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt"              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Migrations idempotentes : responsable de la mission et seuil carburant par UL
    for (const [table, column, ddl] of [
        ['Trip', 'missionLeadName', 'TEXT'],
        ['UniteLocale', 'minFuelReturnPercent', 'INTEGER'],
        ['UniteLocale', 'checkoutPhotosRequired', 'INTEGER'],
        ['UniteLocale', 'enabledFeatures', 'TEXT'],
        ['Trip', 'photosSkipped', 'INTEGER'],
        ['Trip', 'photosSkippedIn', 'INTEGER'],
        ['Trip', 'checklistOutLabels', 'TEXT'],
        ['Trip', 'checklistInLabels', 'TEXT'],
        // Préférence d'affichage de /vehicles (miroir de scripts/add-user-fleet-view-preference.ts)
        ['User', 'fleetViewPreference', 'TEXT'],
        // Réglage des mails (miroir de scripts/add-user-mail-preference.ts)
        ['User', 'mailPreference', 'TEXT'],
    ] as const) {
        const cols = await db.execute(`PRAGMA table_info("${table}")`);
        if (!cols.rows.some(r => r.name === column)) {
            await db.execute(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${ddl}`);
        }
    }

    // Migrations idempotentes pour ExpenseReport
    const expCols = await db.execute('PRAGMA table_info("ExpenseReport")');
    const expColNames = expCols.rows.map(r => r.name as string);
    if (!expColNames.includes('userSignature')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "userSignature" TEXT`);
    }
    if (!expColNames.includes('userFunction')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "userFunction" TEXT`);
    }
    if (!expColNames.includes('validatorSignature')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "validatorSignature" TEXT`);
    }
    if (!expColNames.includes('missionName')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "missionName" TEXT`);
    }
    if (!expColNames.includes('missionDate')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "missionDate" TEXT`);
    }
    // Scellement cryptographique des PDF (signature à 3 validations)
    for (const col of ['payerSignature', 'r2Key', 'signatureRevisions', 'pendingReceiptKeys']) {
        if (!expColNames.includes(col)) {
            await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "${col}" TEXT`);
        }
    }
    // Étape « responsable d'activité » (miroir de scripts/add-expense-respo-step.ts)
    if (!expColNames.includes('workflowVersion')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "workflowVersion" INTEGER DEFAULT 1`);
    }
    for (const col of ['respoValidatedAt', 'respoSignature']) {
        if (!expColNames.includes(col)) {
            await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "${col}" TEXT`);
        }
    }
    if (!expColNames.includes('respoValidatedBy')) {
        await db.execute(`ALTER TABLE "ExpenseReport" ADD COLUMN "respoValidatedBy" TEXT REFERENCES "User"("id") ON DELETE SET NULL`);
    }

    await db.execute(`
        CREATE INDEX IF NOT EXISTS "ExpenseReport_userId_idx"
        ON "ExpenseReport"("userId")
    `);
    await db.execute(`
        CREATE INDEX IF NOT EXISTS "ExpenseReport_status_idx"
        ON "ExpenseReport"("status")
    `);
    await db.execute(`
        CREATE INDEX IF NOT EXISTS "ExpenseReport_ulId_idx"
        ON "ExpenseReport"("ulId")
    `);

    // ── Budgets analytiques ───────────────────────────────────────

    // Le REFERENCES est DOCUMENTAIRE : les FK ne sont pas activées dans ce repo.
    await db.execute(`
        CREATE TABLE IF NOT EXISTS "ExpenseBudget" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "ulId"      TEXT NOT NULL REFERENCES "UniteLocale"("id") ON DELETE CASCADE,
            "name"      TEXT NOT NULL,
            "archived"  INTEGER NOT NULL DEFAULT 0,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    // Unicité du nom parmi les budgets ACTIFS seulement : un budget actif peut
    // reprendre le nom d'un budget archivé.
    await db.execute(`
        CREATE UNIQUE INDEX IF NOT EXISTS "ExpenseBudget_ulId_name_active_idx"
        ON "ExpenseBudget"("ulId", "name") WHERE "archived" = 0
    `);
    await db.execute(`
        CREATE INDEX IF NOT EXISTS "ExpenseBudget_ulId_idx"
        ON "ExpenseBudget"("ulId")
    `);

    // Seed des budgets par défaut — idempotence à l'unité UL (comme la migration
    // de production) : une UL possédant déjà des budgets, même renommés ou
    // archivés, n'est pas retouchée.
    const ulsToSeed = await db.execute('SELECT id FROM "UniteLocale" WHERE isDtStructure = 0');
    const budgetSeedNow = new Date().toISOString();
    for (const ulRow of ulsToSeed.rows) {
        const ulId = ulRow.id as string;
        const existingBudgets = await db.execute({
            sql: 'SELECT COUNT(*) AS n FROM "ExpenseBudget" WHERE "ulId" = ?',
            args: [ulId],
        });
        if (Number(existingBudgets.rows[0]?.n ?? 0) === 0) {
            await seedDefaultBudgets(db, ulId, budgetSeedNow);
            console.log(`✅ ${DEFAULT_EXPENSE_BUDGETS.length} budgets analytiques créés pour ${ulId}`);
        }
    }

    // ── Bandeaux de communication ─────────────────────────────────

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "CommunicationBanner" (
            "id"              TEXT NOT NULL PRIMARY KEY,
            "title"           TEXT,
            "message"         TEXT NOT NULL,
            "target_page"     TEXT NOT NULL DEFAULT 'ALL',
            "type"            TEXT NOT NULL DEFAULT 'info',
            "ul_id"           TEXT REFERENCES "UniteLocale"("id") ON DELETE CASCADE,
            "is_global"       INTEGER NOT NULL DEFAULT 0,
            "is_active"       INTEGER NOT NULL DEFAULT 1,
            "link_url"        TEXT,
            "link_label"      TEXT,
            "created_by"      TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "created_by_name" TEXT,
            "created_at"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updated_at"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS "CommunicationBanner_active_ul_idx"
        ON "CommunicationBanner"("is_active", "ul_id", "is_global")
    `);

    await db.execute({ sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`, args: ['expenses', 'available'] });
    await db.execute({ sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`, args: ['stats', 'available'] });
    await db.execute({ sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`, args: ['inventory', 'available'] });
    await db.execute({ sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`, args: ['missions', 'available'] });
    await db.execute({ sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`, args: ['uniforms', 'available'] });

    console.log('✅ Tables créées\n');

    // ── Utilisateurs de test ──────────────────────────────────────

    const today = new Date().toISOString().slice(0, 10);
    const devUsers = [
        // Papiers valides : compte qui emprunte dans e2e/checkout-checkin.spec.ts. Seuls CHVL et
        // CHVPSP empruntent (aucune dispense pour ADMIN) : les deux rôles lui permettent de
        // prendre n'importe quel véhicule disponible, VL ou VPSP.
        { email: 'admin@dev.local', name: 'Admin Dev', roles: ['ADMIN', 'CHVL', 'CHVPSP'], papiers_valides: 1, start_date_invalidation_process: null, last_validation: today },
        { email: 'respo@dev.local', name: 'Respo Dev', roles: ['RESPO', 'CHVL'], papiers_valides: 0, start_date_invalidation_process: today },
        { email: 'cadre@dev.local', name: 'Cadre Dev', roles: ['CADRE', 'CHVL'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'respvehicule@dev.local', name: 'Resp. Véhicule Dev', roles: ['RESP_VEHICULE'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'respuniforme@dev.local', name: 'Resp. Uniforme Dev', roles: ['RESP_UNIFORME'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'respinventaire@dev.local', name: 'Resp. Inventaire Dev', roles: ['RESP_INVENTAIRE'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'respmission@dev.local', name: 'Resp. Mission Dev', roles: ['RESP_MISSION'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'respcom@dev.local', name: 'Resp. Communication Dev', roles: ['RESP_COMMUNICATION'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'chvl@dev.local', name: 'Chauffeur Dev', roles: ['CHVL'], papiers_valides: 0, start_date_invalidation_process: today },
        { email: 'guest@dev.local', name: 'Inactif Dev', roles: ['INACTIF'], papiers_valides: 1, start_date_invalidation_process: null },
        { email: 'secouriste@dev.local', name: 'Secouriste Dev', roles: ['SECOURISTE'], papiers_valides: 1, start_date_invalidation_process: null },
    ];

    for (const devUser of devUsers) {
        let userId: string;
        const existing = await db.execute({
            sql: `SELECT id FROM "User" WHERE email = ?`,
            args: [devUser.email],
        });

        if (existing.rows.length > 0) {
            userId = existing.rows[0].id as string;
            // Idempotent: update license columns in case they were just added
            await db.execute({
                sql: `UPDATE "User" SET papiers_valides = ?, start_date_invalidation_process = ?, last_validation = COALESCE(?, last_validation) WHERE id = ?`,
                args: [devUser.papiers_valides, devUser.start_date_invalidation_process, devUser.last_validation ?? null, userId],
            });
            console.log(`↩  ${devUser.email} déjà existant`);
        } else {
            userId = crypto.randomUUID();
            await db.execute({
                sql: `INSERT INTO "User" (id, email, name, papiers_valides, start_date_invalidation_process, last_validation) VALUES (?, ?, ?, ?, ?, ?)`,
                args: [userId, devUser.email, devUser.name, devUser.papiers_valides, devUser.start_date_invalidation_process, devUser.last_validation ?? null],
            });
        }

        for (const roleName of devUser.roles) {
            const rId = roleIds[roleName];
            if (rId) {
                await db.execute({
                    sql: `INSERT OR IGNORE INTO "UserRole" (userId, roleId) VALUES (?, ?)`,
                    args: [userId, rId],
                });
            }
        }

        // Associer à l'UL par défaut (ul-paris-18)
        await db.execute({
            sql: `INSERT OR IGNORE INTO "UserUL" (userId, ulId, is_home, roles) VALUES (?, 'ul-paris-18', 1, ?)`,
            args: [userId, devUser.roles.join(',')],
        });

        console.log(`👤 ${devUser.email.padEnd(24)} roles: ${devUser.roles.join(', ')}`);
    }

    // ── Backfill SECOURISTE pour tous les non-INACTIF ────────────────
    {
        const secouristeRow = await db.execute({ sql: `SELECT id FROM "Role" WHERE name = ?`, args: ['SECOURISTE'] });
        const inactifRow = await db.execute({ sql: `SELECT id FROM "Role" WHERE name = ?`, args: ['INACTIF'] });
        if (secouristeRow.rows.length > 0 && inactifRow.rows.length > 0) {
            const secouristeId = secouristeRow.rows[0].id as string;
            const inactifRoleId = inactifRow.rows[0].id as string;
            // Tous les utilisateurs qui ont au moins un rôle non-INACTIF et qui n'ont pas encore SECOURISTE
            const usersToBackfill = await db.execute({
                sql: `SELECT DISTINCT ur.userId FROM "UserRole" ur
                      JOIN "Role" r ON ur.roleId = r.id
                      WHERE r.name != 'INACTIF'
                        AND ur.userId NOT IN (
                            SELECT userId FROM "UserRole" WHERE roleId = ?
                        )
                        AND ur.userId NOT IN (
                            SELECT DISTINCT ur2.userId FROM "UserRole" ur2 WHERE ur2.roleId = ?
                            EXCEPT
                            SELECT DISTINCT ur3.userId FROM "UserRole" ur3 JOIN "Role" r3 ON ur3.roleId = r3.id WHERE r3.name != 'INACTIF'
                        )`,
                args: [secouristeId, inactifRoleId],
            });
            for (const row of usersToBackfill.rows) {
                await db.execute({
                    sql: `INSERT OR IGNORE INTO "UserRole" (userId, roleId) VALUES (?, ?)`,
                    args: [row.userId, secouristeId],
                });
            }
            if (usersToBackfill.rows.length > 0) {
                console.log(`🔄 Backfill SECOURISTE : ${usersToBackfill.rows.length} utilisateur(s) mis à jour`);
            }
        }
    }

    // ── Véhicules de démonstration ────────────────────────────────

    const count = await db.execute(`SELECT COUNT(*) as n FROM "Vehicle"`);
    if ((count.rows[0].n as number) === 0) {
        const vehicles = [
            { name: 'VL186 — Renault Zoé', type: 'VL', plate: 'EZ-123-RF', fuelType: 'Électrique', transmission: 'Automatique', fuelLevel: 80, mileage: 12450, parkingSpot: 'Baigneur', maxFuelCapacity: null, maxBatteryCapacityKwh: 52, lastDesinfDate: null, nextDesinfMaxDate: null, firstRegistrationDate: '2018-03-20', revisionKmInterval: 40000, revisionYearInterval: 2 },
            { name: 'VL188 — Renault Kangoo', type: 'VL', plate: 'FZ-456-RF', fuelType: 'Diesel', transmission: 'Manuelle', fuelLevel: 60, mileage: 34200, parkingSpot: 'Baigneur', maxFuelCapacity: 60, maxBatteryCapacityKwh: null, lastDesinfDate: null, nextDesinfMaxDate: null, firstRegistrationDate: '2020-06-15', revisionKmInterval: 15000, revisionYearInterval: 1 },
            { name: 'VL182 — Peugeot 208', type: 'VL', plate: 'GZ-789-RF', fuelType: 'Essence', transmission: 'Manuelle', fuelLevel: 45, mileage: 8900, parkingSpot: 'Baigneur', maxFuelCapacity: 50, maxBatteryCapacityKwh: null, lastDesinfDate: null, nextDesinfMaxDate: null, firstRegistrationDate: '2019-11-08', revisionKmInterval: 40000, revisionYearInterval: 2 },
            { name: 'VPSP01 — Peugeot Boxer', type: 'VPSP', plate: 'HZ-001-RF', fuelType: 'Diesel', transmission: 'Manuelle', fuelLevel: 70, mileage: 52100, parkingSpot: 'Baigneur', maxFuelCapacity: 80, maxBatteryCapacityKwh: null, lastDesinfDate: '2026-02-04', nextDesinfMaxDate: '2026-05-04', firstRegistrationDate: '2021-09-01', revisionKmInterval: null, revisionYearInterval: null },
        ];
        for (const v of vehicles) {
            await db.execute({
                sql: `INSERT INTO "Vehicle" (id, name, type, plate, fuelType, transmission, fuelLevel, mileage, parkingSpot, maxFuelCapacity, maxBatteryCapacityKwh, lastDesinfDate, nextDesinfMaxDate, firstRegistrationDate, revisionKmInterval, revisionYearInterval, status, createdAt, updatedAt)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
                args: [crypto.randomUUID(), v.name, v.type, v.plate, v.fuelType, v.transmission, v.fuelLevel, v.mileage, v.parkingSpot, v.maxFuelCapacity, v.maxBatteryCapacityKwh, v.lastDesinfDate, v.nextDesinfMaxDate, v.firstRegistrationDate, v.revisionKmInterval, v.revisionYearInterval],
            });
        }
        console.log('\n🚗 4 véhicules de démo créés');
    } else {
        // Idempotent update of maintenance fields for existing vehicles
        await db.execute({
            sql: `UPDATE "Vehicle" SET firstRegistrationDate = '2020-06-15', revisionKmInterval = 15000, revisionYearInterval = 1
                  WHERE name LIKE 'VL188%' AND (firstRegistrationDate IS NULL OR firstRegistrationDate = '')`,
            args: [],
        });
        await db.execute({
            sql: `UPDATE "Vehicle" SET firstRegistrationDate = '2018-03-20', revisionKmInterval = 40000, revisionYearInterval = 2
                  WHERE name LIKE 'VL186%' AND (firstRegistrationDate IS NULL OR firstRegistrationDate = '')`,
            args: [],
        });
        await db.execute({
            sql: `UPDATE "Vehicle" SET firstRegistrationDate = '2019-11-08', revisionKmInterval = 40000, revisionYearInterval = 2
                  WHERE name LIKE 'VL182%' AND (firstRegistrationDate IS NULL OR firstRegistrationDate = '')`,
            args: [],
        });
        await db.execute({
            sql: `UPDATE "Vehicle" SET firstRegistrationDate = '2021-09-01'
                  WHERE name LIKE 'VPSP01%' AND (firstRegistrationDate IS NULL OR firstRegistrationDate = '')`,
            args: [],
        });
        console.log('\n🚗 Véhicules déjà présents, données maintenance mises à jour');
    }

    // ── MaintenanceRecords de démonstration ──────────────────────

    const maintCount = await db.execute(`SELECT COUNT(*) as n FROM "VehicleMaintenanceRecord"`);
    if ((maintCount.rows[0].n as number) === 0) {
        const vl188Row = await db.execute({ sql: `SELECT id FROM "Vehicle" WHERE name LIKE 'VL188%' LIMIT 1`, args: [] });
        const vl186Row = await db.execute({ sql: `SELECT id FROM "Vehicle" WHERE name LIKE 'VL186%' LIMIT 1`, args: [] });
        const vpsp01Row = await db.execute({ sql: `SELECT id FROM "Vehicle" WHERE name LIKE 'VPSP01%' LIMIT 1`, args: [] });

        if (vl188Row.rows.length > 0) {
            const vid = vl188Row.rows[0].id as string;
            await db.execute({ sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), vid, '2024-01-15', 'CT', null] });
            await db.execute({ sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), vid, '2024-01-15', 'REVISION', 62000] });
        }
        if (vl186Row.rows.length > 0) {
            const vid = vl186Row.rows[0].id as string;
            await db.execute({ sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), vid, '2023-06-10', 'CT', null] });
            await db.execute({ sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), vid, '2021-06-10', 'CT', null] });
        }
        if (vpsp01Row.rows.length > 0) {
            const vid = vpsp01Row.rows[0].id as string;
            await db.execute({ sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), vid, '2025-02-20', 'CT', null] });
        }
        console.log('🔧 MaintenanceRecords de démo créés');
    } else {
        console.log('🔧 MaintenanceRecords déjà présents, skip');
    }

    // ── Trips de démonstration ────────────────────────────────────

    const tripCount = await db.execute(`SELECT COUNT(*) as n FROM "Trip"`);
    if ((tripCount.rows[0].n as number) === 0) {
        const vehicleRows = await db.execute(`SELECT id, name, mileage FROM "Vehicle"`);
        const vehicleList = vehicleRows.rows.map(r => ({
            id: r.id as string,
            name: r.name as string,
            mileage: r.mileage as number,
        }));

        // Seed demo drivers as User rows (idempotent)
        const driverDefs = [
            { name: 'Marc Dupont', email: 'marc.dupont@dev.local' },
            { name: 'Sandrine Martin', email: 'sandrine.martin@dev.local' },
            { name: 'Luc Bernard', email: 'luc.bernard@dev.local' },
            { name: 'Amélie Petit', email: 'amelie.petit@dev.local' },
            { name: 'Clément Leroy', email: 'clement.leroy@dev.local' },
        ];
        const driverIds: string[] = [];
        for (const d of driverDefs) {
            const existing = await db.execute({ sql: `SELECT id FROM "User" WHERE email = ?`, args: [d.email] });
            if (existing.rows.length > 0) {
                driverIds.push(existing.rows[0].id as string);
            } else {
                const uid = crypto.randomUUID();
                await db.execute({ sql: `INSERT INTO "User" (id, email, name) VALUES (?, ?, ?)`, args: [uid, d.email, d.name] });
                driverIds.push(uid);
            }
        }

        const missionTypes = ['Opération', 'Formation', 'Logistique', 'Autre'];

        // Track mileage per vehicle
        const vehicleMileage: Record<string, number> = {};
        vehicleList.forEach(v => { vehicleMileage[v.id] = v.mileage; });

        const now = Date.now();
        const tripsToCreate = 25;

        // Assign trips: for VL186 (index 0), Marc gets ~8 out of ~11, Sandrine ~3
        // This achieves >50% dominance for Marc on VL186
        const vehicleDriverMap: Array<{ vehicleIdx: number; driverIdx: number }> = [];

        // VL186: 11 trips - Marc(8), Sandrine(2), Luc(1)
        for (let i = 0; i < 8; i++) vehicleDriverMap.push({ vehicleIdx: 0, driverIdx: 0 });
        vehicleDriverMap.push({ vehicleIdx: 0, driverIdx: 1 });
        vehicleDriverMap.push({ vehicleIdx: 0, driverIdx: 1 });
        vehicleDriverMap.push({ vehicleIdx: 0, driverIdx: 2 });

        // VL188: 8 trips - Sandrine(4), Luc(2), Amélie(1), Clément(1)
        for (let i = 0; i < 4; i++) vehicleDriverMap.push({ vehicleIdx: 1, driverIdx: 1 });
        for (let i = 0; i < 2; i++) vehicleDriverMap.push({ vehicleIdx: 1, driverIdx: 2 });
        vehicleDriverMap.push({ vehicleIdx: 1, driverIdx: 3 });
        vehicleDriverMap.push({ vehicleIdx: 1, driverIdx: 4 });

        // VL182: 4 trips - Marc(1), Amélie(2), Clément(1)
        vehicleDriverMap.push({ vehicleIdx: 2, driverIdx: 0 });
        for (let i = 0; i < 2; i++) vehicleDriverMap.push({ vehicleIdx: 2, driverIdx: 3 });
        vehicleDriverMap.push({ vehicleIdx: 2, driverIdx: 4 });

        // VPSP01: 2 trips - Luc(1), Amélie(1)
        vehicleDriverMap.push({ vehicleIdx: 3, driverIdx: 2 });
        vehicleDriverMap.push({ vehicleIdx: 3, driverIdx: 3 });

        // Shuffle
        for (let i = vehicleDriverMap.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [vehicleDriverMap[i], vehicleDriverMap[j]] = [vehicleDriverMap[j], vehicleDriverMap[i]];
        }

        const tripsList = vehicleDriverMap.slice(0, tripsToCreate);

        for (let i = 0; i < tripsList.length; i++) {
            const { vehicleIdx, driverIdx } = tripsList[i];
            const vehicle = vehicleList[vehicleIdx % vehicleList.length];
            const driverId = driverIds[driverIdx];
            const missionType = missionTypes[Math.floor(Math.random() * missionTypes.length)];

            // Spread trips over last 60 days
            const daysAgo = Math.floor(Math.random() * 58) + 1;
            const checkOutAt = new Date(now - daysAgo * 24 * 60 * 60 * 1000);
            const tripDurationHours = 1 + Math.floor(Math.random() * 6);
            const checkInAt = new Date(checkOutAt.getTime() + tripDurationHours * 60 * 60 * 1000);

            const mileageOut = vehicleMileage[vehicle.id];
            const kmTrip = 20 + Math.floor(Math.random() * 120);
            const mileageIn = mileageOut + kmTrip;
            vehicleMileage[vehicle.id] = mileageIn;

            const fuelOut = 40 + Math.floor(Math.random() * 60);
            const fuelIn = fuelOut - (5 + Math.floor(Math.random() * 20));

            // Leave 2 active trips (no checkIn)
            const isActive = i < 2;

            const incident = (Math.random() < 0.08) ? 'Incident mineur signalé lors de la sortie.' : null;

            await db.execute({
                sql: `INSERT INTO "Trip" (
                    id, vehicleId, driverId, missionType,
                    checkOutAt, checkInAt,
                    mileageOut, mileageIn,
                    fuelOut, fuelIn,
                    conditionOut, conditionIn,
                    incident, createdAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                args: [
                    crypto.randomUUID(),
                    vehicle.id,
                    driverId,
                    missionType,
                    checkOutAt.toISOString(),
                    isActive ? null : checkInAt.toISOString(),
                    mileageOut,
                    isActive ? null : mileageIn,
                    fuelOut,
                    isActive ? null : fuelIn,
                    'Bon état',
                    isActive ? null : 'Bon état',
                    incident,
                ],
            });
        }
        console.log(`\n📊 ${tripsToCreate} trips de démo créés`);
    } else {
        console.log('\n📊 Trips déjà présents, skip');
    }

    // ── Rôle SECOURISTE pour tous les non-INACTIF ───────────────────

    const secouristeRoleId = roleIds['SECOURISTE'];
    if (secouristeRoleId) {
        await db.execute({
            sql: `INSERT OR IGNORE INTO "UserRole" ("userId", "roleId")
                  SELECT u.id, ?
                  FROM "User" u
                  WHERE u.id NOT IN (
                    SELECT ur.userId FROM "UserRole" ur
                    JOIN "Role" r ON r.id = ur.roleId
                    WHERE r.name = 'INACTIF'
                  )`,
            args: [secouristeRoleId],
        });
        console.log('\n🚑 Rôle SECOURISTE assigné aux utilisateurs non-INACTIF');
    }

    // ── Inventaire de démonstration ───────────────────────────────

    const invLocationCount = await db.execute(`SELECT COUNT(*) as n FROM "InvLocation"`);
    if ((invLocationCount.rows[0].n as number) === 0) {
        // Lieux singletons
        await db.execute({ sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name) VALUES ('loc-stock-central', 'STOCK_CENTRAL', 'Stock Central')`, args: [] });
        await db.execute({ sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name) VALUES ('loc-pharma-tampon', 'PHARMA_TAMPON', 'Pharmacie Tampon')`, args: [] });

        // Lieux véhicules (récupère les IDs réels)
        const vehRows = await db.execute(`SELECT id, name FROM "Vehicle"`);
        for (const vr of vehRows.rows) {
            const vId = vr.id as string;
            const vName = vr.name as string;
            const shortName = vName.split(' ')[0]; // ex: "VL186"
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name, vehicleId) VALUES (?, 'VEHICLE', ?, ?)`,
                args: [`loc-veh-${shortName}`, shortName, vId],
            });
        }

        // Articles catalogue
        const catalogItems = [
            { id: 'item-couverture',      name: 'Couverture de survie',         category: 'Matériel',          unit: 'unité' },
            { id: 'item-gants',           name: 'Gants nitrile',                category: 'Protection',        unit: 'boîte' },
            { id: 'item-pansements',      name: 'Pansements stériles',          category: 'Pansements',        unit: 'unité' },
            { id: 'item-masque-o2-adulte',name: 'Masque O2 adulte',             category: 'Oxygénothérapie',   unit: 'unité' },
            { id: 'item-masque-o2-ped',   name: 'Masque O2 pédiatrique',        category: 'Oxygénothérapie',   unit: 'unité' },
            { id: 'item-dsa',             name: 'Défibrillateur DSA',           category: 'Réanimation',       unit: 'unité' },
            { id: 'item-colliers',        name: 'Colliers cervicaux',           category: 'Immobilisation',    unit: 'set' },
            { id: 'item-aspirateur',      name: 'Aspirateur de mucosités',      category: 'Réanimation',       unit: 'unité' },
            { id: 'item-serum',           name: 'Sérum physiologique 500ml',    category: 'Pharmacie',         unit: 'flacon' },
            { id: 'item-compresses',      name: 'Compresses stériles 10x10',    category: 'Pansements',        unit: 'sachet' },
            { id: 'item-trousse-vl',      name: 'Trousse de secours VL',        category: 'Matériel',          unit: 'unité' },
        ];
        for (const item of catalogItems) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvItem" (id, name, category, ulId) VALUES (?, ?, ?, 'ul-paris-18')`,
                args: [item.id, item.name, item.category],
            });
        }

        // Sacs enfants de VPSP01
        const vpsp01LocRes = await db.execute(`SELECT id FROM "InvLocation" WHERE name = 'VPSP01' AND type = 'VEHICLE'`);
        const vpsp01LocId = vpsp01LocRes.rows.length > 0 ? vpsp01LocRes.rows[0].id as string : null;

        if (vpsp01LocId) {
            // Récupère vehicleId réel pour VPSP01
            const vpsp01VehRes = await db.execute({ sql: `SELECT vehicleId FROM "InvLocation" WHERE id = ?`, args: [vpsp01LocId] });
            const vpsp01VehId = vpsp01VehRes.rows.length > 0 ? vpsp01VehRes.rows[0].vehicleId as string : null;

            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name, vehicleId, parentId, isSealed) VALUES ('loc-sac-pse1', 'SAC', 'Sac PSE1', ?, ?, 1)`,
                args: [vpsp01VehId, vpsp01LocId],
            });
        }

        // Sac O2 (dans Pharmacie Tampon)
        await db.execute({
            sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name, vehicleId, parentId, isSealed) VALUES ('loc-sac-o2', 'SAC', 'Sac O2', NULL, 'loc-pharma-tampon', 0)`,
            args: [],
        });

        // Stocks — Sac PSE1
        const sacPse1Stocks = [
            { item: 'item-gants',      qty: 1,  expiry: null,         threshold: null, status: 'OK' },
            { item: 'item-pansements', qty: 10, expiry: '2026-12-31', threshold: 5,    status: 'OK' },
            { item: 'item-couverture', qty: 2,  expiry: null,         threshold: 1,    status: 'OK' },
        ];
        for (const s of sacPse1Stocks) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, expiryDate, criticalThreshold, status) VALUES (?, 'loc-sac-pse1', ?, ?, ?, ?, ?)`,
                args: [crypto.randomUUID(), s.item, s.qty, s.expiry, s.threshold, s.status],
            });
        }

        // Stocks — Sac O2
        const sacO2Stocks = [
            { item: 'item-masque-o2-adulte', qty: 3, expiry: null, threshold: 2, status: 'OK' },
            { item: 'item-masque-o2-ped',    qty: 2, expiry: null, threshold: 1, status: 'OK' },
        ];
        for (const s of sacO2Stocks) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, expiryDate, criticalThreshold, status) VALUES (?, 'loc-sac-o2', ?, ?, ?, ?, ?)`,
                args: [crypto.randomUUID(), s.item, s.qty, s.expiry, s.threshold, s.status],
            });
        }

        // Stocks — Stock Central
        const centralStocks = [
            { item: 'item-dsa',       qty: 2, expiry: null, threshold: null, status: 'OK' },
            { item: 'item-colliers',  qty: 3, expiry: null, threshold: 1,    status: 'OK' },
            { item: 'item-aspirateur',qty: 1, expiry: null, threshold: 1,    status: 'OK' },
        ];
        for (const s of centralStocks) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, expiryDate, criticalThreshold, status) VALUES (?, 'loc-stock-central', ?, ?, ?, ?, ?)`,
                args: [crypto.randomUUID(), s.item, s.qty, s.expiry, s.threshold, s.status],
            });
        }

        // Stocks — Pharmacie Tampon
        const pharmaStocks = [
            { item: 'item-serum',      qty: 1, expiry: '2026-04-15', threshold: 3, status: 'MANQUANT' },
            { item: 'item-compresses', qty: 5, expiry: '2026-06-30', threshold: 3, status: 'OK' },
        ];
        for (const s of pharmaStocks) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, expiryDate, criticalThreshold, status) VALUES (?, 'loc-pharma-tampon', ?, ?, ?, ?, ?)`,
                args: [crypto.randomUUID(), s.item, s.qty, s.expiry, s.threshold, s.status],
            });
        }

        // Stock sur VL186 directement
        const vl186LocRes = await db.execute(`SELECT id FROM "InvLocation" WHERE name = 'VL186' AND type = 'VEHICLE'`);
        if (vl186LocRes.rows.length > 0) {
            const vl186LocId = vl186LocRes.rows[0].id as string;
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, status) VALUES (?, ?, 'item-trousse-vl', 1, 'OK')`,
                args: [crypto.randomUUID(), vl186LocId],
            });
        }

        // Groupe PSE1
        await db.execute({ sql: `INSERT OR IGNORE INTO "InvGroupe" (id, name, description) VALUES ('groupe-pse1', 'Lot PSE1', 'Matériel PSE1 complet')`, args: [] });
        await db.execute({ sql: `INSERT OR IGNORE INTO "InvGroupeMember" (groupeId, locationId) VALUES ('groupe-pse1', 'loc-sac-pse1')`, args: [] });

        // Modèles de contenu de sac réutilisables (InvBagTemplate)
        await db.execute({
            sql: `INSERT OR IGNORE INTO "InvBagTemplate" (id, name) VALUES ('tpl-pse1', 'PSE1 Standard')`,
            args: [],
        });
        const pse1Items = [
            { item: 'item-couverture', targetQty: 2 },
            { item: 'item-gants',      targetQty: 1 },
            { item: 'item-pansements', targetQty: 10 },
        ];
        for (const t of pse1Items) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvBagTemplateItem" (id, templateId, itemId, targetQty) VALUES (?, 'tpl-pse1', ?, ?)`,
                args: [crypto.randomUUID(), t.item, t.targetQty],
            });
        }

        await db.execute({
            sql: `INSERT OR IGNORE INTO "InvBagTemplate" (id, name) VALUES ('tpl-o2', 'Oxygénothérapie')`,
            args: [],
        });
        const o2Items = [
            { item: 'item-masque-o2-adulte', targetQty: 3 },
            { item: 'item-masque-o2-ped',    targetQty: 2 },
        ];
        for (const t of o2Items) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO "InvBagTemplateItem" (id, templateId, itemId, targetQty) VALUES (?, 'tpl-o2', ?, ?)`,
                args: [crypto.randomUUID(), t.item, t.targetQty],
            });
        }

        // Attacher les modèles aux sacs
        await db.execute({
            sql: `UPDATE "InvLocation" SET templateId = 'tpl-pse1' WHERE id = 'loc-sac-pse1'`,
            args: [],
        });
        await db.execute({
            sql: `UPDATE "InvLocation" SET templateId = 'tpl-o2' WHERE id = 'loc-sac-o2'`,
            args: [],
        });

        console.log('\n📦 Inventaire de démonstration créé');
    } else {
        console.log('\n📦 Inventaire déjà présent, skip');
    }

    // ── Stock actuel (modèle InvStockList / InvBatch, celui des routes) ──
    // Indépendant du bloc ci-dessus : rattrape aussi une base de dev existante
    // dont les articles n'ont ni stock, ni quantité, ni lots.
    // Réutilise le stock que l'appli a pu créer d'elle-même (getOrCreateDefaultStock),
    // sinon en crée un : jamais deux stocks par défaut pour la même UL.
    const existingStock = await db.execute(
        `SELECT id FROM "InvStockList" WHERE ulId = 'ul-paris-18' ORDER BY isDefault DESC, createdAt ASC LIMIT 1`
    );
    const DEV_STOCK_ID = (existingStock.rows[0]?.id as string | undefined) ?? 'stock-paris-18-principal';
    if (existingStock.rows.length === 0) {
        await db.execute({
            sql: `INSERT INTO "InvStockList" (id, name, ulId, isDefault) VALUES (?, 'Stock Principal', 'ul-paris-18', 1)`,
            args: [DEV_STOCK_ID],
        });
    }
    const isoIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    // Quelques articles sous leur minimum (récap « Stock faible »), un déjà commandé,
    // et des lots proches de la péremption (récap « Périmé bientôt »).
    const stockSeed: { id: string; minStock: number | null; batches: { qty: number; expiresInDays: number | null }[]; ordered?: boolean }[] = [
        { id: 'item-couverture',       minStock: 20,   batches: [{ qty: 35, expiresInDays: null }] },
        { id: 'item-gants',            minStock: 10,   batches: [{ qty: 3, expiresInDays: 400 }], ordered: true },
        { id: 'item-pansements',       minStock: 50,   batches: [{ qty: 12, expiresInDays: 20 }, { qty: 8, expiresInDays: 300 }] },
        { id: 'item-masque-o2-adulte', minStock: 6,    batches: [{ qty: 8, expiresInDays: 700 }] },
        { id: 'item-masque-o2-ped',    minStock: 4,    batches: [] },
        { id: 'item-dsa',              minStock: null, batches: [{ qty: 2, expiresInDays: null }] },
        { id: 'item-colliers',         minStock: 3,    batches: [{ qty: 4, expiresInDays: null }] },
        { id: 'item-aspirateur',       minStock: 2,    batches: [{ qty: 1, expiresInDays: null }] },
        { id: 'item-serum',            minStock: 10,   batches: [{ qty: 15, expiresInDays: 10 }] },
        { id: 'item-compresses',       minStock: 30,   batches: [{ qty: 40, expiresInDays: 500 }] },
        { id: 'item-trousse-vl',       minStock: null, batches: [{ qty: 5, expiresInDays: 200 }] },
    ];
    let stockSeeded = 0;
    for (const s of stockSeed) {
        const existingBatches = await db.execute({ sql: `SELECT COUNT(*) AS n FROM "InvBatch" WHERE itemId = ?`, args: [s.id] });
        const item = await db.execute({ sql: `SELECT stockId, minStock FROM "InvItem" WHERE id = ?`, args: [s.id] });
        // Article absent, ou déjà approvisionné (lots ou minimum présents) : on ne touche à rien.
        if (item.rows.length === 0 || item.rows[0].minStock !== null || (existingBatches.rows[0].n as number) > 0) continue;
        const targetStockId = (item.rows[0].stockId as string | null) || DEV_STOCK_ID;
        const total = s.batches.reduce((sum, b) => sum + b.qty, 0);
        for (const b of s.batches) {
            await db.execute({
                sql: `INSERT INTO "InvBatch" (id, itemId, quantity, expiryDate) VALUES (?, ?, ?, ?)`,
                args: [crypto.randomUUID(), s.id, b.qty, b.expiresInDays === null ? null : isoIn(b.expiresInDays)],
            });
        }
        if (total > 0) {
            await db.execute({
                sql: `INSERT INTO "InvStockLog" (id, itemId, change, userName, note) VALUES (?, ?, ?, 'Admin Dev', 'Stock initial (seed)')`,
                args: [crypto.randomUUID(), s.id, total],
            });
        }
        await db.execute({
            sql: `UPDATE "InvItem" SET stockId = ?, quantity = ?, minStock = ?, orderedAt = ${s.ordered ? 'CURRENT_TIMESTAMP' : 'NULL'} WHERE id = ?`,
            args: [targetStockId, total, s.minStock, s.id],
        });
        stockSeeded++;
    }
    if (stockSeeded > 0) {
        console.log(`📦 Stock Principal (ul-paris-18) : ${stockSeeded} articles approvisionnés`);
    // ── Comptes Rendus de Mission de démonstration ────────────────

    const missionCount = await db.execute(`SELECT COUNT(*) as n FROM "mission_reports"`);
    if ((missionCount.rows[0].n as number) === 0) {
        const adminRow = await db.execute({ sql: `SELECT id FROM "User" WHERE email = 'admin@dev.local' LIMIT 1`, args: [] });
        const chvlRow = await db.execute({ sql: `SELECT id FROM "User" WHERE email = 'chvl@dev.local' LIMIT 1`, args: [] });
        const vpspRow = await db.execute({ sql: `SELECT id FROM "Vehicle" WHERE type = 'VPSP' LIMIT 1`, args: [] });
        const vlRow = await db.execute({ sql: `SELECT id FROM "Vehicle" WHERE type = 'VL' LIMIT 1`, args: [] });

        if (adminRow.rows.length > 0 && chvlRow.rows.length > 0) {
            const adminId = adminRow.rows[0].id as string;
            const chvlId = chvlRow.rows[0].id as string;
            const vpspId = vpspRow.rows.length > 0 ? vpspRow.rows[0].id as string : null;
            const vlId = vlRow.rows.length > 0 ? vlRow.rows[0].id as string : null;

            const report1Id = crypto.randomUUID();
            await db.execute({
                sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers, pegass_ok, vehicle_id, driver_id, victim_count, presence_ul, team_dynamics, all_found_place, member_difficulties, free_comment, had_acr, had_hemorrhage, had_complex_care, needs_followup, ulId)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ul-paris-18')`,
                args: [report1Id, adminId, '2026-03-10T18:30:00.000Z', 'RESEAU', 'Poste Secours Fête de Quartier', '2026-03-10', 'Salle des fêtes Paris 18', 'Marie Dupont, Jean Martin', 1, vpspId, adminId, 3, 1, 'BIEN', 1, 0, 'Bonne ambiance, équipe soudée.', 0, 0, 0, 0],
            });
            for (const [cat, item, qty] of [
                ['SAC_PRIMAIRE', "Gants d'examen (paire)", 4],
                ['SAC_PRIMAIRE', 'Compresses stériles 10x10', 6],
                ['HYGIENE', 'Masque chirurgical', 3],
            ] as Array<[string, string, number]>) {
                await db.execute({ sql: `INSERT INTO "mission_report_supplies" (id, report_id, category, item_name, quantity_used) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), report1Id, cat, item, qty] });
            }

            const report2Id = crypto.randomUUID();
            await db.execute({
                sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers, pegass_ok, vehicle_id, driver_id, victim_count, presence_ul, team_dynamics, all_found_place, member_difficulties, free_comment, had_acr, had_hemorrhage, had_complex_care, needs_followup, ulId)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ul-paris-18')`,
                args: [report2Id, chvlId, '2026-03-15T20:00:00.000Z', 'PAPS', 'PAPS Montmartre', '2026-03-15', 'Place du Tertre, Paris 18', 'Moi', 1, vlId, chvlId, 1, 0, null, null, null, null, 0, 1, 0, 1],
            });
            for (const [cat, item, qty] of [
                ['HEMORRHAGIE', 'Garrot tourniquet CAT', 1],
                ['SAC_PRIMAIRE', "Gants d'examen (paire)", 2],
                ['OXYGENE', 'Masque haute concentration adulte', 1],
            ] as Array<[string, string, number]>) {
                await db.execute({ sql: `INSERT INTO "mission_report_supplies" (id, report_id, category, item_name, quantity_used) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), report2Id, cat, item, qty] });
            }

            const report3Id = crypto.randomUUID();
            await db.execute({
                sql: `INSERT INTO "mission_reports" (id, submitted_by, submitted_at, mission_type, mission_name, mission_date, location, volunteers, pegass_ok, vehicle_id, driver_id, victim_count, presence_ul, team_dynamics, all_found_place, member_difficulties, free_comment, had_acr, had_hemorrhage, had_complex_care, needs_followup, ulId)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ul-paris-18')`,
                args: [report3Id, adminId, '2026-03-18T14:00:00.000Z', 'AUTRE', 'Formation premiers secours lycée', '2026-03-18', 'Lycée Jacques Decour, Paris 9', 'Sophie Leroy, Paul Remy, Anne Dumont', 1, null, adminId, 0, 1, 'PLUTOT_BIEN', 1, 1, 'Un bénévole en difficultée sur les gestes techniques, accompagnement prévu.', 0, 0, 0, 0],
            });
            await db.execute({ sql: `INSERT INTO "mission_report_supplies" (id, report_id, category, item_name, quantity_used) VALUES (?, ?, ?, ?, ?)`, args: [crypto.randomUUID(), report3Id, 'SAC_PRIMAIRE', 'Masque de bouche-à-bouche', 5] });

            console.log('\n📋 3 comptes rendus de mission de démo créés');
        }
    } else {
        console.log('\n📋 Comptes rendus de mission déjà présents, skip');
    }

    console.log('\n✅ Setup terminé ! Lance maintenant : npm run dev');
    console.log('\nComptes disponibles sur http://localhost:3000/login :');
    console.log('  Admin    → admin@dev.local');
    console.log('  Respo    → respo@dev.local');
    console.log('  Cadre    → cadre@dev.local');
    console.log('  RespVéh. → respvehicule@dev.local');
    console.log('  RespUnif.→ respuniforme@dev.local');
    console.log('  RespInv. → respinventaire@dev.local');
    console.log('  RespMiss.→ respmission@dev.local');
    console.log('  Chauffeur→ chvl@dev.local');
    console.log('  Invité   → guest@dev.local');
    }
}

main().catch(e => { console.error(e); process.exit(1); });
