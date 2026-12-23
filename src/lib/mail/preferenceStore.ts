/** Lecture et écriture du réglage des mails en base (serveur uniquement). */
import { db } from '@/lib/db';
import { isQrBlocked } from '@/lib/roles';
import { mailCategoryLabel, visibleMailCategories } from './categories';
import { MAIL_PREFERENCE_KEYS, parseMailPreference, type MailPreference, type MailSettingsView } from './preference';

/**
 * Rôles portés par un compte, toutes UL confondues : rôles globaux et rôles de chaque UL.
 * Les rôles d'une UL où le compte est bloqué (INACTIF ou GUEST) ne comptent pas.
 */
async function findHeldRoles(userId: string): Promise<string[]> {
    const [globalRes, ulRes] = await Promise.all([
        db.execute({
            sql: `SELECT r.name FROM "UserRole" ur JOIN "Role" r ON ur.roleId = r.id WHERE ur.userId = ?`,
            args: [userId],
        }),
        db.execute({ sql: `SELECT roles FROM "UserUL" WHERE userId = ?`, args: [userId] }),
    ]);
    const byUl = ulRes.rows.map(row => String(row.roles ?? '').split(',').map(role => role.trim()).filter(Boolean));
    return [...globalRes.rows.map(row => String(row.name)), ...byUl.filter(roles => !isQrBlocked(roles)).flat()];
}

/** Réglages montrés à un compte ; `null` si le compte n'existe pas. */
export async function readMailSettings(userId: string): Promise<MailSettingsView | null> {
    const [userRes, roles] = await Promise.all([
        db.execute({ sql: `SELECT u.mailPreference FROM "User" u WHERE u.id = ?`, args: [userId] }),
        findHeldRoles(userId),
    ]);
    if (userRes.rows.length === 0) return null;
    const preference = parseMailPreference(userRes.rows[0].mailPreference);
    return {
        enabled: preference.enabled,
        categories: visibleMailCategories(roles).map(id => ({ id, label: mailCategoryLabel(id), enabled: preference[id] })),
    };
}

/**
 * Modifie les seuls champs fournis, en une requête (`json_set`) : deux modifications rapprochées
 * ne s'écrasent pas. Une valeur illisible repart de « tout activé ». `false` si le compte n'existe pas.
 */
export async function updateMailPreference(userId: string, changes: Partial<MailPreference>): Promise<boolean> {
    let expression = `CASE WHEN json_valid(mailPreference) AND json_type(mailPreference) = 'object' THEN mailPreference ELSE '{}' END`;
    const args: string[] = [];
    for (const key of MAIL_PREFERENCE_KEYS) {
        const value = changes[key];
        if (value === undefined) continue;
        expression = `json_set(${expression}, ?, json(?))`;
        args.push(`$.${key}`, String(value));
    }
    if (args.length === 0) throw new Error('Aucun réglage à modifier');
    const res = await db.execute({
        sql: `UPDATE "User" SET mailPreference = ${expression} WHERE id = ?`,
        args: [...args, userId],
    });
    return res.rowsAffected > 0;
}
