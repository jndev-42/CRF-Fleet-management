/**
 * Préférence d'affichage de la flotte (`/vehicles`) : cartes ou tableau, et colonnes
 * visibles du tableau. Stockée en JSON dans `User.fleetViewPreference`, propre à chaque
 * compte. Module pur, partagé entre la route `/api/me/fleet-view` et le client.
 *
 * Une valeur absente, illisible ou invalide retombe sur les cartes et le jeu de colonnes
 * par défaut ; un identifiant de colonne inconnu (colonne retirée depuis) est ignoré.
 */

export const FLEET_VIEW_MODES = ['cards', 'table'] as const;
export type FleetViewMode = (typeof FLEET_VIEW_MODES)[number];

/** Colonnes du tableau, dans leur ordre d'affichage (`spec-vehicle-table-view/table-columns.md`). */
export const FLEET_TABLE_COLUMNS = [
    'ul',
    'name',
    'plate',
    'type',
    'status',
    'nextCtDate',
    'nextPollutionDate',
    'nextRevisionDate',
    'nextDesinfDate',
    'lastMechanicalCheckDate',
    'brand',
    'model',
    'firstRegistrationDate',
    'seats',
    'mileage',
    'fuelLevel',
    'parkingSpot',
    'insurance',
    'bausSerialNumber',
    'vin',
] as const;
export type FleetTableColumn = (typeof FLEET_TABLE_COLUMNS)[number];

/** L'Indicatif identifie la ligne : jamais masqué. */
export const ALWAYS_VISIBLE_COLUMNS: readonly FleetTableColumn[] = ['name'];

const HIDDEN_BY_DEFAULT: readonly FleetTableColumn[] = ['insurance', 'bausSerialNumber', 'vin'];

export const DEFAULT_FLEET_TABLE_COLUMNS: readonly FleetTableColumn[] =
    FLEET_TABLE_COLUMNS.filter(c => !HIDDEN_BY_DEFAULT.includes(c));

export interface FleetViewPreference {
    mode: FleetViewMode;
    /** Colonnes visibles, dans l'ordre de `FLEET_TABLE_COLUMNS`. */
    columns: FleetTableColumn[];
}

export const DEFAULT_FLEET_VIEW_PREFERENCE: FleetViewPreference = {
    mode: 'cards',
    columns: [...DEFAULT_FLEET_TABLE_COLUMNS],
};

export function isFleetTableColumn(value: unknown): value is FleetTableColumn {
    return typeof value === 'string' && (FLEET_TABLE_COLUMNS as readonly string[]).includes(value);
}

/**
 * Colonnes visibles normalisées : identifiants connus seulement, sans doublon, dans
 * l'ordre canonique, colonnes toujours visibles incluses. Liste absente ou non-tableau :
 * jeu par défaut.
 */
export function normalizeFleetTableColumns(value: unknown): FleetTableColumn[] {
    if (!Array.isArray(value)) return [...DEFAULT_FLEET_TABLE_COLUMNS];
    const wanted = new Set<FleetTableColumn>(ALWAYS_VISIBLE_COLUMNS);
    for (const v of value) if (isFleetTableColumn(v)) wanted.add(v);
    return FLEET_TABLE_COLUMNS.filter(c => wanted.has(c));
}

/** Préférence lue en base (JSON ou `null`), toujours valide en sortie. */
export function parseFleetViewPreference(raw: unknown): FleetViewPreference {
    if (typeof raw !== 'string' || raw.trim() === '') return clonePreference(DEFAULT_FLEET_VIEW_PREFERENCE);
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return clonePreference(DEFAULT_FLEET_VIEW_PREFERENCE);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return clonePreference(DEFAULT_FLEET_VIEW_PREFERENCE);
    }
    const obj = parsed as Record<string, unknown>;
    const mode = (FLEET_VIEW_MODES as readonly unknown[]).includes(obj.mode)
        ? (obj.mode as FleetViewMode)
        : DEFAULT_FLEET_VIEW_PREFERENCE.mode;
    return { mode, columns: normalizeFleetTableColumns(obj.columns) };
}

/** Applique une modification partielle à une préférence existante. */
export function mergeFleetViewPreference(
    current: FleetViewPreference,
    patch: { mode?: FleetViewMode; columns?: readonly FleetTableColumn[] },
): FleetViewPreference {
    return {
        mode: patch.mode ?? current.mode,
        columns: normalizeFleetTableColumns(patch.columns ?? current.columns),
    };
}

export function serializeFleetViewPreference(pref: FleetViewPreference): string {
    return JSON.stringify({ mode: pref.mode, columns: normalizeFleetTableColumns(pref.columns) });
}

function clonePreference(p: FleetViewPreference): FleetViewPreference {
    return { mode: p.mode, columns: [...p.columns] };
}
