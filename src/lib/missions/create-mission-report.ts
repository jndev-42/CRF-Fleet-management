import { z } from 'zod';
import { isAcceptableMediaRef } from '@/lib/media/refs';
import { db } from '@/lib/db';
import { INTERVENTION_MODE_CATEGORIES, INTERVENTION_NATURE_CATEGORIES } from '@/lib/mission-interventions';
import { buildMediaFileKey, buildMediaFolderRef, readableSegment } from '@/lib/media/refs';
import { fillMissionReportPdf } from '@/lib/missions/report-pdf';

/**
 * Point d'écriture UNIQUE des comptes rendus de mission.
 *
 * Deux routes POST y mènent : `/api/missions` (formulaire `/missions/new`,
 * réservé aux rôles) et `/api/qr-ul/[token]/mission-report` (scan du QR code
 * d'une UL, ouvert à tout compte non INACTIF). Dupliquer la validation et la
 * transaction dans la seconde ferait diverger silencieusement les deux chemins à
 * la prochaine évolution du schéma — d'où l'extraction.
 *
 * Le contrôle d'accès reste À LA CHARGE DE CHAQUE ROUTE : ce module n'en fait
 * aucun, et ne doit jamais en faire (les deux routes ont des règles opposées,
 * volontairement).
 */

const supplySchema = z.object({
    category: z.enum(['SAC_PRIMAIRE', 'BRULURE', 'HEMORRHAGIE', 'KIT_DSA', 'HYGIENE', 'OXYGENE']),
    item_name: z.string().min(1),
    quantity_used: z.number().int().min(0),
});

/** Une case d'une grille de répartition. Chaque grille a sa propre énumération :
 *  une catégorie NATURE envoyée dans `intervention_types` serait stockée avec
 *  `breakdown='MODE'` puis ignorée à l'affichage (la fiche ne rend que les
 *  catégories de son propre groupe) — le total détaillé ne retomberait plus sur
 *  `victim_count` sans la moindre erreur. D'où deux schémas distincts. */
const interventionModeEntrySchema = z.object({
    category: z.enum(INTERVENTION_MODE_CATEGORIES as [string, ...string[]]),
    quantity: z.number().int().min(0),
});

const interventionNatureEntrySchema = z.object({
    category: z.enum(INTERVENTION_NATURE_CATEGORIES as [string, ...string[]]),
    quantity: z.number().int().min(0),
});

const sumQuantities = (entries: { quantity: number }[]) => entries.reduce((acc, e) => acc + e.quantity, 0);

const hasDuplicateCategory = (entries: { category: string }[]) =>
    new Set(entries.map(e => e.category)).size !== entries.length;

/** Heure « HH:MM » (24 h). */
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Heure invalide (HH:MM)' }).nullable().optional();

/** Identifiant non vide (véhicule ou chauffeur). */
const crewIdSchema = z.string().trim().min(1, 'Identifiant invalide').max(200);

/**
 * Résout une liste d'identifiants d'équipage en préservant l'ordre et sans doublon.
 * Si le tableau canonique (`vehicle_ids` / `driver_ids`) est fourni, il prime ;
 * sinon, on se replie sur l'ancien champ scalaire (`vehicle_id` / `driver_id`).
 */
export function resolveCrewIds(
    list: readonly string[] | undefined,
    single: string | null | undefined,
    mapId?: (id: string) => string,
): string[] {
    const raw = list !== undefined ? list : (single ? [single] : []);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of raw) {
        const normalized = mapId ? mapId(item) : item;
        if (!seen.has(normalized)) {
            seen.add(normalized);
            out.push(normalized);
        }
    }
    return out;
}

/**
 * Contenu d'un rapport, partagé par la création et la modification après envoi.
 *
 * Le rattachement (UL / DT), les photos et le rapport signé n'en font PAS partie :
 * ils ne se modifient jamais après envoi. Un PATCH qui les porterait les verrait
 * simplement ignorés (Zod retire les clés inconnues).
 */
export const missionReportContentSchema = z.object({
    mission_type: z.enum(['RESEAU', 'DPS', 'PAPS']),
    mission_name: z.string().min(1, 'Le nom de la mission est requis'),
    mission_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Format de date invalide (YYYY-MM-DD)' }),
    location: z.string().min(1, 'Le lieu est requis'),
    volunteers: z.string(),
    pegass_ok: z.boolean(),
    vehicle_id: crewIdSchema.nullable().optional(),
    driver_id: crewIdSchema.nullable().optional(),
    vehicle_ids: z.array(crewIdSchema).optional(),
    driver_ids: z.array(crewIdSchema).optional(),
    victim_count: z.number().int().min(0),
    presence_ul: z.boolean().nullable().optional(),
    team_dynamics: z.enum(['BIEN', 'PLUTOT_BIEN', 'PEUT_MIEUX', 'SUJET']).nullable().optional(),
    all_found_place: z.boolean().nullable().optional(),
    member_difficulties: z.boolean().nullable().optional(),
    free_comment: z.string().nullable().optional(),
    mission_comment: z.string().nullable().optional(),
    had_acr: z.boolean(),
    had_hemorrhage: z.boolean(),
    had_complex_care: z.boolean(),
    needs_followup: z.boolean(),
    /** Accident survenu à un bénévole pendant la mission. Absent = Non (anciens clients). */
    volunteer_accident: z.boolean().default(false),
    /** Description de l'accident — obligatoire si Oui, ignorée (vidée) si Non. */
    volunteer_accident_details: z.string().nullable().optional(),
    supplies: z.array(supplySchema),
    /** Répartition du total par type de prise en charge — somme = victim_count. */
    intervention_types: z.array(interventionModeEntrySchema).default([]),
    /** Répartition du total par nature clinique — somme = victim_count. */
    intervention_natures: z.array(interventionNatureEntrySchema).default([]),
    /** Horaires et responsable de la mission (DPS / PAPS ; ignorés pour Réseaux). */
    start_time: timeSchema,
    end_time: timeSchema,
    arrival_time: timeSchema,
    departure_time: timeSchema,
    mission_lead_name: z.string().max(200).nullable().optional(),
    mission_lead_phone: z.string().max(30).nullable().optional(),
    /** Observations et organisateur du rapport signé dans l'appli (mode APP). */
    crf_observations: z.string().max(2000).nullable().optional(),
    organizer_observations: z.string().max(2000).nullable().optional(),
    organizer_name: z.string().max(200).nullable().optional(),
    organizer_function: z.string().max(200).nullable().optional(),
});

type MissionReportContent = z.infer<typeof missionReportContentSchema>;

/** Règles transverses du contenu — appliquées à l'identique à la création et à la modification. */
function refineMissionReportContent(data: MissionReportContent, ctx: z.RefinementCtx) {
    if (!data.pegass_ok && !data.volunteers.trim()) {
        ctx.addIssue({
            code: 'custom',
            path: ['volunteers'],
            message: 'Requis si inscriptions Pegass non à jour',
        });
    }

    if (data.volunteer_accident && !(data.volunteer_accident_details ?? '').trim()) {
        ctx.addIssue({
            code: 'custom',
            path: ['volunteer_accident_details'],
            message: 'Décrivez l\'accident survenu au bénévole.',
        });
    }

    // Invariant de la répartition : le total « nombre d'intervention » est ventilé
    // deux fois — par type de prise en charge ET par nature clinique. Chaque grille
    // doit retomber exactement sur le total, sinon le détail contredirait le total
    // affiché partout ailleurs. À 0 intervention, aucune ligne n'a de sens.
    const modeSum = sumQuantities(data.intervention_types);
    const natureSum = sumQuantities(data.intervention_natures);

    // Une catégorie répétée passerait le contrôle de somme mais insérerait deux
    // lignes pour le même (report_id, breakdown, category) ; le regroupement du GET
    // n'en garde qu'une, et la répartition affichée ne totaliserait plus victim_count.
    if (hasDuplicateCategory(data.intervention_types)) {
        ctx.addIssue({
            code: 'custom',
            path: ['intervention_types'],
            message: 'Chaque catégorie de la répartition par type ne peut apparaître qu\'une fois.',
        });
    }
    if (hasDuplicateCategory(data.intervention_natures)) {
        ctx.addIssue({
            code: 'custom',
            path: ['intervention_natures'],
            message: 'Chaque catégorie de la répartition par nature ne peut apparaître qu\'une fois.',
        });
    }

    if (data.victim_count >= 1) {
        if (modeSum !== data.victim_count) {
            ctx.addIssue({
                code: 'custom',
                path: ['intervention_types'],
                message: `La répartition par type doit totaliser ${data.victim_count} intervention(s) — actuellement ${modeSum}.`,
            });
        }
        if (natureSum !== data.victim_count) {
            ctx.addIssue({
                code: 'custom',
                path: ['intervention_natures'],
                message: `La répartition par nature doit totaliser ${data.victim_count} intervention(s) — actuellement ${natureSum}.`,
            });
        }
    } else {
        if (modeSum > 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['intervention_types'],
                message: 'Aucune répartition par type n\'est possible sans intervention.',
            });
        }
        if (natureSum > 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['intervention_natures'],
                message: 'Aucune répartition par nature n\'est possible sans intervention.',
            });
        }
    }
}

/** Description d'accident à stocker : conservée seulement si l'accident est déclaré. */
export function accidentDetailsToStore(data: Pick<MissionReportContent, 'volunteer_accident' | 'volunteer_accident_details'>): string | null {
    if (!data.volunteer_accident) return null;
    const details = (data.volunteer_accident_details ?? '').trim();
    return details || null;
}

export const SIGNED_REPORT_MODES = ['PHOTO', 'APP', 'NONE'] as const;
export type SignedReportMode = (typeof SIGNED_REPORT_MODES)[number];

/** Signature saisie dans l'appli : image PNG (data URL, plafonnée) et date ISO. */
const signatureSchema = z.object({
    image: z.string().max(500_000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/, 'Image de signature invalide'),
    signed_at: z.string().datetime({ offset: true, message: 'Date de signature invalide' }),
    name: z.string().trim().min(1, 'Nom du signataire requis').max(200),
    function_title: z.string().max(200).nullable().optional(),
});

export type MissionReportSignature = z.infer<typeof signatureSchema>;

const isDpsOrPaps = (type: string) => type === 'DPS' || type === 'PAPS';

/** Mode effectif d'un rapport : `null` pour Réseaux ; sinon le mode envoyé, ou PHOTO déduit de la présence d'un fichier
 *  (sans mode ni fichier, la validation refuse — le repli NONE n'est jamais atteint). */
export function effectiveSignedReportMode(
    data: { mission_type: string; signed_report_mode?: SignedReportMode | null; signed_report_drive_id?: string | null },
): SignedReportMode | null {
    if (!isDpsOrPaps(data.mission_type)) return null;
    return data.signed_report_mode ?? (data.signed_report_drive_id ? 'PHOTO' : 'NONE');
}

/** Cohérence mode / fichier / signatures / champs requis du mode APP. */
function refineSignedReport(
    data: {
        mission_type: string;
        signed_report_mode?: SignedReportMode | null;
        signed_report_drive_id?: string | null;
        app_report?: unknown;
    } & Partial<Record<'start_time' | 'end_time' | 'arrival_time' | 'departure_time' | 'mission_lead_name' | 'mission_lead_phone' | 'organizer_name' | 'organizer_function', string | null>>,
    ctx: z.RefinementCtx,
) {
    const mode = effectiveSignedReportMode(data);
    if (mode === null) return; // Réseaux : mode et champs DPS/PAPS ignorés
    if (!data.signed_report_mode && !data.signed_report_drive_id) {
        ctx.addIssue({ code: 'custom', path: ['signed_report_mode'], message: 'Choisissez comment fournir le rapport signé (photo, signé dans l\'appli ou aucun).' });
        return;
    }
    const hasFile = Boolean(data.signed_report_drive_id);
    const hasApp = Boolean(data.app_report);

    if (mode === 'PHOTO' && !hasFile) {
        ctx.addIssue({ code: 'custom', path: ['signed_report_drive_id'], message: 'Le rapport signé (photo) est requis.' });
    }
    if (mode !== 'PHOTO' && hasFile) {
        ctx.addIssue({ code: 'custom', path: ['signed_report_drive_id'], message: 'Aucun fichier ne peut être joint avec ce mode de rapport.' });
    }
    if (mode === 'APP' && !hasApp) {
        ctx.addIssue({ code: 'custom', path: ['app_report'], message: 'Les deux signatures sont requises.' });
    }
    if (mode !== 'APP' && hasApp) {
        ctx.addIssue({ code: 'custom', path: ['app_report'], message: 'Les signatures ne s\'appliquent qu\'au mode « signé dans l\'appli ».' });
    }
    if (mode === 'APP') {
        const required: [keyof typeof data, string][] = [
            ['start_time', 'L\'heure de début est requise.'],
            ['end_time', 'L\'heure de fin est requise.'],
            ['arrival_time', 'L\'heure d\'arrivée sur place est requise.'],
            ['departure_time', 'L\'heure de départ des lieux est requise.'],
            ['mission_lead_name', 'Le responsable de la mission est requis.'],
            ['mission_lead_phone', 'Le téléphone du responsable est requis.'],
            ['organizer_name', 'Le nom de l\'organisateur est requis.'],
            ['organizer_function', 'La fonction de l\'organisateur est requise.'],
        ];
        for (const [key, message] of required) {
            const value = data[key];
            if (typeof value !== 'string' || !value.trim()) ctx.addIssue({ code: 'custom', path: [key], message });
        }
    }
}

export const createMissionReportSchema = missionReportContentSchema.extend({
    /** Rattachement du poste — exactement un des deux est renseigné (cf. superRefine). */
    selected_ul_id: z.string().min(1).nullable().optional(),
    selected_dt_code: z.string().min(1).nullable().optional(),
    drive_folder_id: z.string().max(512).refine(v => isAcceptableMediaRef(v, 'mission-com-photos'), 'Dossier de photos invalide').nullable().optional(),
    signed_report_drive_id: z.string().max(512).refine(v => isAcceptableMediaRef(v, 'mission-report-photo', 'file'), 'Rapport signé invalide').nullable().optional(),
    /** DPS / PAPS : PHOTO (rapport papier photographié), APP (signé dans l'appli, PDF généré
     *  par le serveur) ou NONE. Absent : PHOTO si un fichier est joint, sinon refusé (400). */
    signed_report_mode: z.enum(SIGNED_REPORT_MODES).nullable().optional(),
    /** Mode APP : les deux signatures. Jamais stockées en base — elles n'existent que dans le PDF. */
    app_report: z.object({
        team_signature: signatureSchema,
        organizer_signature: signatureSchema,
    }).nullable().optional(),
}).superRefine((data, ctx) => {
    refineMissionReportContent(data, ctx);
    refineSignedReport(data, ctx);
    // Invariant du rattachement : exactement un des deux champs. Une UL ET une DT
    // rendraient la visibilité ambiguë ; aucune des deux rendrait le rapport
    // invisible dans « Tous les rapports » sans que personne l'ait choisi.
    const hasUl = Boolean(data.selected_ul_id);
    const hasDt = Boolean(data.selected_dt_code);
    if (hasUl === hasDt) {
        ctx.addIssue({
            code: 'custom',
            path: ['selected_ul_id'],
            message: hasUl
                ? 'Choisissez soit une UL, soit une Direction Territoriale — pas les deux.'
                : 'Veuillez sélectionner l\'UL ou la Direction Territoriale qui héberge le poste.',
        });
    }
});

/**
 * Modification après envoi : mêmes règles que la création, sans rattachement, photos ni
 * rapport signé. Le PATCH REMPLACE tout le contenu : chaque clé est obligatoire (valeur
 * `null` admise là où elle l'est), sans valeur par défaut — un corps partiel (client
 * API / MCP) effacerait sinon en silence les champs omis.
 */
export const updateMissionReportSchema = missionReportContentSchema.extend({
    volunteer_accident: z.boolean(),
    intervention_types: z.array(interventionModeEntrySchema),
    intervention_natures: z.array(interventionNatureEntrySchema),
}).required().extend({
    // Rétrocompatibilité : un client peut envoyer vehicle_ids/driver_ids OU vehicle_id/driver_id.
    vehicle_id: crewIdSchema.nullable().optional(),
    driver_id: crewIdSchema.nullable().optional(),
    vehicle_ids: z.array(crewIdSchema).optional(),
    driver_ids: z.array(crewIdSchema).optional(),
    // Les 10 champs DPS/PAPS restent facultatifs en modification : une clé absente
    // (client périmé, MCP) conserve la valeur enregistrée, elle ne l'efface pas.
    start_time: timeSchema,
    end_time: timeSchema,
    arrival_time: timeSchema,
    departure_time: timeSchema,
    mission_lead_name: z.string().max(200).nullable().optional(),
    mission_lead_phone: z.string().max(30).nullable().optional(),
    crf_observations: z.string().max(2000).nullable().optional(),
    organizer_observations: z.string().max(2000).nullable().optional(),
    organizer_name: z.string().max(200).nullable().optional(),
    organizer_function: z.string().max(200).nullable().optional(),
}).superRefine((data, ctx) => {
    refineMissionReportContent(data, ctx);
    if (data.vehicle_ids === undefined && data.vehicle_id === undefined) {
        ctx.addIssue({
            code: 'custom',
            path: ['vehicle_ids'],
            message: 'vehicle_ids ou vehicle_id est requis.',
        });
    }
    if (data.driver_ids === undefined && data.driver_id === undefined) {
        ctx.addIssue({
            code: 'custom',
            path: ['driver_ids'],
            message: 'driver_ids ou driver_id est requis.',
        });
    }
});

export type UpdateMissionReportInput = z.infer<typeof updateMissionReportSchema>;

export type CreateMissionReportInput = z.infer<typeof createMissionReportSchema>;

const textOrNull = (v: string | null | undefined): string | null => {
    const t = (v ?? '').trim();
    return t ? t : null;
};

/** Champs DPS/PAPS à stocker : tout à NULL pour Réseaux ; observations et organisateur seulement en mode APP. */
export function dpsFieldsToStore(data: MissionReportContent, mode: SignedReportMode | null) {
    const dps = mode !== null;
    const app = mode === 'APP';
    return {
        start_time: dps ? textOrNull(data.start_time) : null,
        end_time: dps ? textOrNull(data.end_time) : null,
        arrival_time: dps ? textOrNull(data.arrival_time) : null,
        departure_time: dps ? textOrNull(data.departure_time) : null,
        mission_lead_name: dps ? textOrNull(data.mission_lead_name) : null,
        mission_lead_phone: dps ? textOrNull(data.mission_lead_phone) : null,
        crf_observations: app ? textOrNull(data.crf_observations) : null,
        organizer_observations: app ? textOrNull(data.organizer_observations) : null,
        organizer_name: app ? textOrNull(data.organizer_name) : null,
        organizer_function: app ? textOrNull(data.organizer_function) : null,
    };
}

/** Résultat de l'insertion — l'appelant traduit `status`/`error` en réponse HTTP.
 *  Une exception reste une exception : elle remonte à la route, qui répond 500. */
export type InsertMissionReportResult =
    | { ok: true; id: string; submittedBy: string }
    | { ok: false; status: 400 | 401; error: string };

/**
 * Valide le rattachement, résout le soumetteur, puis insère le rapport, ses
 * consommables et sa répartition d'interventions dans une seule transaction.
 *
 * @param sessionUserId  `session.user.id` — peut être un email de repli en dev ;
 *                       sert uniquement à normaliser `driver_id` sur le vrai UUID.
 */
export async function insertMissionReport(
    data: CreateMissionReportInput,
    userEmail: string | null | undefined,
    sessionUserId?: string | null,
    /** UL de la session : dernier repli de l'envoi des photos (`POST /api/media/upload`). */
    sessionUlId?: string | null,
): Promise<InsertMissionReportResult> {
    // Le rattachement vient du client : vérifier qu'il désigne une vraie UL /
    // une DT réellement rattachée à une UL. Sans ce contrôle, un `ulId` inventé
    // rendrait le rapport invisible dans « Tous les rapports » sans erreur, et
    // un `dt_code` libre créerait une DT fantôme — `dt_code` reçoit le NOM d'une DT
    // (`DirectionTerritoriale.name`) qui a au moins une UL.
    if (data.selected_ul_id) {
        const ulRes = await db.execute({
            sql: `SELECT id FROM "UniteLocale" WHERE id = ?`,
            args: [data.selected_ul_id],
        });
        if (ulRes.rows.length === 0) {
            return { ok: false, status: 400, error: 'UL de rattachement introuvable.' };
        }
    } else if (data.selected_dt_code) {
        const dtRes = await db.execute({
            sql: `SELECT 1 FROM "DirectionTerritoriale" d
                  JOIN "UniteLocale" ul ON ul.dtId = d.id AND ul.isDtStructure = 0
                  WHERE d.name = ?`,
            args: [data.selected_dt_code],
        });
        if (dtRes.rows.length === 0) {
            return { ok: false, status: 400, error: 'Direction Territoriale de rattachement introuvable.' };
        }
    }

    // Resolve the actual DB User.id from email — session.user.id may be an email fallback in dev
    if (!userEmail) {
        return { ok: false, status: 401, error: 'Session invalide — veuillez vous reconnecter.' };
    }
    const userRes = await db.execute({
        sql: `SELECT id FROM "User" WHERE email = ?`,
        args: [userEmail],
    });
    if (userRes.rows.length === 0) {
        return { ok: false, status: 401, error: 'Utilisateur introuvable — veuillez vous reconnecter.' };
    }
    const submittedBy = userRes.rows[0].id as string;

    // Normalize vehicle_ids and driver_ids (deduplicated, preserving order; map sessionUserId to real UUID)
    const vehicleIds = resolveCrewIds(data.vehicle_ids, data.vehicle_id);
    const driverIds = resolveCrewIds(
        data.driver_ids,
        data.driver_id,
        id => (sessionUserId && id === sessionUserId ? submittedBy : id),
    );
    const primaryVehicleId = vehicleIds[0] ?? null;
    const primaryDriverId = driverIds[0] ?? null;

    const reportId = crypto.randomUUID();
    const submittedAt = new Date().toISOString();

    const ulId = data.selected_ul_id ?? null;
    const dtCode = ulId ? null : (data.selected_dt_code ?? null);

    // Photos et rapport signé : rangés sous l'UL du compte rendu, ou sous l'UL de
    // rattachement de l'auteur, ou à défaut sous l'UL de la session (replis de
    // l'envoi pour une UL dont il n'est pas membre, ou un rapport DT), et rattachés
    // à aucun autre enregistrement.
    {
        const { assertRefBindable, homeUlOf } = await import('@/lib/media/server');
        const ulIds = [ulId, await homeUlOf(submittedBy), sessionUlId && sessionUlId !== 'default' ? sessionUlId : null];
        for (const [ref, type, kind] of [
            [data.drive_folder_id, 'mission-com-photos', 'folder'],
            [data.signed_report_drive_id, 'mission-report-photo', 'file'],
        ] as const) {
            const bindError = await assertRefBindable(ref, { type, kind, table: 'mission_reports', rowId: null, ulIds });
            if (bindError) return { ok: false, status: 400, error: bindError };
        }
    }
    const mode = effectiveSignedReportMode(data);
    const dpsFields = dpsFieldsToStore(data, mode);

    // Mode APP : le serveur remplit le PDF modèle à partir des données DÉJÀ validées
    // (son contenu correspond donc toujours à la ligne insérée), puis l'écrit sur R2
    // AVANT l'INSERT — un échec R2 lève (500) sans rien insérer. Rangé comme une photo
    // de rapport signé : `mission-report-photo/<UL>/<mission>-<horodatage>-<xxxx>/<id>-rapport-de-mission.pdf`.
    let signedReportKey = data.signed_report_drive_id ?? null;
    if (mode === 'APP' && data.app_report) {
        const { homeUlOf, ulSegmentOf } = await import('@/lib/media/server');
        const storageUlId = [ulId, await homeUlOf(submittedBy), sessionUlId]
            .find((u): u is string => Boolean(u) && u !== 'default');
        if (!storageUlId) {
            return { ok: false, status: 400, error: 'Unité locale introuvable pour ranger le rapport.' };
        }
        const intervention = (entries: { category: string; quantity: number }[]) => {
            const out: Record<string, number> = {};
            for (const e of entries) out[e.category] = e.quantity;
            return out;
        };
        const pdf = await fillMissionReportPdf({
            mission_name: data.mission_name,
            location: data.location,
            ...dpsFields,
            victim_count: data.victim_count,
            intervention_types: data.victim_count >= 1 ? intervention(data.intervention_types) : {},
            intervention_natures: data.victim_count >= 1 ? intervention(data.intervention_natures) : {},
        }, {
            team: {
                image: data.app_report.team_signature.image,
                signedAt: data.app_report.team_signature.signed_at,
                name: data.app_report.team_signature.name,
                functionTitle: data.app_report.team_signature.function_title,
            },
            organizer: {
                image: data.app_report.organizer_signature.image,
                signedAt: data.app_report.organizer_signature.signed_at,
                name: data.app_report.organizer_signature.name,
                functionTitle: data.app_report.organizer_signature.function_title,
            },
        });
        const folderRef = buildMediaFolderRef('mission-report-photo', await ulSegmentOf(storageUlId), readableSegment(data.mission_name, new Date()));
        signedReportKey = buildMediaFileKey(folderRef, 'rapport-de-mission.pdf');
        const { putObject } = await import('@/lib/r2');
        await putObject(signedReportKey, Buffer.from(pdf), 'application/pdf');
    }

    let tx: Awaited<ReturnType<typeof db.transaction>> | undefined;
    try {
        tx = await db.transaction('write');
        await tx.execute({
            sql: `INSERT INTO "mission_reports" (
                id, submitted_by, submitted_at, mission_type, mission_name, mission_date,
                location, volunteers, pegass_ok, vehicle_id, driver_id, victim_count,
                presence_ul, team_dynamics, all_found_place, member_difficulties, free_comment,
                mission_comment, had_acr, had_hemorrhage, had_complex_care, needs_followup,
                drive_folder_id, signed_report_drive_id, ulId, dt_code,
                volunteer_accident, volunteer_accident_details,
                signed_report_mode, start_time, end_time, arrival_time, departure_time,
                mission_lead_name, mission_lead_phone, crf_observations, organizer_observations,
                organizer_name, organizer_function
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
                reportId,
                submittedBy ?? null,
                submittedAt,
                data.mission_type,
                data.mission_name,
                data.mission_date,
                data.location,
                data.volunteers,
                data.pegass_ok ? 1 : 0,
                primaryVehicleId,
                primaryDriverId,
                data.victim_count,
                data.presence_ul !== undefined && data.presence_ul !== null ? (data.presence_ul ? 1 : 0) : null,
                data.team_dynamics ?? null,
                data.all_found_place !== undefined && data.all_found_place !== null ? (data.all_found_place ? 1 : 0) : null,
                data.member_difficulties !== undefined && data.member_difficulties !== null ? (data.member_difficulties ? 1 : 0) : null,
                data.free_comment ?? null,
                data.mission_comment ?? null,
                data.had_acr ? 1 : 0,
                data.had_hemorrhage ? 1 : 0,
                data.had_complex_care ? 1 : 0,
                data.needs_followup ? 1 : 0,
                data.drive_folder_id ?? null,
                signedReportKey,
                ulId,
                dtCode,
                data.volunteer_accident ? 1 : 0,
                accidentDetailsToStore(data),
                mode,
                dpsFields.start_time,
                dpsFields.end_time,
                dpsFields.arrival_time,
                dpsFields.departure_time,
                dpsFields.mission_lead_name,
                dpsFields.mission_lead_phone,
                dpsFields.crf_observations,
                dpsFields.organizer_observations,
                dpsFields.organizer_name,
                dpsFields.organizer_function,
            ],
        });

        // Insert ordered vehicles and drivers into join tables
        for (let i = 0; i < vehicleIds.length; i++) {
            await tx.execute({
                sql: `INSERT INTO "mission_report_vehicles" (report_id, vehicle_id, position) VALUES (?, ?, ?)`,
                args: [reportId, vehicleIds[i], i],
            });
        }
        for (let i = 0; i < driverIds.length; i++) {
            await tx.execute({
                sql: `INSERT INTO "mission_report_drivers" (report_id, driver_id, position) VALUES (?, ?, ?)`,
                args: [reportId, driverIds[i], i],
            });
        }

        // Insert only supplies with quantity_used > 0
        for (const supply of data.supplies) {
            if (supply.quantity_used > 0) {
                await tx.execute({
                    sql: `INSERT INTO "mission_report_supplies" (id, report_id, category, item_name, quantity_used)
                          VALUES (?, ?, ?, ?, ?)`,
                    args: [crypto.randomUUID(), reportId, supply.category, supply.item_name, supply.quantity_used],
                });
            }
        }

        // Répartition des interventions — stockage sparse (seules les cases
        // renseignées sont écrites) ; le `breakdown` vient du champ d'origine.
        const interventionRows: { breakdown: 'MODE' | 'NATURE'; category: string; quantity: number }[] = [
            ...data.intervention_types.map(e => ({ breakdown: 'MODE' as const, category: e.category, quantity: e.quantity })),
            ...data.intervention_natures.map(e => ({ breakdown: 'NATURE' as const, category: e.category, quantity: e.quantity })),
        ];
        for (const entry of interventionRows) {
            if (entry.quantity > 0) {
                await tx.execute({
                    sql: `INSERT INTO "mission_report_interventions" (id, report_id, breakdown, category, quantity)
                          VALUES (?, ?, ?, ?, ?)`,
                    args: [crypto.randomUUID(), reportId, entry.breakdown, entry.category, entry.quantity],
                });
            }
        }

        await tx.commit();
        return { ok: true, id: reportId, submittedBy };
    } catch (e) {
        if (tx) await tx.rollback();
        // PDF déjà écrit sur R2 mais rapport non inséré : suppression au mieux, pour ne pas laisser d'orphelin.
        if (mode === 'APP' && signedReportKey) {
            try {
                const { deleteObject } = await import('@/lib/r2');
                await deleteObject(signedReportKey);
            } catch {
                // Nettoyage best-effort : l'erreur d'origine prime.
            }
        }
        throw e;
    }
}
