import { z } from 'zod';
import { normalizeDtName } from '@/lib/dt/slug';

/** Corps de création / renommage d'une DT. */
export const dtNameSchema = z.object({
    name: z.string().transform(normalizeDtName).pipe(z.string().min(1, 'Le nom est requis').max(80, 'Nom trop long')),
});

export type DirectionTerritoriale = {
    id: string;
    name: string;
    slug: string;
    ulCount: number;
};
