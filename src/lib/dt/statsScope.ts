import { hasDTRole } from '@/lib/roles';

/** Libellé de l'UL d'appui d'une DT dans les statistiques (véhicules propres de la DT). */
export const DT_BACKING_UL_LABEL = 'Véhicules de la DT';

/** Sous-ensemble de `session.user` lu pour borner le périmètre des statistiques. */
export interface StatsScopeUser {
    roles?: string[];
    ulId?: string | null;
    dtId?: string | null;
    dtUlIds?: readonly string[] | null;
}

export type StatsScope =
    | { ok: true; dt: false; ulId: string }
    | { ok: true; dt: true; ulIds: string[] }
    | { ok: false; status: 400 | 403; error: string }
    | { ok: false; status: 200; empty: true };

/**
 * Périmètre des statistiques véhicules d'une session.
 *
 * - DT active (`dtId` renseigné) : porteur du rôle DT uniquement ; la liste d'UL vient de
 *   `session.user.dtUlIds` (UL de la DT + UL d'appui), jamais du client. `requestedUlId`
 *   restreint à une UL de cette liste ; une UL hors liste est refusée (400).
 * - Hors DT : l'UL de session, `requestedUlId` est ignoré.
 */
export function resolveStatsScope(user: StatsScopeUser, requestedUlId?: string | null): StatsScope {
    if (user.dtId) {
        if (!hasDTRole(user.roles ?? [])) {
            return { ok: false, status: 403, error: 'Accès non autorisé' };
        }
        const allowed = [...(user.dtUlIds ?? [])];
        if (allowed.length === 0) {
            return { ok: false, status: 200, empty: true };
        }
        if (requestedUlId) {
            if (!allowed.includes(requestedUlId)) {
                return { ok: false, status: 400, error: 'Unité locale hors de la DT' };
            }
            return { ok: true, dt: true, ulIds: [requestedUlId] };
        }
        return { ok: true, dt: true, ulIds: allowed };
    }
    if (!user.ulId || user.ulId === 'default') {
        return { ok: false, status: 200, empty: true };
    }
    return { ok: true, dt: false, ulId: user.ulId };
}
