import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isAdminOrAbove, canAccessAdminPanel, canManageDtRole, isSuperAdmin, resolveRoles, ROLES } from '@/lib/roles';
import { listsDtRole } from '@/lib/dt/roleList';
import { forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { holdsDriverRole, applyDriverRoleTransition } from '@/lib/licenseLifecycle';
import { parisDay } from '@/lib/maintenanceUtils';

const ulAssignSchema = z.object({
    ulId: z.string().nullable(),        // null = retirer l'UL d'appartenance
    isHome: z.boolean().default(false), // true = UL d'appartenance
    action: z.enum(['add', 'remove']).default('add'),
});

const bulkULSchema = z.object({
    uls: z.array(z.object({
        ulId: z.string(),
        isHome: z.boolean(),
        roles: z.array(z.string()),
    })),
});

/** GET /api/users/[email]/ul — Récupère les UL d'un utilisateur avec ses rôles spécifiques par UL */
export async function GET(_request: Request, { params }: { params: Promise<{ email: string }> }) {
    try {
        const session = await auth();
        if (!canAccessAdminPanel(session?.user?.roles || [])) {
            return forbiddenResponse();
        }

        const { email } = await params;
        const decodedEmail = decodeURIComponent(email);

        const userRes = await db.execute({ sql: `SELECT id FROM "User" WHERE email = ?`, args: [decodedEmail] });
        if (userRes.rows.length === 0) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });

        const userId = userRes.rows[0].id as string;
        const ulRes = await db.execute({
            sql: `SELECT ul.id, ul.name, ul.slug, uu.is_home, uu.roles
                  FROM "UserUL" uu JOIN "UniteLocale" ul ON ul.id = uu.ulId
                  WHERE uu.userId = ? ORDER BY uu.is_home DESC, ul.name ASC`,
            args: [userId],
        });

        return NextResponse.json({
            uls: ulRes.rows.map(r => ({
                id: r.id,
                name: r.name,
                slug: r.slug,
                isHome: !!r.is_home,
                roles: r.roles ? (r.roles as string).split(',').map(x => x.trim()).filter(Boolean) : []
            }))
        });
    } catch (error) {
        console.error('Error fetching user ULs:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** PATCH /api/users/[email]/ul — Ajouter ou retirer une UL pour un utilisateur (pour la colonne simple de la table) */
async function patchHandler(request: Request, { params }: { params: Promise<{ email: string }> }) {
    try {
        const session = await auth();
        const actorRoles = session?.user?.roles || [];
        if (!isAdminOrAbove(actorRoles)) {
            return forbiddenResponse();
        }

        const { email } = await params;
        const decodedEmail = decodeURIComponent(email);
        const body = await request.json();
        const data = ulAssignSchema.parse(body);

        const userRes = await db.execute({ sql: `SELECT id FROM "User" WHERE email = ?`, args: [decodedEmail] });
        if (userRes.rows.length === 0) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });

        const userId = userRes.rows[0].id as string;

        const isSuper = isSuperAdmin(actorRoles);
        const actorUlId = session?.user?.ulId;

        if (!isSuper) {
            if (data.ulId !== actorUlId) {
                return forbiddenResponse("Un administrateur local ne peut gérer les rattachements que pour sa propre Unité Locale.");
            }
            if (data.isHome) {
                const userHomeUlRes = await db.execute({
                    sql: 'SELECT ulId FROM "UserUL" WHERE userId = ? AND is_home = 1',
                    args: [userId],
                });
                const userHomeUlId = userHomeUlRes.rows[0]?.ulId as string | undefined;
                if (userHomeUlId && userHomeUlId !== actorUlId) {
                    return forbiddenResponse("L'utilisateur appartient déjà à une autre Unité Locale.");
                }
            }
        }

        // Rôle DT : ajouter ou retirer une UL emporte ses rôles EFFECTIFS (CSV de la ligne si
        // non vide, sinon rôles globaux hérités — y compris pour une ligne nouvelle). Un acteur
        // qui ne gère pas le rôle DT ne touche donc pas une UL où le compte l'exerce.
        if (data.ulId && !canManageDtRole(actorRoles)) {
            const rolesRes = await db.execute({
                sql: `SELECT roles FROM "UserUL" WHERE userId = ? AND ulId = ?`,
                args: [userId, data.ulId],
            });
            const csv = rolesRes.rows[0]?.roles;
            let effective = typeof csv === 'string' ? csv.split(',').map(r => r.trim()).filter(Boolean) : [];
            if (effective.length === 0) {
                const globalRes = await db.execute({
                    sql: `SELECT r.name FROM "UserRole" ur JOIN "Role" r ON r.id = ur.roleId WHERE ur.userId = ?`,
                    args: [userId],
                });
                effective = globalRes.rows.map(r => r.name as string);
            }
            if (listsDtRole(effective)) {
                return forbiddenResponse('Seul un Super Administrateur ou un administrateur portant le rôle DT peut attribuer ou retirer le rôle "DT"');
            }
        }

        if (data.action === 'remove' && data.ulId) {
            await db.execute({
                sql: `DELETE FROM "UserUL" WHERE userId = ? AND ulId = ?`,
                args: [userId, data.ulId],
            });
        } else if (data.action === 'add' && data.ulId) {
            // Vérifier que l'UL existe
            const ulCheck = await db.execute({ sql: `SELECT id FROM "UniteLocale" WHERE id = ? AND isDtStructure = 0`, args: [data.ulId] });
            if (ulCheck.rows.length === 0) return NextResponse.json({ error: 'UL introuvable' }, { status: 404 });

            // Si c'est une UL d'appartenance, retirer l'ancienne
            if (data.isHome) {
                await db.execute({
                    sql: `UPDATE "UserUL" SET is_home = 0 WHERE userId = ? AND is_home = 1`,
                    args: [userId],
                });
            }

            await db.execute({
                sql: `INSERT INTO "UserUL" (userId, ulId, is_home) VALUES (?, ?, ?)
                      ON CONFLICT (userId, ulId) DO UPDATE SET is_home = excluded.is_home`,
                args: [userId, data.ulId, data.isHome ? 1 : 0],
            });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error updating user UL:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** PUT /api/users/[email]/ul — Synchronise en masse tous les droits UL (home + externes) pour un utilisateur */
async function putHandler(request: Request, { params }: { params: Promise<{ email: string }> }) {
    try {
        const session = await auth();
        const actorRoles = session?.user?.roles || [];
        if (!isAdminOrAbove(actorRoles)) {
            return forbiddenResponse();
        }

        const { email } = await params;
        const decodedEmail = decodeURIComponent(email);
        const body = await request.json();
        const data = bulkULSchema.parse(body);

        // Une UL d'appui de DT n'a jamais de rattachement utilisateur.
        if (data.uls.length > 0) {
            const ids = data.uls.map(u => u.ulId);
            const backing = await db.execute({
                sql: `SELECT id FROM "UniteLocale" WHERE isDtStructure = 1 AND id IN (${ids.map(() => '?').join(', ')})`,
                args: ids,
            });
            if (backing.rows.length > 0) return NextResponse.json({ error: 'UL introuvable' }, { status: 400 });
        }

        const userRes = await db.execute({ sql: `SELECT id FROM "User" WHERE email = ?`, args: [decodedEmail] });
        if (userRes.rows.length === 0) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });

        const userId = userRes.rows[0].id as string;

        const isSuper = isSuperAdmin(actorRoles);
        const actorUlId = session?.user?.ulId;

        // Fetch existing UserUL entries from database
        const existingRes = await db.execute({
            sql: `SELECT ulId, is_home, roles FROM "UserUL" WHERE userId = ?`,
            args: [userId],
        });
        const existingMap = new Map<string, { isHome: boolean; roles: string[] }>();
        let existingHomeUlId: string | null = null;
        for (const row of existingRes.rows) {
            const uId = row.ulId as string;
            const isHome = !!row.is_home;
            const rList = row.roles ? (row.roles as string).split(',').map(r => r.trim()).filter(Boolean) : [];
            existingMap.set(uId, { isHome, roles: rList });
            if (isHome) {
                existingHomeUlId = uId;
            }
        }

        let mergedUls: { ulId: string; isHome: boolean; roles: string[] }[] = [];

        if (isSuper) {
            mergedUls = data.uls;
        } else {
            if (!actorUlId) {
                return forbiddenResponse();
            }
            // Keep all existing entries for other ULs exactly as-is
            for (const [uId, entry] of existingMap.entries()) {
                if (uId !== actorUlId) {
                    mergedUls.push({ ulId: uId, isHome: entry.isHome, roles: entry.roles });
                }
            }
            // Add/modify entry for actorUlId if present in payload
            const payloadEntry = data.uls.find(item => item.ulId === actorUlId);
            if (payloadEntry) {
                let isHomeVal = payloadEntry.isHome;
                if (existingHomeUlId && existingHomeUlId !== actorUlId) {
                    isHomeVal = false; // Force false because the user belongs to another UL
                }
                mergedUls.push({ ulId: actorUlId, isHome: isHomeVal, roles: payloadEntry.roles });
            }
        }

        // INACTIF/GUEST ne valent que sur l'UL de rattachement : la session lit la
        // qualité d'INACTIF sur la ligne home ∪ les rôles globaux, et "UserRole" n'est
        // alimenté que depuis la home (plus bas). Posé ailleurs, le blocage serait
        // intermittent et n'atteindrait jamais les rôles globaux.
        //
        // Seules les entrées NOUVELLES ou MODIFIÉES sont contrôlées. La branche
        // non-super reconduit les autres UL telles quelles : valider en bloc rendrait
        // tout compte porteur d'une ligne héritée non conforme définitivement non
        // modifiable, y compris par le geste qui la corrigerait.
        //
        // Validation d'entrée : AVANT la transaction, elle ne doit rien ouvrir.
        const BLOCKING_ROLES = new Set<string>([ROLES.INACTIF, 'GUEST']);
        // Comparaison d'ENSEMBLES : `existingMap` lit les rôles depuis une CSV dont
        // l'ordre n'est pas garanti stable, et une comparaison positionnelle
        // classerait « modifiée » une entrée identique réordonnée.
        // Égalité d'ENSEMBLES. La forme précédente
        // (`a.length === b.length && new Set(a).size === new Set([...a, ...b]).size`)
        // testait en réalité `b ⊆ set(a)` à longueurs égales : ['CHVL','INACTIF'] et
        // ['INACTIF','INACTIF'] y passaient pour « inchangés », donc exemptés du
        // contrôle ci-dessous. L'effet net était nul (on ne peut pas INTRODUIRE un
        // INACTIF par ce biais, seulement perpétuer une ligne héritée que la clause
        // d'exemption tolère déjà), mais la garde repose entièrement sur ce prédicat.
        const sameRoleSet = (a: string[], b: string[]) => {
            const sa = new Set(a);
            const sb = new Set(b);
            return sa.size === sb.size && [...sa].every(r => sb.has(r));
        };

        for (const item of mergedUls) {
            const previous = existingMap.get(item.ulId);
            const unchanged = previous
                && previous.isHome === item.isHome
                && sameRoleSet(previous.roles, item.roles);
            if (unchanged) continue;          // donnée héritée tolérée
            if (item.isHome) continue;
            if (item.roles.some(r => BLOCKING_ROLES.has(r))) {
                return NextResponse.json(
                    { error: "Le rôle INACTIF ne peut être attribué que sur l'unité locale de rattachement de l'utilisateur." },
                    { status: 400 },
                );
            }
        }

        // Rôle DT : attribution ET retrait réservés à SUPER_ADMIN / ADMIN+DT. Seul un
        // CHANGEMENT est refusé : reconduire un DT existant reste permis.
        if (!canManageDtRole(actorRoles)) {
            const hasDt = listsDtRole;
            let dtChanged = false;
            for (const item of mergedUls) {
                if (hasDt(existingMap.get(item.ulId)?.roles ?? []) !== hasDt(item.roles)) dtChanged = true;
            }
            for (const [uId, entry] of existingMap.entries()) {
                if (hasDt(entry.roles) && !mergedUls.some(m => m.ulId === uId)) dtChanged = true;
            }
            const syncedHome = mergedUls.find(i => i.isHome && (isSuper || i.ulId === actorUlId));
            if (syncedHome) {
                const globalDt = await db.execute({
                    sql: `SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r.id = ur.roleId WHERE ur.userId = ? AND r.name = ?`,
                    args: [userId, ROLES.DT],
                });
                if ((globalDt.rows.length > 0) !== hasDt(syncedHome.roles)) dtChanged = true;
            }
            if (dtChanged) {
                return forbiddenResponse('Seul un Super Administrateur ou un administrateur portant le rôle DT peut attribuer ou retirer le rôle "DT"');
            }
        }

        const tx = await db.transaction('write');
        try {
            // Rôle chauffeur avant toute écriture (pour la transition des papiers).
            const wasDriver = await holdsDriverRole(tx, userId);

            // Supprimer tous les droits actuels
            await tx.execute({
                sql: `DELETE FROM "UserUL" WHERE userId = ?`,
                args: [userId],
            });

            // Insérer les nouveaux droits fusionnés
            for (const item of mergedUls) {
                // Seul des trois chemins d'écriture à ne pas normaliser jusqu'ici : un
                // 'GUEST' y restait 'GUEST' et les doublons passaient. Appliqué APRÈS
                // la validation ci-dessus, sans quoi le message d'erreur désignerait un
                // rôle que l'administrateur n'a pas coché.
                const itemRoles = resolveRoles(item.roles);
                const rolesStr = itemRoles.join(',');
                await tx.execute({
                    sql: `INSERT INTO "UserUL" (userId, ulId, is_home, roles) VALUES (?, ?, ?, ?)`,
                    args: [userId, item.ulId, item.isHome ? 1 : 0, rolesStr || null],
                });

                // Si c'est l'UL d'appartenance (home), synchroniser avec les rôles globaux (UserRole)
                // Seulement si c'est le super admin OR si c'est la sienne (actorUlId)
                if (item.isHome && (isSuper || item.ulId === actorUlId)) {
                    // Supprimer les rôles globaux existants
                    await tx.execute({
                        sql: `DELETE FROM "UserRole" WHERE userId = ?`,
                        args: [userId],
                    });

                    // Insérer les nouveaux rôles globaux — un seul lookup batché au lieu d'un par rôle
                    if (itemRoles.length > 0) {
                        const placeholders = itemRoles.map(() => '?').join(', ');
                        const roleRes = await tx.execute({
                            sql: `SELECT id, name FROM "Role" WHERE name IN (${placeholders}) OR id IN (${placeholders})`,
                            args: [...itemRoles, ...itemRoles],
                        });
                        const roleIdByNameOrId = new Map<string, string>();
                        for (const r of roleRes.rows) {
                            roleIdByNameOrId.set(r.name as string, r.id as string);
                            roleIdByNameOrId.set(r.id as string, r.id as string);
                        }
                        for (const roleName of itemRoles) {
                            const roleId = roleIdByNameOrId.get(roleName);
                            if (roleId) {
                                await tx.execute({
                                    sql: 'INSERT INTO "UserRole" (userId, roleId) VALUES (?, ?)',
                                    args: [userId, roleId]
                                });
                            }
                        }
                    }
                }
            }

            // Seuls CHVL / CHVPSP sont soumis à la validation des papiers : devenir chauffeur
            // démarre le délai de grâce, cesser de l'être efface tout état de validation.
            // Manipulation de DONNÉE (présence brute des rôles), pas décision d'accès.
            const isDriver = await holdsDriverRole(tx, userId);
            await applyDriverRoleTransition(tx, userId, wasDriver, isDriver, parisDay());

            await tx.commit();
            return NextResponse.json({ success: true });
        } catch (e) {
            await tx.rollback();
            throw e;
        }
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error batch updating user ULs:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Modification de l'UL d'un utilisateur", entityType: 'user' });
export const PUT = withAudit(putHandler, { action: "Modification des droits par UL d'un utilisateur", entityType: 'user' });
