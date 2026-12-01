import { db } from '@/lib/db';
import { isOutsideUl } from '@/lib/apiAuth';
import { canViewGlobalFleet } from '@/lib/roles';

/**
 * Les deux UL partagent-elles une DT ? L'égalité SQL écarte déjà un `dtId` NULL (UL sans DT).
 */
export async function shareDt(sessionUlId: unknown, resourceUlId: unknown): Promise<boolean> {
    if (typeof sessionUlId !== 'string' || typeof resourceUlId !== 'string') return false;
    const res = await db.execute({
        sql: `SELECT 1 FROM "UniteLocale" a
              JOIN "UniteLocale" b ON b.dtId = a.dtId
              WHERE a.id = ? AND b.id = ?`,
        args: [sessionUlId, resourceUlId],
    });
    return res.rows.length > 0;
}

/**
 * Cloisonnement UL d'une LECTURE de la fiche d'un véhicule : `true` si la session n'a pas le
 * droit de lire une ressource rattachée à `resourceUlId`.
 *
 * Même règle que `isOutsideUl`, plus l'exception de la vue globale : un chauffeur CHVL /
 * CHVPSP ou un porteur DT (`canViewGlobalFleet`) lit les véhicules des UL (et de la DT) de
 * SA DT, jamais ceux d'une autre DT. Réservé aux routes GET dont la fiche en lecture seule a
 * besoin : les routes d'écriture gardent `isOutsideUl`.
 */
export async function isOutsideUlForRead(
    roles: string[],
    sessionUlId: unknown,
    resourceUlId: unknown,
    dtUlIds?: readonly string[] | null,
): Promise<boolean> {
    if (!isOutsideUl(roles, sessionUlId, resourceUlId, dtUlIds)) return false;
    if (!canViewGlobalFleet(roles)) return true;
    // Session sans UL exploitable : dehors, sans interroger la base.
    if (typeof sessionUlId !== 'string' || !sessionUlId || sessionUlId === 'default') return true;
    return !(await shareDt(sessionUlId, resourceUlId));
}
