import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { canManageVehicles } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { findLogbookVehicle, listIncidents, listTrips, listUpkeep, publicVehicle } from '@/lib/logbook/server';
import { buildBlocks, paginateBlocks, placeIncidents } from '@/lib/logbook/timeline';
import type { LogbookResponse } from '@/lib/logbook/types';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
});

/**
 * GET /api/vehicles/[id]/logbook — carnet de bord d'un véhicule, en lecture seule.
 * `[id]` : identifiant du véhicule, ou son nom s'il ne désigne qu'un véhicule du périmètre.
 * Réservé à la gestion des véhicules ; hors périmètre, 404 comme un véhicule inconnu.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        if (!canManageVehicles(session.user.roles || [])) return forbiddenResponse();

        const { id } = await params;
        const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));

        const vehicle = await findLogbookVehicle(id, session.user);
        if (!vehicle) return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });

        const [trips, rawIncidents, upkeep] = await Promise.all([
            listTrips(vehicle.id), listIncidents(vehicle, session.user), listUpkeep(vehicle.id),
        ]);
        // Le placement se cherche dans tout l'historique : la page n'est découpée qu'ensuite.
        const incidents = placeIncidents(trips, rawIncidents, Date.now());
        const { entries, page, totalPages } = paginateBlocks(buildBlocks(trips, incidents, upkeep), query.page);
        const body: LogbookResponse = {
            vehicle: publicVehicle(vehicle),
            entries,
            page,
            totalPages,
            totals: { trips: trips.length, incidents: incidents.length, upkeep: upkeep.length },
        };
        return NextResponse.json(body);
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error fetching vehicle logbook:', error);
        return NextResponse.json({ error: 'Erreur lors du chargement du carnet de bord' }, { status: 500 });
    }
}
