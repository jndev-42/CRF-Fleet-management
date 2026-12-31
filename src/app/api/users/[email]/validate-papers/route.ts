import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canAccessAdminPanel, isSuperAdmin } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { addDays } from '@/lib/alerts/detect';
import { notifyPapersRevoked, notifyPapersValidated } from '@/lib/alerts/papersCheck';
import { holdsDriverRole } from '@/lib/licenseLifecycle';
import { INVALIDATION_GRACE_DAYS } from '@/lib/licenseStatus';
import { parisDay } from '@/lib/maintenanceUtils';

const OUTSIDE_UL_MESSAGE = "Ce membre n'appartient pas à votre unité locale";

/** La cible a-t-elle une UL, et est-elle membre (rattachement ou secondaire) de l'UL de session ? */
async function readMembership(userId: string, ulId: string | undefined): Promise<{ hasUl: boolean; inUl: boolean }> {
    // `'default'` est un placeholder, pas une UL : il ne doit matcher aucune ligne.
    const sessionUlId = ulId && ulId !== 'default' ? ulId : null;
    const res = await db.execute({
        sql: `SELECT EXISTS(SELECT 1 FROM "UserUL" WHERE userId = ?) AS hasUl,
                     EXISTS(SELECT 1 FROM "UserUL" WHERE userId = ? AND ulId = ?) AS inUl`,
        args: [userId, userId, sessionUlId],
    });
    return { hasUl: Number(res.rows[0].hasUl) === 1, inUl: Number(res.rows[0].inUl) === 1 };
}

/** PATCH /api/users/[email]/validate-papers
 *
 * Marque les papiers d'un utilisateur comme validés (seuls les chauffeurs CHVL / CHVPSP y sont soumis).
 * Accessible via `canAccessAdminPanel` uniquement (SUPER_ADMIN, ADMIN, PRESIDENT, CADRE).
 * Jamais sur soi-même, quel que soit le rôle : un chauffeur qui s'auto-validerait
 * contournerait le contrôle des papiers.
 *
 * Cloisonnement UL (hors SUPER_ADMIN) : la cible doit être membre de l'UL active de
 * l'acteur (ligne `UserUL`, de rattachement ou secondaire), ou n'avoir aucune UL. Sinon
 * 404 avec un message explicite : la page Utilisateurs affiche la cible, un « introuvable »
 * passerait pour un bug. Une session sans UL (absente ou `'default'`) ne valide donc que
 * les comptes sans UL. Un ADMIN peut d'abord rattacher la cible à son UL en membre
 * secondaire (PATCH /api/users/[email]/ul), puis la valider : c'est voulu.
 *
 * Effets :
 * - papiers_valides = 1
 * - last_validation = aujourd'hui (YYYY-MM-DD)
 * - start_date_invalidation_process = NULL, ce qui arrête les rappels (N29 à N31)
 * - le chauffeur est prévenu (N32), sauf si ses papiers étaient déjà validés aujourd'hui
 */
async function patchHandler(
    _request: Request,
    { params }: { params: Promise<{ email: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const roles = session.user.roles || [];
        const canValidate = canAccessAdminPanel(roles);
        if (!canValidate) {
            return forbiddenResponse();
        }

        const { email: userId } = await params;

        if (session.user.id && session.user.id === userId) {
            return forbiddenResponse('Vous ne pouvez pas valider vos propres papiers');
        }

        const userRes = await db.execute({
            sql: `SELECT papiers_valides, last_validation FROM "User" WHERE id = ?`,
            args: [userId],
        });

        if (userRes.rows.length === 0) {
            return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        }

        if (!isSuperAdmin(roles)) {
            const { hasUl, inUl } = await readMembership(userId, session.user.ulId);
            if (hasUl && !inUl) {
                return NextResponse.json({ error: OUTSIDE_UL_MESSAGE }, { status: 404 });
            }
        }

        const today = parisDay();
        const validatedBy = session.user.name ?? session.user.email ?? null;

        await db.execute({
            sql: `UPDATE "User"
                  SET papiers_valides = 1,
                      last_validation = ?,
                      start_date_invalidation_process = NULL,
                      validated_by = ?
                  WHERE id = ?`,
            args: [today, validatedBy, userId],
        });

        // Un second clic le même jour ne change rien : pas de second message.
        const { papiers_valides, last_validation } = userRes.rows[0];
        const alreadyValidatedToday = Number(papiers_valides) === 1 && last_validation === today;
        if (!alreadyValidatedToday) await notifyPapersValidated(userId, session.user.id);

        return NextResponse.json({ success: true, last_validation: today, validated_by: validatedBy });
    } catch (error) {
        console.error('Error validating papers:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la validation des papiers' },
            { status: 500 }
        );
    }
}

export const PATCH = withAudit(patchHandler, { action: "Validation des papiers d'un utilisateur", entityType: 'user' });

/** DELETE /api/users/[email]/validate-papers
 *
 * Annule la vérification des papiers d'un chauffeur (CHVL / CHVPSP) : le délai de grâce de
 * 14 jours démarre aujourd'hui, et le chauffeur est prévenu (N42) avec la date de blocage.
 * Mêmes droits que la validation, jamais sur soi-même. Hors SUPER_ADMIN, la cible doit être
 * membre de l'UL active : contrairement à la validation, un compte sans UL est refusé (404).
 *
 * 409 si la cible n'est pas chauffeur ou si ses papiers ne sont pas marqués valides : annuler
 * pendant un délai ou un blocage le ferait repartir de zéro.
 */
async function deleteHandler(
    _request: Request,
    { params }: { params: Promise<{ email: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const roles = session.user.roles || [];
        if (!canAccessAdminPanel(roles)) {
            return forbiddenResponse();
        }

        const { email: userId } = await params;

        if (session.user.id && session.user.id === userId) {
            return forbiddenResponse('Vous ne pouvez pas annuler la vérification de vos propres papiers');
        }

        const userRes = await db.execute({ sql: `SELECT 1 FROM "User" WHERE id = ?`, args: [userId] });
        if (userRes.rows.length === 0) {
            return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        }

        if (!isSuperAdmin(roles) && !(await readMembership(userId, session.user.ulId)).inUl) {
            return NextResponse.json({ error: OUTSIDE_UL_MESSAGE }, { status: 404 });
        }

        if (!(await holdsDriverRole(db, userId))) {
            return NextResponse.json({ error: "Ce membre n'est pas chauffeur : ses papiers ne sont pas suivis" }, { status: 409 });
        }

        const today = parisDay();

        // Condition dans l'écriture : de deux annulations simultanées, une seule passe et prévient.
        const update = await db.execute({
            sql: `UPDATE "User"
                  SET papiers_valides = 0,
                      last_validation = NULL,
                      start_date_invalidation_process = ?,
                      validated_by = NULL
                  WHERE id = ? AND COALESCE(papiers_valides, 1) = 1`,
            args: [today, userId],
        });
        if (update.rowsAffected === 0) {
            return NextResponse.json({ error: 'Les papiers de ce membre ne sont pas validés' }, { status: 409 });
        }

        const blockDate = addDays(today, INVALIDATION_GRACE_DAYS);
        await notifyPapersRevoked(userId, blockDate, session.user.id);

        return NextResponse.json({ success: true, start_date_invalidation_process: today, blockDate });
    } catch (error) {
        console.error('Error revoking papers validation:', error);
        return NextResponse.json(
            { error: "Erreur lors de l'annulation de la vérification des papiers" },
            { status: 500 }
        );
    }
}

export const DELETE = withAudit(deleteHandler, { action: "Annulation de la vérification des papiers d'un utilisateur", entityType: 'user' });
