/**
 * GET /api/missions/photos?from=&to=&q=&page=&limit= — écran Missions › Photos.
 *
 * Postes de secours (DPS, PAPS) de l'UL active qui ont un dossier de photos de
 * communication, du plus récent au plus ancien, avec le nombre de photos.
 * N'expose que l'identité du poste (nom, type, date, horaires) et son dossier :
 * jamais le contenu du compte rendu.
 *
 * Accès : `canViewMissionPhotos` (Admin+, Président, Cadre, Responsable mission,
 * Responsable communication). Sans UL active réelle : liste vide.
 * Les photos se lisent ensuite par `/api/media/photos` et `/api/media/file`,
 * dont `canAccessFolder` applique la même règle.
 */

import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { canViewMissionPhotos } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { getErrorMessage } from '@/lib/utils/error';
import { listMissionPhotoPosts, missionPhotosQuerySchema } from '@/lib/missions/photos';
import { listMediaFiles } from '@/lib/media/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();

        const roles = (session.user.roles || ['INACTIF']) as string[];
        if (!canViewMissionPhotos(roles)) return forbiddenResponse();

        const params = Object.fromEntries(
            [...new URL(request.url).searchParams.entries()].filter(([, v]) => v !== ''),
        );
        const parsed = missionPhotosQuerySchema.safeParse(params);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Paramètres invalides', details: parsed.error.issues }, { status: 400 });
        }
        const { page, limit, ...filters } = parsed.data;

        const ulId = session.user.ulId;
        if (!ulId || ulId === 'default') {
            return NextResponse.json({ posts: [], total: 0, page, limit });
        }

        const all = await listMissionPhotoPosts(ulId, filters);
        const slice = all.slice((page - 1) * limit, page * limit);

        // Nombre de photos : seulement pour la page affichée (un listage R2 par poste).
        const posts = await Promise.all(slice.map(async post => {
            try {
                const files = await listMediaFiles(post.folder_id);
                return { ...post, photo_count: files.filter(f => f.mimeType.startsWith('image/')).length };
            } catch (e: unknown) {
                console.error('[GET /api/missions/photos] listage R2', getErrorMessage(e));
                return { ...post, photo_count: null };
            }
        }));

        return NextResponse.json({ posts, total: all.length, page, limit });
    } catch (error: unknown) {
        console.error('[GET /api/missions/photos]', getErrorMessage(error));
        return NextResponse.json({ error: 'Erreur lors de la récupération des postes' }, { status: 500 });
    }
}
