/** Chronologie du carnet de bord : ordre et pagination (module pur, cf. `timeline-rules.md`). */

/** Sorties par page. */
export const LOGBOOK_PAGE_SIZE = 20;

/** Page demandée, ramenée à la dernière page existante. */
export function paginate<T>(items: readonly T[], page: number, size = LOGBOOK_PAGE_SIZE): { items: T[]; page: number; totalPages: number } {
    const totalPages = Math.max(1, Math.ceil(items.length / size));
    const current = Math.min(Math.max(1, page), totalPages);
    return { items: items.slice((current - 1) * size, current * size), page: current, totalPages };
}
