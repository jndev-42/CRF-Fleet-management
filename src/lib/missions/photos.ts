import { z } from 'zod';
import { db } from '@/lib/db';
import { isR2Ref } from '@/lib/media/refs';

/**
 * Écran Missions › Photos : postes de secours (DPS, PAPS) de l'UL active qui
 * portent un dossier de photos de communication.
 *
 * Ne lit QUE l'identité du poste (nom, type, date, horaires) et son dossier
 * photo : le responsable communication n'a aucun droit sur le contenu du compte
 * rendu (victimes, interventions, équipage, rapport signé).
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const missionPhotosQuerySchema = z.object({
    from: z.string().regex(DATE_RE, 'Date de début invalide (AAAA-MM-JJ)').optional(),
    to: z.string().regex(DATE_RE, 'Date de fin invalide (AAAA-MM-JJ)').optional(),
    q: z.string().trim().max(100, 'Recherche trop longue').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
}).refine(v => !v.from || !v.to || v.from <= v.to, {
    message: 'La date de début doit précéder la date de fin',
    path: ['to'],
});

export type MissionPhotosQuery = z.infer<typeof missionPhotosQuerySchema>;

export interface MissionPhotoPost {
    id: string;
    mission_name: string;
    mission_type: 'DPS' | 'PAPS';
    mission_date: string;
    start_time: string | null;
    end_time: string | null;
    folder_id: string;
}

/** Texte comparable : minuscules, sans accents ni espaces superflus. */
export function normalizeSearch(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Postes de l'UL, du plus récent au plus ancien, filtrés par période (bornes
 * incluses) et par nom (casse et accents ignorés). Le filtre par nom se fait
 * ici plutôt qu'en SQL : `lower()` de SQLite ne retire pas les accents.
 * Un dossier non R2 (id Drive résiduel, sans `/`) ne contient aucune photo
 * lisible : le poste est écarté.
 */
export async function listMissionPhotoPosts(
    ulId: string,
    query: Pick<MissionPhotosQuery, 'from' | 'to' | 'q'>,
): Promise<MissionPhotoPost[]> {
    const where = [
        `ulId = ?`,
        `mission_type IN ('DPS', 'PAPS')`,
        `drive_folder_id IS NOT NULL`,
        `drive_folder_id <> ''`,
    ];
    const args: string[] = [ulId];
    if (query.from) { where.push(`mission_date >= ?`); args.push(query.from); }
    if (query.to) { where.push(`mission_date <= ?`); args.push(query.to); }

    const res = await db.execute({
        sql: `SELECT id, mission_name, mission_type, mission_date, start_time, end_time, drive_folder_id
              FROM "mission_reports"
              WHERE ${where.join(' AND ')}
              ORDER BY mission_date DESC, start_time DESC, submitted_at DESC`,
        args,
    });

    const needle = query.q ? normalizeSearch(query.q) : '';
    return res.rows
        .filter(row => isR2Ref(row.drive_folder_id))
        .filter(row => !needle || normalizeSearch(String(row.mission_name ?? '')).includes(needle))
        .map(row => ({
            id: String(row.id),
            mission_name: String(row.mission_name ?? ''),
            mission_type: row.mission_type as 'DPS' | 'PAPS',
            mission_date: String(row.mission_date),
            start_time: (row.start_time as string | null) ?? null,
            end_time: (row.end_time as string | null) ?? null,
            folder_id: String(row.drive_folder_id),
        }));
}
