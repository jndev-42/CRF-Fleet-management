/**
 * Vérification mécanique mensuelle par véhicule — module pur partagé client/serveur.
 *
 * Définit le catalogue fixe des 11 points de contrôle, les types échangés entre l'API
 * et l'interface, les schémas Zod de validation et les helpers de période (Europe/Paris).
 */
import { z } from 'zod';
import { parisDay } from '@/lib/maintenanceUtils';

export type MechanicalCheckItemStatus = 'OK' | 'FIXED' | 'UNRESOLVED';
export type MechanicalCheckStage = 'CHECKOUT' | 'DURING_TRIP' | 'CHECKIN';

export interface MechanicalCheckItemDefinition {
    readonly key: string;
    readonly label: string;
}

/** Catalogue fixe des 11 points de contrôle mécaniques et équipements de base. */
export const MECHANICAL_CHECK_ITEMS: readonly MechanicalCheckItemDefinition[] = [
    { key: 'fuel_battery', label: 'Niveau de carburant / batterie' },
    { key: 'oil', label: "Niveau d'huile" },
    { key: 'washer_fluid', label: 'Niveau de liquide lave-glace' },
    { key: 'coolant', label: 'Niveau de liquide de refroidissement' },
    { key: 'wipers', label: 'État des essuie-glaces' },
    { key: 'tires', label: 'État des pneumatiques' },
    { key: 'bodywork', label: 'État de la carrosserie' },
    { key: 'windows_mirrors', label: 'État des vitres et rétroviseurs' },
    { key: 'lights', label: 'Feux et clignotants' },
    { key: 'radio', label: 'Radio opérationnelle' },
    { key: 'warning_signals', label: 'Avertisseurs sonores et lumineux' },
] as const;

export const MECHANICAL_CHECK_ITEM_KEYS: readonly string[] = MECHANICAL_CHECK_ITEMS.map(i => i.key);

const ITEM_LABEL_BY_KEY = new Map<string, string>(
    MECHANICAL_CHECK_ITEMS.map(item => [item.key, item.label]),
);

export const MECHANICAL_CHECK_STATUS_LABELS: Record<MechanicalCheckItemStatus, string> = {
    OK: 'OK',
    FIXED: 'Problème corrigé',
    UNRESOLVED: 'Problème non corrigé',
};

export const MECHANICAL_CHECK_STAGE_LABELS: Record<MechanicalCheckStage, string> = {
    CHECKOUT: 'Au départ',
    DURING_TRIP: "Pendant l'emprunt",
    CHECKIN: 'Au retour',
};

export interface MechanicalCheckItemResult {
    key: string;
    /** Figé côté serveur depuis MECHANICAL_CHECK_ITEMS à l'enregistrement. */
    label: string;
    status: MechanicalCheckItemStatus;
    comment: string | null;
}

export interface MechanicalCheckRecord {
    id: string;
    vehicleId: string;
    tripId: string | null;
    /** Mois calendaire Europe/Paris au format `YYYY-MM`. */
    month: string;
    status: 'COMPLETED' | 'SKIPPED';
    stage: MechanicalCheckStage;
    performedByName: string | null;
    performedAt: string;
    items: MechanicalCheckItemResult[];
    hasIssues: boolean;
    hasUnresolvedIssues: boolean;
    skipReason: string | null;
}

/** Résumé léger d'une vérification (utilisé sur les lignes du carnet de bord). */
export interface MechanicalCheckSummary {
    status: 'COMPLETED' | 'SKIPPED';
    hasIssues: boolean;
    hasUnresolvedIssues: boolean;
}

export interface MechanicalCheckMonthStatus {
    enabled: boolean;
    month: string;
    due: boolean;
    completedAt: string | null;
    hasIssues: boolean;
    hasUnresolvedIssues: boolean;
    totalCount: number;
}

const mechanicalCheckItemStatusSchema = z.enum(['OK', 'FIXED', 'UNRESOLVED']);

const mechanicalCheckItemInputSchema = z.object({
    key: z.string().min(1),
    status: mechanicalCheckItemStatusSchema,
    comment: z.string().max(1000, 'Le commentaire est limité à 1000 caractères').optional().nullable(),
}).superRefine((item, ctx) => {
    if (!ITEM_LABEL_BY_KEY.has(item.key)) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['key'],
            message: `Point de contrôle inconnu : ${item.key}`,
        });
    }
    if (item.status !== 'OK' && (!item.comment || item.comment.trim().length === 0)) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['comment'],
            message: 'Une précision est obligatoire lorsqu’un problème est signalé.',
        });
    }
});

export type MechanicalCheckItemInput = z.infer<typeof mechanicalCheckItemInputSchema>;

/** Soumission complète de la checklist (les 11 points, sans doublon). */
export const mechanicalCheckSubmissionSchema = z.object({
    items: z.array(mechanicalCheckItemInputSchema).superRefine((items, ctx) => {
        const seen = new Set<string>();
        for (const item of items) {
            if (seen.has(item.key)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Point de contrôle en double : ${item.key}`,
                });
            }
            seen.add(item.key);
        }
        for (const def of MECHANICAL_CHECK_ITEMS) {
            if (!seen.has(def.key)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Tous les points de contrôle sont requis (manquant : ${def.label}).`,
                });
            }
        }
    }),
});

export type MechanicalCheckSubmission = z.infer<typeof mechanicalCheckSubmissionSchema>;

/** Esquive de la vérification au retour avec motif obligatoire. */
export const mechanicalCheckSkipSchema = z.object({
    reason: z.string().trim().min(1, 'Un motif est obligatoire pour ne pas effectuer la vérification.').max(1000, 'Le motif est limité à 1000 caractères'),
});

/** Payload accepté par le retour (`checkin`) : soit complétée, soit esquivée. */
export const checkInMechanicalCheckSchema = z.discriminatedUnion('mode', [
    z.object({
        mode: z.literal('COMPLETED'),
        items: mechanicalCheckSubmissionSchema.shape.items,
    }),
    z.object({
        mode: z.literal('SKIPPED'),
        reason: mechanicalCheckSkipSchema.shape.reason,
    }),
]);

export type CheckInMechanicalCheckInput = z.infer<typeof checkInMechanicalCheckSchema>;

/** Mois calendaire Europe/Paris (`YYYY-MM`) d'un instant. */
export function parisMonth(date: Date = new Date()): string {
    return parisDay(date).slice(0, 7);
}

/**
 * Fige les libellés côté serveur dans l'ordre du catalogue, nettoie les commentaires
 * (`null` pour `OK`, trim pour `FIXED`/`UNRESOLVED`) et calcule les drapeaux de synthèse.
 */
export function freezeMechanicalCheckItems(input: MechanicalCheckItemInput[]): {
    items: MechanicalCheckItemResult[];
    hasIssues: boolean;
    hasUnresolvedIssues: boolean;
} {
    const byKey = new Map(input.map(i => [i.key, i]));
    const items: MechanicalCheckItemResult[] = MECHANICAL_CHECK_ITEMS.map(def => {
        const entry = byKey.get(def.key);
        if (!entry) {
            throw new Error(`Point de contrôle manquant : ${def.key}`);
        }
        const trimmed = entry.comment?.trim() ?? '';
        return {
            key: def.key,
            label: def.label,
            status: entry.status,
            comment: entry.status === 'OK' ? null : (trimmed || null),
        };
    });

    const hasIssues = items.some(i => i.status !== 'OK');
    const hasUnresolvedIssues = items.some(i => i.status === 'UNRESOLVED');
    return { items, hasIssues, hasUnresolvedIssues };
}

/** Parse en toute sécurité la colonne JSON `items` stockée en base. */
export function parseMechanicalCheckItems(raw: unknown): MechanicalCheckItemResult[] {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((entry): entry is MechanicalCheckItemResult =>
            entry !== null
            && typeof entry === 'object'
            && typeof entry.key === 'string'
            && typeof entry.label === 'string'
            && (entry.status === 'OK' || entry.status === 'FIXED' || entry.status === 'UNRESOLVED'),
        ).map(entry => ({
            key: entry.key,
            label: entry.label,
            status: entry.status,
            comment: typeof entry.comment === 'string' && entry.comment.trim() ? entry.comment : null,
        }));
    } catch {
        return [];
    }
}
