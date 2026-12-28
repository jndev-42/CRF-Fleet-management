import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { unauthorizedResponse } from '@/lib/apiAuth';
import { getLicenseStatus, type LicenseRow } from '@/lib/licenseStatus';
import { holdsDriverRole } from '@/lib/licenseLifecycle';
import { parisDay } from '@/lib/maintenanceUtils';

/** GET /api/me/license-check
 *
 * État des papiers du compte connecté, en lecture seule : ouvrir l'appli ne démarre, ne décale
 * ni n'arrête aucun délai. Seuls les chauffeurs (CHVL / CHVPSP, lus en base) y sont soumis : un
 * autre compte, administrateur compris, reçoit
 * `{ required: false, validated: false, daysLeft: null, blocked: false }`.
 *
 * La règle est dans `@/lib/licenseStatus`. Entre l'expiration et le contrôle quotidien
 * (`/api/cron/daily-alerts`) qui démarre les 14 jours : `validated: false`, `daysLeft: null`,
 * `blocked: false` (le bandeau demande la validation sans annoncer de date, l'emprunt reste ouvert).
 *
 * Retourne : { required: boolean (true pour un chauffeur, false pour un non-chauffeur), validated, daysLeft, blocked }
 */
export async function GET() {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const userId = session.user.id;
        if (!userId) {
            return NextResponse.json({ error: 'Identifiant utilisateur manquant' }, { status: 400 });
        }

        const userRes = await db.execute({
            sql: `SELECT papiers_valides, last_validation, start_date_invalidation_process FROM "User" WHERE id = ?`,
            args: [userId],
        });

        if (userRes.rows.length === 0) {
            return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        }

        if (!(await holdsDriverRole(db, userId))) {
            return NextResponse.json({ required: false, validated: false, daysLeft: null, blocked: false });
        }

        const row = userRes.rows[0] as unknown as LicenseRow;
        const status = getLicenseStatus(row, parisDay());

        return NextResponse.json({
            required: true,
            validated: status.validated,
            daysLeft: status.daysLeft,
            blocked: status.blocked,
        });
    } catch (error) {
        console.error('Error checking license:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la vérification des papiers' },
            { status: 500 }
        );
    }
}
