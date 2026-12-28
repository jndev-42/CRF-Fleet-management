import { db } from '@/lib/db';
import { ALERT_RETENTION_DAYS } from './detect';

/** Toutes les clés déjà envoyées. Lève si la table est absente (migration non jouée). */
export async function loadSentKeys(): Promise<Set<string>> {
    const res = await db.execute(`SELECT "key" FROM "ScheduledAlert"`);
    return new Set(res.rows.map(row => row.key as string));
}

/**
 * Réserve les clés avant l'envoi : seules celles que CE run a insérées lui reviennent,
 * ce qui empêche deux exécutions simultanées d'envoyer deux fois la même alerte.
 */
export async function claimKeys(keys: string[]): Promise<string[]> {
    if (keys.length === 0) return [];
    const results = await db.batch(
        keys.map(key => ({ sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") VALUES (?)`, args: [key] })),
        'write',
    );
    return keys.filter((_, i) => results[i].rowsAffected > 0);
}

/** Clé réservée seulement si la requête `condition` (un SELECT) trouve encore une ligne. */
export interface ConditionalClaim {
    key: string;
    condition: string;
    args: (string | number)[];
}

/** Comme `claimKeys`, en revérifiant la condition au moment de réserver : une action faite entre-temps annule l'envoi. */
export async function claimKeysIf(claims: ConditionalClaim[]): Promise<Set<string>> {
    if (claims.length === 0) return new Set();
    const results = await db.batch(claims.map(({ key, condition, args }) => ({
        sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") SELECT ? WHERE EXISTS (${condition})`,
        args: [key, ...args],
    })), 'write');
    return new Set(claims.filter((_, i) => results[i].rowsAffected > 0).map(claim => claim.key));
}

/**
 * Réserve, envoie, et libère les clés si rien n'est parti, pour le contrôle suivant. `send` reçoit les
 * clés réservées par ce passage. `false` si aucune ne l'a été ; lève si l'envoi a échoué.
 */
export async function sendOnce(claims: ConditionalClaim[], send: (claimed: ReadonlySet<string>) => Promise<boolean>): Promise<boolean> {
    const claimed = await claimKeysIf(claims);
    if (claimed.size === 0) return false;
    let delivered = false;
    try {
        delivered = await send(claimed);
    } finally {
        if (!delivered) await deleteKeys(Array.from(claimed));
    }
    if (!delivered) throw new Error('envoi en échec, nouvel essai au prochain contrôle');
    return true;
}

export async function deleteKeys(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await db.batch(
        keys.map(key => ({ sql: `DELETE FROM "ScheduledAlert" WHERE "key" = ?`, args: [key] })),
        'write',
    );
}

/**
 * Supprime les clés plus vieilles que la rétention, sauf celles dont la condition est
 * toujours vraie (`activeKeys`) : les purger relancerait l'alerte. Retourne leur nombre.
 */
export async function purgeOldAlerts(activeKeys: ReadonlySet<string>): Promise<number> {
    const res = await db.execute({
        sql: `SELECT "key" FROM "ScheduledAlert" WHERE "sentAt" < datetime('now', ?)`,
        args: [`-${ALERT_RETENTION_DAYS} days`],
    });
    const expired = res.rows.map(row => row.key as string).filter(key => !activeKeys.has(key));
    await deleteKeys(expired);
    return expired.length;
}
