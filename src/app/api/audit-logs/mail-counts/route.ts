/**
 * GET /api/audit-logs/mail-counts — mails envoyés et refusés par jour (Europe/Paris) sur les
 * 30 derniers jours, aujourd'hui en premier, avec la limite quotidienne. Réservé au SUPER_ADMIN.
 *
 * Route à part : si elle échoue, le journal d'audit reste lisible.
 */
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { MAIL_DAILY_LIMIT, readMailCounts } from '@/lib/mail/dailyCount';
import { isSuperAdmin } from '@/lib/roles';
import { getErrorMessage } from '@/lib/utils/error';

export async function GET() {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        if (!isSuperAdmin(session.user.roles || [])) return forbiddenResponse();

        return NextResponse.json({ limit: MAIL_DAILY_LIMIT, days: await readMailCounts() });
    } catch (e: unknown) {
        console.error('GET /api/audit-logs/mail-counts error:', getErrorMessage(e));
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}
