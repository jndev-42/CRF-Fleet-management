/**
 * Destinataires et rangement des notifications d'un véhicule de DT (CAP-9).
 *
 * Un véhicule propre d'une DT est porté par l'UL d'appui (`UniteLocale.isDtStructure = 1`),
 * sur laquelle personne n'est rattaché (aucun `UserUL`) : toute notification émise pour un
 * véhicule dont l'UL est une UL d'appui est adressée aux porteurs du rôle DT de cette DT.
 */
import { db } from '@/lib/db';
import { isQrBlocked } from '@/lib/roles';
import { listsDtRole } from '@/lib/dt/roleList';

const parseCsv = (raw: unknown): string[] =>
    typeof raw === 'string' ? raw.split(',').map(x => x.trim()).filter(Boolean) : [];

/**
 * Porteurs du rôle DT d'une DT : le rôle figure dans le CSV `UserUL.roles` d'une UL de la
 * DT, ou, quand ce CSV est vide, dans les rôles globaux (`UserRole`) d'un compte rattaché à
 * une UL de la DT. Même règle que `fetchUserDTs`. Un compte bloqué (INACTIF / GUEST, UL de
 * rattachement principal ou rôles globaux) est exclu.
 */
export async function findDtHolderIds(dtId: string): Promise<string[]> {
    const rows = await db.execute({
        sql: `SELECT uu.userId, uu.roles
              FROM "UserUL" uu
              JOIN "UniteLocale" ul ON ul.id = uu.ulId
              WHERE ul.dtId = ? AND ul.isDtStructure = 0`,
        args: [dtId],
    });
    if (rows.rows.length === 0) return [];
    const userIds = Array.from(new Set(rows.rows.map(r => r.userId as string)));
    const marks = userIds.map(() => '?').join(',');
    const [globalRes, homeRes] = await Promise.all([
        db.execute({
            sql: `SELECT ur.userId, r.name FROM "UserRole" ur JOIN "Role" r ON ur.roleId = r.id WHERE ur.userId IN (${marks})`,
            args: userIds,
        }),
        db.execute({
            sql: `SELECT userId, roles FROM "UserUL" WHERE is_home = 1 AND userId IN (${marks})`,
            args: userIds,
        }),
    ]);
    const globalByUser = new Map<string, string[]>();
    for (const r of globalRes.rows) {
        const id = r.userId as string;
        globalByUser.set(id, [...(globalByUser.get(id) ?? []), r.name as string]);
    }
    const homeByUser = new Map<string, string[]>();
    for (const r of homeRes.rows) homeByUser.set(r.userId as string, parseCsv(r.roles));

    const holders = new Set<string>();
    for (const r of rows.rows) {
        const userId = r.userId as string;
        const globalRoles = globalByUser.get(userId) ?? [];
        if (isQrBlocked([...(homeByUser.get(userId) ?? []), ...globalRoles])) continue;
        const csv = parseCsv(r.roles);
        const effective = csv.length > 0 ? csv : globalRoles;
        if (listsDtRole(effective) && !isQrBlocked(effective)) holders.add(userId);
    }
    return Array.from(holders);
}

/**
 * UL de rangement in-app de chaque utilisateur : sa UL de rattachement principale (`is_home = 1`),
 * à défaut l'une de ses UL de rattachement. Un utilisateur sans aucune UL est absent du résultat.
 */
export async function findHomeUlIds(userIds: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (userIds.length === 0) return out;
    const res = await db.execute({
        sql: `SELECT userId, ulId, is_home FROM "UserUL" WHERE userId IN (${userIds.map(() => '?').join(',')})
              ORDER BY is_home DESC, ulId ASC`,
        args: userIds,
    });
    for (const r of res.rows) {
        const id = r.userId as string;
        if (!out.has(id)) out.set(id, r.ulId as string);
    }
    return out;
}

/**
 * Destinataires des notifications d'une DT : ses porteurs du rôle DT ; à défaut (aucun porteur),
 * les SUPER_ADMIN, pour qu'une demande de réservation ne reste pas sans lecteur (avertissement journalisé).
 */
export async function findDtRecipientIds(dtId: string): Promise<string[]> {
    const holders = await findDtHolderIds(dtId);
    if (holders.length > 0) return holders;
    const res = await db.execute({
        sql: `SELECT DISTINCT ur.userId FROM "UserRole" ur JOIN "Role" r ON ur.roleId = r.id
              WHERE r.name = 'SUPER_ADMIN'
                AND NOT EXISTS (
                    SELECT 1 FROM "UserRole" ui JOIN "Role" ri ON ui.roleId = ri.id
                    WHERE ui.userId = ur.userId AND ri.name IN ('INACTIF', 'GUEST')
                )`,
        args: [],
    });
    console.warn(`[dt] aucun porteur du rôle DT pour ${dtId} : notification adressée aux SUPER_ADMIN (${res.rows.length}).`);
    return res.rows.map(r => r.userId as string);
}
