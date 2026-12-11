import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { fetchStatsData } from '@/lib/stats-trips';
import { z } from 'zod';
import { isInactive } from '@/lib/roles';
import { resolveStatsScope } from '@/lib/dt/statsScope';

const querySchema = z.object({
  dateFrom: z.string().min(1),
  dateTo: z.string().min(1),
  vehicleId: z.string().optional(),
  driverId: z.string().optional(),
  missionType: z.string().optional(),
  ulId: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Non autorisé' }, { status: 401 });
    }

    const roles = (session.user.roles || ['INACTIF']) as string[];
    if (isInactive(roles)) {
      return NextResponse.json({ success: false, error: 'Accès non autorisé' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      dateFrom: searchParams.get('dateFrom'),
      dateTo: searchParams.get('dateTo'),
      vehicleId: searchParams.get('vehicleId') ?? undefined,
      driverId: searchParams.get('driverId') ?? undefined,
      missionType: searchParams.get('missionType') ?? undefined,
      ulId: searchParams.get('ulId') ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Paramètres invalides' }, { status: 400 });
    }

    const { dateFrom, dateTo, vehicleId, driverId, missionType, ulId: requestedUlId } = parsed.data;

    // Périmètre : l'UL de session, ou en DT active les UL de `session.user.dtUlIds` (jamais le client).
    const scope = resolveStatsScope(session.user, requestedUlId);
    if (!scope.ok) {
      if ('empty' in scope) return NextResponse.json({ success: true, data: null });
      return NextResponse.json({ success: false, error: scope.error }, { status: scope.status });
    }

    const fromDate = new Date(dateFrom);
    const toDate = new Date(dateTo);
    const diffDays = (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24);

    if (diffDays > 62) {
      return NextResponse.json(
        { success: false, error: "La plage de dates est limitée à 62 jours pour l'affichage." },
        { status: 400 }
      );
    }

    if (diffDays < 0) {
      return NextResponse.json(
        { success: false, error: 'La date de début doit être antérieure à la date de fin.' },
        { status: 400 }
      );
    }

    const driverIds = driverId ? driverId.split(',').filter(Boolean) : [];

    const filters = {
      ...(scope.dt ? { ulIds: scope.ulIds } : { ulId: scope.ulId }),
      ...(vehicleId ? { vehicleId } : {}),
      ...(driverIds.length > 0 ? { driverIds } : {}),
      ...(missionType ? { missionType } : {}),
    };

    const data = await fetchStatsData(dateFrom, dateTo, filters);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('[GET /api/stats]', error);
    return NextResponse.json({ success: false, error: 'Erreur serveur' }, { status: 500 });
  }
}
