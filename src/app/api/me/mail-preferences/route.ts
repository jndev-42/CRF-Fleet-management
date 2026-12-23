import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { forbiddenResponse, unauthorizedResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { MAIL_CATEGORIES } from '@/lib/mail/categories';
import { readMailSettings, updateMailPreference } from '@/lib/mail/preferenceStore';
import { isQrBlocked } from '@/lib/roles';

/**
 * Réglage des mails du compte connecté : interrupteur général et catégories. Aucun identifiant
 * dans l'URL ni dans le corps : on ne lit et n'écrit que le sien. Il suit le compte, toutes UL
 * confondues. Refusé à un compte INACTIF, qui ne reçoit aucun mail.
 */

const PatchSchema = z
    .object({
        enabled: z.boolean().optional(),
        categories: z.partialRecord(z.enum(MAIL_CATEGORIES), z.boolean()).optional(),
    })
    .strict()
    .refine(d => d.enabled !== undefined || Object.keys(d.categories ?? {}).length > 0, { message: 'Aucune modification' });

/** Identifiant du compte connecté, ou la réponse de refus. */
async function currentUserId(): Promise<string | NextResponse> {
    const session = await auth();
    if (!session?.user) return unauthorizedResponse();
    if (!session.user.id) return NextResponse.json({ error: 'Identifiant utilisateur manquant' }, { status: 400 });
    if (isQrBlocked(session.user.roles ?? [])) return forbiddenResponse('Compte inactif');
    return session.user.id;
}

/** GET /api/me/mail-preferences — `{ enabled, categories: [{ id, label, enabled }] }`, catégories visibles seulement. */
export async function GET() {
    try {
        const userId = await currentUserId();
        if (typeof userId !== 'string') return userId;

        const settings = await readMailSettings(userId);
        if (!settings) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        return NextResponse.json(settings);
    } catch (error: unknown) {
        console.error('Erreur lecture réglages des mails :', error);
        return NextResponse.json({ error: 'Erreur lors de la lecture des réglages des mails' }, { status: 500 });
    }
}

/** PATCH /api/me/mail-preferences — `{ enabled?, categories? }` : ne touche qu'aux champs fournis. */
async function patchHandler(request: Request) {
    try {
        const userId = await currentUserId();
        if (typeof userId !== 'string') return userId;

        let data: z.infer<typeof PatchSchema>;
        try {
            data = PatchSchema.parse(await request.json());
        } catch (e: unknown) {
            if (e instanceof z.ZodError) {
                return NextResponse.json({ error: 'Données invalides', details: e.issues }, { status: 400 });
            }
            return NextResponse.json({ error: 'Corps invalide' }, { status: 400 });
        }

        const updated = await updateMailPreference(userId, { ...data.categories, enabled: data.enabled });
        if (!updated) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        return NextResponse.json(await readMailSettings(userId));
    } catch (error: unknown) {
        console.error('Erreur enregistrement réglages des mails :', error);
        return NextResponse.json({ error: "Erreur lors de l'enregistrement des réglages des mails" }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: 'Réglage des mails', entityType: 'user' });
