/**
 * Integration test setup using a temporary file-based SQLite DB.
 *
 * Why not file::memory:?
 * @libsql/client's db.transaction('write') opens a second connection internally.
 * With file::memory:, that second connection gets a fresh empty database.
 * A temp file DB ensures all connections share the same data.
 */
import { createClient } from '@libsql/client';
import { beforeEach, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { DT_TABLE_DDL } from '@/lib/dt/schema';
import { backingUlId, backingUlName, backingUlSlug } from '@/lib/dt/backing';
import { menuSettingTableDdl } from '@/lib/menu-settings-schema';
import { REFERENTIEL_FTS_DDL, REFERENTIEL_TABLES } from '@/lib/referentiel/schema';
import { AUDIT_LOG_DDL, AUDIT_LOG_INDEXES } from '@/lib/audit/schema';
import { MAIL_DAILY_COUNT_DDL } from '@/lib/mail/dailyCountSchema';
import { MCP_TOKEN_DDL, MCP_TOKEN_INDEXES } from '@/lib/mcp/schema';
import { SEASONAL_THEME_DDL, SEASONAL_THEME_UL_DDL } from '@/lib/themes/schema';
import { PUSH_SUBSCRIPTION_DDL, PUSH_SUBSCRIPTION_USER_INDEX_DDL } from '@/lib/push/schema';
import { SCHEDULED_ALERT_DDL } from '@/lib/alerts/schema';
import { FLEET_DOSSIER_SOURCE_INDEX, FLEET_TRACKING_DDL } from '@/lib/fleetTracking/schema';
import { VEHICLE_DOCUMENT_DDL, VEHICLE_DOCUMENT_INDEX_DDL } from '@/lib/vehicleDocuments/schema';
import { MISSION_REPORT_EDITS_DDL, MISSION_REPORT_EDITS_INDEX_DDL } from '@/lib/missions/edits-schema';
import {
  MISSION_REPORT_DRIVERS_DDL,
  MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL,
  MISSION_REPORT_DRIVERS_INDEX_DDL,
  MISSION_REPORT_VEHICLES_DDL,
  MISSION_REPORT_VEHICLES_INDEX_DDL,
} from '@/lib/missions/crew-schema';

const tmpDir = mkdtempSync(join(tmpdir(), 'martine-test-'));
/** Exporté pour les tests de concurrence, qui ouvrent un second client sur le même fichier. */
export const dbPath = join(tmpDir, 'test.db');

export const db = createClient({ url: `file:${dbPath}` });

async function createTables() {
  await db.execute(`CREATE TABLE IF NOT EXISTS "Vehicle" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    plate TEXT,
    status TEXT NOT NULL DEFAULT 'AVAILABLE',
    parkingSpot TEXT,
    fuelLevel INTEGER DEFAULT 100,
    mileage INTEGER DEFAULT 0,
    hasDSA INTEGER DEFAULT 0,
    desinfTracking INTEGER DEFAULT 0,
    desinfIntervalMonths INTEGER NOT NULL DEFAULT 3,
    desinfOnReturn INTEGER NOT NULL DEFAULT 0,
    mechanicalCheckEnabled INTEGER NOT NULL DEFAULT 0,
    qrToken TEXT,
    notes TEXT,
    vin TEXT,
    fuelType TEXT DEFAULT 'Essence',
    transmission TEXT,
    maxFuelCapacity INTEGER,
    maxBatteryCapacityKwh INTEGER,
    lastDesinfDate TEXT,
    nextDesinfMaxDate TEXT,
    firstRegistrationDate TEXT,
    revisionKmInterval INTEGER,
    revisionYearInterval INTEGER,
    guideR2Key TEXT,
    guideFileName TEXT,
    guideSize INTEGER,
    guideUpdatedAt TEXT,
    photoR2Key TEXT,
    photoUpdatedAt TEXT,
    brand TEXT,
    model TEXT,
    seats INTEGER,
    insurance TEXT,
    bausSerialNumber TEXT,
    pollutionTracking INTEGER NOT NULL DEFAULT 0,
    nextCtDateOverride TEXT,
    nextPollutionDateOverride TEXT,
    assignedUlId TEXT,
    ulId TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE INDEX IF NOT EXISTS "idx_Vehicle_assignedUlId" ON "Vehicle" ("assignedUlId")`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "VehicleMechanicalCheck" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    tripId TEXT,
    month TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'SKIPPED')),
    stage TEXT NOT NULL CHECK (stage IN ('CHECKOUT', 'DURING_TRIP', 'CHECKIN')),
    performedById TEXT,
    performedByName TEXT,
    performedAt TEXT NOT NULL,
    items TEXT,
    hasIssues INTEGER NOT NULL DEFAULT 0,
    hasUnresolvedIssues INTEGER NOT NULL DEFAULT 0,
    skipReason TEXT,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_vehicle_month ON "VehicleMechanicalCheck" (vehicleId, month, performedAt DESC)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_trip ON "VehicleMechanicalCheck" (tripId)`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "VehicleChecklistItem" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL REFERENCES "Vehicle"(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    type TEXT NOT NULL,
    required INTEGER NOT NULL DEFAULT 0,
    "order" INTEGER NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "User" (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    papiers_valides INTEGER NOT NULL DEFAULT 1,
    last_validation TEXT,
    start_date_invalidation_process TEXT,
    validated_by TEXT,
    fleetViewPreference TEXT,
    mailPreference TEXT
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "Trip" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    driverId TEXT REFERENCES "User"(id),
    secondDriverId TEXT REFERENCES "User"(id),
    missionType TEXT,
    missionName TEXT,
    missionLeadName TEXT,
    photosSkipped INTEGER,
    photosSkippedIn INTEGER,
    checkOutAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checkInAt DATETIME,
    mileageOut INTEGER,
    mileageIn INTEGER,
    fuelOut INTEGER,
    fuelIn INTEGER,
    conditionOut TEXT,
    conditionIn TEXT,
    cleanlinessOut TEXT,
    cleanlinessIn TEXT,
    parkingOut TEXT,
    parkingIn TEXT,
    dsaChecked INTEGER DEFAULT 0,
    incident TEXT,
    commentsOut TEXT,
    commentsIn TEXT,
    checklistOut TEXT,
    checklistIn TEXT,
    checklistOutLabels TEXT,
    checklistInLabels TEXT,
    driveFolderId TEXT,
    parkingPhoto TEXT,
    renaultDataValidated INTEGER DEFAULT NULL,
    renaultLastCheckedAt TEXT DEFAULT NULL,
    desinfResponsable TEXT,
    desinfLotNumber TEXT,
    desinfResponsableId TEXT,
    desinfType TEXT,
    desinfNotes TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicleId) REFERENCES Vehicle(id)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "Reservation" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    userEmail TEXT NOT NULL,
    userName TEXT NOT NULL DEFAULT '',
    startTime DATETIME NOT NULL,
    endTime DATETIME NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    recurrenceGroupId TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicleId) REFERENCES Vehicle(id)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UniteLocale" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    phoneNumbers TEXT,
    defaultParkingSpots TEXT,
    stampImage TEXT,
    dtCode TEXT,
    qrToken TEXT,
    uniformQrToken TEXT,
    minFuelReturnPercent INTEGER,
    checkoutPhotosRequired INTEGER,
    enabledFeatures TEXT,
    dtId TEXT,
    isDtStructure INTEGER NOT NULL DEFAULT 0
  )`);

  await db.execute(DT_TABLE_DDL);

  // Index partiel — deux UL ne peuvent pas porter le même token QR, mais autant
  // d'UL qu'on veut peuvent n'en porter aucun.
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_qrToken_key"
    ON "UniteLocale"("qrToken") WHERE "qrToken" IS NOT NULL`);
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_uniformQrToken_key"
    ON "UniteLocale"("uniformQrToken") WHERE "uniformQrToken" IS NOT NULL`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "Role" (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UserRole" (
    userId TEXT NOT NULL,
    roleId TEXT NOT NULL,
    PRIMARY KEY (userId, roleId),
    FOREIGN KEY (userId) REFERENCES "User"(id),
    FOREIGN KEY (roleId) REFERENCES "Role"(id)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "Notification" (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    url TEXT,
    isRead INTEGER NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ulId TEXT,
    FOREIGN KEY (userId) REFERENCES "User"(id) ON DELETE CASCADE
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "RenaultSession" (
    id INTEGER PRIMARY KEY DEFAULT 1,
    idToken TEXT NOT NULL,
    accountId TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    credentialId TEXT
  )`);
  // Index partiel : la ligne héritée id=1 (credentialId NULL) coexiste avec le
  // cache par compte constructeur.
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "RenaultSession_credentialId_idx"
    ON "RenaultSession"(credentialId) WHERE credentialId IS NOT NULL`);

  // ── Connexion des véhicules aux comptes constructeur ────────────────────────
  // Les clauses REFERENCES du schéma de production sont documentaires (les FK ne
  // sont pas activées) : les assertions d'unicité doivent porter sur les index.

  await db.execute(`CREATE TABLE IF NOT EXISTS "BrandCredential" (
    id TEXT NOT NULL PRIMARY KEY,
    ulId TEXT NOT NULL,
    brand TEXT NOT NULL,
    login TEXT NOT NULL,
    passwordEncrypted TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "BrandCredential_ulId_brand_idx"
    ON "BrandCredential"(ulId, brand)`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "VehicleConnection" (
    id TEXT NOT NULL PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    credentialId TEXT NOT NULL,
    brand TEXT NOT NULL,
    vin TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'CONNECTED',
    lastError TEXT,
    connectedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lastCheckedAt DATETIME
  )`);
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "VehicleConnection_vehicleId_idx"
    ON "VehicleConnection"(vehicleId)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "VehicleConnection_credentialId_idx"
    ON "VehicleConnection"(credentialId)`);

  // ── Nouveau système d'inventaire ────────────────────────────────────────────

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvStockList" (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    ulId TEXT NOT NULL DEFAULT 'default',
    isDefault INTEGER NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvItem" (
    id TEXT NOT NULL PRIMARY KEY,
    stockId TEXT REFERENCES "InvStockList"("id") ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT,
    quantity INTEGER NOT NULL DEFAULT 0,
    minStock INTEGER,
    notes TEXT,
    ulId TEXT,
    orderedAt DATETIME,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvBatch" (
    id TEXT NOT NULL PRIMARY KEY,
    itemId TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 0,
    expiryDate TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvStockLog" (
    id TEXT NOT NULL PRIMARY KEY,
    itemId TEXT NOT NULL REFERENCES "InvItem"("id") ON DELETE CASCADE,
    change INTEGER NOT NULL,
    userName TEXT NOT NULL,
    note TEXT,
    timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvLocation" (
    id TEXT NOT NULL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('STOCK_CENTRAL', 'PHARMA_TAMPON', 'VEHICLE', 'SAC')),
    name TEXT NOT NULL,
    vehicleId TEXT REFERENCES "Vehicle"(id) ON DELETE CASCADE,
    parentId TEXT REFERENCES "InvLocation"(id) ON DELETE CASCADE,
    isSealed INTEGER NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvStock" (
    id TEXT NOT NULL PRIMARY KEY,
    locationId TEXT NOT NULL REFERENCES "InvLocation"(id) ON DELETE CASCADE,
    itemId TEXT NOT NULL REFERENCES "InvItem"(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 0,
    expiryDate TEXT,
    status TEXT NOT NULL DEFAULT 'OK',
    criticalThreshold INTEGER,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (locationId, itemId)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvTemplate" (
    id TEXT NOT NULL PRIMARY KEY,
    locationId TEXT NOT NULL REFERENCES "InvLocation"(id) ON DELETE CASCADE,
    itemId TEXT NOT NULL REFERENCES "InvItem"(id) ON DELETE CASCADE,
    targetQty INTEGER NOT NULL DEFAULT 1,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (locationId, itemId)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvGroupe" (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvGroupeMember" (
    groupeId TEXT NOT NULL REFERENCES "InvGroupe"(id) ON DELETE CASCADE,
    locationId TEXT NOT NULL REFERENCES "InvLocation"(id) ON DELETE CASCADE,
    PRIMARY KEY (groupeId, locationId)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvTransfer" (
    id TEXT NOT NULL PRIMARY KEY,
    itemId TEXT NOT NULL REFERENCES "InvItem"(id) ON DELETE RESTRICT,
    fromLocationId TEXT REFERENCES "InvLocation"(id) ON DELETE SET NULL,
    toLocationId TEXT NOT NULL REFERENCES "InvLocation"(id) ON DELETE RESTRICT,
    qty INTEGER NOT NULL,
    movedBy TEXT NOT NULL,
    movedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    note TEXT
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvBagTemplate" (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "InvBagTemplateItem" (
    id TEXT NOT NULL PRIMARY KEY,
    templateId TEXT NOT NULL REFERENCES "InvBagTemplate"(id) ON DELETE CASCADE,
    itemId TEXT NOT NULL REFERENCES "InvItem"(id) ON DELETE CASCADE,
    targetQty INTEGER NOT NULL DEFAULT 1,
    UNIQUE (templateId, itemId)
  )`);

  // templateId sur InvLocation (ajouté après la création de la table)
  const cols = await db.execute(`PRAGMA table_info("InvLocation")`);
  if (!cols.rows.some((r: Record<string, unknown>) => r.name === 'templateId')) {
    await db.execute(`ALTER TABLE "InvLocation" ADD COLUMN templateId TEXT REFERENCES "InvBagTemplate"(id) ON DELETE SET NULL`);
  }
  // ── Uniformes ──────────────────────────────────────────────────────────────

  // Aligné sur scripts/add-uniforms.ts (tables, clés étrangères, index).
  await db.execute(`CREATE TABLE IF NOT EXISTS "UniformItem" (
    id TEXT NOT NULL PRIMARY KEY,
    ulId TEXT NOT NULL REFERENCES "UniteLocale"("id") ON DELETE CASCADE,
    name TEXT NOT NULL,
    archivedAt DATETIME,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UniformSize" (
    id TEXT NOT NULL PRIMARY KEY,
    itemId TEXT NOT NULL REFERENCES "UniformItem"("id") ON DELETE CASCADE,
    label TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    archivedAt DATETIME,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UniformLoanBatch" (
    id TEXT NOT NULL PRIMARY KEY,
    ulId TEXT NOT NULL,
    borrowerId TEXT NOT NULL,
    borrowerName TEXT,
    borrowerEmail TEXT,
    source TEXT NOT NULL DEFAULT 'app' CHECK (source IN ('app', 'qr')),
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UniformLoan" (
    id TEXT NOT NULL PRIMARY KEY,
    batchId TEXT NOT NULL REFERENCES "UniformLoanBatch"("id") ON DELETE CASCADE,
    sizeId TEXT NOT NULL REFERENCES "UniformSize"("id") ON DELETE CASCADE,
    borrowerId TEXT NOT NULL,
    borrowedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    returnedAt DATETIME,
    returnedClean INTEGER,
    returnComment TEXT,
    washedAt DATETIME,
    washedBy TEXT,
    washedByName TEXT
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformItem_ulId_idx" ON "UniformItem"("ulId")`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformSize_itemId_idx" ON "UniformSize"("itemId")`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoanBatch_borrowerId_idx" ON "UniformLoanBatch"("borrowerId")`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_sizeId_idx" ON "UniformLoan"("sizeId")`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_batchId_idx" ON "UniformLoan"("batchId")`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "UniformLoan_borrowerId_returnedAt_idx" ON "UniformLoan"("borrowerId", "returnedAt")`);

  for (const table of REFERENTIEL_TABLES) await db.execute(table.ddl);
  await db.execute(REFERENTIEL_FTS_DDL);

  await db.execute(AUDIT_LOG_DDL);
  for (const index of AUDIT_LOG_INDEXES) await db.execute(index.ddl);

  await db.execute(MAIL_DAILY_COUNT_DDL);

  await db.execute(MCP_TOKEN_DDL);
  for (const index of MCP_TOKEN_INDEXES) await db.execute(index.ddl);

  await db.execute(SEASONAL_THEME_DDL);
  await db.execute(SEASONAL_THEME_UL_DDL);

  await db.execute(PUSH_SUBSCRIPTION_DDL);
  await db.execute(PUSH_SUBSCRIPTION_USER_INDEX_DDL);
  await db.execute(SCHEDULED_ALERT_DDL);
  await db.execute(VEHICLE_DOCUMENT_DDL);
  await db.execute(VEHICLE_DOCUMENT_INDEX_DDL);
  for (const ddl of FLEET_TRACKING_DDL) await db.execute(ddl);
  await db.execute(FLEET_DOSSIER_SOURCE_INDEX);

  await db.execute(`CREATE TABLE IF NOT EXISTS "VehicleMaintenanceRecord" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL REFERENCES "Vehicle"(id),
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    mileage INTEGER,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "VehicleMaintenance" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL REFERENCES "Vehicle"(id),
    startDate TEXT NOT NULL,
    endDate TEXT,
    reason TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(menuSettingTableDdl());

  await db.execute(`CREATE TABLE IF NOT EXISTS "CommunicationBanner" (
    id TEXT NOT NULL PRIMARY KEY,
    title TEXT,
    message TEXT NOT NULL,
    target_page TEXT NOT NULL DEFAULT 'ALL',
    type TEXT NOT NULL DEFAULT 'info',
    ul_id TEXT REFERENCES "UniteLocale"(id) ON DELETE CASCADE,
    is_global INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    link_url TEXT,
    link_label TEXT,
    created_by TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    created_by_name TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "IncidentReport" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL REFERENCES "Vehicle"(id) ON DELETE CASCADE,
    userId TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    tripId TEXT REFERENCES "Trip"(id) ON DELETE SET NULL,
    reservationId TEXT REFERENCES "Reservation"(id) ON DELETE SET NULL,
    type TEXT,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    occurredAt TEXT,
    location TEXT,
    flashDetails TEXT,
    accidentDetails TEXT,
    damages TEXT,
    victims TEXT,
    actions TEXT,
    context TEXT,
    description TEXT,
    retrospection TEXT,
    driveFolderId TEXT,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submittedAt TEXT
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "ExpenseReport" (
    id                     TEXT NOT NULL PRIMARY KEY,
    userId                 TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    submittedAt            TEXT NOT NULL,
    status                 TEXT NOT NULL DEFAULT 'soumis',
    imputation             TEXT NOT NULL DEFAULT 'DLUS',
    customImputation       TEXT,
    requestRefund          INTEGER NOT NULL DEFAULT 1,
    noReceiptDeclaration   INTEGER NOT NULL DEFAULT 0,
    driveFolderId          TEXT,
    total                  REAL NOT NULL DEFAULT 0.0,
    items                  TEXT NOT NULL,
    ulId                   TEXT NOT NULL DEFAULT 'ul-paris-18',
    missionName            TEXT,
    missionDate            TEXT,
    validatedAt            TEXT,
    validatedBy            TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    rejectionComment       TEXT,
    rejectedAt             TEXT,
    rejectedBy             TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    paidAt                 TEXT,
    paidBy                 TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    userSignature          TEXT,
    userFunction           TEXT,
    validatorSignature     TEXT,
    payerSignature         TEXT,
    r2Key                  TEXT,
    signatureRevisions     TEXT,
    pendingReceiptKeys     TEXT,
    workflowVersion        INTEGER DEFAULT 1,
    respoValidatedAt       TEXT,
    respoValidatedBy       TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    respoSignature         TEXT,
    createdAt              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  // Budgets analytiques. Le REFERENCES est DOCUMENTAIRE : les FK ne sont pas
  // activées dans ce repo (aucun PRAGMA foreign_keys).
  await db.execute(`CREATE TABLE IF NOT EXISTS "ExpenseBudget" (
    id        TEXT NOT NULL PRIMARY KEY,
    ulId      TEXT NOT NULL REFERENCES "UniteLocale"(id) ON DELETE CASCADE,
    name      TEXT NOT NULL,
    archived  INTEGER NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  // Unicité du nom parmi les budgets ACTIFS seulement : un budget actif peut
  // reprendre le nom d'un budget archivé.
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "ExpenseBudget_ulId_name_active_idx"
    ON "ExpenseBudget"(ulId, name) WHERE archived = 0`);
  await db.execute(`CREATE INDEX IF NOT EXISTS "ExpenseBudget_ulId_idx"
    ON "ExpenseBudget"(ulId)`);


  await db.execute(`CREATE TABLE IF NOT EXISTS "UniteLocale" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    phoneNumbers TEXT,
    defaultParkingSpots TEXT,
    stampImage TEXT,
    dtCode TEXT,
    qrToken TEXT,
    uniformQrToken TEXT,
    minFuelReturnPercent INTEGER,
    checkoutPhotosRequired INTEGER,
    enabledFeatures TEXT,
    dtId TEXT,
    isDtStructure INTEGER NOT NULL DEFAULT 0
  )`);

  await db.execute(DT_TABLE_DDL);

  // Index partiel — deux UL ne peuvent pas porter le même token QR, mais autant
  // d'UL qu'on veut peuvent n'en porter aucun.
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_qrToken_key"
    ON "UniteLocale"("qrToken") WHERE "qrToken" IS NOT NULL`);
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "UniteLocale_uniformQrToken_key"
    ON "UniteLocale"("uniformQrToken") WHERE "uniformQrToken" IS NOT NULL`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "UserUL" (
    userId TEXT NOT NULL,
    ulId TEXT NOT NULL,
    is_home INTEGER NOT NULL DEFAULT 0,
    roles TEXT,
    PRIMARY KEY (userId, ulId),
    FOREIGN KEY (userId) REFERENCES "User"(id) ON DELETE CASCADE,
    FOREIGN KEY (ulId) REFERENCES "UniteLocale"(id) ON DELETE CASCADE
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "mission_reports" (
    "id"                    TEXT PRIMARY KEY,
    "submitted_by"          TEXT NOT NULL,
    "submitted_at"          TEXT NOT NULL,
    "mission_type"          TEXT NOT NULL,
    "mission_name"          TEXT NOT NULL,
    "mission_date"          TEXT NOT NULL,
    "location"              TEXT NOT NULL,
    "volunteers"            TEXT NOT NULL,
    "pegass_ok"             INTEGER NOT NULL DEFAULT 1,
    "vehicle_id"            TEXT,
    "driver_id"             TEXT,
    "victim_count"          INTEGER NOT NULL DEFAULT 0,
    "presence_ul"           INTEGER,
    "team_dynamics"         TEXT,
    "all_found_place"       INTEGER,
    "member_difficulties"   INTEGER,
    "free_comment"          TEXT,
    "mission_comment"       TEXT,
    "had_acr"               INTEGER NOT NULL DEFAULT 0,
    "had_hemorrhage"        INTEGER NOT NULL DEFAULT 0,
    "had_complex_care"      INTEGER NOT NULL DEFAULT 0,
    "needs_followup"        INTEGER NOT NULL DEFAULT 0,
    "drive_folder_id"       TEXT,
    "signed_report_drive_id" TEXT,
    "ulId"                  TEXT,
    "dt_code"               TEXT,
    "volunteer_accident"    INTEGER NOT NULL DEFAULT 0,
    "volunteer_accident_details" TEXT,
    "signed_report_mode"    TEXT CHECK ("signed_report_mode" IN ('PHOTO', 'APP', 'NONE')),
    "start_time"            TEXT,
    "end_time"              TEXT,
    "arrival_time"          TEXT,
    "departure_time"        TEXT,
    "mission_lead_name"     TEXT,
    "mission_lead_phone"    TEXT,
    "crf_observations"      TEXT,
    "organizer_observations" TEXT,
    "organizer_name"        TEXT,
    "organizer_function"    TEXT
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "mission_report_supplies" (
    "id"            TEXT PRIMARY KEY,
    "report_id"     TEXT NOT NULL,
    "category"      TEXT NOT NULL,
    "item_name"     TEXT NOT NULL,
    "quantity_used" INTEGER NOT NULL DEFAULT 0
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS "mission_report_interventions" (
    "id"        TEXT PRIMARY KEY,
    "report_id" TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
    "breakdown" TEXT NOT NULL CHECK ("breakdown" IN ('MODE', 'NATURE')),
    "category"  TEXT NOT NULL,
    "quantity"  INTEGER NOT NULL DEFAULT 0
  )`);

  await db.execute(MISSION_REPORT_EDITS_DDL);
  await db.execute(MISSION_REPORT_EDITS_INDEX_DDL);
  await db.execute(MISSION_REPORT_VEHICLES_DDL);
  await db.execute(MISSION_REPORT_VEHICLES_INDEX_DDL);
  await db.execute(MISSION_REPORT_DRIVERS_DDL);
  await db.execute(MISSION_REPORT_DRIVERS_INDEX_DDL);
  await db.execute(MISSION_REPORT_DRIVERS_DRIVER_INDEX_DDL);
}

async function truncateTables() {
  await db.execute(`DELETE FROM "ScheduledAlert"`);
  await db.execute(`DELETE FROM "VehicleDocument"`);
  await db.execute(`DELETE FROM "FleetContact"`);
  await db.execute(`DELETE FROM "FleetTask"`);
  await db.execute(`DELETE FROM "FleetTaskAssignee"`);
  await db.execute(`DELETE FROM "FleetTaskLink"`);
  await db.execute(`DELETE FROM "FleetAttachment"`);
  await db.execute(`DELETE FROM "FleetDossier"`);
  await db.execute(`DELETE FROM "FleetDossierItem"`);
  await db.execute(`DELETE FROM "FleetControlAppointment"`);
  await db.execute(`DELETE FROM "PushSubscription"`);
  await db.execute(`DELETE FROM "AuditLog"`);
  await db.execute(`DELETE FROM "MailDailyCount"`);
  await db.execute(`DELETE FROM "McpToken"`);
  await db.execute(`DELETE FROM "SeasonalThemeUL"`);
  await db.execute(`DELETE FROM "SeasonalTheme"`);
  // Table FTS5 à contenu externe : `delete-all` vide l'index sans lire les pages.
  await db.execute(`INSERT INTO "ReferentielFts"("ReferentielFts") VALUES('delete-all')`);
  await db.execute(`DELETE FROM "ReferentielPage"`);
  await db.execute(`DELETE FROM "Referentiel"`);
  await db.execute(`DELETE FROM "UniformLoan"`);
  await db.execute(`DELETE FROM "UniformLoanBatch"`);
  await db.execute(`DELETE FROM "UniformSize"`);
  await db.execute(`DELETE FROM "UniformItem"`);
  await db.execute(`DELETE FROM "mission_report_drivers"`);
  await db.execute(`DELETE FROM "mission_report_vehicles"`);
  await db.execute(`DELETE FROM "mission_report_edits"`);
  await db.execute(`DELETE FROM "mission_report_interventions"`);
  await db.execute(`DELETE FROM "mission_report_supplies"`);
  await db.execute(`DELETE FROM "mission_reports"`);
  // Nouveau système inventaire (ordre FK-safe)
  await db.execute(`DELETE FROM "InvTransfer"`);
  await db.execute(`DELETE FROM "InvGroupeMember"`);
  await db.execute(`DELETE FROM "InvStock"`);
  await db.execute(`DELETE FROM "InvTemplate"`);
  await db.execute(`DELETE FROM "InvBagTemplateItem"`);
  await db.execute(`DELETE FROM "InvLocation"`);
  await db.execute(`DELETE FROM "InvBagTemplate"`);
  await db.execute(`DELETE FROM "InvBatch"`);
  await db.execute(`DELETE FROM "InvItem"`);
  await db.execute(`DELETE FROM "InvGroupe"`);
  await db.execute(`DELETE FROM "Notification"`);
  await db.execute(`DELETE FROM "RenaultSession"`);
  await db.execute(`DELETE FROM "IncidentReport"`);
  await db.execute(`DELETE FROM "UserRole"`);
  await db.execute(`DELETE FROM "UserUL"`);
  // Avant "UniteLocale" : hygiène et lisibilité de l'ordre de nettoyage
  // (les FK ne sont pas activées ici, aucune cascade n'est en jeu).
  await db.execute(`DELETE FROM "ExpenseBudget"`);
  await db.execute(`DELETE FROM "UniteLocale"`);
  await db.execute(`DELETE FROM "DirectionTerritoriale"`);
  await db.execute(`DELETE FROM "Trip"`);
  await db.execute(`DELETE FROM "Reservation"`);
  await db.execute(`DELETE FROM "VehicleMaintenanceRecord"`);
  await db.execute(`DELETE FROM "VehicleMaintenance"`);
  await db.execute(`DELETE FROM "VehicleMechanicalCheck"`);
  await db.execute(`DELETE FROM "VehicleChecklistItem"`);
  // Avant "Vehicle" : sans ce nettoyage, les assertions `COUNT(...) === 0` des
  // tests de connexion dépendent de l'ordre d'exécution des fichiers.
  await db.execute(`DELETE FROM "VehicleConnection"`);
  await db.execute(`DELETE FROM "BrandCredential"`);
  await db.execute(`DELETE FROM "Vehicle"`);
  await db.execute(`DELETE FROM "User"`);
  await db.execute(`DELETE FROM "Role"`);
  await db.execute(`DELETE FROM "MenuSetting"`);
}

// Create tables once on first import
let tablesCreated = false;
async function ensureTables() {
  if (!tablesCreated) {
    await createTables();
    tablesCreated = true;
  }
}

beforeEach(async () => {
  await ensureTables();
  await truncateTables();
});

afterAll(async () => {
  db.close();
  try {
    rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // best-effort cleanup
  }
});


export async function seedVehicle(overrides: Partial<{
  id: string;
  name: string;
  type: string;
  plate: string;
  status: string;
  mileage: number;
  fuelLevel: number;
  vin: string | null;
  parkingSpot: string | null;
  maxFuelCapacity: number | null;
  maxBatteryCapacityKwh: number | null;
  lastDesinfDate: string | null;
  nextDesinfMaxDate: string | null;
  firstRegistrationDate: string | null;
  revisionKmInterval: number | null;
  revisionYearInterval: number | null;
  desinfTracking: boolean | number;
  desinfIntervalMonths: number;
  desinfOnReturn: boolean | number;
  mechanicalCheckEnabled: boolean | number;
  qrToken: string | null;
  ulId: string | null;
}> = {}) {
  const v = {
    id: 'VL001',
    name: 'VL186',
    type: 'VL',
    plate: 'AB-123-CD',
    status: 'AVAILABLE',
    mileage: 10000,
    fuelLevel: 75,
    vin: null,
    parkingSpot: 'Baigneur',
    maxFuelCapacity: null,
    maxBatteryCapacityKwh: null,
    lastDesinfDate: null,
    nextDesinfMaxDate: null,
    firstRegistrationDate: null,
    revisionKmInterval: null,
    revisionYearInterval: null,
    desinfTracking: 0,
    desinfIntervalMonths: 3,
    desinfOnReturn: 0,
    mechanicalCheckEnabled: 0,
    qrToken: null,
    ulId: 'ul-paris-18',
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "Vehicle" (id, name, type, plate, status, mileage, fuelLevel, vin, parkingSpot, maxFuelCapacity, maxBatteryCapacityKwh, lastDesinfDate, nextDesinfMaxDate, firstRegistrationDate, revisionKmInterval, revisionYearInterval, desinfTracking, desinfIntervalMonths, desinfOnReturn, mechanicalCheckEnabled, qrToken, ulId)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [v.id, v.name, v.type, v.plate, v.status, v.mileage, v.fuelLevel, v.vin, v.parkingSpot, v.maxFuelCapacity, v.maxBatteryCapacityKwh, v.lastDesinfDate, v.nextDesinfMaxDate, v.firstRegistrationDate, v.revisionKmInterval, v.revisionYearInterval, v.desinfTracking ? 1 : 0, v.desinfIntervalMonths, v.desinfOnReturn ? 1 : 0, v.mechanicalCheckEnabled ? 1 : 0, v.qrToken, v.ulId],
  });
  return v;
}

export async function seedUser(overrides: Partial<{
  id: string;
  email: string;
  name: string;
  papiers_valides: number;
  last_validation: string | null;
  start_date_invalidation_process: string | null;
  validated_by: string | null;
  /**
   * Acceptés par commodité aux points d'appel mais **non persistés** :
   * la table "User" du schéma de test n'a pas de colonne `ulId`, et les rôles
   * passent par la table "UserRole" via `seedUserRole()`. Les déclarer ici évite
   * une erreur de typage tout en rendant explicite qu'ils sont ignorés.
   */
  ulId: string;
  roles: string[];
}> = {}) {
  const u = {
    id: 'user-driver',
    email: 'driver@test.com',
    name: 'Test Driver',
    papiers_valides: 1,
    last_validation: null,
    start_date_invalidation_process: null,
    validated_by: null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "User" (id, email, name, papiers_valides, last_validation, start_date_invalidation_process, validated_by) VALUES (?,?,?,?,?,?,?)`,
    args: [u.id, u.email, u.name, u.papiers_valides, u.last_validation, u.start_date_invalidation_process, u.validated_by],
  });
  return u;
}

export async function seedRoles(names: string[] = ['SUPER_ADMIN', 'ADMIN', 'PRESIDENT', 'TRESORIER', 'RESPO', 'CADRE', 'RESP_VEHICULE', 'RESP_UNIFORME', 'RESP_INVENTAIRE', 'RESP_MISSION', 'RESP_COMMUNICATION', 'CHVL', 'CHVPSP', 'INACTIF', 'CI/RPAPS']) {
  for (const name of names) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO "Role" (id, name) VALUES (?, ?)`,
      args: [name.toLowerCase().replace('/', '-'), name],
    });
  }
}

export async function seedMenuSettings(overrides: Partial<Record<string, string>> = {}) {
  const defaults: Record<string, string> = {
    stats: 'available',
    inventory: 'available',
    missions: 'available',
    ...overrides,
  };
  for (const [key, visibility] of Object.entries(defaults)) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO "MenuSetting" (menu_key, visibility) VALUES (?, ?)`,
      args: [key, visibility],
    });
  }
}

export async function seedUserRole(userId: string, roleName: string) {
  const roleRes = await db.execute({
    sql: `SELECT id FROM "Role" WHERE name = ?`,
    args: [roleName],
  });
  if (roleRes.rows.length > 0) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO "UserRole" (userId, roleId) VALUES (?, ?)`,
      args: [userId, roleRes.rows[0].id],
    });
  }
}

/**
 * Ligne "UserUL" (rattachement d'un utilisateur à une UL, avec ses rôles propres).
 *
 * `INSERT OR REPLACE` et non `INSERT OR IGNORE` : la clé primaire est (userId, ulId),
 * et plusieurs tests doivent REMPLACER les rôles d'une ligne déjà posée — un IGNORE
 * les laisserait silencieusement inchangés et rendrait les tests verts à tort.
 *
 * `roles` distingue `null` (colonne NULL) de `[]` (chaîne vide) : la cascade de
 * `resolveSessionRoles` se replie sur les rôles globaux dans les deux cas, et ce
 * comportement doit être testable explicitement.
 */
export async function seedUserUL(overrides: Partial<{
  userId: string;
  ulId: string;
  isHome: boolean;
  roles: string[] | null;
}> = {}) {
  const row = { userId: 'user-1', ulId: 'ul-paris-18', isHome: true, roles: null as string[] | null, ...overrides };
  await db.execute({
    sql: `INSERT OR REPLACE INTO "UserUL" (userId, ulId, is_home, roles) VALUES (?,?,?,?)`,
    args: [row.userId, row.ulId, row.isHome ? 1 : 0, row.roles === null ? null : row.roles.join(',')],
  });
  return row;
}

export async function seedTrip(overrides: Partial<{
  id: string;
  vehicleId: string;
  driverId: string;
  missionType: string;
  checkOutAt: string;
  conditionOut: string;
  mileageOut: number | null;
  fuelOut: number;
  checkInAt: string | null;
  conditionIn: string | null;
  secondDriverId: string | null;
  mileageIn: number | null;
  fuelIn: number | null;
  desinfResponsableId: string | null;
}> = {}) {
  const t = {
    id: 'trip-1',
    vehicleId: 'VL001',
    driverId: 'user-driver',
    missionType: 'Logistique',
    checkOutAt: new Date().toISOString(),
    conditionOut: 'BON',
    mileageOut: 10000,
    fuelOut: 75,
    checkInAt: null,
    conditionIn: null,
    secondDriverId: null,
    mileageIn: null,
    fuelIn: null,
    desinfResponsableId: null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "Trip" (
            id, vehicleId, driverId, missionType,
            checkOutAt, conditionOut, mileageOut, fuelOut,
            checkInAt, conditionIn, mileageIn, fuelIn, secondDriverId,
            desinfResponsableId
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [
      t.id, t.vehicleId, t.driverId, t.missionType,
      t.checkOutAt, t.conditionOut, t.mileageOut, t.fuelOut,
      t.checkInAt, t.conditionIn, t.mileageIn, t.fuelIn, t.secondDriverId,
      t.desinfResponsableId,
    ],
  });
  return t;
}

// ── Seed helpers pour le système d'inventaire ────────────────────────────────

export async function seedInvItem(overrides: Partial<{
  id: string;
  name: string;
  category: string | null;
  notes: string | null;
  quantity: number;
  minStock: number | null;
  stockId: string | null;
  ulId: string | null;
  orderedAt: string | null;
}> = {}) {
  const item = {
    id: 'inv-item-1',
    name: 'Article catalogue test',
    category: 'Test',
    notes: null,
    quantity: 0,
    minStock: null,
    stockId: null,
    ulId: 'ul-paris-18',
    orderedAt: null as string | null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvItem" (id, name, category, quantity, notes, minStock, stockId, ulId, orderedAt) VALUES (?,?,?,?,?,?,?,?,?)`,
    args: [item.id, item.name, item.category, item.quantity, item.notes, item.minStock, item.stockId, item.ulId, item.orderedAt],
  });
  return item;
}

export async function seedInvBatch(overrides: Partial<{
  id: string;
  itemId: string;
  quantity: number;
  expiryDate: string | null;
}> = {}) {
  const batch = {
    id: 'inv-batch-1',
    itemId: 'inv-item-1',
    quantity: 10,
    expiryDate: null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvBatch" (id, itemId, quantity, expiryDate) VALUES (?,?,?,?)`,
    args: [batch.id, batch.itemId, batch.quantity, batch.expiryDate],
  });
  return batch;
}

export async function seedInvLocation(overrides: Partial<{
  id: string;
  type: 'STOCK_CENTRAL' | 'PHARMA_TAMPON' | 'VEHICLE' | 'SAC';
  name: string;
  vehicleId: string | null;
  parentId: string | null;
  isSealed: number;
}> = {}) {
  const loc = {
    id: 'inv-loc-1',
    type: 'STOCK_CENTRAL' as const,
    name: 'Stock Central Test',
    vehicleId: null,
    parentId: null,
    isSealed: 0,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvLocation" (id, type, name, vehicleId, parentId, isSealed) VALUES (?,?,?,?,?,?)`,
    args: [loc.id, loc.type, loc.name, loc.vehicleId, loc.parentId, loc.isSealed],
  });
  return loc;
}

export async function seedBagTemplate(overrides: Partial<{
  id: string;
  name: string;
}> = {}) {
  const tpl = {
    id: 'bag-tpl-1',
    name: 'Modèle test',
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvBagTemplate" (id, name) VALUES (?, ?)`,
    args: [tpl.id, tpl.name],
  });
  return tpl;
}

export async function seedBagTemplateItem(overrides: Partial<{
  id: string;
  templateId: string;
  itemId: string;
  targetQty: number;
}> = {}) {
  const item = {
    id: 'bag-tpl-item-1',
    templateId: 'bag-tpl-1',
    itemId: 'inv-item-1',
    targetQty: 2,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvBagTemplateItem" (id, templateId, itemId, targetQty) VALUES (?, ?, ?, ?)`,
    args: [item.id, item.templateId, item.itemId, item.targetQty],
  });
  return item;
}

export async function seedInvStock(overrides: Partial<{
  id: string;
  locationId: string;
  itemId: string;
  quantity: number;
  status: string;
  expiryDate: string | null;
  criticalThreshold: number | null;
}> = {}) {
  const stock = {
    id: 'inv-stock-1',
    locationId: 'inv-loc-1',
    itemId: 'inv-item-1',
    quantity: 5,
    status: 'OK',
    expiryDate: null,
    criticalThreshold: null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "InvStock" (id, locationId, itemId, quantity, status, expiryDate, criticalThreshold) VALUES (?,?,?,?,?,?,?)`,
    args: [stock.id, stock.locationId, stock.itemId, stock.quantity, stock.status, stock.expiryDate, stock.criticalThreshold],
  });
  return stock;
}

export async function seedUniteLocale(overrides: Partial<{
  id: string;
  name: string;
  slug: string;
  dtId: string | null;
}> = {}) {
  const ul = {
    dtId: null as string | null,
    id: 'ul-paris-18',
    name: 'Paris 18',
    slug: 'paris-18',
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "UniteLocale" (id, name, slug, dtId) VALUES (?, ?, ?, ?)`,
    args: [ul.id, ul.name, ul.slug, ul.dtId],
  });
  return ul;
}

export async function seedDirectionTerritoriale(overrides: Partial<{
  id: string;
  name: string;
  slug: string;
}> = {}) {
  const dt = {
    id: 'dt-dt-75',
    name: 'DT 75',
    slug: 'dt-75',
    ...overrides,
  };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "DirectionTerritoriale" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)`,
    args: [dt.id, dt.name, dt.slug, new Date().toISOString()],
  });
  return dt;
}

/** Rattache une UL existante à la DT de ce nom (créée au besoin, id `dt-<slug>`). */
export async function attachUlToDt(ulId: string, dtName: string) {
  const slug = dtName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const id = `dt-${slug}`;
  await db.execute({
    sql: `INSERT OR IGNORE INTO "DirectionTerritoriale" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)`,
    args: [id, dtName, slug, new Date().toISOString()],
  });
  await db.execute({ sql: `UPDATE "UniteLocale" SET dtId = ? WHERE id = ?`, args: [id, ulId] });
  return id;
}

/** UL d'appui d'une DT (`ul-<dtId>`, cachée, porte les véhicules propres de la DT). */
export async function seedDtBackingUl(dtId = 'dt-dt-75', overrides: Partial<{ name: string; slug: string }> = {}) {
  const ul = { id: backingUlId(dtId), name: backingUlName(dtId), slug: backingUlSlug(dtId), ...overrides };
  await db.execute({
    sql: `INSERT OR IGNORE INTO "UniteLocale" (id, name, slug, dtId, isDtStructure) VALUES (?, ?, ?, ?, 1)`,
    args: [ul.id, ul.name, ul.slug, dtId],
  });
  return ul;
}

export async function seedChecklistItem(overrides: Partial<{
  id: string;
  vehicleId: string;
  label: string;
  type: 'checkout' | 'checkin';
  required: boolean;
  order: number;
}> = {}) {
  const item = {
    id: 'checklist-item-1',
    vehicleId: 'VL001',
    label: 'Pneus vérifiés',
    type: 'checkout' as const,
    required: false,
    order: 0,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "VehicleChecklistItem" (id, vehicleId, label, type, required, "order") VALUES (?,?,?,?,?,?)`,
    args: [item.id, item.vehicleId, item.label, item.type, item.required ? 1 : 0, item.order],
  });
  return item;
}

export async function seedIncident(overrides: Partial<{
  id: string;
  vehicleId: string;
  userId: string;
  tripId: string | null;
  type: 'ACCIDENT' | 'FLASH' | null;
  status: 'DRAFT' | 'SUBMITTED';
}> = {}) {
  const incident = {
    id: 'incident-1',
    vehicleId: 'VL001',
    userId: 'user-1',
    tripId: null,
    type: 'FLASH' as const,
    status: 'DRAFT' as const,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "IncidentReport" (id, vehicleId, userId, tripId, type, status) VALUES (?,?,?,?,?,?)`,
    args: [incident.id, incident.vehicleId, incident.userId, incident.tripId, incident.type, incident.status],
  });
  return incident;
}

export async function seedNotification(overrides: Partial<{
  id: string;
  userId: string;
  title: string;
  message: string;
  url: string | null;
  isRead: boolean;
  ulId: string;
}> = {}) {
  const notif = {
    id: 'notif-1',
    userId: 'user-1',
    title: 'Titre',
    message: 'Message',
    url: null,
    isRead: false,
    ulId: 'default',
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "Notification" (id, userId, title, message, url, isRead, ulId) VALUES (?,?,?,?,?,?,?)`,
    args: [notif.id, notif.userId, notif.title, notif.message, notif.url, notif.isRead ? 1 : 0, notif.ulId],
  });
  return notif;
}

export async function seedExpenseReport(overrides: Partial<{
  id: string;
  userId: string;
  submittedAt: string;
  status: string;
  imputation: string;
  total: number;
  items: { label: string; amount: number; budgetId?: string | null }[];
  ulId: string;
  validatedBy: string | null;
  missionName: string | null;
  missionDate: string | null;
  userSignature: string | null;
  validatorSignature: string | null;
  payerSignature: string | null;
  r2Key: string | null;
  signatureRevisions: string | null;
  validatedAt: string | null;
  paidAt: string | null;
  paidBy: string | null;
}> = {}) {
  const report = {
    id: 'expense-1',
    userId: 'user-1',
    submittedAt: new Date().toISOString(),
    status: 'soumis',
    imputation: 'DLUS',
    total: 42.5,
    items: [{ label: 'Péage', amount: 42.5 }] as { label: string; amount: number; budgetId?: string | null }[],
    ulId: 'ul-paris-18',
    validatedBy: null,
    // null par défaut : représente une note de frais créée avant l'ajout du champ mission.
    missionName: null as string | null,
    missionDate: null as string | null,
    // Scellement cryptographique : null par défaut = note antérieure à la feature.
    userSignature: null as string | null,
    validatorSignature: null as string | null,
    payerSignature: null as string | null,
    r2Key: null as string | null,
    signatureRevisions: null as string | null,
    validatedAt: null as string | null,
    paidAt: null as string | null,
    paidBy: null as string | null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "ExpenseReport" (id, userId, submittedAt, status, imputation, total, items, ulId, validatedBy, missionName, missionDate,
                                       userSignature, validatorSignature, payerSignature, r2Key, signatureRevisions, validatedAt, paidAt, paidBy)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [report.id, report.userId, report.submittedAt, report.status, report.imputation, report.total, JSON.stringify(report.items), report.ulId, report.validatedBy, report.missionName, report.missionDate,
           report.userSignature, report.validatorSignature, report.payerSignature, report.r2Key, report.signatureRevisions, report.validatedAt, report.paidAt, report.paidBy],
  });
  return report;
}

export async function seedExpenseBudget(overrides: Partial<{
  id: string;
  ulId: string;
  name: string;
  archived: boolean;
}> = {}) {
  const budget = {
    id: 'budget-1',
    ulId: 'ul-paris-18',
    name: 'Repas',
    archived: false,
    ...overrides,
  };
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO "ExpenseBudget" (id, ulId, name, archived, createdAt, updatedAt) VALUES (?,?,?,?,?,?)`,
    args: [budget.id, budget.ulId, budget.name, budget.archived ? 1 : 0, now, now],
  });
  return budget;
}

/**
 * Budgets actifs de référence, un par UL de fixture.
 *
 * `truncateTables()` vide `ExpenseBudget` avant chaque test : appeler
 * `seedExpenseBudgetFixtures()` dans le `beforeEach` d'une suite qui écrit des
 * notes de frais, puis rattacher chaque ligne au budget de l'UL de la note.
 */
export const EXPENSE_BUDGET_FIXTURES = {
  'ul-paris-18': 'budget-test-18',
  'ul-paris-17': 'budget-test-17',
} as const;

/** Sème un budget actif dans chaque UL de `EXPENSE_BUDGET_FIXTURES`. */
export async function seedExpenseBudgetFixtures() {
  for (const [ulId, id] of Object.entries(EXPENSE_BUDGET_FIXTURES)) {
    await seedExpenseBudget({ id, ulId, name: 'Repas' });
  }
  return EXPENSE_BUDGET_FIXTURES;
}

/**
 * Compte constructeur d'une UL. `passwordEncrypted` est passé tel quel : aux
 * tests de fournir un vrai chiffré (`encryptSecret`) quand ils en dépendent.
 */
export async function seedBrandCredential(overrides: Partial<{
  id: string;
  ulId: string;
  brand: string;
  login: string;
  passwordEncrypted: string;
}> = {}) {
  const c = {
    id: 'cred-renault-paris-18',
    ulId: 'ul-paris-18',
    brand: 'RENAULT',
    login: 'compte@myrenault.test',
    passwordEncrypted: 'iv:tag:cipher',
    ...overrides,
  };
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO "BrandCredential" (id, ulId, brand, login, passwordEncrypted, createdAt, updatedAt)
          VALUES (?,?,?,?,?,?,?)`,
    args: [c.id, c.ulId, c.brand, c.login, c.passwordEncrypted, now, now],
  });
  return c;
}

/** Connexion d'un véhicule à un compte constructeur. */
export async function seedVehicleConnection(overrides: Partial<{
  id: string;
  vehicleId: string;
  credentialId: string;
  brand: string;
  vin: string;
  status: string;
  lastError: string | null;
  lastCheckedAt: string | null;
}> = {}) {
  const vc = {
    id: 'vconn-1',
    vehicleId: 'VL001',
    credentialId: 'cred-renault-paris-18',
    brand: 'RENAULT',
    vin: 'VF1AB123456789012',
    status: 'CONNECTED',
    lastError: null,
    lastCheckedAt: null,
    ...overrides,
  };
  await db.execute({
    sql: `INSERT INTO "VehicleConnection" (id, vehicleId, credentialId, brand, vin, status, lastError, connectedAt, lastCheckedAt)
          VALUES (?,?,?,?,?,?,?,?,?)`,
    args: [vc.id, vc.vehicleId, vc.credentialId, vc.brand, vc.vin, vc.status, vc.lastError, new Date().toISOString(), vc.lastCheckedAt],
  });
  return vc;
}

export async function seedUniformItem(overrides: Partial<{
  id: string;
  ulId: string;
  name: string;
  archivedAt: string | null;
}> = {}) {
  const item = { id: 'uitem-polo', ulId: 'ul-paris-18', name: 'Polo', archivedAt: null as string | null, ...overrides };
  await db.execute({
    sql: `INSERT INTO "UniformItem" (id, ulId, name, archivedAt) VALUES (?, ?, ?, ?)`,
    args: [item.id, item.ulId, item.name, item.archivedAt],
  });
  return item;
}

export async function seedUniformSize(overrides: Partial<{
  id: string;
  itemId: string;
  label: string;
  quantity: number;
  archivedAt: string | null;
}> = {}) {
  const size = { id: 'usize-polo-m', itemId: 'uitem-polo', label: 'M', quantity: 3, archivedAt: null as string | null, ...overrides };
  await db.execute({
    sql: `INSERT INTO "UniformSize" (id, itemId, label, quantity, archivedAt) VALUES (?, ?, ?, ?, ?)`,
    args: [size.id, size.itemId, size.label, size.quantity, size.archivedAt],
  });
  return size;
}
