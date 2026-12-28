import { NextResponse } from 'next/server';
import { getErrorMessage } from '@/lib/utils/error';
import { requireFleetManager } from '@/lib/fleetTracking/access';
import { loadAttention } from '@/lib/fleetTracking/attentionStore';

/**
 * GET /api/fleet-tracking/attention
 * Véhicules à surveiller, du plus au moins urgent : contrôles dépassés, sous 30 jours ou à date
 * inconnue, incidents au dossier non clos. Périmètre de la session seule, sans paramètre : la DT
 * active (véhicules propres et toutes ses UL), sinon l'UL active. Lecture seule, `canManageVehicles`.
 */
export async function GET() {
    try {
        const access = await requireFleetManager();
        if (!access.ok) return access.response;
        return NextResponse.json(await loadAttention(access.session.user, access.ulId));
    } catch (e: unknown) {
        console.error('GET /api/fleet-tracking/attention error:', getErrorMessage(e));
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}
