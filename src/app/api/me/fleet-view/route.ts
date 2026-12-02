import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { unauthorizedResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import {
    DEFAULT_FLEET_VIEW_PREFERENCE,
    FLEET_TABLE_COLUMNS,
    FLEET_VIEW_MODES,
    normalizeFleetTableColumns,
    parseFleetViewPreference,
    serializeFleetViewPreference,
} from '@/lib/fleetView/preference';

/**
 * Préférence d'affichage de `/vehicles` (cartes ou tableau, colonnes visibles) du compte
 * connecté. Aucun identifiant dans l'URL ni dans le corps : on ne lit et n'écrit que la
 * sienne. Les rôles autorisés au tableau sont appliqués côté page, pas ici : la préférence
 * d'un compte sans accès au tableau est simplement ignorée à l'affichage.
 */

const PatchSchema = z
    .object({
        mode: z.enum(FLEET_VIEW_MODES).optional(),
        // Chaînes libres : un identifiant de colonne retiré depuis (client en cache) est ignoré
        // par la normalisation au lieu de faire échouer chaque enregistrement.
        columns: z.array(z.string().max(64)).max(FLEET_TABLE_COLUMNS.length * 2).optional(),
    })
    .strict()
    .refine(d => d.mode !== undefined || d.columns !== undefined, { message: 'Aucune modification' });

async function readPreference(userId: string) {
    const res = await db.execute({
        sql: `SELECT fleetViewPreference FROM "User" WHERE id = ?`,
        args: [userId],
    });
    if (res.rows.length === 0) return null;
    return parseFleetViewPreference(res.rows[0].fleetViewPreference);
}

/** GET /api/me/fleet-view — `{ mode, columns }`, valeurs par défaut si rien n'est enregistré. */
export async function GET() {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        const userId = session.user.id;
        if (!userId) return NextResponse.json({ error: 'Identifiant utilisateur manquant' }, { status: 400 });

        const pref = await readPreference(userId);
        if (!pref) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        return NextResponse.json(pref);
    } catch (error: unknown) {
        console.error('Erreur lecture préférence flotte :', error);
        return NextResponse.json({ error: "Erreur lors de la lecture de la préférence d'affichage" }, { status: 500 });
    }
}

/** PATCH /api/me/fleet-view — `{ mode?, columns? }` (au moins un), renvoie la préférence enregistrée. */
async function patchHandler(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        const userId = session.user.id;
        if (!userId) return NextResponse.json({ error: 'Identifiant utilisateur manquant' }, { status: 400 });

        let data: z.infer<typeof PatchSchema>;
        try {
            data = PatchSchema.parse(await request.json());
        } catch (e: unknown) {
            if (e instanceof z.ZodError) {
                return NextResponse.json({ error: 'Données invalides', details: e.issues }, { status: 400 });
            }
            return NextResponse.json({ error: 'Corps invalide' }, { status: 400 });
        }

        // Mise à jour champ par champ en une seule requête (json_set) : deux PATCH rapprochés
        // (`{ mode }` puis `{ columns }`) ne s'écrasent pas l'un l'autre. Une valeur absente ou
        // illisible repart de la préférence par défaut.
        let expr = `CASE WHEN json_valid(fleetViewPreference) AND json_type(fleetViewPreference) = 'object'
                         THEN fleetViewPreference ELSE ? END`;
        const args: string[] = [serializeFleetViewPreference(DEFAULT_FLEET_VIEW_PREFERENCE)];
        if (data.mode !== undefined) {
            expr = `json_set(${expr}, '$.mode', ?)`;
            args.push(data.mode);
        }
        if (data.columns !== undefined) {
            expr = `json_set(${expr}, '$.columns', json(?))`;
            args.push(JSON.stringify(normalizeFleetTableColumns(data.columns)));
        }
        const res = await db.execute({
            sql: `UPDATE "User" SET fleetViewPreference = ${expr} WHERE id = ? RETURNING fleetViewPreference`,
            args: [...args, userId],
        });
        if (res.rows.length === 0) return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
        return NextResponse.json(parseFleetViewPreference(res.rows[0].fleetViewPreference));
    } catch (error: unknown) {
        console.error('Erreur enregistrement préférence flotte :', error);
        return NextResponse.json({ error: "Erreur lors de l'enregistrement de la préférence d'affichage" }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Préférence d'affichage de la flotte", entityType: 'user' });
