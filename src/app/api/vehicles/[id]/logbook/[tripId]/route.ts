import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { canManageVehicles } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { findLogbookVehicle, getTripDetail } from '@/lib/logbook/server';

export const dynamic = 'force-dynamic';

/** GET /api/vehicles/[id]/logbook/[tripId] — détail complet d'une sortie du carnet de bord. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; tripId: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        if (!canManageVehicles(session.user.roles || [])) return forbiddenResponse();

        const { id, tripId } = await params;
        const vehicle = await findLogbookVehicle(id, session.user);
        if (!vehicle) return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });

        const trip = await getTripDetail(vehicle, tripId, session.user);
        if (!trip) return NextResponse.json({ error: 'Sortie non trouvée' }, { status: 404 });
        return NextResponse.json(trip);
    } catch (error) {
        console.error('Error fetching logbook trip:', error);
        return NextResponse.json({ error: 'Erreur lors du chargement de la sortie' }, { status: 500 });
    }
}
