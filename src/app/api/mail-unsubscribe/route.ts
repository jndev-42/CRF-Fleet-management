import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withAudit } from '@/lib/audit/log';
import { updateMailPreference } from '@/lib/mail/preferenceStore';
import { verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';

/**
 * POST /api/mail-unsubscribe — `{ token, scope }`, sans session : le jeton du lien reçu par mail
 * fait foi. `category` coupe la catégorie du mail, `all` tous les mails. Ne sait que couper, et
 * seulement pour le compte du jeton. La réponse ne dit rien de ce compte.
 *
 * Pas de GET : les messageries ouvrent les liens toutes seules, seule la confirmation agit.
 */

const Schema = z
    .object({
        token: z.string().min(1).max(1000),
        scope: z.enum(['category', 'all']),
    })
    .strict();

async function postHandler(request: Request) {
    let data: z.infer<typeof Schema>;
    try {
        data = Schema.parse(await request.json());
    } catch (e: unknown) {
        if (e instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: e.issues }, { status: 400 });
        }
        return NextResponse.json({ error: 'Corps invalide' }, { status: 400 });
    }

    try {
        const claims = verifyUnsubscribeToken(data.token);
        const updated = claims !== null
            && await updateMailPreference(claims.userId, { [data.scope === 'all' ? 'enabled' : claims.category]: false });
        // Compte supprimé depuis : même réponse qu'un lien altéré.
        if (!updated) return NextResponse.json({ error: "Ce lien de désinscription n'est pas valable." }, { status: 400 });
        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error('Erreur désinscription des mails :', error);
        return NextResponse.json({ error: 'Erreur lors de la désinscription' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: 'Désinscription des mails depuis un lien', entityType: 'user' });
