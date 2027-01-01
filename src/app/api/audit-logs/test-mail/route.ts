/**
 * POST /api/audit-logs/test-mail — envoie un mail de test au SUPER_ADMIN connecté et renvoie la réponse
 * de Gmail. L'adresse vient de la session, jamais de la requête. Hors production, il part à l'adresse
 * de test. 503 : variables Gmail absentes ; 502 : Gmail a refusé ou n'a pas répondu.
 */
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { sendTestMail } from '@/lib/mail/testMail';
import { isSuperAdmin } from '@/lib/roles';
import { getErrorMessage } from '@/lib/utils/error';

/** Résolution, connexion, accueil et envoi ont chacun leur délai de 10 s. */
export const maxDuration = 60;

async function postHandler() {
    try {
        const session = await auth();
        if (!session?.user?.email) return unauthorizedResponse();
        if (!isSuperAdmin(session.user.roles || [])) return forbiddenResponse();

        const result = await sendTestMail(session.user.email);
        switch (result.status) {
            case 'accepted':
                return NextResponse.json({ success: true, address: result.address });
            case 'not-configured':
                return NextResponse.json({ error: "L'envoi de mails n'est pas configuré : GMAIL_USER ou GMAIL_APP_PASSWORD manque." }, { status: 503 });
            case 'refused':
                return NextResponse.json({ error: `Le mail de test n'est pas parti : ${result.cause} (${result.detail}).` }, { status: 502 });
        }
    } catch (e: unknown) {
        console.error('POST /api/audit-logs/test-mail error:', getErrorMessage(e));
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Envoi d'un mail de test", entityType: 'mail' });
