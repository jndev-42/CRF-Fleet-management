import { DT_STATUS_META } from './dtFilters';
import { fleetStatusOf, formatFleetDay, type FleetColumnDef } from './fleetTableColumns';
import type { DashboardVehicle } from './types';

/**
 * Export CSV du tableau de la flotte — module **pur**. Fichier pensé pour Excel en
 * français : UTF-8 avec BOM, séparateur point-virgule, fins de ligne CRLF, dates `jj/mm/aaaa`.
 * Lignes et colonnes : celles affichées, dans l'ordre affiché.
 */

const BOM = '﻿';
const SEP = ';';

/**
 * Cellule CSV : entre guillemets si elle contient le séparateur, un guillemet ou un retour
 * à la ligne (guillemets doublés). Une valeur texte commençant par `=`, `+`, `-`, `@` ou une
 * tabulation est préfixée d'une apostrophe pour qu'Excel ne l'exécute pas comme une formule.
 */
export function csvCell(value: string): string {
    const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d+([.,]\d+)?$/.test(value) ? `'${value}` : value;
    return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Valeur exportée d'une cellule : libellé du statut, date formatée, nombre brut, nom de l'UL. */
export function csvValue(def: FleetColumnDef, v: DashboardVehicle, isDtView: boolean): string {
    if (def.id === 'status') return DT_STATUS_META[fleetStatusOf(v, isDtView)].badge;
    const value = def.value(v, { isDtView });
    if (value === null) return '';
    if (def.kind === 'date') return formatFleetDay(String(value));
    return String(value);
}

/** Contenu complet du fichier (BOM compris). */
export function buildFleetCsv(vehicles: readonly DashboardVehicle[], defs: readonly FleetColumnDef[], isDtView: boolean): string {
    const lines = [
        defs.map(d => csvCell(d.label)).join(SEP),
        ...vehicles.map(v => defs.map(d => csvCell(csvValue(d, v, isDtView))).join(SEP)),
    ];
    return BOM + lines.join('\r\n') + '\r\n';
}

/** `flotte-<UL ou DT>-<aaaa-mm-jj>.csv`, nom réduit à des caractères sûrs. */
export function fleetCsvFileName(scopeName: string | null | undefined, today: string): string {
    const slug = (scopeName ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `flotte-${slug || 'vehicules'}-${today}.csv`;
}
