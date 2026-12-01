/**
 * Synchronisation du parc depuis l'onglet « Véhicules » de l'inventaire Excel DT75
 * (SPEC-vehicle-fleet-metadata, CAP-7 ; dt75-inventory-migration.md).
 *
 * Module PUR : aucune I/O (ni base, ni fichier). Il parse les lignes de l'onglet, puis
 * `buildSyncPlan` décide, à partir de l'état de la base, de tout ce qu'il faut écrire :
 * mises à jour des véhicules appariés par plaque, créations DT75 (et UL sur demande),
 * pré-attributions, amorçage CT / pollution — sans jamais écraser une donnée Martine plus
 * récente. `scripts/sync-vehicle-fleet-metadata.ts` lit, affiche et applique ce plan.
 *
 * Idempotence : `applyPlanToState(state, plan)` puis `buildSyncPlan` à nouveau donne un plan
 * sans écriture (`countWrites === 0`).
 */
import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';
import { addYears, ctCycleYears, defaultPollutionTracking, getCtSchedule, getPollutionSchedule, lastRecordDay } from '@/lib/maintenanceUtils';
import { isVpspVehicleType } from '@/lib/mission-types';
import { canonicalVehicleType, type InsuranceOption, type VehicleType } from '@/lib/vehicleTypes';
import { dtSlug } from '@/lib/dt/slug';

/** Origine des écritures (rapport et journal JSONL). */
export const SYNC_ORIGIN = 'migration:dt75-inventory';

/** Seul onglet lu dans le classeur. */
export const VEHICLES_SHEET_NAME = 'Véhicules';

/**
 * Retire de la feuille XML de l'onglet ce qui renvoie à d'autres parties du classeur (liens,
 * dessins, commentaires, tableaux) : seules les valeurs des cellules sont lues. Les éléments
 * à enfants (`<tableParts>…</tableParts>`, `<hyperlinks>…</hyperlinks>`) sont retirés en
 * entier, forme vide (`<tableParts/>`) comprise.
 */
export function stripSheetExtras(sheetXml: string): string {
    return sheetXml
        .replace(/<hyperlinks\b[^>]*\/>|<hyperlinks\b[\s\S]*?<\/hyperlinks>/, '')
        .replace(/<(drawing|legacyDrawing|legacyDrawingHF|picture)\b[^>]*\/>/g, '')
        .replace(/<tableParts\b[^>]*\/>|<tableParts\b[\s\S]*?<\/tableParts>/, '');
}

/** Colonnes `Vehicle` des stories 1–4 (mêmes définitions que `scripts/setup-dev.ts`). */
export const VEHICLE_SYNC_COLUMNS: ReadonlyArray<readonly [string, string]> = [
    ['brand', 'TEXT'],
    ['model', 'TEXT'],
    ['seats', 'INTEGER'],
    ['insurance', 'TEXT'],
    ['bausSerialNumber', 'TEXT'],
    ['pollutionTracking', 'INTEGER NOT NULL DEFAULT 0'],
    ['nextCtDateOverride', 'TEXT'],
    ['nextPollutionDateOverride', 'TEXT'],
    ['assignedUlId', 'TEXT REFERENCES "UniteLocale"("id") ON DELETE SET NULL'],
];

export const VEHICLE_ASSIGNED_UL_INDEX = 'idx_Vehicle_assignedUlId';
export const VEHICLE_ASSIGNED_UL_INDEX_DDL = `CREATE INDEX IF NOT EXISTS "${VEHICLE_ASSIGNED_UL_INDEX}" ON "Vehicle" ("assignedUlId")`;

/** Changement de plaque SIV connu : plaque Excel (normalisée) → ancienne plaque en base. */
export const PLATE_ALIASES: Readonly<Record<string, string>> = { HM954GS: '791RND75' };

/** Pré-attributions DT → UL posées à l'import (uniquement si `assignedUlId` est NULL). */
export const PRE_ASSIGNMENTS: ReadonlyArray<{ plateKey: string; ulCode: string }> = [
    { plateKey: 'FV107FA', ulCode: 'UL 15' }, // VPSP 753 → Paris 15
    { plateKey: 'GX236BL', ulCode: 'UL 07' }, // VPSP 754 → Paris 7
];

/** VIN atypiques connus du classeur : conservés tels quels, signalés pour vérification. */
export const KNOWN_VIN_ANOMALIES: Readonly<Record<string, string>> = {
    VR3UKZKXZPJ6S9944: 'contient un « S », probable faute de frappe pour « 5 »',
};

const ELECTRIC_MODEL_PATTERNS = [/\bE[\s-]?2008\b/, /\b4\s*E[\s-]?TECH\b/, /\bGOUPIL\b/];

// ── Normalisation ────────────────────────────────────────────────

/** Clé d'appariement d'une plaque : sans espaces ni tirets, majuscules. */
export function normalizePlate(plate: string | null | undefined): string {
    return String(plate ?? '').replace(/[\s-]/g, '').toUpperCase();
}

/**
 * Valeur de repli d'une formule d'export Google Sheets
 * (`IFERROR(__xludf.DUMMYFUNCTION("…"),"VL")` ou `…,45678)`) : le classeur DT75 en est fait, et
 * exceljs perd parfois la valeur en cache (`result: null`) — la valeur littérale de la formule
 * est alors la seule source. `null` pour toute autre formule.
 */
export function formulaFallback(formula: unknown): string | number | null {
    if (typeof formula !== 'string') return null;
    const m = /^IFERROR\(__xludf\.DUMMYFUNCTION\([\s\S]*\),\s*(?:"((?:[^"]|"")*)"|(-?\d+(?:\.\d+)?))\)\s*$/.exec(formula);
    if (!m) return null;
    if (m[1] !== undefined) return m[1].replace(/""/g, '"');
    return Number(m[2]);
}

/** Jour d'un numéro de série Excel (système 1900), `null` si hors bornes. */
export function excelSerialDay(serial: number): string | null {
    if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10);
}

/** Texte d'une cellule exceljs (texte riche, lien, formule), `null` si vide. */
export function cellText(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
    if (typeof value === 'string') {
        const t = value.trim().replace(/[ \t]+/g, ' ');
        return t === '' ? null : t;
    }
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (typeof value === 'object') {
        const o = value as Record<string, unknown>;
        if (Array.isArray(o.richText)) {
            return cellText((o.richText as Array<{ text?: unknown }>).map(r => String(r.text ?? '')).join(''));
        }
        if ('result' in o || 'formula' in o) {
            const fromResult = cellText(o.result);
            if (fromResult !== null) return fromResult;
            const fallback = formulaFallback(o.formula);
            return fallback === null ? null : cellText(fallback);
        }
        if ('text' in o) return cellText(o.text);
    }
    return null;
}

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const FR_DAY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function validDay(y: number, m: number, d: number): string | null {
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const t = new Date(`${iso}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Date d'une cellule (`Date` exceljs, `AAAA-MM-JJ` ou `JJ/MM/AAAA`), `null` sinon. */
export function cellDay(value: unknown): string | null {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
    if (value && typeof value === 'object' && ('result' in value || 'formula' in value)) {
        const o = value as Record<string, unknown>;
        const fromResult = cellDay(o.result);
        if (fromResult !== null) return fromResult;
        const fallback = formulaFallback(o.formula);
        if (typeof fallback === 'number') return excelSerialDay(fallback);
        return fallback === null ? null : cellDay(fallback);
    }
    const text = cellText(value);
    if (!text) return null;
    const iso = ISO_DAY_RE.exec(text);
    if (iso) return validDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const fr = FR_DAY_RE.exec(text);
    if (fr) return validDay(Number(fr[3]), Number(fr[2]), Number(fr[1]));
    return null;
}

/** Assurance : « Tous Risque(s) » → `Tous risques`, « Tiers » → `Tiers`, `N/A` ou vide → `null`. */
export function normalizeInsurance(value: string | null): InsuranceOption | null {
    const v = (value ?? '').trim().toLowerCase();
    if (v.startsWith('tous risque')) return 'Tous risques';
    if (v === 'tiers') return 'Tiers';
    return null;
}

/** Modèle identifié électrique (`E 2008`, `4 E-TECH`, `Goupil G4`). */
export function isElectricModel(brand: string | null, model: string | null): boolean {
    const text = `${brand ?? ''} ${model ?? ''}`.toUpperCase();
    return ELECTRIC_MODEL_PATTERNS.some(re => re.test(text));
}

/** Carburant d'un véhicule créé depuis l'Excel. */
export function fuelTypeForCreation(type: string | null, brand: string | null, model: string | null): string | null {
    if (canonicalVehicleType(type) === 'Remorque') return 'Non applicable';
    if (isElectricModel(brand, model)) return 'Électrique';
    return null;
}

/** Clé numérique d'un code ou nom d'UL : « UL 03-10 » → `3-10`, « Paris 15 » → `15`. */
export function ulKey(text: string | null | undefined): string | null {
    const numbers = String(text ?? '').match(/\d+/g);
    return numbers ? numbers.map(n => String(Number(n))).join('-') : null;
}

function normalizeHeader(value: unknown): string {
    return (cellText(value) ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

// ── Lecture de l'onglet ──────────────────────────────────────────

type Field =
    | 'entity' | 'plate' | 'name' | 'operational' | 'nextCt' | 'nextPollution' | 'brand' | 'model' | 'type'
    | 'firstRegistrationDate' | 'seats' | 'comment' | 'parkingSpot' | 'insurance' | 'baus' | 'vin';

/** Colonnes importées (les colonnes ignorées — Raison Indispo, Carte Grise, Nom synthétique, Instructions… — ne sont jamais lues). */
const HEADER_MATCHERS: ReadonlyArray<[Field, (h: string) => boolean]> = [
    ['entity', h => /\bdt\b/.test(h) && /\bul\b/.test(h)],
    ['plate', h => h.startsWith('immat')],
    ['name', h => h === 'indicatif'],
    ['operational', h => h.startsWith('operationnel')],
    ['nextCt', h => h.includes('controle technique')],
    ['nextPollution', h => h.includes('controle pollution')],
    ['brand', h => h === 'marque'],
    ['model', h => h === 'modele'],
    ['type', h => h === 'type'],
    ['firstRegistrationDate', h => h.includes('date de mec')],
    ['seats', h => h.includes('place') && !h.includes('stationnement')],
    ['comment', h => h.startsWith('commentaire')],
    ['parkingSpot', h => h.includes('stationnement')],
    ['insurance', h => h === 'assurance'],
    ['baus', h => h.includes('baus')],
    ['vin', h => h === 'vin'],
];

const REQUIRED_FIELDS: Field[] = ['entity', 'plate', 'name', 'type'];

export interface SheetRow {
    rowNumber: number;
    /** Valeurs des cellules, indexées par numéro de colonne (comme `row.values` d'exceljs). */
    cells: unknown[];
}

export type ExcelScope = { kind: 'DT' } | { kind: 'UL'; code: string; key: string };

export interface ExcelVehicle {
    row: number;
    entity: string;
    scope: ExcelScope;
    plate: string;
    plateKey: string;
    name: string;
    rawType: string | null;
    type: VehicleType | null;
    brand: string | null;
    model: string | null;
    firstRegistrationDate: string | null;
    seats: number | null;
    comment: string | null;
    parkingSpot: string | null;
    insurance: InsuranceOption | null;
    baus: string | null;
    vin: string | null;
    nextCt: string | null;
    nextPollution: string | null;
}

export interface SkippedRow {
    row: number;
    entity: string;
    plate: string;
    name: string;
    reason: string;
}

export interface ParsedSheet {
    vehicles: ExcelVehicle[];
    skipped: SkippedRow[];
    warnings: string[];
}

export const SKIP_NAT = 'Entité NAT (hors périmètre)';
export const SKIP_OUT_OF_FLEET = 'Sorti du parc auto';
export const SKIP_UL_NOT_IMPORTED = 'Véhicule d\'UL absent de la base (import non demandé : --import-ul)';

function parseScope(entity: string): ExcelScope | null {
    const compact = entity.toUpperCase().replace(/\s+/g, '');
    if (compact === 'DT75') return { kind: 'DT' };
    const ul = /^UL\s*([\d\s/-]+)$/i.exec(entity.trim());
    if (ul) {
        const key = ulKey(ul[1]);
        if (key) return { kind: 'UL', code: entity.trim().replace(/\s+/g, ' '), key };
    }
    return null;
}

/**
 * Parse l'onglet `Véhicules` : repère la ligne d'en-têtes (« Immat » et « Indicatif »)
 * parmi les premières lignes, puis lit chaque ligne. `NAT` et `Sorti du parc auto`
 * sont écartées ; les lignes vides sont ignorées sans bruit.
 */
export function parseVehiclesSheet(rows: SheetRow[]): ParsedSheet {
    const headerIndex = rows.slice(0, 20).findIndex(r => {
        const headers = r.cells.map(normalizeHeader);
        return headers.some(h => h.startsWith('immat')) && headers.includes('indicatif');
    });
    if (headerIndex === -1) throw new Error('En-têtes de l\'onglet Véhicules introuvables (colonnes « Immat » et « Indicatif »)');

    const columns = new Map<Field, number>();
    rows[headerIndex].cells.forEach((cell, col) => {
        const h = normalizeHeader(cell);
        if (!h) return;
        for (const [field, match] of HEADER_MATCHERS) {
            if (!columns.has(field) && match(h)) {
                columns.set(field, col);
                break;
            }
        }
    });
    const missing = REQUIRED_FIELDS.filter(f => !columns.has(f));
    if (missing.length > 0) throw new Error(`Colonnes obligatoires absentes de l'onglet Véhicules : ${missing.join(', ')}`);

    const vehicles: ExcelVehicle[] = [];
    const skipped: SkippedRow[] = [];
    const warnings: string[] = [];
    const raw = (r: SheetRow, f: Field): unknown => {
        const col = columns.get(f);
        return col === undefined ? null : r.cells[col];
    };
    const text = (r: SheetRow, f: Field) => cellText(raw(r, f));

    for (const r of rows.slice(headerIndex + 1)) {
        const entity = text(r, 'entity') ?? '';
        const plate = text(r, 'plate') ?? '';
        const name = text(r, 'name') ?? '';
        if (!entity && !plate && !name) continue;
        const base = { row: r.rowNumber, entity, plate, name };

        if (entity.toUpperCase() === 'NAT') {
            skipped.push({ ...base, reason: SKIP_NAT });
            continue;
        }
        if ((text(r, 'operational') ?? '').toLowerCase().includes('sorti du parc auto')) {
            skipped.push({ ...base, reason: SKIP_OUT_OF_FLEET });
            continue;
        }
        const scope = parseScope(entity);
        if (!scope) {
            skipped.push({ ...base, reason: `Entité inconnue « ${entity} »` });
            continue;
        }
        if (!plate) {
            skipped.push({ ...base, reason: 'Immatriculation absente' });
            continue;
        }
        if (!name) {
            skipped.push({ ...base, reason: 'Indicatif absent' });
            continue;
        }

        const rawType = text(r, 'type');
        const seatsText = text(r, 'seats');
        const seatsNum = seatsText === null ? null : Number(seatsText.replace(',', '.'));
        const seats = seatsNum !== null && Number.isInteger(seatsNum) && seatsNum >= 0 && seatsNum <= 99 ? seatsNum : null;
        if (seatsText !== null && seats === null) warnings.push(`Ligne ${r.rowNumber} (${name}) : nombre de places « ${seatsText} » illisible, ignoré`);
        const nextCtRaw = raw(r, 'nextCt');
        const nextCt = cellDay(nextCtRaw);
        if (cellText(nextCtRaw) && !nextCt) warnings.push(`Ligne ${r.rowNumber} (${name}) : date de prochain CT « ${cellText(nextCtRaw)} » illisible, ignorée`);
        const nextPollRaw = raw(r, 'nextPollution');
        const nextPollution = cellDay(nextPollRaw);
        if (cellText(nextPollRaw) && !nextPollution) warnings.push(`Ligne ${r.rowNumber} (${name}) : date de prochain contrôle pollution « ${cellText(nextPollRaw)} » illisible, ignorée`);

        vehicles.push({
            row: r.rowNumber,
            entity,
            scope,
            plate,
            plateKey: normalizePlate(plate),
            name,
            rawType,
            type: canonicalVehicleType(rawType),
            brand: text(r, 'brand'),
            model: text(r, 'model'),
            firstRegistrationDate: cellDay(raw(r, 'firstRegistrationDate')),
            seats,
            comment: text(r, 'comment'),
            parkingSpot: text(r, 'parkingSpot'),
            insurance: normalizeInsurance(text(r, 'insurance')),
            baus: text(r, 'baus'),
            vin: text(r, 'vin'),
            nextCt,
            nextPollution,
        });
    }
    return { vehicles, skipped, warnings };
}

// ── État de la base ──────────────────────────────────────────────

export interface SyncRecord {
    date: string;
    type: string;
}

export interface DbVehicle {
    id: string;
    name: string;
    plate: string | null;
    type: string | null;
    ulId: string | null;
    assignedUlId: string | null;
    notes: string | null;
    parkingSpot: string | null;
    brand: string | null;
    model: string | null;
    seats: number | null;
    insurance: string | null;
    bausSerialNumber: string | null;
    vin: string | null;
    firstRegistrationDate: string | null;
    fuelType: string | null;
    pollutionTracking: boolean;
    nextCtDateOverride: string | null;
    nextPollutionDateOverride: string | null;
    records: SyncRecord[];
}

export interface UlRow {
    id: string;
    name: string;
    slug: string;
    dtId: string | null;
    isDtStructure: boolean;
}

export interface DtRow {
    id: string;
    name: string;
    slug: string;
}

export interface DbState {
    vehicles: DbVehicle[];
    uls: UlRow[];
    dt75: { id: string; name: string; backingUlId: string };
    missingColumns: string[];
    missingIndex: boolean;
}

/** DT de Paris : nom ou slug désignant « 75 » ou « Paris ». `null` si aucune ou plusieurs. */
export function findDt75(dts: DtRow[]): DtRow | null {
    const matches = dts.filter(d => {
        const s = `${dtSlug(d.name)}-${d.slug}`;
        return /(^|-)75($|-)/.test(s) || /(^|-)paris($|-)/.test(s);
    });
    return matches.length === 1 ? matches[0] : null;
}

/**
 * UL réelle (`isDtStructure = 0`) désignée par un code Excel (« UL 15 », « UL 01-02 »),
 * comparée par clé numérique au nom ou au slug, cherchée UNIQUEMENT parmi les UL réelles de
 * la DT (`dtId`) : jamais une UL d'une autre DT.
 */
export function resolveUlCode(code: string, uls: UlRow[], dtId: string): { ul: UlRow | null; ambiguous: boolean } {
    const key = ulKey(code);
    if (!key) return { ul: null, ambiguous: false };
    const found = uls.filter(u => !u.isDtStructure && u.dtId === dtId && (ulKey(u.name) === key || ulKey(u.slug) === key));
    if (found.length === 1) return { ul: found[0], ambiguous: false };
    return { ul: null, ambiguous: found.length > 1 };
}

// ── Plan ─────────────────────────────────────────────────────────

export interface VehicleSet {
    name?: string;
    plate?: string;
    type?: string;
    brand?: string;
    model?: string;
    firstRegistrationDate?: string;
    seats?: number;
    insurance?: string;
    bausSerialNumber?: string | null;
    vin?: string;
    notes?: string;
    parkingSpot?: string;
}

export interface VehicleUpdate {
    vehicleId: string;
    name: string;
    plate: string | null;
    set: VehicleSet;
    changes: string[];
    rename?: { from: string; to: string };
}

export interface NewVehicle {
    id: string;
    name: string;
    type: VehicleType;
    plate: string;
    ulId: string;
    ulLabel: string;
    brand: string | null;
    model: string | null;
    firstRegistrationDate: string | null;
    seats: number | null;
    insurance: InsuranceOption | null;
    bausSerialNumber: string | null;
    vin: string | null;
    notes: string | null;
    parkingSpot: string | null;
    fuelType: string | null;
    pollutionTracking: boolean;
}

export interface Assignment {
    vehicleId: string;
    name: string;
    plate: string;
    ulId: string;
    ulName: string;
}

export type SeedKind = 'CT_RECORD' | 'CT_OVERRIDE' | 'POLLUTION_TRACKING' | 'POLLUTION_OVERRIDE';

export interface Seed {
    vehicleId: string;
    name: string;
    plate: string;
    kind: SeedKind;
    /** CT_RECORD : date du passage ; *_OVERRIDE : date posée (`null` = retour au calcul). */
    date: string | null;
    /** POLLUTION_TRACKING : valeur posée. */
    enabled?: boolean;
}

export interface Preserved {
    name: string;
    plate: string;
    control: 'CT' | 'POLLUTION';
    martineDate: string;
    excelDate: string;
}

export interface SyncPlan {
    schema: { missingColumns: string[]; missingIndex: boolean };
    updates: VehicleUpdate[];
    creates: NewVehicle[];
    assignments: Assignment[];
    seeds: Seed[];
    preserved: Preserved[];
    skipped: SkippedRow[];
    warnings: string[];
    notices: string[];
}

export interface SyncOptions {
    /** UL dont les véhicules manquants sont importés : `'all'`, une liste de codes, ou rien. */
    importUl: 'all' | string[] | null;
    /** Jour courant `AAAA-MM-JJ` (Europe/Paris). */
    today: string;
    /** Générateur d'identifiant des véhicules créés. */
    newId: () => string;
}

/** Nombre d'écritures du plan (colonnes, index, véhicules, attributions, amorçages). */
export function countWrites(plan: SyncPlan): number {
    return plan.schema.missingColumns.length + (plan.schema.missingIndex ? 1 : 0)
        + plan.updates.length + plan.creates.length + plan.assignments.length + plan.seeds.length;
}

function day(d: Date | null): string | null {
    return d ? d.toISOString().slice(0, 10) : null;
}

const ISO_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function asRecords(vehicleId: string, records: SyncRecord[]): MaintenanceRecord[] {
    return records
        .filter(r => r.type === 'CT' || r.type === 'CT_REVISION' || r.type === 'POLLUTION' || r.type === 'REVISION')
        .map((r, i) => ({ id: `r${i}`, vehicleId, date: r.date, type: r.type as MaintenanceRecord['type'], mileage: null, createdAt: r.date }));
}

/** Dernier jour de passage parmi les types donnés (règle de `maintenanceUtils`). */
function lastDay(vehicleId: string, records: SyncRecord[], types: MaintenanceRecord['type'][]): string | null {
    return lastRecordDay(asRecords(vehicleId, records), types);
}

export interface ControlState {
    vehicleId: string;
    name: string;
    plate: string;
    type: string | null;
    firstRegistrationDate: string | null;
    records: SyncRecord[];
    ctOverride: string | null;
    pollOverride: string | null;
    pollutionTracking: boolean;
    /** Véhicule créé par ce plan : aucune donnée Martine à protéger. */
    isNew: boolean;
}

export interface ControlOutcome {
    seeds: Seed[];
    preserved: Preserved[];
    warnings: string[];
    notices: string[];
}

/**
 * Amorçage CT (dt75-inventory-migration § 4) depuis la date « Prochain Controle Technique ».
 * Mute `state` (passage ajouté, surcharge posée) pour l'évaluation pollution qui suit.
 */
export function planCtSeed(state: ControlState, excelCt: string | null, today: string): ControlOutcome {
    const out: ControlOutcome = { seeds: [], preserved: [], warnings: [], notices: [] };
    const cycles = ctCycleYears(state.type);
    if (!excelCt || !cycles) return out;
    const { next: cycle, first: initial } = cycles;
    const seed = (kind: SeedKind, date: string | null) => out.seeds.push({ vehicleId: state.vehicleId, name: state.name, plate: state.plate, kind, date });

    const current = day(getCtSchedule(
        { type: state.type ?? '', firstRegistrationDate: state.firstRegistrationDate, nextCtDateOverride: state.ctOverride },
        asRecords(state.vehicleId, state.records),
    ).date);
    if (current === excelCt) return out;

    const lastCt = lastDay(state.vehicleId, state.records, ['CT', 'CT_REVISION']);
    const candidate = addYears(excelCt, -cycle);
    const mec = state.firstRegistrationDate && ISO_ONLY_RE.test(state.firstRegistrationDate) ? state.firstRegistrationDate : null;
    // Véhicule neuf : le passage rétrocalculé précéderait le premier CT dû depuis la MEC.
    const isFresh = mec !== null && candidate < addYears(mec, initial);

    const hasMartineData = !state.isNew && (state.ctOverride !== null || lastCt !== null);
    if (hasMartineData && ((current !== null && current > excelCt) || (!isFresh && lastCt !== null && lastCt > candidate))) {
        out.preserved.push({ name: state.name, plate: state.plate, control: 'CT', martineDate: current ?? lastCt ?? '', excelDate: excelCt });
        return out;
    }

    if (isFresh) {
        const desired = excelCt === addYears(mec, initial) ? null : excelCt;
        if (state.ctOverride !== desired) {
            seed('CT_OVERRIDE', desired);
            state.ctOverride = desired;
        }
        return out;
    }
    if (candidate <= today) {
        if (!state.records.some(r => (r.type === 'CT' || r.type === 'CT_REVISION') && r.date.slice(0, 10) === candidate)) {
            seed('CT_RECORD', candidate);
            state.records = [...state.records, { date: candidate, type: 'CT' }];
        }
        // Comme l'ajout d'un passage CT dans l'appli : la surcharge CT s'efface.
        if (state.ctOverride !== null) {
            seed('CT_OVERRIDE', null);
            state.ctOverride = null;
        }
        return out;
    }
    out.warnings.push(`${state.name} (${state.plate}) : CT Excel ${excelCt} aberrant (passage rétrocalculé ${candidate} dans le futur) — surcharge manuelle posée, aucun passage inséré`);
    if (state.ctOverride !== excelCt) {
        seed('CT_OVERRIDE', excelCt);
        state.ctOverride = excelCt;
    }
    return out;
}

/**
 * Amorçage contrôle pollution (§ 4) après l'amorçage CT : une date Excel force le suivi ;
 * calcul égal → rien ; calcul différent → surcharge, sauf donnée Martine plus récente.
 */
export function planPollutionSeed(state: ControlState, excelPollution: string | null, original: { records: SyncRecord[]; pollOverride: string | null }): ControlOutcome {
    const out: ControlOutcome = { seeds: [], preserved: [], warnings: [], notices: [] };
    if (canonicalVehicleType(state.type) === 'Remorque' || !excelPollution) return out;
    const seed = (kind: SeedKind, date: string | null, enabled?: boolean) =>
        out.seeds.push({ vehicleId: state.vehicleId, name: state.name, plate: state.plate, kind, date, ...(enabled === undefined ? {} : { enabled }) });

    if (!state.pollutionTracking) {
        seed('POLLUTION_TRACKING', null, true);
        state.pollutionTracking = true;
    }
    const current = day(getPollutionSchedule(
        {
            type: state.type ?? '',
            firstRegistrationDate: state.firstRegistrationDate,
            nextCtDateOverride: state.ctOverride,
            pollutionTracking: true,
            nextPollutionDateOverride: state.pollOverride,
        },
        asRecords(state.vehicleId, state.records),
    ).date);
    if (current === excelPollution) return out;

    const isVpsp = canonicalVehicleType(state.type) === 'VPSP' || isVpspVehicleType(state.type);
    const hasMartineData = !state.isNew && (
        original.pollOverride !== null
        || lastDay(state.vehicleId, original.records, isVpsp ? ['POLLUTION', 'CT', 'CT_REVISION'] : ['POLLUTION']) !== null
    );
    if (hasMartineData && current !== null && current > excelPollution) {
        out.preserved.push({ name: state.name, plate: state.plate, control: 'POLLUTION', martineDate: current, excelDate: excelPollution });
        return out;
    }
    seed('POLLUTION_OVERRIDE', excelPollution);
    state.pollOverride = excelPollution;
    out.notices.push(`${state.name} (${state.plate}) : contrôle pollution ${excelPollution} (calcul : ${current ?? 'aucun'}) posé en surcharge manuelle`);
    return out;
}

const PRESERVE_FIELDS = ['brand', 'model', 'firstRegistrationDate', 'seats', 'insurance'] as const;

interface NameEntry {
    id: string;
    current: string | null;
    intended: string | null;
}

/** Résout les renommages et créations : un nom pris (casse ignorée) par un autre véhicule bloque. */
function resolveNames(entries: NameEntry[]): Set<string> {
    const blocked = new Set<string>();
    const finalName = (e: NameEntry) => (e.intended !== null && !blocked.has(e.id) ? e.intended : e.current);
    for (let changed = true; changed;) {
        changed = false;
        const owners = new Map<string, Set<string>>();
        for (const e of entries) {
            const n = finalName(e);
            if (n === null) continue;
            const k = n.toUpperCase();
            if (!owners.has(k)) owners.set(k, new Set());
            owners.get(k)!.add(e.id);
        }
        for (const e of entries) {
            if (e.intended === null || blocked.has(e.id)) continue;
            const others = [...(owners.get(e.intended.toUpperCase()) ?? [])].filter(id => id !== e.id);
            if (others.length > 0) {
                blocked.add(e.id);
                changed = true;
            }
        }
    }
    return blocked;
}

function wantsUl(options: SyncOptions, key: string): boolean {
    if (options.importUl === 'all') return true;
    return (options.importUl ?? []).some(code => ulKey(code) === key);
}

/**
 * Plan complet de synchronisation. N'écrit rien : décrit les colonnes à ajouter, les mises à
 * jour, créations, attributions, amorçages, les données Martine conservées, les lignes
 * ignorées et les avertissements.
 */
export function buildSyncPlan(sheet: ParsedSheet, state: DbState, options: SyncOptions): SyncPlan {
    const plan: SyncPlan = {
        schema: { missingColumns: [...state.missingColumns], missingIndex: state.missingIndex },
        updates: [],
        creates: [],
        assignments: [],
        seeds: [],
        preserved: [],
        skipped: [...sheet.skipped],
        warnings: [...sheet.warnings],
        notices: [],
    };
    const backingId = state.dt75.backingUlId;

    const byPlate = new Map<string, DbVehicle[]>();
    for (const v of state.vehicles) {
        const k = normalizePlate(v.plate);
        if (!k) continue;
        if (!byPlate.has(k)) byPlate.set(k, []);
        byPlate.get(k)!.push(v);
    }
    const excludedKeys = new Set(sheet.skipped.map(s => normalizePlate(s.plate)).filter(Boolean));

    // 1. Décision par ligne : appariement, création ou ligne ignorée.
    type Decision =
        | { kind: 'match'; xv: ExcelVehicle; v: DbVehicle; viaAlias: boolean }
        | { kind: 'create'; xv: ExcelVehicle; id: string; ulId: string; ulLabel: string };
    const decisions: Decision[] = [];
    const seen = new Set<string>();
    const matchedIds = new Set<string>();
    for (const xv of sheet.vehicles) {
        if (seen.has(xv.plateKey)) {
            plan.warnings.push(`Ligne ${xv.row} (${xv.name}) : immatriculation ${xv.plate} en double dans l'Excel, ligne ignorée`);
            continue;
        }
        seen.add(xv.plateKey);
        let candidates = byPlate.get(xv.plateKey) ?? [];
        let viaAlias = false;
        if (candidates.length === 0 && PLATE_ALIASES[xv.plateKey]) {
            candidates = byPlate.get(PLATE_ALIASES[xv.plateKey]) ?? [];
            viaAlias = candidates.length > 0;
        }
        if (candidates.length > 1) {
            plan.warnings.push(`${xv.name} (${xv.plate}) : ${candidates.length} véhicules en base portent cette plaque (${candidates.map(c => c.name).join(', ')}), ligne ignorée`);
            continue;
        }
        if (candidates.length === 1) {
            if (matchedIds.has(candidates[0].id)) {
                plan.warnings.push(`${xv.name} (${xv.plate}) : véhicule ${candidates[0].name} déjà apparié à une autre ligne, ligne ignorée`);
                continue;
            }
            matchedIds.add(candidates[0].id);
            decisions.push({ kind: 'match', xv, v: candidates[0], viaAlias });
            continue;
        }
        if (xv.scope.kind === 'UL' && !wantsUl(options, xv.scope.key)) {
            plan.skipped.push({ row: xv.row, entity: xv.entity, plate: xv.plate, name: xv.name, reason: SKIP_UL_NOT_IMPORTED });
            continue;
        }
        if (!xv.type) {
            plan.warnings.push(`${xv.name} (${xv.plate}) : type « ${xv.rawType ?? ''} » hors liste, véhicule non créé`);
            continue;
        }
        if (xv.scope.kind === 'DT') {
            decisions.push({ kind: 'create', xv, id: options.newId(), ulId: backingId, ulLabel: state.dt75.name });
            continue;
        }
        const { ul, ambiguous } = resolveUlCode(xv.scope.code, state.uls, state.dt75.id);
        if (!ul) {
            plan.warnings.push(`${xv.entity} : UL ${ambiguous ? 'ambiguë' : 'introuvable'} en base, ${xv.name} (${xv.plate}) non importé`);
            continue;
        }
        decisions.push({ kind: 'create', xv, id: options.newId(), ulId: ul.id, ulLabel: ul.name });
    }

    // 2. Noms : renommages et créations sans collision (insensible à la casse).
    const nameEntries: NameEntry[] = state.vehicles.map(v => {
        const d = decisions.find(x => x.kind === 'match' && x.v.id === v.id);
        const intended = d && d.xv.name !== v.name ? d.xv.name : null;
        return { id: v.id, current: v.name, intended };
    });
    for (const d of decisions) if (d.kind === 'create') nameEntries.push({ id: d.id, current: null, intended: d.xv.name });
    const blocked = resolveNames(nameEntries);

    const createdByPlate = new Map<string, NewVehicle>();
    const finalByPlate = new Map<string, { id: string; name: string; plate: string; ulId: string | null; assignedUlId: string | null }>();

    // 3. Mises à jour, créations, amorçages.
    for (const d of decisions) {
        const xv = d.xv;
        if (d.kind === 'create') {
            if (blocked.has(d.id)) {
                plan.warnings.push(`${xv.name} (${xv.plate}) : indicatif déjà porté par un autre véhicule, véhicule non créé`);
                continue;
            }
            const fuelType = fuelTypeForCreation(xv.type, xv.brand, xv.model);
            const isTrailer = xv.type === 'Remorque';
            const nv: NewVehicle = {
                id: d.id,
                name: xv.name,
                type: xv.type!,
                plate: xv.plate,
                ulId: d.ulId,
                ulLabel: d.ulLabel,
                brand: xv.brand,
                model: xv.model,
                firstRegistrationDate: xv.firstRegistrationDate,
                seats: xv.seats,
                insurance: xv.insurance,
                bausSerialNumber: xv.type === 'VPSP' ? xv.baus : null,
                vin: xv.vin,
                notes: xv.comment,
                parkingSpot: xv.parkingSpot,
                fuelType,
                pollutionTracking: !isTrailer && (defaultPollutionTracking(xv.type, fuelType) || xv.nextPollution !== null),
            };
            plan.creates.push(nv);
            createdByPlate.set(xv.plateKey, nv);
            finalByPlate.set(xv.plateKey, { id: nv.id, name: nv.name, plate: nv.plate, ulId: nv.ulId, assignedUlId: null });
            const cs: ControlState = {
                vehicleId: nv.id, name: nv.name, plate: nv.plate, type: nv.type, firstRegistrationDate: nv.firstRegistrationDate,
                records: [], ctOverride: null, pollOverride: null, pollutionTracking: nv.pollutionTracking, isNew: true,
            };
            mergeOutcome(plan, planCtSeed(cs, xv.nextCt, options.today));
            mergeOutcome(plan, planPollutionSeed(cs, xv.nextPollution, { records: [], pollOverride: null }));
            continue;
        }

        const v = d.v;
        const set: VehicleSet = {};
        const changes: string[] = [];
        let rename: VehicleUpdate['rename'];
        if (normalizePlate(v.plate) !== xv.plateKey) {
            set.plate = xv.plate;
            changes.push(`plaque ${v.plate ?? '—'} → ${xv.plate}${d.viaAlias ? ' (changement de plaque SIV)' : ''}`);
        }
        let finalName = v.name;
        if (xv.name !== v.name) {
            if (blocked.has(v.id)) {
                plan.warnings.push(`${v.name} (${xv.plate}) : renommage en « ${xv.name} » impossible, indicatif déjà porté par un autre véhicule`);
            } else {
                set.name = xv.name;
                rename = { from: v.name, to: xv.name };
                finalName = xv.name;
                changes.push(`indicatif « ${v.name} » → « ${xv.name} »`);
            }
        }
        let finalType = v.type;
        if (xv.type) {
            if (xv.type !== v.type) {
                set.type = xv.type;
                changes.push(`type ${v.type ?? '—'} → ${xv.type}`);
            }
            finalType = xv.type;
        } else {
            if (xv.rawType) plan.warnings.push(`${finalName} (${xv.plate}) : type Excel « ${xv.rawType} » hors liste, type conservé`);
            const canonical = canonicalVehicleType(v.type);
            if (canonical && canonical !== v.type) {
                set.type = canonical;
                finalType = canonical;
                changes.push(`type ${v.type} → ${canonical}`);
            } else if (!canonical) {
                plan.warnings.push(`${finalName} (${xv.plate}) : type « ${v.type ?? ''} » hors liste en base, à corriger à la main`);
            }
        }
        const excelValues: Record<(typeof PRESERVE_FIELDS)[number], string | number | null> = {
            brand: xv.brand, model: xv.model, firstRegistrationDate: xv.firstRegistrationDate, seats: xv.seats, insurance: xv.insurance,
        };
        for (const field of PRESERVE_FIELDS) {
            const value = excelValues[field];
            if (value !== null && value !== v[field]) {
                (set as Record<string, unknown>)[field] = value;
                changes.push(`${field} ${v[field] ?? '—'} → ${value}`);
            }
        }
        // VIN : clé de la connexion constructeur (/api/renault/[vin]) — renseigné seulement s'il est vide.
        if (xv.vin !== null) {
            if (!(v.vin ?? '').trim()) {
                set.vin = xv.vin;
                changes.push(`vin → ${xv.vin}`);
            } else if (v.vin!.trim().toUpperCase() !== xv.vin.toUpperCase()) {
                plan.warnings.push(`${finalName} (${xv.plate}) : VIN en base ${v.vin} différent du VIN Excel ${xv.vin} — VIN en base conservé`);
            }
        }
        const finalIsVpsp = canonicalVehicleType(finalType) === 'VPSP' || isVpspVehicleType(finalType);
        if (finalIsVpsp) {
            if (xv.baus !== null && xv.baus !== v.bausSerialNumber) {
                set.bausSerialNumber = xv.baus;
                changes.push(`bausSerialNumber ${v.bausSerialNumber ?? '—'} → ${xv.baus}`);
            }
        } else if (set.type !== undefined && v.bausSerialNumber !== null) {
            set.bausSerialNumber = null;
            changes.push('bausSerialNumber effacé (type non VPSP)');
        }
        if (xv.comment && !(v.notes ?? '').includes(xv.comment)) {
            set.notes = (v.notes ?? '').trim() ? `${v.notes}\n\n${xv.comment}` : xv.comment;
            changes.push('commentaire Excel ajouté aux notes');
        }
        if (xv.parkingSpot && !(v.parkingSpot ?? '').trim()) {
            set.parkingSpot = xv.parkingSpot;
            changes.push(`stationnement → ${xv.parkingSpot}`);
        }
        if (changes.length > 0) {
            plan.updates.push({ vehicleId: v.id, name: finalName, plate: v.plate, set, changes, ...(rename ? { rename } : {}) });
        }
        finalByPlate.set(xv.plateKey, { id: v.id, name: finalName, plate: set.plate ?? v.plate ?? xv.plate, ulId: v.ulId, assignedUlId: v.assignedUlId });

        const cs: ControlState = {
            vehicleId: v.id,
            name: finalName,
            plate: xv.plate,
            type: finalType,
            firstRegistrationDate: set.firstRegistrationDate ?? v.firstRegistrationDate,
            records: [...v.records],
            ctOverride: v.nextCtDateOverride,
            pollOverride: v.nextPollutionDateOverride,
            pollutionTracking: v.pollutionTracking,
            isNew: false,
        };
        // Remorque : jamais de suivi pollution (même règle que l'API sur un changement de type).
        if (canonicalVehicleType(finalType) === 'Remorque' && v.pollutionTracking && set.type !== undefined) {
            plan.seeds.push({ vehicleId: v.id, name: finalName, plate: xv.plate, kind: 'POLLUTION_TRACKING', date: null, enabled: false });
        }
        mergeOutcome(plan, planCtSeed(cs, xv.nextCt, options.today));
        mergeOutcome(plan, planPollutionSeed(cs, xv.nextPollution, { records: v.records, pollOverride: v.nextPollutionDateOverride }));
    }

    // 4. Types des véhicules non appariés : graphie canonique, sinon signalés.
    for (const v of state.vehicles) {
        if (matchedIds.has(v.id) || excludedKeys.has(normalizePlate(v.plate))) continue;
        const canonical = canonicalVehicleType(v.type);
        if (canonical && canonical !== v.type) {
            plan.updates.push({ vehicleId: v.id, name: v.name, plate: v.plate, set: { type: canonical }, changes: [`type ${v.type} → ${canonical}`] });
        } else if (!canonical) {
            plan.warnings.push(`${v.name} (${v.plate ?? '—'}) : type « ${v.type ?? ''} » hors liste en base, à corriger à la main`);
        }
    }

    // 5. Pré-attributions DT → UL.
    for (const pa of PRE_ASSIGNMENTS) {
        const target = finalByPlate.get(pa.plateKey);
        if (!target) continue;
        if (target.ulId !== backingId) {
            plan.notices.push(`${target.name} (${target.plate}) : n'est pas un véhicule de la DT, pré-attribution ${pa.ulCode} non posée`);
            continue;
        }
        const { ul } = resolveUlCode(pa.ulCode, state.uls, state.dt75.id);
        if (!ul) {
            plan.warnings.push(`${target.name} (${target.plate}) : UL cible ${pa.ulCode} introuvable, pré-attribution non posée`);
            continue;
        }
        if (target.assignedUlId === null) {
            plan.assignments.push({ vehicleId: target.id, name: target.name, plate: target.plate, ulId: ul.id, ulName: ul.name });
        } else if (target.assignedUlId !== ul.id) {
            const current = state.uls.find(u => u.id === target.assignedUlId)?.name ?? target.assignedUlId;
            plan.notices.push(`${target.name} (${target.plate}) : déjà attribué à ${current}, attribution conservée (pré-attribution ${ul.name} ignorée)`);
        }
    }

    // 6. Anomalies du classeur : BAUS en double, VIN atypiques, adresse dans les commentaires.
    const bausOwners = new Map<string, string[]>();
    for (const xv of sheet.vehicles) {
        if (!xv.baus || xv.type !== 'VPSP') continue;
        const k = xv.baus.toUpperCase();
        if (!bausOwners.has(k)) bausOwners.set(k, []);
        bausOwners.get(k)!.push(xv.name);
    }
    for (const [baus, names] of bausOwners) {
        if (names.length > 1) plan.warnings.push(`N° Série BAUS ${baus} porté par ${names.length} VPSP (${names.join(', ')}) : à vérifier`);
    }
    for (const xv of sheet.vehicles) {
        if (!xv.vin) continue;
        const known = KNOWN_VIN_ANOMALIES[xv.vin.toUpperCase()];
        if (known) plan.warnings.push(`${xv.name} (${xv.plate}) : VIN ${xv.vin} ${known} — conservé tel quel`);
        else if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(xv.vin)) plan.warnings.push(`${xv.name} (${xv.plate}) : VIN ${xv.vin} atypique — conservé tel quel`);
        if (xv.comment && /\b\d{5}\b/.test(xv.comment)) {
            plan.notices.push(`${xv.name} (${xv.plate}) : le commentaire ressemble à une adresse, versé dans les notes (à déplacer vers le stationnement si besoin)`);
        }
    }
    return plan;
}

function mergeOutcome(plan: SyncPlan, out: ControlOutcome): void {
    plan.seeds.push(...out.seeds);
    plan.preserved.push(...out.preserved);
    plan.warnings.push(...out.warnings);
    plan.notices.push(...out.notices);
}

/** État de la base après application du plan (pour vérifier l'idempotence sans base). */
export function applyPlanToState(state: DbState, plan: SyncPlan): DbState {
    const vehicles = state.vehicles.map(v => ({ ...v, records: [...v.records] }));
    const byId = new Map(vehicles.map(v => [v.id, v]));
    for (const u of plan.updates) {
        const v = byId.get(u.vehicleId);
        if (v) Object.assign(v, u.set);
    }
    for (const c of plan.creates) {
        const v: DbVehicle = {
            id: c.id, name: c.name, plate: c.plate, type: c.type, ulId: c.ulId, assignedUlId: null, notes: c.notes,
            parkingSpot: c.parkingSpot, brand: c.brand, model: c.model, seats: c.seats, insurance: c.insurance,
            bausSerialNumber: c.bausSerialNumber, vin: c.vin, firstRegistrationDate: c.firstRegistrationDate,
            fuelType: c.fuelType, pollutionTracking: c.pollutionTracking, nextCtDateOverride: null,
            nextPollutionDateOverride: null, records: [],
        };
        vehicles.push(v);
        byId.set(v.id, v);
    }
    for (const a of plan.assignments) {
        const v = byId.get(a.vehicleId);
        if (v) v.assignedUlId = a.ulId;
    }
    for (const s of plan.seeds) {
        const v = byId.get(s.vehicleId);
        if (!v) continue;
        if (s.kind === 'CT_RECORD' && s.date) v.records.push({ date: s.date, type: 'CT' });
        if (s.kind === 'CT_OVERRIDE') v.nextCtDateOverride = s.date;
        if (s.kind === 'POLLUTION_OVERRIDE') v.nextPollutionDateOverride = s.date;
        if (s.kind === 'POLLUTION_TRACKING') v.pollutionTracking = s.enabled ?? true;
    }
    return { ...state, vehicles, missingColumns: [], missingIndex: false };
}

const SEED_LABELS: Record<SeedKind, string> = {
    CT_RECORD: 'passage CT amorcé',
    CT_OVERRIDE: 'surcharge prochain CT',
    POLLUTION_TRACKING: 'suivi pollution',
    POLLUTION_OVERRIDE: 'surcharge prochain contrôle pollution',
};

/** Rapport lisible du plan (aucune donnée hors onglet Véhicules : uniquement indicatifs, plaques, dates). */
export function formatPlanReport(plan: SyncPlan): string[] {
    const lines: string[] = [];
    const section = (title: string, items: string[]) => {
        lines.push(`${title} : ${items.length}`);
        for (const i of items) lines.push(`    ${i}`);
    };
    section('Colonnes Vehicle à ajouter', plan.schema.missingColumns);
    lines.push(`Index ${VEHICLE_ASSIGNED_UL_INDEX} : ${plan.schema.missingIndex ? 'à créer' : 'présent'}`);
    const renames = plan.updates.filter(u => u.rename);
    section('Renommages (indicatif + emplacement d\'inventaire)', renames.map(u => `${u.rename!.from} → ${u.rename!.to} (${u.plate ?? '—'})`));
    section('Véhicules mis à jour', plan.updates.map(u => `${u.name} (${u.plate ?? '—'}) : ${u.changes.join(' ; ')}`));
    section('Véhicules créés', plan.creates.map(c => `${c.name} (${c.plate}) ${c.type} → ${c.ulLabel}${c.fuelType ? ` ; carburant ${c.fuelType}` : ''}${c.pollutionTracking ? ' ; suivi pollution' : ''}`));
    section('Pré-attributions DT → UL', plan.assignments.map(a => `${a.name} (${a.plate}) → ${a.ulName}`));
    const ctRecords = plan.seeds.filter(s => s.kind === 'CT_RECORD');
    const overrides = plan.seeds.filter(s => s.kind !== 'CT_RECORD');
    section('Passages CT amorcés', ctRecords.map(s => `${s.name} (${s.plate}) : CT du ${s.date}`));
    section('Surcharges et suivi pollution', overrides.map(s => `${s.name} (${s.plate}) : ${SEED_LABELS[s.kind]} → ${s.kind === 'POLLUTION_TRACKING' ? (s.enabled === false ? 'désactivé' : 'activé') : (s.date ?? 'calcul automatique')}`));
    section('Données Martine plus récentes conservées', plan.preserved.map(p => `${p.name} (${p.plate}) ${p.control === 'CT' ? 'CT' : 'contrôle pollution'} : Martine ${p.martineDate} conservée, Excel ${p.excelDate} ignorée`));
    const byReason = new Map<string, number>();
    for (const s of plan.skipped) byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + 1);
    section('Lignes ignorées', [
        ...[...byReason].map(([reason, n]) => `${reason} : ${n}`),
        ...plan.skipped.filter(s => s.reason !== SKIP_UL_NOT_IMPORTED).map(s => `ligne ${s.row} ${s.entity} ${s.plate} ${s.name} — ${s.reason}`),
    ]);
    section('Avertissements (WARN)', plan.warnings);
    section('Notices', plan.notices);
    lines.push(`Écritures prévues : ${countWrites(plan)}`);
    return lines;
}
