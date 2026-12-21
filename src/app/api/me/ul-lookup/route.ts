import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { actorFromSession, recordAudit, withAudit } from '@/lib/audit/log';
import { autoAssignUl, type AutoAssignResult } from '@/lib/ulDirectory';

/**
 * POST /api/me/ul-lookup — rattachement automatique à l'UL (annuaire `buildingId`) du compte
 * connecté, appelé une fois après la connexion d'un compte sans UL. Aucun corps ni paramètre :
 * on n'agit que sur son propre compte. Réservé aux vrais comptes `@croix-rouge.fr` (ni
 * impersonation, ni session MCP).
 */

const FAILURE_LABELS: Record<string, string> = {
    'directory-error': 'annuaire indisponible',
    'unknown-building': 'bâtiment inconnu',
    ambiguous: 'UL ambiguë',
    conflict: 'création de l\'UL impossible',
    'database-error': 'erreur technique',
};

/** Ligne d'échec du journal : `entityType` `building` (id de bâtiment de l'annuaire, pas un id d'UL). */
async function auditFailure(
    actor: ReturnType<typeof actorFromSession>,
    label: string,
    buildingId: string | null,
    status: number,
): Promise<void> {
    await recordAudit({
        ...actor,
        method: 'POST',
        path: '/api/me/ul-lookup',
        action: `Rattachement automatique à l'UL : échec (${label})`,
        entityType: 'building',
        entityId: buildingId,
        status,
    });
}

async function postHandler() {
    let actor: ReturnType<typeof actorFromSession> | null = null;
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        const { id: userId, email, impersonatedEmail, mcpTokenId } = session.user;
        if (impersonatedEmail || mcpTokenId) return forbiddenResponse();
        if (!email || !/@croix-rouge\.fr$/i.test(email)) return forbiddenResponse();
        if (!userId) return NextResponse.json({ error: 'Identifiant utilisateur manquant' }, { status: 400 });

        actor = actorFromSession(session);
        const result: AutoAssignResult = await autoAssignUl(userId, email);

        if (result.assigned) {
            if (result.created) {
                await recordAudit({
                    ...actor,
                    method: 'POST',
                    path: '/api/me/ul-lookup',
                    action: "Création automatique d'une UL",
                    entityType: 'ul',
                    entityId: result.ulId,
                    status: 201,
                });
            }
            return NextResponse.json({ assigned: true, ulName: result.ulName });
        }

        if (result.reason === 'already-assigned') {
            return NextResponse.json({ assigned: false, reason: 'already-assigned' });
        }

        const label = FAILURE_LABELS[result.reason] ?? result.reason;
        const status = result.status ?? 422;
        await auditFailure(actor, result.detail ? `${label} — ${result.detail}` : label, result.buildingId ?? null, status);
        // Statut d'échec réel : la ligne `withAudit` ne se lit pas comme un rattachement réussi.
        return NextResponse.json({ assigned: false, reason: result.reason }, { status });
    } catch (error: unknown) {
        console.error("Erreur rattachement automatique à l'UL :", error);
        if (actor) await auditFailure(actor, 'erreur technique', null, 500);
        return NextResponse.json({ error: "Erreur lors du rattachement automatique à l'UL" }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Rattachement automatique à l'UL", entityType: 'user' });
