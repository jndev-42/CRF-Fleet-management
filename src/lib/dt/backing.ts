/**
 * UL d'appui d'une DT : une UL cachée (`UniteLocale.isDtStructure = 1`, `dtId` = la DT)
 * qui porte les véhicules propres de la DT. Quand la DT est active, `session.user.ulId`
 * vaut son id : toute la mécanique véhicule indexée par UL marche telle quelle.
 */
import { normalizeDtName } from '@/lib/dt/slug';

/** Id de l'UL d'appui d'une DT : `ul-<dtId>`. */
export function backingUlId(dtId: string): string {
    return `ul-${dtId}`;
}

/** Nom de l'UL d'appui (unique parmi les UL) : celui de la DT, suffixé pour ne jamais heurter une vraie UL. */
export function backingUlName(dtName: string): string {
    return `${normalizeDtName(dtName)} (DT)`;
}

/** Slug de base de l'UL d'appui (dossier R2) ; l'appelant le rend unique parmi les UL. */
export function backingUlSlug(dtSlug: string): string {
    return `dt-${dtSlug}`;
}

/** Id de la DT dont `ulId` est l'UL d'appui, ou `null` si ce n'en est pas une. */
export async function getBackingDtId(ulId: unknown): Promise<string | null> {
    if (typeof ulId !== 'string' || !ulId || ulId === 'default') return null;
    // Import dynamique : ce module est aussi chargé par des scripts qui ne doivent pas ouvrir la base.
    const { db } = await import('@/lib/db');
    const res = await db.execute({
        sql: `SELECT dtId FROM "UniteLocale" WHERE id = ? AND isDtStructure = 1`,
        args: [ulId],
    });
    const dtId = res.rows[0]?.dtId;
    return typeof dtId === 'string' && dtId ? dtId : null;
}
